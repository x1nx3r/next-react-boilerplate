import type { AttendanceEventType } from "@/generated/prisma/client";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertEmployeeAccessible,
  findScheduleForDate,
  loadEventsForWorkDate,
  type AttendanceDb,
} from "./context";
import { requireActorIdentity } from "./schemas";
import { utcDateFromDateOnly } from "./time";

export type AttendancePunchPhotoLinks = {
  clockIn: string | null;
  clockOut: string | null;
};

export type PunchEventPhotoCandidate = {
  id: string;
  eventType: AttendanceEventType;
  occurredAt: Date;
  photoDocumentId: string | null;
};

export type AttendanceEventPhotoContent = {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
};

/**
 * Mirrors day computation: earliest CLOCK_IN and latest CLOCK_OUT among the
 * work date's usable events.
 */
export function selectPunchPhotoEvents<T extends PunchEventPhotoCandidate>(
  events: readonly T[],
): { clockIn: T | null; clockOut: T | null } {
  let clockIn: T | null = null;
  let clockOut: T | null = null;
  for (const event of events) {
    if (event.eventType === "CLOCK_IN") {
      if (
        !clockIn ||
        event.occurredAt.getTime() < clockIn.occurredAt.getTime()
      ) {
        clockIn = event;
      }
    } else if (event.eventType === "CLOCK_OUT") {
      if (
        !clockOut ||
        event.occurredAt.getTime() > clockOut.occurredAt.getTime()
      ) {
        clockOut = event;
      }
    }
  }
  return { clockIn, clockOut };
}

function attendanceEventPhotoUrl(eventId: string): string {
  return `/api/v1/attendance/events/${encodeURIComponent(eventId)}/photo`;
}

/** Photo links for one own work date, or null when the punch has no photo. */
export async function getOwnAttendanceDayPhotoLinks(
  actor: ActorContext,
  input: { employeeId: string; timezone: string; workDate: string },
): Promise<AttendancePunchPhotoLinks> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const db = getPlatformPrisma() as unknown as AttendanceDb;
  await assertEmployeeAccessible(db, actor, input.employeeId);
  const workDateDate = utcDateFromDateOnly(input.workDate);
  const schedule = await findScheduleForDate(
    db,
    input.employeeId,
    actor.tenantId,
    workDateDate,
  );
  const events = await loadEventsForWorkDate(db, {
    tenantId: actor.tenantId,
    employeeId: input.employeeId,
    workDate: input.workDate,
    timezone: input.timezone,
    shift: schedule?.shift ?? null,
  });
  const { clockIn, clockOut } = selectPunchPhotoEvents(events);
  const fallbackWithPhoto = (eventType: AttendanceEventType) => {
    const candidates = events
      .filter((event) => event.eventType === eventType && event.photoDocumentId)
      .sort((left, right) =>
        eventType === "CLOCK_IN"
          ? left.occurredAt.getTime() - right.occurredAt.getTime()
          : right.occurredAt.getTime() - left.occurredAt.getTime(),
      );
    return candidates[0] ?? null;
  };
  const clockInWithPhoto = clockIn?.photoDocumentId
    ? clockIn
    : fallbackWithPhoto("CLOCK_IN");
  const clockOutWithPhoto = clockOut?.photoDocumentId
    ? clockOut
    : fallbackWithPhoto("CLOCK_OUT");
  return {
    clockIn: clockInWithPhoto?.photoDocumentId
      ? attendanceEventPhotoUrl(clockInWithPhoto.id)
      : null,
    clockOut: clockOutWithPhoto?.photoDocumentId
      ? attendanceEventPhotoUrl(clockOutWithPhoto.id)
      : null,
  };
}

/** Authorized image bytes for an attendance punch photo. */
export async function getAttendanceEventPhotoContent(
  actor: ActorContext,
  eventIdInput: string,
): Promise<AttendanceEventPhotoContent> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.attendance.read", {
    tenantId: actor.tenantId,
  });
  const eventId = typeof eventIdInput === "string" ? eventIdInput.trim() : "";
  if (eventId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      eventId: "must_not_be_empty",
    });
  }
  const db = getPlatformPrisma();
  const event = await db.attendanceEvent.findFirst({
    where: { id: eventId, tenantId: actor.tenantId },
    select: { id: true, employeeId: true, photoDocumentId: true },
  });
  if (!event) throw domainError("NOT_FOUND");
  await assertEmployeeAccessible(
    db as unknown as AttendanceDb,
    actor,
    event.employeeId,
  );
  if (!event.photoDocumentId) throw domainError("NOT_FOUND");
  const document = await db.document.findFirst({
    where: {
      id: event.photoDocumentId,
      tenantId: actor.tenantId,
      archivedAt: null,
      entityType: "EMPLOYEE",
      entityId: event.employeeId,
      documentType: { code: "ATTENDANCE_PHOTO" },
    },
    select: {
      currentVersion: {
        select: { storageKey: true, mimeType: true, fileName: true },
      },
    },
  });
  const version = document?.currentVersion;
  if (!version) throw domainError("NOT_FOUND");
  const mimeType = version.mimeType.trim().toLowerCase();
  if (mimeType !== "image/jpeg" && mimeType !== "image/png") {
    throw domainError("NOT_FOUND");
  }
  const bytes = await getStorage().get(version.storageKey);
  if (!bytes || bytes.byteLength === 0) throw domainError("NOT_FOUND");
  return {
    bytes: new Uint8Array(bytes),
    mimeType,
    fileName: version.fileName,
  };
}
