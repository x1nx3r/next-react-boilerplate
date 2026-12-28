import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import {
  getOwnAttendanceDayPhotoLinks,
  selectPunchPhotoEvents,
} from "@/lib/attendance/photos";

const mocks = vi.hoisted(() => ({
  actor: null as ActorContext | null,
  findFirstEvent: vi.fn(),
  findFirstDocument: vi.fn(),
  assertEmployeeAccessible: vi.fn(),
  loadEventsForWorkDate: vi.fn(),
  findScheduleForDate: vi.fn(),
  storageGet: vi.fn(),
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => mocks.actor,
}));
vi.mock("@/lib/attendance/context", () => ({
  assertEmployeeAccessible: mocks.assertEmployeeAccessible,
  findScheduleForDate: mocks.findScheduleForDate,
  loadEventsForWorkDate: mocks.loadEventsForWorkDate,
}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    attendanceEvent: { findFirst: mocks.findFirstEvent },
    document: { findFirst: mocks.findFirstDocument },
  }),
}));
vi.mock("@/lib/documents/storage", () => ({
  getStorage: () => ({ get: mocks.storageGet }),
}));

import * as photoRoute from "@/app/api/v1/attendance/events/[eventId]/photo/route";

function makeActor(
  permissions: string[] = ["hris.attendance.read"],
): ActorContext {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "OWN",
        companyId: "company-1",
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_photo_test",
  };
}

function getPhotoRequest(eventId = "evt-1") {
  return photoRoute.GET(
    new Request(`http://localhost/api/v1/attendance/events/${eventId}/photo`),
    { params: Promise.resolve({ eventId }) },
  );
}

function eventRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt-1",
    employeeId: "emp-1",
    photoDocumentId: "doc-1",
    ...overrides,
  };
}

function documentRow(overrides: Record<string, unknown> = {}) {
  return {
    currentVersion: {
      storageKey: "tenants/tenant-1/documents/doc-1/v1-photo.jpg",
      mimeType: "image/jpeg",
      fileName: "attendance-photo.jpg",
    },
    ...overrides,
  };
}

afterEach(() => {
  mocks.actor = null;
  vi.clearAllMocks();
});

describe("GET /api/v1/attendance/events/[eventId]/photo", () => {
  it("returns an authorized punch photo inline without public caching", async () => {
    mocks.actor = makeActor();
    mocks.findFirstEvent.mockResolvedValue(eventRow());
    mocks.assertEmployeeAccessible.mockResolvedValue({ id: "emp-1" });
    mocks.findFirstDocument.mockResolvedValue(documentRow());
    mocks.storageGet.mockResolvedValue(Buffer.from([1, 2, 3]));

    const response = await getPhotoRequest();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Content-Disposition")).toBe(
      'inline; filename="attendance-photo.jpg"',
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(mocks.findFirstEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "evt-1", tenantId: "tenant-1" },
      }),
    );
    expect(mocks.findFirstDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "doc-1",
          tenantId: "tenant-1",
          archivedAt: null,
          entityType: "EMPLOYEE",
          entityId: "emp-1",
          documentType: { code: "ATTENDANCE_PHOTO" },
        }),
      }),
    );
  });

  it("requires authentication and attendance read permission", async () => {
    const unauthenticated = await getPhotoRequest();
    expect(unauthenticated.status).toBe(401);

    mocks.actor = makeActor([]);
    const forbidden = await getPhotoRequest();
    expect(forbidden.status).toBe(403);
    expect(mocks.findFirstEvent).not.toHaveBeenCalled();
  });

  it("denies employees outside the actor scope", async () => {
    mocks.actor = makeActor();
    mocks.findFirstEvent.mockResolvedValue(eventRow());
    mocks.assertEmployeeAccessible.mockRejectedValue(
      new PermissionError("FORBIDDEN_SCOPE", "Out of scope"),
    );

    const response = await getPhotoRequest();
    expect(response.status).toBe(403);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });

  it("returns 404 for missing events, missing photos and non-image documents", async () => {
    mocks.actor = makeActor();
    mocks.assertEmployeeAccessible.mockResolvedValue({ id: "emp-1" });

    mocks.findFirstEvent.mockResolvedValue(null);
    expect((await getPhotoRequest()).status).toBe(404);

    mocks.findFirstEvent.mockResolvedValue(eventRow({ photoDocumentId: null }));
    expect((await getPhotoRequest()).status).toBe(404);

    mocks.findFirstEvent.mockResolvedValue(eventRow());
    mocks.findFirstDocument.mockResolvedValue(
      documentRow({
        currentVersion: {
          storageKey: "tenants/tenant-1/documents/doc-1/v1-photo.pdf",
          mimeType: "application/pdf",
          fileName: "attendance-photo.pdf",
        },
      }),
    );
    expect((await getPhotoRequest()).status).toBe(404);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });
});

describe("own attendance history photo links", () => {
  it("picks the earliest check-in and latest check-out events", () => {
    const events = [
      {
        id: "out-early",
        eventType: "CLOCK_OUT" as const,
        occurredAt: new Date("2026-12-24T09:00:00.000Z"),
        photoDocumentId: "doc-out-early",
      },
      {
        id: "in-late",
        eventType: "CLOCK_IN" as const,
        occurredAt: new Date("2026-12-24T02:00:00.000Z"),
        photoDocumentId: "doc-in-late",
      },
      {
        id: "in-early",
        eventType: "CLOCK_IN" as const,
        occurredAt: new Date("2026-12-24T01:00:00.000Z"),
        photoDocumentId: "doc-in-early",
      },
      {
        id: "out-late",
        eventType: "CLOCK_OUT" as const,
        occurredAt: new Date("2026-12-24T10:00:00.000Z"),
        photoDocumentId: "doc-out-late",
      },
    ];
    const selected = selectPunchPhotoEvents(events);
    expect(selected.clockIn?.id).toBe("in-early");
    expect(selected.clockOut?.id).toBe("out-late");
  });

  it("returns photo URLs only for the selected events that have photos", async () => {
    mocks.actor = makeActor();
    mocks.assertEmployeeAccessible.mockResolvedValue({ id: "emp-1" });
    mocks.findScheduleForDate.mockResolvedValue(null);
    mocks.loadEventsForWorkDate.mockResolvedValue([
      {
        id: "evt-in",
        eventType: "CLOCK_IN",
        occurredAt: new Date("2026-12-24T01:00:00.000Z"),
        photoDocumentId: "doc-in",
      },
      {
        id: "evt-out",
        eventType: "CLOCK_OUT",
        occurredAt: new Date("2026-12-24T10:00:00.000Z"),
        photoDocumentId: null,
      },
    ]);

    const links = await getOwnAttendanceDayPhotoLinks(mocks.actor, {
      employeeId: "emp-1",
      timezone: "Asia/Jakarta",
      workDate: "2026-12-24",
    });
    expect(links).toEqual({
      clockIn: "/api/v1/attendance/events/evt-in/photo",
      clockOut: null,
    });
    expect(mocks.loadEventsForWorkDate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        tenantId: "tenant-1",
        employeeId: "emp-1",
        workDate: "2026-12-24",
        timezone: "Asia/Jakarta",
        shift: null,
      }),
    );
  });
});
