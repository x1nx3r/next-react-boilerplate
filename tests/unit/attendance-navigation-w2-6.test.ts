import "dotenv/config";
import { describe, expect, it, vi } from "vitest";
import {
  APPROVAL_PERMISSIONS,
  canSeeNavItem,
  filterNavGroups,
  meNavItems,
  workNavItems,
  type NavUser,
} from "@/config/navigation";
import type { NavItem } from "@/config/navigation";
import {
  getOwnAttendanceContext,
  getOwnPunchState,
  getOwnTodayAttendanceDay,
  listOwnAttendanceDays,
  listOwnCorrections,
  listOwnLeaveBalances,
  listOwnLeaveRequests,
  listOwnLeaveTypeOptions,
} from "@/components/attendance/queries";
import { PermissionError } from "@/lib/identity/authorize";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    identityLink: { findFirst: vi.fn() },
    employee: { findFirst: vi.fn() },
    workSite: { findFirst: vi.fn() },
    organizationUnit: { findMany: vi.fn().mockResolvedValue([]) },
    workSchedule: { findMany: vi.fn().mockResolvedValue([]) },
    attendanceDay: { findMany: vi.fn(), findUnique: vi.fn() },
    attendanceEvent: { findMany: vi.fn() },
    attendanceCorrection: { findMany: vi.fn() },
    leaveBalance: { findMany: vi.fn() },
    leaveRequest: { findMany: vi.fn() },
    leaveType: { findMany: vi.fn() },
    employeeLeaveQuotaOverride: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

vi.mock("@/lib/db/prisma", () => ({ prisma: mocks.prisma }));

function hrefs(items: NavItem[]): string[] {
  return items.map((item) => item.href);
}

function makeActor(permissions: string[]) {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "OWN" as const,
        companyId: "company-1",
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_test",
  };
}

function primeOwnEmployee() {
  mocks.prisma.identityLink.findFirst.mockResolvedValue({
    employeeId: "emp-1",
  });
  mocks.prisma.user.findUnique.mockResolvedValue({
    email: "self@example.com",
    tenantId: "tenant-1",
  });
  mocks.prisma.employee.findFirst.mockImplementation(
    async (args: { select?: Record<string, unknown> }) => {
      if (args.select && "company" in args.select) {
        return {
          id: "emp-1",
          companyId: "company-1",
          company: { timezone: "Asia/Jakarta" },
          person: { legalName: "Self Employee" },
        };
      }
      return {
        id: "emp-1",
        tenantId: "tenant-1",
        companyId: "company-1",
        employment: { orgUnitId: null },
      };
    },
  );
  mocks.prisma.workSite.findFirst.mockResolvedValue({
    timezone: "Asia/Jakarta",
  });
}

describe("W2.6 navigation entries", () => {
  it("gates My attendance and My leave on their module/self tokens", () => {
    expect(hrefs(meNavItems)).toEqual([
      "/me/profile",
      "/me/attendance",
      "/me/leave",
      "/me/payslips",
    ]);
    const attendance = meNavItems.find(
      (item) => item.href === "/me/attendance",
    );
    const leave = meNavItems.find((item) => item.href === "/me/leave");
    expect(attendance?.titleKey).toBe("myAttendance");
    expect(attendance?.permissions).toEqual([
      "hris.attendance.read",
      "hris.self.read",
    ]);
    expect(leave?.titleKey).toBe("myLeave");
    expect(leave?.permissions).toEqual(["hris.leave.read"]);

    const noPermissions: NavUser = { permissions: [] };
    expect(
      filterNavGroups(noPermissions).some((group) => group.key === "me"),
    ).toBe(false);
    const financeLike: NavUser = { permissions: ["hris.payroll.run.read"] };
    expect(canSeeNavItem(attendance!, financeLike)).toBe(false);
    expect(canSeeNavItem(leave!, financeLike)).toBe(false);
    expect(
      filterNavGroups(financeLike).some((group) => group.key === "me"),
    ).toBe(false);

    const selfReader: NavUser = { permissions: ["hris.self.read"] };
    expect(canSeeNavItem(attendance!, selfReader)).toBe(true);
    expect(canSeeNavItem(leave!, selfReader)).toBe(false);
    expect(
      filterNavGroups(selfReader)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/profile", "/me/attendance"]);
    const payslipReader: NavUser = {
      permissions: ["hris.self.read", "hris.payroll.payslip.read"],
    };
    expect(
      filterNavGroups(payslipReader)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/profile", "/me/attendance", "/me/payslips"]);

    const leaveReader: NavUser = { permissions: ["hris.leave.read"] };
    expect(canSeeNavItem(leave!, leaveReader)).toBe(true);
    expect(canSeeNavItem(attendance!, leaveReader)).toBe(false);
    expect(
      filterNavGroups(leaveReader)
        .find((group) => group.key === "me")
        ?.items.map((item) => item.href),
    ).toEqual(["/me/leave"]);
  });

  it("gates the Approvals item on approve tokens and hides Notifications from the sidebar", () => {
    expect(hrefs(workNavItems)).toEqual(["/approvals"]);
    const approvals = workNavItems[0];
    expect(approvals?.titleKey).toBe("approvals");
    expect(approvals?.permissions).toEqual([...APPROVAL_PERMISSIONS]);
    const noPermissions: NavUser = { permissions: [] };
    expect(canSeeNavItem(approvals!, noPermissions)).toBe(false);
    const manager: NavUser = {
      permissions: [
        "hris.attendance.read",
        "hris.leave.read",
        "hris.leave.approve",
        "hris.attendance.correction.approve",
      ],
    };
    const work = filterNavGroups(manager).find((group) => group.key === "work");
    expect(work?.items.map((item) => item.href)).toEqual(["/approvals"]);
    const employee: NavUser = {
      permissions: [
        "hris.self.read",
        "hris.attendance.read",
        "hris.leave.read",
        "hris.leave.request",
      ],
    };
    expect(
      filterNavGroups(employee).find((group) => group.key === "work"),
    ).toBeUndefined();
  });
});

describe("W2.6 own-attendance query behavior", () => {
  it("omits own leave data without hris.leave.read and exposes it with the token", async () => {
    primeOwnEmployee();
    mocks.prisma.leaveBalance.findMany.mockResolvedValue([
      {
        id: "bal-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-1",
        periodYear: 2026,
        opening: 0,
        granted: 12,
        carriedForward: 0,
        used: 0,
        pending: 0,
        expired: 0,
        version: 0,
        leaveType: {
          id: "lt-1",
          code: "ANNUAL",
          name: "Annual Leave",
          unit: "DAY",
          annualQuota: 12,
          requiresAttachment: false,
          active: true,
        },
      },
    ]);
    mocks.prisma.leaveRequest.findMany.mockResolvedValue([
      {
        id: "lr-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-1",
        startDate: new Date("2026-12-28T00:00:00.000Z"),
        endDate: new Date("2026-12-29T00:00:00.000Z"),
        daysRequested: 2,
        reason: "Own leave",
        attachmentDocumentId: null,
        status: "SUBMITTED",
        workflowInstanceId: null,
        requestedBy: "user-1",
        decidedAt: null,
        cancelledAt: null,
        createdAt: new Date("2026-12-25T00:00:00.000Z"),
        updatedAt: new Date("2026-12-25T00:00:00.000Z"),
        leaveType: {
          id: "lt-1",
          code: "ANNUAL",
          name: "Annual Leave",
          unit: "DAY",
          paid: true,
          payrollImpact: false,
          requiresAttachment: false,
        },
      },
    ]);
    mocks.prisma.leaveType.findMany.mockResolvedValue([
      {
        id: "lt-1",
        code: "SICK",
        name: "Sick Leave",
        unit: "DAY",
        annualQuota: null,
        requiresAttachment: true,
        expiryPolicy: { attachmentRequiredOverDays: 2 },
      },
    ]);
    const withoutRead = makeActor([]);
    expect(await listOwnLeaveBalances(withoutRead)).toEqual([]);
    expect(await listOwnLeaveRequests(withoutRead)).toEqual([]);
    expect(await listOwnLeaveTypeOptions(withoutRead)).toEqual([]);

    const withRead = makeActor(["hris.leave.read"]);
    const balances = await listOwnLeaveBalances(withRead);
    expect(balances).toHaveLength(1);
    expect(balances[0]?.available).toBe(12);
    expect((await listOwnLeaveRequests(withRead))[0]?.id).toBe("lr-1");
    const types = await listOwnLeaveTypeOptions(withRead);
    expect(types[0]?.attachmentRequiredOverDays).toBe(2);
  });

  it("keeps own punch/today/corrections self-service but gates attendance history", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T05:00:00.000Z"));
    try {
      primeOwnEmployee();
      const day = {
        id: "day-1",
        employeeId: "emp-1",
        workDate: new Date("2026-12-24T00:00:00.000Z"),
        timezone: "Asia/Jakarta",
        clockInAt: new Date("2026-12-24T01:00:00.000Z"),
        clockOutAt: new Date("2026-12-24T10:00:00.000Z"),
        workedMinutes: 480,
        lateMinutes: 0,
        dayStatus: "PRESENT",
        workMode: "WFO",
        geofenceResult: "INSIDE",
        computedAt: new Date("2026-12-24T10:01:00.000Z"),
        version: 1,
      };
      mocks.prisma.attendanceDay.findMany.mockResolvedValue([day]);
      mocks.prisma.attendanceDay.findUnique.mockResolvedValue({
        ...day,
        tenantId: "tenant-1",
        workDate: new Date("2026-12-25T00:00:00.000Z"),
        dayStatus: "PENDING",
      });
      mocks.prisma.attendanceEvent.findMany.mockResolvedValue([
        {
          eventType: "CLOCK_IN",
          occurredAt: new Date("2026-12-25T07:30:00.000Z"),
        },
      ]);
      mocks.prisma.attendanceCorrection.findMany.mockResolvedValue([
        {
          id: "corr-1",
          employeeId: "emp-1",
          exceptionId: null,
          workDate: new Date("2026-12-24T00:00:00.000Z"),
          correctionType: "MISSING_IN",
          proposedTime: null,
          reason: "Own correction",
          attachmentDocumentId: null,
          status: "PENDING",
          workflowInstanceId: null,
          requestedBy: "user-1",
          decidedBy: null,
          decidedAt: null,
          batchId: null,
          createdAt: new Date("2026-12-25T00:00:00.000Z"),
          updatedAt: new Date("2026-12-25T00:00:00.000Z"),
        },
      ]);
      const actor = makeActor([]);
      const context = await getOwnAttendanceContext(actor);
      expect(context?.employeeId).toBe("emp-1");
      expect((await getOwnTodayAttendanceDay(actor, context!))?.workDate).toBe(
        "2026-12-25",
      );
      const punch = await getOwnPunchState(actor, context!);
      expect(punch.openCheckIn).toBe(true);
      expect(punch.clockInAt).toBe("2026-12-25T07:30:00.000Z");
      expect((await listOwnCorrections(actor))[0]?.id).toBe("corr-1");
      await expect(listOwnAttendanceDays(actor, 30)).rejects.toBeInstanceOf(
        PermissionError,
      );
      const withRead = makeActor(["hris.attendance.read"]);
      const history = await listOwnAttendanceDays(withRead, 30);
      expect(history[0]?.workDate).toBe("2026-12-24");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not carry yesterday's open check-in into today after the date changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T05:00:00.000Z"));
    try {
      primeOwnEmployee();
      mocks.prisma.workSchedule.findMany.mockResolvedValue([]);
      mocks.prisma.attendanceEvent.findMany.mockResolvedValue([
        {
          eventType: "CLOCK_IN",
          occurredAt: new Date("2026-12-24T01:00:00.000Z"),
        },
      ]);
      const actor = makeActor([]);
      const context = await getOwnAttendanceContext(actor);
      expect(context?.today).toBe("2026-12-25");
      const punch = await getOwnPunchState(actor, context!);
      expect(punch.workDate).toBe("2026-12-25");
      expect(punch.openCheckIn).toBe(false);
      expect(punch.clockInAt).toBeNull();
      expect(punch.clockOutAt).toBeNull();
      expect(punch.hasTodayEvents).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps an overnight shift's open check-in during the early morning", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T18:30:00.000Z"));
    try {
      primeOwnEmployee();
      mocks.prisma.workSchedule.findMany.mockResolvedValue([
        {
          id: "schedule-night",
          companyId: "company-1",
          scopeType: "COMPANY",
          employeeId: null,
          effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          targets: [],
          shift: {
            startMinute: 20 * 60,
            endMinute: 5 * 60,
            crossesMidnight: true,
            breakMinutes: 0,
            lateToleranceMinutes: 0,
          },
        },
      ]);
      mocks.prisma.attendanceEvent.findMany.mockResolvedValue([
        {
          eventType: "CLOCK_IN",
          occurredAt: new Date("2026-12-24T13:30:00.000Z"),
        },
      ]);
      const actor = makeActor([]);
      const context = await getOwnAttendanceContext(actor);
      expect(context?.today).toBe("2026-12-25");
      const punch = await getOwnPunchState(actor, context!);
      expect(punch.workDate).toBe("2026-12-24");
      expect(punch.openCheckIn).toBe(true);
      expect(punch.clockInAt).toBe("2026-12-24T13:30:00.000Z");
      expect(punch.shift).toEqual({
        startMinute: 20 * 60,
        endMinute: 5 * 60,
        crossesMidnight: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
