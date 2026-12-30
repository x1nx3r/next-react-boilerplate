import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { setEmployeeLeaveQuotaOverride } from "@/lib/attendance/employee-policies";
import { DomainError } from "@/lib/platform/errors";
import {
  cancelLeave,
  decideLeave,
  getLeaveRequest,
  listLeaveRequests,
  submitLeave,
} from "@/lib/attendance/leave-requests";
import { computeAvailable, toLeaveNumber } from "@/lib/attendance/leave-calc";
import {
  act,
  cancelWorkflow,
  resubmit,
  startWorkflow,
} from "@/lib/workflow/engine";
import { finalizeApprovedInstanceInTransaction } from "@/lib/workflow/completion";

const TEST_TIMEOUT = 30_000;
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const past = new Date("2020-01-01T00:00:00.000Z");

let groupId: string;
let tenantId: string;
let companyId: string;
let secondCompanyId: string;
let otherTenantId: string;
let otherCompanyId: string;
let otherGroupId: string;
let requesterEmployeeId: string;
let secondRequesterEmployeeId: string;
let managerEmployeeId: string;
let otherTenantEmployeeId: string;
let requesterUserId: string;
let secondRequesterUserId: string;
let managerUserId: string;
let hrdUserId: string;
let delegateUserId: string;
let outsiderUserId: string;
let auditorUserId: string;
let annualTypeId: string;
let sickTypeId: string;
let inactiveTypeId: string;
let ineligibleTypeId: string;
const createdUserIds: string[] = [];
const createdRoleIds: string[] = [];

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSignal();
    });
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}

function makeScope(
  scopeType: ScopeTypeValue,
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: past,
    effectiveTo: null,
    ...overrides,
  };
}

type ActorOptions = {
  userId: string;
  permissions: string[];
  scopeType?: ScopeTypeValue;
  tenant?: string;
  company?: string;
  impersonation?: ActorContext["impersonation"];
};

function makeActor(options: ActorOptions): ActorContext {
  const company = options.company ?? companyId;
  const scope = makeScope(options.scopeType ?? "COMPANY", {
    companyId: company,
  });
  return {
    userId: options.userId,
    tenantId: options.tenant ?? tenantId,
    companyIds: [company],
    permissions: new Set(options.permissions),
    scopes: [scope],
    impersonation: options.impersonation ?? null,
    requestId: "req_leave_requests_db_test",
  };
}

const requesterActor = () =>
  makeActor({
    userId: requesterUserId,
    permissions: ["hris.leave.read", "hris.leave.request"],
    scopeType: "OWN",
  });
const managerActor = () =>
  makeActor({
    userId: managerUserId,
    permissions: ["hris.leave.read", "hris.leave.approve"],
    scopeType: "DIRECT_REPORTS",
  });
const hrdActor = () =>
  makeActor({
    userId: hrdUserId,
    permissions: [
      "hris.leave.read",
      "hris.leave.approve",
      "hris.leave.override",
      "hris.leave.balance.adjust",
    ],
    scopeType: "COMPANY",
  });
const delegateActor = () =>
  makeActor({
    userId: delegateUserId,
    permissions: ["hris.leave.read", "hris.leave.approve"],
    scopeType: "COMPANY",
  });
const secondRequesterActor = () =>
  makeActor({
    userId: secondRequesterUserId,
    company: secondCompanyId,
    permissions: ["hris.leave.read", "hris.leave.request"],
    scopeType: "OWN",
  });
const outsiderActor = () =>
  makeActor({
    userId: outsiderUserId,
    permissions: ["hris.leave.read", "hris.leave.request"],
    scopeType: "OWN",
  });
const auditorActor = () =>
  makeActor({
    userId: auditorUserId,
    permissions: ["hris.leave.read"],
    scopeType: "TENANT",
  });

function submitInput(overrides: Record<string, unknown> = {}) {
  return {
    leaveTypeId: annualTypeId,
    startDate: "2026-02-02",
    endDate: "2026-02-06",
    reason: "Family trip",
    ...overrides,
  };
}

async function captureError(
  promise: Promise<unknown>,
): Promise<DomainError | PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError || error instanceof PermissionError) {
      return error;
    }
    throw error;
  }
  throw new Error("Expected a domain or permission error.");
}

function expectErrorCode(
  error: DomainError | PermissionError,
  code: string,
  status?: number,
): void {
  expect(error.code).toBe(code);
  if (status !== undefined && error instanceof DomainError) {
    expect(error.httpStatus).toBe(status);
  }
}

async function createEmployee(
  db: Prisma.TransactionClient | typeof prisma,
  input: {
    tenantId: string;
    companyId: string;
    code: string;
    email: string;
    employmentTypeId?: string;
  },
): Promise<string> {
  const person = await db.person.create({
    data: {
      tenantId: input.tenantId,
      legalName: `Leave Request ${input.code}`,
      personalEmail: input.email,
    },
  });
  const employee = await db.employee.create({
    data: {
      tenantId: input.tenantId,
      personId: person.id,
      employeeCode: `${input.code}-${runMarker}`,
      companyId: input.companyId,
      status: "PREBOARDING",
      statusEffectiveAt: past,
    },
  });
  if (input.employmentTypeId) {
    await db.employment.create({
      data: {
        tenantId: input.tenantId,
        employeeId: employee.id,
        companyId: input.companyId,
        employmentTypeId: input.employmentTypeId,
        startDate: past,
        status: "ACTIVE",
        statusEffectiveAt: past,
      },
    });
  }
  return employee.id;
}

async function createUser(input: {
  tenantId: string;
  email: string;
  name: string;
}): Promise<string> {
  const user = await prisma.user.create({
    data: {
      tenantId: input.tenantId,
      name: input.name,
      email: input.email,
      accountType: "EMPLOYEE",
      status: "ACTIVE",
    },
  });
  createdUserIds.push(user.id);
  await linkUserToEmployeeByEmail(prisma, {
    userId: user.id,
    tenantId: input.tenantId,
    email: input.email,
  });
  return user.id;
}

async function balanceFor(
  tx: Prisma.TransactionClient,
  employeeId: string,
  leaveTypeId: string,
  periodYear: number,
) {
  return tx.leaveBalance.findUniqueOrThrow({
    where: {
      employeeId_leaveTypeId_periodYear: {
        employeeId,
        leaveTypeId,
        periodYear,
      },
    },
  });
}

function availableOf(balance: {
  opening: unknown;
  granted: unknown;
  carriedForward: unknown;
  used: unknown;
  pending: unknown;
  expired: unknown;
}): number {
  return computeAvailable({
    opening: toLeaveNumber(balance.opening),
    granted: toLeaveNumber(balance.granted),
    carriedForward: toLeaveNumber(balance.carriedForward),
    used: toLeaveNumber(balance.used),
    pending: toLeaveNumber(balance.pending),
    expired: toLeaveNumber(balance.expired),
  });
}

async function approveThroughHrd(
  tx: Prisma.TransactionClient,
  requestId: string,
): Promise<void> {
  await decideLeave(
    managerActor(),
    requestId,
    { action: "APPROVE", comment: "manager ok" },
    { tx },
  );
  await decideLeave(
    hrdActor(),
    requestId,
    { action: "APPROVE", comment: "hrd ok" },
    { tx },
  );
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Leave Requests Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Leave Requests Tenant",
      status: "ACTIVE",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Leave Requests Company",
      status: "ACTIVE",
      timezone: "Asia/Jakarta",
    },
  });
  companyId = company.id;
  const secondCompany = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C2-${runMarker}`,
      name: "Leave Requests Company 2",
      status: "ACTIVE",
      timezone: "Asia/Jakarta",
    },
  });
  secondCompanyId = secondCompany.id;
  const otherGroup = await prisma.group.create({
    data: { code: `OG-${runMarker}`, name: "Other Leave Group" },
  });
  otherGroupId = otherGroup.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId: otherGroupId,
      code: `OT-${runMarker}`,
      name: "Other Leave Tenant",
      status: "ACTIVE",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  otherTenantId = otherTenant.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId: otherGroupId,
      code: `OC-${runMarker}`,
      name: "Other Leave Company",
      status: "ACTIVE",
      timezone: "Asia/Jakarta",
    },
  });
  otherCompanyId = otherCompany.id;
  const fullTime = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      rank: 1,
      active: true,
    },
  });
  const contract = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "CONTRACT",
      name: "Contract",
      rank: 2,
      active: true,
    },
  });
  const requesterEmail = `requester-${runMarker}@example.com`;
  const managerEmail = `manager-${runMarker}@example.com`;
  const hrdEmail = `hrd-${runMarker}@example.com`;
  const delegateEmail = `delegate-${runMarker}@example.com`;
  const outsiderEmail = `outsider-${runMarker}@example.com`;
  const auditorEmail = `auditor-${runMarker}@example.com`;
  requesterEmployeeId = await createEmployee(prisma, {
    tenantId,
    companyId,
    code: "REQ",
    email: requesterEmail,
    employmentTypeId: fullTime.id,
  });
  managerEmployeeId = await createEmployee(prisma, {
    tenantId,
    companyId,
    code: "MGR",
    email: managerEmail,
    employmentTypeId: fullTime.id,
  });
  await createEmployee(prisma, {
    tenantId,
    companyId,
    code: "HRD",
    email: hrdEmail,
    employmentTypeId: fullTime.id,
  });
  await createEmployee(prisma, {
    tenantId,
    companyId,
    code: "DEL",
    email: delegateEmail,
    employmentTypeId: fullTime.id,
  });
  await createEmployee(prisma, {
    tenantId,
    companyId,
    code: "OUT",
    email: outsiderEmail,
    employmentTypeId: fullTime.id,
  });
  otherTenantEmployeeId = await createEmployee(prisma, {
    tenantId: otherTenantId,
    companyId: otherCompanyId,
    code: "OTH",
    email: `other-${runMarker}@example.com`,
    employmentTypeId: contract.id,
  });
  const secondRequesterEmail = `requester2-${runMarker}@example.com`;
  secondRequesterEmployeeId = await createEmployee(prisma, {
    tenantId,
    companyId: secondCompanyId,
    code: "REQ2",
    email: secondRequesterEmail,
    employmentTypeId: fullTime.id,
  });
  requesterUserId = await createUser({
    tenantId,
    email: requesterEmail,
    name: "Requester User",
  });
  secondRequesterUserId = await createUser({
    tenantId,
    email: secondRequesterEmail,
    name: "Requester Two User",
  });
  managerUserId = await createUser({
    tenantId,
    email: managerEmail,
    name: "Manager User",
  });
  hrdUserId = await createUser({
    tenantId,
    email: hrdEmail,
    name: "HRD User",
  });
  delegateUserId = await createUser({
    tenantId,
    email: delegateEmail,
    name: "Delegate User",
  });
  outsiderUserId = await createUser({
    tenantId,
    email: outsiderEmail,
    name: "Outsider User",
  });
  auditorUserId = await createUser({
    tenantId,
    email: auditorEmail,
    name: "Auditor User",
  });
  await prisma.notificationTemplate.createMany({
    data: [
      {
        tenantId,
        code: "leave.submitted",
        channel: "IN_APP",
        locale: "en",
        subject: "Leave submitted",
        body: "Leave request {{leave_request_id}} submitted.",
      },
      {
        tenantId,
        code: "leave.approved",
        channel: "IN_APP",
        locale: "en",
        subject: "Leave approved",
        body: "Leave request {{leave_request_id}} approved.",
      },
      {
        tenantId,
        code: "leave.rejected",
        channel: "IN_APP",
        locale: "en",
        subject: "Leave rejected",
        body: "Leave request {{leave_request_id}} rejected.",
      },
    ],
  });
  const hrdRole = await prisma.role.create({
    data: {
      tenantId,
      code: "HRIS-ROLE-003",
      name: "HRD Test Role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  createdRoleIds.push(hrdRole.id);
  await prisma.userRole.create({
    data: {
      userId: hrdUserId,
      roleId: hrdRole.id,
      companyId,
      effectiveFrom: past,
    },
  });
  await prisma.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: requesterEmployeeId,
      managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: past,
    },
  });
  const annual = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `ANNUAL-${runMarker}`,
      name: "Annual Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "MONTHLY",
      annualQuota: "12",
      carryForwardCap: "6",
      expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
      requiresAttachment: false,
      payrollImpact: false,
      eligibleEmploymentTypes: ["FULL_TIME"],
      active: true,
    },
  });
  annualTypeId = annual.id;
  const sick = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `SICK-${runMarker}`,
      name: "Sick Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "NONE",
      annualQuota: null,
      carryForwardCap: null,
      expiryPolicy: { attachmentRequiredOverDays: 2 },
      requiresAttachment: true,
      payrollImpact: false,
      eligibleEmploymentTypes: ["FULL_TIME"],
      active: true,
    },
  });
  sickTypeId = sick.id;
  const inactive = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `OFF-${runMarker}`,
      name: "Inactive Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "NONE",
      annualQuota: null,
      requiresAttachment: false,
      payrollImpact: false,
      eligibleEmploymentTypes: [],
      active: false,
    },
  });
  inactiveTypeId = inactive.id;
  const ineligible = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `CONTRACT-${runMarker}`,
      name: "Contract Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "NONE",
      annualQuota: null,
      requiresAttachment: false,
      payrollImpact: false,
      eligibleEmploymentTypes: ["CONTRACT"],
      active: true,
    },
  });
  ineligibleTypeId = ineligible.id;
  await prisma.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: secondRequesterEmployeeId,
      managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: past,
    },
  });
  for (const periodYear of [2025, 2026]) {
    await prisma.leaveBalance.create({
      data: {
        tenantId,
        employeeId: requesterEmployeeId,
        leaveTypeId: annualTypeId,
        periodYear,
        granted: "12",
      },
    });
    await prisma.leaveBalance.create({
      data: {
        tenantId,
        employeeId: secondRequesterEmployeeId,
        leaveTypeId: annualTypeId,
        periodYear,
        granted: "12",
      },
    });
  }
  await prisma.workflowDefinition.create({
    data: {
      tenantId,
      type: "LEAVE_REQUEST",
      version: 1,
      active: true,
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 48,
          },
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: "HRIS-ROLE-003",
            slaHours: 72,
            escalateAfterHours: 96,
          },
        ],
        allowSelfApproval: false,
      },
    },
  });
}, 60_000);
afterAll(async () => {
  const auditCount = await prisma.auditEvent.count({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  if (auditCount !== 0) {
    throw new Error(`Expected rollback-only audit rows, found ${auditCount}.`);
  }
  await prisma.notificationMessage.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.notificationTemplate.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.workflowDelegation.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.workflowTask.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.approvalAction.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.workflowInstance.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.workflowDefinition.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.attendanceDay.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveRequest.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveBalanceLedger.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveBalance.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveType.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.reportingAssignment.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.employment.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.employee.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.person.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  if (createdUserIds.length > 0) {
    await prisma.userRole.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
  }
  if (createdRoleIds.length > 0) {
    await prisma.role.deleteMany({ where: { id: { in: createdRoleIds } } });
  }
  await prisma.masterValue.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.identityLink.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.user.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.company.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, otherTenantId] } },
  });
  await prisma.group.deleteMany({
    where: { id: { in: [groupId, otherGroupId] } },
  });
}, 60_000);
describe("leave request submission and validation", () => {
  it(
    "submits a request, reserves balance, starts manager workflow and audits",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        expect(created.status).toBe("SUBMITTED");
        expect(created.daysRequested).toBe(5);
        expect(created.startDate).toBe("2026-02-02");
        expect(created.endDate).toBe("2026-02-06");
        expect(created.requestedBy).toBe(requesterUserId);
        expect(created.workflow?.status).toBe("IN_REVIEW");
        expect(created.workflow?.actions[0]?.action).toBe("SUBMIT");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(5);
        expect(toLeaveNumber(balance.used)).toBe(0);
        expect(availableOf(balance)).toBe(7);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { referenceId: created.id },
          orderBy: { createdAt: "asc" },
        });
        expect(ledger).toHaveLength(1);
        expect(ledger[0]?.bucket).toBe("PENDING");
        expect(toLeaveNumber(ledger[0]?.delta)).toBe(5);
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: created.workflowInstanceId! },
        });
        expect(instance.status).toBe("IN_REVIEW");
        expect(instance.currentStep).toBe("manager");
        const tasks = await tx.workflowTask.findMany({
          where: { instanceId: instance.id, status: "PENDING" },
        });
        expect(tasks).toHaveLength(1);
        expect(tasks[0]?.assigneeUserId).toBe(managerUserId);
        const audits = await tx.auditEvent.findMany({
          where: { entityId: created.id, action: "LEAVE_REQUESTED" },
        });
        expect(audits).toHaveLength(1);
        expect(JSON.stringify(audits[0]?.after ?? {})).not.toContain(
          "Family trip",
        );
        const notifications = await tx.notificationMessage.findMany({
          where: { tenantId, templateCode: "leave.submitted" },
        });
        expect(notifications.length).toBeGreaterThanOrEqual(1);
        expect(
          notifications.some((row) => row.userId === requesterUserId),
        ).toBe(true);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "enforces an employee leave quota override on a non-quota leave type",
    async () => {
      await withRollback(async (tx) => {
        await setEmployeeLeaveQuotaOverride(
          hrdActor(),
          {
            employeeId: requesterEmployeeId,
            leaveTypeId: sickTypeId,
            periodYear: 2026,
            annualQuota: 1,
            reason: "Test sick quota override",
          },
          { tx },
        );
        const result = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({
              leaveTypeId: sickTypeId,
              startDate: "2026-02-02",
              endDate: "2026-02-02",
              reason: "Sick day",
            }),
            { tx },
          ),
        );
        expect(result.code).toBe("INSUFFICIENT_LEAVE_BALANCE");
      });
    },
    TEST_TIMEOUT,
  );
  it(
    "rejects invalid inputs, inactive/ineligible types, half-day misuse and missing attachments",
    async () => {
      await withRollback(async (tx) => {
        const badDate = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ startDate: "2026-02-30" }),
            { tx },
          ),
        );
        expectErrorCode(badDate, "VALIDATION_FAILED", 422);
        const reversed = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ startDate: "2026-02-06", endDate: "2026-02-02" }),
            { tx },
          ),
        );
        expectErrorCode(reversed, "VALIDATION_FAILED", 422);
        const proto = await captureError(
          submitLeave(
            requesterActor(),
            JSON.parse(
              '{"__proto__":{"polluted":true},"leaveTypeId":"x","startDate":"2026-02-02","endDate":"2026-02-02","reason":"x"}',
            ),
            { tx },
          ),
        );
        expectErrorCode(proto, "VALIDATION_FAILED", 422);
        const inactive = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ leaveTypeId: inactiveTypeId }),
            { tx },
          ),
        );
        expectErrorCode(inactive, "LEAVE_TYPE_INACTIVE", 422);
        const ineligible = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ leaveTypeId: ineligibleTypeId }),
            { tx },
          ),
        );
        expectErrorCode(ineligible, "LEAVE_TYPE_NOT_ELIGIBLE", 422);
        const multiHalf = await captureError(
          submitLeave(requesterActor(), submitInput({ halfDay: true }), { tx }),
        );
        expectErrorCode(multiHalf, "VALIDATION_FAILED", 422);
        const weekend = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({
              startDate: "2026-02-07",
              endDate: "2026-02-08",
            }),
            { tx },
          ),
        );
        expectErrorCode(weekend, "NO_WORKING_DAYS", 422);
        const longSick = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({
              leaveTypeId: sickTypeId,
              startDate: "2026-02-02",
              endDate: "2026-02-04",
            }),
            { tx },
          ),
        );
        expectErrorCode(longSick, "ATTACHMENT_REQUIRED", 422);
        const shortSick = await submitLeave(
          requesterActor(),
          submitInput({
            leaveTypeId: sickTypeId,
            startDate: "2026-02-02",
            endDate: "2026-02-03",
          }),
          { tx },
        );
        expect(shortSick.daysRequested).toBe(2);
        const sickBalance = await balanceFor(
          tx,
          requesterEmployeeId,
          sickTypeId,
          2026,
        );
        expect(toLeaveNumber(sickBalance.pending)).toBe(2);
        expect(availableOf(sickBalance)).toBe(-2);
        const documentType = await tx.documentType.create({
          data: {
            tenantId,
            code: `MED-${runMarker}`,
            name: "Medical",
          },
        });
        const document = await tx.document.create({
          data: {
            tenantId,
            companyId,
            documentTypeId: documentType.id,
            entityType: "Employee",
            entityId: requesterEmployeeId,
            title: "Medical certificate",
            createdBy: requesterUserId,
          },
        });
        const withAttachment = await submitLeave(
          requesterActor(),
          submitInput({
            leaveTypeId: sickTypeId,
            startDate: "2026-03-02",
            endDate: "2026-03-04",
            attachmentDocumentId: document.id,
          }),
          { tx },
        );
        expect(withAttachment.daysRequested).toBe(3);
        const halfDay = await submitLeave(
          requesterActor(),
          submitInput({
            startDate: "2026-02-06",
            endDate: "2026-02-06",
            halfDay: true,
          }),
          { tx },
        );
        expect(halfDay.daysRequested).toBe(0.5);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "enforces overlap, insufficient balance, backdating config and override rules",
    async () => {
      await withRollback(async (tx) => {
        await submitLeave(requesterActor(), submitInput(), { tx });
        const overlap = await captureError(
          submitLeave(requesterActor(), submitInput(), { tx }),
        );
        expectErrorCode(overlap, "LEAVE_OVERLAP", 409);
        const noToken = await captureError(
          submitLeave(
            managerActor(),
            submitInput({
              employeeId: requesterEmployeeId,
              overrideReason: "covering",
              startDate: "2026-02-09",
              endDate: "2026-02-09",
            }),
            { tx },
          ),
        );
        expectErrorCode(noToken, "OVERRIDE_FORBIDDEN", 403);
        const noReason = await captureError(
          submitLeave(
            hrdActor(),
            submitInput({
              employeeId: requesterEmployeeId,
              startDate: "2026-02-09",
              endDate: "2026-02-09",
            }),
            { tx },
          ),
        );
        expectErrorCode(noReason, "OVERRIDE_FORBIDDEN", 403);
        const crossTenant = await captureError(
          submitLeave(
            hrdActor(),
            submitInput({
              employeeId: otherTenantEmployeeId,
              overrideReason: "covering",
              startDate: "2026-02-09",
              endDate: "2026-02-09",
            }),
            { tx },
          ),
        );
        expectErrorCode(crossTenant, "TENANT_SCOPE_VIOLATION", 403);
        const overrideOverlap = await captureError(
          submitLeave(
            hrdActor(),
            submitInput({
              employeeId: requesterEmployeeId,
              overrideReason: "HRD entry",
              startDate: "2026-02-03",
              endDate: "2026-02-03",
            }),
            { tx },
          ),
        );
        expectErrorCode(overrideOverlap, "LEAVE_OVERLAP", 409);
        const overridden = await submitLeave(
          hrdActor(),
          submitInput({
            employeeId: requesterEmployeeId,
            overrideReason: "HRD entry",
            startDate: "2026-02-10",
            endDate: "2026-02-10",
          }),
          { tx },
        );
        expect(overridden.requestedBy).toBe(hrdUserId);
        expect(overridden.daysRequested).toBe(1);
        const audit = await tx.auditEvent.findFirstOrThrow({
          where: { entityId: overridden.id, action: "LEAVE_REQUESTED" },
        });
        expect(audit.reason).toBe("HRD entry");
        expect(JSON.stringify(audit.after ?? {})).toContain('"override":true');
        await tx.leaveBalance.update({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: requesterEmployeeId,
              leaveTypeId: annualTypeId,
              periodYear: 2026,
            },
          },
          data: { granted: "5" },
        });
        const insufficient = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ startDate: "2026-02-16", endDate: "2026-02-20" }),
            { tx },
          ),
        );
        expectErrorCode(insufficient, "INSUFFICIENT_LEAVE_BALANCE", 422);
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "LEAVE",
            key: "allow_backdated",
            value: false,
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const backdated = await captureError(
          submitLeave(
            requesterActor(),
            submitInput({ startDate: "2020-01-06", endDate: "2020-01-06" }),
            { tx },
          ),
        );
        expectErrorCode(backdated, "BACKDATING_NOT_ALLOWED", 422);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "splits year-crossing requests across period balances and consumes both on approval",
    async () => {
      await withRollback(async (tx) => {
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "ATTENDANCE",
            key: "holidays",
            value: ["2026-01-01"],
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const created = await submitLeave(
          requesterActor(),
          submitInput({
            startDate: "2025-12-30",
            endDate: "2026-01-02",
          }),
          { tx },
        );
        expect(created.daysRequested).toBe(3);
        const bal2025 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2025,
        );
        const bal2026 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(bal2025.pending)).toBe(2);
        expect(toLeaveNumber(bal2026.pending)).toBe(1);
        await approveThroughHrd(tx, created.id);
        const used2025 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2025,
        );
        const used2026 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(used2025.used)).toBe(2);
        expect(toLeaveNumber(used2025.pending)).toBe(0);
        expect(toLeaveNumber(used2026.used)).toBe(1);
        expect(toLeaveNumber(used2026.pending)).toBe(0);
        const days = await tx.attendanceDay.findMany({
          where: {
            employeeId: requesterEmployeeId,
            workDate: {
              gte: new Date("2025-12-30T00:00:00.000Z"),
              lte: new Date("2026-01-02T00:00:00.000Z"),
            },
          },
          orderBy: { workDate: "asc" },
        });
        expect(
          days.map((day) => day.workDate.toISOString().slice(0, 10)),
        ).toEqual(["2025-12-30", "2025-12-31", "2026-01-02"]);
        expect(days.every((day) => day.dayStatus === "LEAVE")).toBe(true);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "provisions a projected next-year quota for cross-year requests without a balance row",
    async () => {
      await withRollback(async (tx) => {
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "ATTENDANCE",
            key: "holidays",
            value: ["2027-01-01"],
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const existingNextYear = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: requesterEmployeeId,
              leaveTypeId: annualTypeId,
              periodYear: 2027,
            },
          },
        });
        expect(existingNextYear).toBeNull();
        const created = await submitLeave(
          requesterActor(),
          submitInput({
            startDate: "2026-12-30",
            endDate: "2027-01-04",
          }),
          { tx },
        );
        expect(created.daysRequested).toBe(3);
        const bal2026 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        const bal2027 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2027,
        );
        expect(toLeaveNumber(bal2026.pending)).toBe(2);
        expect(toLeaveNumber(bal2027.granted)).toBe(1);
        expect(toLeaveNumber(bal2027.pending)).toBe(1);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: {
            employeeId: requesterEmployeeId,
            leaveTypeId: annualTypeId,
            referenceType: "LEAVE_ACCRUAL",
          },
        });
        expect(ledger.length).toBeGreaterThanOrEqual(1);
      });
    },
    TEST_TIMEOUT,
  );
});

describe("leave request workflow, decisions and cancellation", () => {
  it(
    "runs manager then HRD tiers, enforces distinct actors and applies final side effects",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const first = await decideLeave(
          managerActor(),
          created.id,
          { action: "APPROVE", comment: "manager ok" },
          { tx },
        );
        expect(first.status).toBe("IN_REVIEW");
        expect(first.workflow?.status).toBe("IN_REVIEW");
        expect(first.workflow?.currentStep).toBe("hrd");
        const hrdTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: created.workflowInstanceId!, status: "PENDING" },
        });
        expect(hrdTask.assigneeUserId).toBe(hrdUserId);
        await tx.workflowTask.update({
          where: { id: hrdTask.id },
          data: { assigneeUserId: managerUserId },
        });
        const sameActor = await captureError(
          decideLeave(
            managerActor(),
            created.id,
            { action: "APPROVE", comment: "again" },
            { tx },
          ),
        );
        expectErrorCode(sameActor, "CONFLICT_STATE", 409);
        await tx.workflowTask.update({
          where: { id: hrdTask.id },
          data: { assigneeUserId: hrdUserId },
        });
        const second = await decideLeave(
          hrdActor(),
          created.id,
          { action: "APPROVE", comment: "hrd ok" },
          { tx },
        );
        expect(second.status).toBe("APPROVED");
        expect(second.workflow?.status).toBe("COMPLETED");
        expect(second.decidedAt).not.toBeNull();
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        expect(toLeaveNumber(balance.used)).toBe(5);
        expect(availableOf(balance)).toBe(7);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { referenceId: created.id },
          orderBy: { createdAt: "asc" },
        });
        expect(ledger.map((row) => row.bucket)).toEqual(["PENDING", "USE"]);
        expect(toLeaveNumber(ledger[1]?.delta)).toBe(5);
        const days = await tx.attendanceDay.findMany({
          where: { employeeId: requesterEmployeeId },
          orderBy: { workDate: "asc" },
        });
        expect(days).toHaveLength(5);
        expect(days.every((day) => day.dayStatus === "LEAVE")).toBe(true);
        expect(days.every((day) => day.timezone === "Asia/Jakarta")).toBe(true);
        const events = await tx.domainEvent.findMany({
          where: {
            aggregateId: created.id,
            eventType: "leave.approved",
          },
        });
        expect(events).toHaveLength(1);
        expect(events[0]?.status).toBe("PENDING");
        const audits = await tx.auditEvent.findMany({
          where: { entityId: created.id },
        });
        expect(audits.some((row) => row.action === "LEAVE_APPROVED")).toBe(
          true,
        );
        expect(
          audits.some((row) => row.action === "LEAVE_REQUEST_IN_REVIEW"),
        ).toBe(true);
        const approvedNotification = await tx.notificationMessage.findFirst({
          where: {
            tenantId,
            userId: requesterUserId,
            templateCode: "leave.approved",
          },
        });
        expect(approvedNotification).not.toBeNull();
        const actions = await tx.approvalAction.findMany({
          where: { instanceId: created.workflowInstanceId! },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        expect(actions.map((row) => row.action)).toEqual([
          "SUBMIT",
          "APPROVE",
          "APPROVE",
          "COMPLETE",
          "COMPLETE",
        ]);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "projects REJECT onto the request, releases pending balance and audits",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const missingComment = await captureError(
          decideLeave(managerActor(), created.id, { action: "REJECT" }, { tx }),
        );
        expectErrorCode(missingComment, "COMMENT_REQUIRED", 422);
        const rejected = await decideLeave(
          managerActor(),
          created.id,
          { action: "REJECT", comment: "not approved" },
          { tx },
        );
        expect(rejected.status).toBe("REJECTED");
        expect(rejected.workflow?.status).toBe("REJECTED");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        expect(toLeaveNumber(balance.used)).toBe(0);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { referenceId: created.id },
          orderBy: { createdAt: "asc" },
        });
        expect(ledger.map((row) => row.bucket)).toEqual(["PENDING", "RELEASE"]);
        expect(toLeaveNumber(ledger[1]?.delta)).toBe(-5);
        const pendingTasks = await tx.workflowTask.count({
          where: { instanceId: created.workflowInstanceId!, status: "PENDING" },
        });
        expect(pendingTasks).toBe(0);
        const audit = await tx.auditEvent.findFirst({
          where: { entityId: created.id, action: "LEAVE_REJECTED" },
        });
        expect(audit).not.toBeNull();
        const notification = await tx.notificationMessage.findFirst({
          where: {
            tenantId,
            userId: requesterUserId,
            templateCode: "leave.rejected",
          },
        });
        expect(notification).not.toBeNull();
        const retry = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        expect(retry.status).toBe("SUBMITTED");
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "projects RETURN, keeps pending, then pre-approval cancel releases it and is idempotent",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const returned = await decideLeave(
          managerActor(),
          created.id,
          { action: "RETURN", comment: "fix dates" },
          { tx },
        );
        expect(returned.status).toBe("RETURNED");
        expect(returned.workflow?.status).toBe("RETURNED");
        const balanceAfterReturn = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balanceAfterReturn.pending)).toBe(5);
        const cancelled = await cancelLeave(
          requesterActor(),
          created.id,
          {},
          { tx },
        );
        expect(cancelled.status).toBe("CANCELLED");
        expect(cancelled.workflow?.status).toBe("CANCELLED");
        expect(cancelled.cancelledAt).not.toBeNull();
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        const ledgerBefore = await tx.leaveBalanceLedger.count({
          where: { referenceId: created.id },
        });
        const again = await cancelLeave(
          requesterActor(),
          created.id,
          {},
          { tx },
        );
        expect(again.status).toBe("CANCELLED");
        const ledgerAfter = await tx.leaveBalanceLedger.count({
          where: { referenceId: created.id },
        });
        expect(ledgerAfter).toBe(ledgerBefore);
        const audit = await tx.auditEvent.findFirst({
          where: { entityId: created.id, action: "LEAVE_CANCELLED" },
        });
        expect(audit).not.toBeNull();
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "cancel after approval requires a reason, restores used balance, reverses days and emits event",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        await approveThroughHrd(tx, created.id);
        const noReason = await captureError(
          cancelLeave(requesterActor(), created.id, {}, { tx }),
        );
        expectErrorCode(noReason, "REASON_REQUIRED", 422);
        const cancelled = await cancelLeave(
          requesterActor(),
          created.id,
          { reason: "Plans changed" },
          { tx },
        );
        expect(cancelled.status).toBe("CANCELLED");
        expect(cancelled.workflow?.status).toBe("CANCELLED");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.used)).toBe(0);
        expect(toLeaveNumber(balance.pending)).toBe(0);
        expect(availableOf(balance)).toBe(12);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { referenceId: created.id },
          orderBy: { createdAt: "asc" },
        });
        expect(ledger.map((row) => row.bucket)).toEqual([
          "PENDING",
          "USE",
          "RELEASE",
        ]);
        expect(toLeaveNumber(ledger[2]?.delta)).toBe(-5);
        const days = await tx.attendanceDay.count({
          where: { employeeId: requesterEmployeeId },
        });
        expect(days).toBe(0);
        const events = await tx.domainEvent.findMany({
          where: { aggregateId: created.id, eventType: "leave.cancelled" },
        });
        expect(events).toHaveLength(1);
        const actions = await tx.approvalAction.findMany({
          where: { instanceId: created.workflowInstanceId! },
        });
        expect(actions.some((row) => row.action === "CANCEL")).toBe(true);
        expect(actions.filter((row) => row.action === "APPROVE")).toHaveLength(
          2,
        );
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "uses recorded allocations and dates when cancelling after holiday config changes",
    async () => {
      await withRollback(async (tx) => {
        const holidayRow = await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "ATTENDANCE",
            key: "holidays",
            value: ["2026-01-01"],
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const created = await submitLeave(
          requesterActor(),
          submitInput({
            startDate: "2025-12-30",
            endDate: "2026-01-02",
          }),
          { tx },
        );
        expect(created.daysRequested).toBe(3);
        await approveThroughHrd(tx, created.id);
        const projected = await tx.attendanceDay.findMany({
          where: { employeeId: requesterEmployeeId },
          orderBy: { workDate: "asc" },
        });
        expect(
          projected.map((day) => day.workDate.toISOString().slice(0, 10)),
        ).toEqual(["2025-12-30", "2025-12-31", "2026-01-02"]);
        const used2025 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2025,
        );
        const used2026 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(used2025.used)).toBe(2);
        expect(toLeaveNumber(used2026.used)).toBe(1);
        await tx.configEntry.update({
          where: { id: holidayRow.id },
          data: { value: ["2025-12-31"] },
        });
        const cancelled = await cancelLeave(
          requesterActor(),
          created.id,
          { reason: "Plans changed" },
          { tx },
        );
        expect(cancelled.status).toBe("CANCELLED");
        const after2025 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2025,
        );
        const after2026 = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(after2025.used)).toBe(0);
        expect(toLeaveNumber(after2025.pending)).toBe(0);
        expect(availableOf(after2025)).toBe(12);
        expect(toLeaveNumber(after2026.used)).toBe(0);
        expect(toLeaveNumber(after2026.pending)).toBe(0);
        expect(availableOf(after2026)).toBe(12);
        const releases = await tx.leaveBalanceLedger.findMany({
          where: { referenceId: created.id, bucket: "RELEASE" },
          include: { balance: { select: { periodYear: true } } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        expect(
          releases.map((row) => [
            row.balance.periodYear,
            toLeaveNumber(row.delta),
          ]),
        ).toEqual([
          [2025, -2],
          [2026, -1],
        ]);
        const remainingDays = await tx.attendanceDay.findMany({
          where: { employeeId: requesterEmployeeId },
          orderBy: { workDate: "asc" },
        });
        expect(remainingDays.some((day) => day.dayStatus === "LEAVE")).toBe(
          false,
        );
        expect(
          remainingDays.some(
            (day) => day.workDate.toISOString().slice(0, 10) === "2026-01-01",
          ),
        ).toBe(false);
        const dec31 = remainingDays.find(
          (day) => day.workDate.toISOString().slice(0, 10) === "2025-12-31",
        );
        if (dec31) expect(dec31.dayStatus).toBe("HOLIDAY");
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "projects a direct workflow cancel onto the leave request without getting stuck",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        await cancelWorkflow(
          requesterActor(),
          created.workflowInstanceId!,
          "changed mind",
          { tx },
        );
        const row = await tx.leaveRequest.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(row.status).toBe("CANCELLED");
        expect(row.cancelledAt).not.toBeNull();
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        const tasksPending = await tx.workflowTask.count({
          where: { instanceId: created.workflowInstanceId!, status: "PENDING" },
        });
        expect(tasksPending).toBe(0);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "derives zero-step auto-approval from LEAVE.approval_tiers over an active definition",
    async () => {
      await withRollback(async (tx) => {
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "LEAVE",
            key: "approval_tiers",
            value: [],
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        expect(created.status).toBe("APPROVED");
        expect(created.workflow?.status).toBe("COMPLETED");
        const activeDefinitions = await tx.workflowDefinition.findMany({
          where: { tenantId, type: "LEAVE_REQUEST", active: true },
        });
        const scopedDefinition = activeDefinitions.find(
          (row) =>
            (row.config as { scopeCompanyId?: string }).scopeCompanyId ===
            companyId,
        );
        expect(scopedDefinition).toBeDefined();
        expect(
          (scopedDefinition?.config as { steps?: unknown[] }).steps,
        ).toEqual([]);
        const genericDefinition = activeDefinitions.find(
          (row) =>
            (row.config as { scopeCompanyId?: string }).scopeCompanyId ===
            undefined,
        );
        expect(genericDefinition).toBeDefined();
        expect(
          (genericDefinition?.config as { steps?: unknown[] }).steps,
        ).toHaveLength(2);
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        expect(toLeaveNumber(balance.used)).toBe(5);
        const definitionAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "WORKFLOW_DEFINITION_UPDATED",
            entityType: "WorkflowDefinition",
          },
        });
        expect(definitionAudit).not.toBeNull();
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "keeps company-scoped approval_tiers from leaking to another company",
    async () => {
      await withRollback(async (tx) => {
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId,
            area: "LEAVE",
            key: "approval_tiers",
            value: [],
            effectiveFrom: past,
            createdBy: requesterUserId,
          },
        });
        const createdA = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        expect(createdA.status).toBe("APPROVED");
        expect(createdA.workflow?.status).toBe("COMPLETED");
        const createdB = await submitLeave(
          secondRequesterActor(),
          submitInput(),
          { tx },
        );
        expect(createdB.status).toBe("SUBMITTED");
        expect(createdB.workflow?.status).toBe("IN_REVIEW");
        expect(createdB.workflow?.currentStep).toBe("manager");
        const tasksB = await tx.workflowTask.findMany({
          where: {
            instanceId: createdB.workflowInstanceId!,
            status: "PENDING",
          },
        });
        expect(tasksB).toHaveLength(1);
        expect(tasksB[0]?.stepKey).toBe("manager");
        expect(tasksB[0]?.assigneeUserId).toBe(managerUserId);
        const balanceB = await balanceFor(
          tx,
          secondRequesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balanceB.pending)).toBe(5);
        expect(toLeaveNumber(balanceB.used)).toBe(0);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "ignores forged resubmit payloadRevision dates and allocations for leave workflows",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        await decideLeave(
          managerActor(),
          created.id,
          { action: "RETURN", comment: "fix dates" },
          { tx },
        );
        await resubmit(
          requesterActor(),
          created.workflowInstanceId!,
          {
            employeeId: otherTenantEmployeeId,
            leaveTypeId: sickTypeId,
            allocations: [{ periodYear: 2030, days: 5 }],
            leaveDates: ["2026-04-01"],
          },
          { tx },
        );
        const row = await tx.leaveRequest.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(row.status).toBe("SUBMITTED");
        await approveThroughHrd(tx, created.id);
        const days = await tx.attendanceDay.findMany({
          where: { employeeId: requesterEmployeeId },
          orderBy: { workDate: "asc" },
        });
        expect(
          days.map((day) => day.workDate.toISOString().slice(0, 10)),
        ).toEqual([
          "2026-02-02",
          "2026-02-03",
          "2026-02-04",
          "2026-02-05",
          "2026-02-06",
        ]);
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.used)).toBe(5);
        expect(toLeaveNumber(balance.pending)).toBe(0);
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: created.workflowInstanceId! },
        });
        expect(JSON.stringify(instance.payload ?? {})).not.toContain(
          "2026-04-01",
        );
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "auto-approves when the active LEAVE_REQUEST definition has zero steps",
    async () => {
      await withRollback(async (tx) => {
        await tx.workflowDefinition.updateMany({
          where: { tenantId, type: "LEAVE_REQUEST", active: true },
          data: { active: false },
        });
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "LEAVE_REQUEST",
            version: 2,
            active: true,
            config: { steps: [], allowSelfApproval: false },
          },
        });
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        expect(created.status).toBe("APPROVED");
        expect(created.workflow?.status).toBe("COMPLETED");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(0);
        expect(toLeaveNumber(balance.used)).toBe(5);
        const days = await tx.attendanceDay.count({
          where: { employeeId: requesterEmployeeId, dayStatus: "LEAVE" },
        });
        expect(days).toBe(5);
        const event = await tx.domainEvent.findFirst({
          where: { aggregateId: created.id, eventType: "leave.approved" },
        });
        expect(event).not.toBeNull();
        const audit = await tx.auditEvent.findFirst({
          where: { entityId: created.id, action: "LEAVE_APPROVED" },
        });
        expect(audit).not.toBeNull();
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "allows an active delegate to decide and records delegatedFromUserId",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        await tx.workflowDelegation.create({
          data: {
            tenantId,
            delegatorUserId: managerUserId,
            delegateUserId,
            startsAt: new Date(Date.now() - 60_000),
            endsAt: new Date(Date.now() + 86_400_000),
            reason: "On leave",
            active: true,
          },
        });
        const decided = await decideLeave(
          delegateActor(),
          created.id,
          { action: "APPROVE", comment: "delegated approval" },
          { tx },
        );
        expect(decided.status).toBe("IN_REVIEW");
        expect(decided.workflow?.currentStep).toBe("hrd");
        const action = await tx.approvalAction.findFirstOrThrow({
          where: {
            instanceId: created.workflowInstanceId!,
            action: "APPROVE",
          },
        });
        expect(action.actorUserId).toBe(delegateUserId);
        expect(action.delegatedFromUserId).toBe(managerUserId);
        const task = await tx.workflowTask.findFirstOrThrow({
          where: {
            instanceId: created.workflowInstanceId!,
            stepKey: "manager",
          },
        });
        expect(task.delegatedFromUserId).toBe(managerUserId);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "enforces self-approval guard, actor matrix scope and cross-tenant isolation",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const selfActor = makeActor({
          userId: requesterUserId,
          permissions: [
            "hris.leave.read",
            "hris.leave.request",
            "hris.leave.approve",
          ],
          scopeType: "COMPANY",
        });
        const selfApproval = await captureError(
          decideLeave(selfActor, created.id, { action: "APPROVE" }, { tx }),
        );
        expectErrorCode(selfApproval, "SELF_APPROVAL_FORBIDDEN", 403);
        const auditorSubmit = await captureError(
          submitLeave(
            auditorActor(),
            submitInput({ startDate: "2026-03-02", endDate: "2026-03-02" }),
            { tx },
          ),
        );
        expectErrorCode(auditorSubmit, "FORBIDDEN_SCOPE", 403);
        const auditorCancel = await captureError(
          cancelLeave(auditorActor(), created.id, { reason: "audit" }, { tx }),
        );
        expectErrorCode(auditorCancel, "FORBIDDEN_SCOPE", 403);
        const outsiderList = await listLeaveRequests(outsiderActor(), {}, tx);
        expect(outsiderList.data).toHaveLength(0);
        const outsiderDetail = await captureError(
          getLeaveRequest(outsiderActor(), created.id, tx),
        );
        expectErrorCode(outsiderDetail, "FORBIDDEN_SCOPE", 403);
        const ownList = await listLeaveRequests(requesterActor(), {}, tx);
        expect(ownList.data.map((row) => row.id)).toEqual([created.id]);
        const auditorList = await listLeaveRequests(auditorActor(), {}, tx);
        expect(auditorList.data.map((row) => row.id)).toContain(created.id);
        const auditorDetail = await getLeaveRequest(
          auditorActor(),
          created.id,
          tx,
        );
        expect(auditorDetail.id).toBe(created.id);
        const foreignCompanyActor = makeActor({
          userId: auditorUserId,
          permissions: [
            "hris.leave.read",
            "hris.leave.approve",
            "hris.leave.override",
          ],
          company: ulid(),
          scopeType: "COMPANY",
        });
        const crossCompanyDetail = await captureError(
          getLeaveRequest(foreignCompanyActor, created.id, tx),
        );
        expectErrorCode(crossCompanyDetail, "FORBIDDEN_SCOPE", 403);
        const crossCompanyList = await captureError(
          listLeaveRequests(
            foreignCompanyActor,
            { employeeId: requesterEmployeeId },
            tx,
          ),
        );
        expectErrorCode(crossCompanyList, "FORBIDDEN_SCOPE", 403);
        const crossCompanyCancel = await captureError(
          cancelLeave(
            foreignCompanyActor,
            created.id,
            { reason: "no" },
            { tx },
          ),
        );
        expectErrorCode(crossCompanyCancel, "FORBIDDEN_SCOPE", 403);
        const crossTenantActor = makeActor({
          userId: ulid(),
          tenant: otherTenantId,
          company: otherCompanyId,
          permissions: [
            "hris.leave.read",
            "hris.leave.request",
            "hris.leave.approve",
            "hris.leave.override",
          ],
          scopeType: "COMPANY",
        });
        const crossTenantDetail = await captureError(
          getLeaveRequest(crossTenantActor, created.id, tx),
        );
        expectErrorCode(crossTenantDetail, "TENANT_SCOPE_VIOLATION", 403);
        const crossTenantDecide = await captureError(
          decideLeave(
            crossTenantActor,
            created.id,
            { action: "APPROVE" },
            { tx },
          ),
        );
        expectErrorCode(crossTenantDecide, "TENANT_SCOPE_VIOLATION", 403);
        const crossTenantCancel = await captureError(
          cancelLeave(crossTenantActor, created.id, {}, { tx }),
        );
        expectErrorCode(crossTenantCancel, "TENANT_SCOPE_VIOLATION", 403);
        const foreignList = await listLeaveRequests(crossTenantActor, {}, tx);
        expect(foreignList.data).toHaveLength(0);
        const readOnlyImpersonation = await captureError(
          submitLeave(
            makeActor({
              userId: requesterUserId,
              permissions: ["hris.leave.read", "hris.leave.request"],
              scopeType: "OWN",
              impersonation: {
                actorUserId: auditorUserId,
                mode: "READ_ONLY",
              },
            }),
            submitInput({ startDate: "2026-03-02", endDate: "2026-03-02" }),
            { tx },
          ),
        );
        expectErrorCode(readOnlyImpersonation, "FORBIDDEN_SCOPE", 403);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "forbids the HRD override requester from approving via act even when allowSelfApproval is true",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(
          hrdActor(),
          submitInput({
            employeeId: requesterEmployeeId,
            overrideReason: "HRD entry",
          }),
          { tx },
        );
        expect(created.status).toBe("SUBMITTED");
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: created.workflowInstanceId! },
        });
        const definition = await tx.workflowDefinition.findUniqueOrThrow({
          where: { id: instance.definitionId! },
        });
        const currentConfig = definition.config as Record<string, unknown>;
        await tx.workflowDefinition.update({
          where: { id: definition.id },
          data: {
            config: { ...currentConfig, allowSelfApproval: true },
          },
        });
        const task = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: instance.id, status: "PENDING" },
        });
        await tx.workflowTask.update({
          where: { id: task.id },
          data: { assigneeUserId: hrdUserId },
        });
        const err = await captureError(
          act(hrdActor(), task.id, "APPROVE", undefined, {
            tx,
            instanceId: instance.id,
          }),
        );
        expectErrorCode(err, "SELF_APPROVAL_FORBIDDEN", 403);
        const row = await tx.leaveRequest.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(row.status).toBe("SUBMITTED");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(5);
        expect(toLeaveNumber(balance.used)).toBe(0);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "blocks forged LEAVE_REQUEST workflows for non-LeaveRequest entities and owner mismatches",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const forgedStart = await captureError(
          startWorkflow(
            requesterActor(),
            {
              type: "LEAVE_REQUEST",
              entityType: "NotLeaveRequest",
              entityId: created.id,
              companyId,
            },
            { tx, enforceLeaveGate: true },
          ),
        );
        expectErrorCode(forgedStart, "VALIDATION_FAILED", 422);
        const forgedEntity = await tx.workflowInstance.create({
          data: {
            tenantId,
            companyId,
            type: "LEAVE_REQUEST",
            entityType: "NotLeaveRequest",
            entityId: created.id,
            status: "APPROVED",
            requestedBy: requesterUserId,
          },
        });
        await finalizeApprovedInstanceInTransaction(tx, {
          instance: forgedEntity,
          actor: requesterActor(),
          completedAt: new Date(),
        });
        const forgedOwner = await tx.workflowInstance.create({
          data: {
            tenantId,
            companyId,
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: created.id,
            status: "APPROVED",
            requestedBy: hrdUserId,
          },
        });
        await finalizeApprovedInstanceInTransaction(tx, {
          instance: forgedOwner,
          actor: hrdActor(),
          completedAt: new Date(),
        });
        const row = await tx.leaveRequest.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(row.status).toBe("SUBMITTED");
        const balance = await balanceFor(
          tx,
          requesterEmployeeId,
          annualTypeId,
          2026,
        );
        expect(toLeaveNumber(balance.pending)).toBe(5);
        expect(toLeaveNumber(balance.used)).toBe(0);
        const days = await tx.attendanceDay.count({
          where: { employeeId: requesterEmployeeId },
        });
        expect(days).toBe(0);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "blocks generic workflow decision and duplicate-start bypass paths",
    async () => {
      await withRollback(async (tx) => {
        const created = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const task = await tx.workflowTask.findFirstOrThrow({
          where: {
            instanceId: created.workflowInstanceId!,
            status: "PENDING",
          },
        });
        const noPermissionActor = makeActor({
          userId: managerUserId,
          permissions: [],
          scopeType: "DIRECT_REPORTS",
        });
        const genericAct = await captureError(
          act(noPermissionActor, task.id, "APPROVE", undefined, {
            tx,
            instanceId: created.workflowInstanceId!,
          }),
        );
        expectErrorCode(genericAct, "FORBIDDEN_SCOPE", 403);
        const duplicateStart = await captureError(
          startWorkflow(
            requesterActor(),
            {
              type: "LEAVE_REQUEST",
              entityType: "LeaveRequest",
              entityId: created.id,
              payload: { employeeId: requesterEmployeeId },
              companyId,
            },
            { tx },
          ),
        );
        expectErrorCode(duplicateStart, "CONFLICT_STATE", 409);
        const fakeLeaveStart = await captureError(
          startWorkflow(
            auditorActor(),
            {
              type: "LEAVE_REQUEST",
              entityType: "LeaveRequest",
              entityId: `missing-${runMarker}`,
              companyId,
            },
            { tx, enforceLeaveGate: true },
          ),
        );
        expectErrorCode(fakeLeaveStart, "FORBIDDEN_SCOPE", 403);
      });
    },
    TEST_TIMEOUT,
  );

  it(
    "lists and filters requests by status, type, date and cursor",
    async () => {
      await withRollback(async (tx) => {
        const first = await submitLeave(requesterActor(), submitInput(), {
          tx,
        });
        const second = await submitLeave(
          requesterActor(),
          submitInput({
            startDate: "2026-02-09",
            endDate: "2026-02-09",
            reason: "Appointment",
          }),
          { tx },
        );
        const all = await listLeaveRequests(
          requesterActor(),
          { limit: 10 },
          tx,
        );
        expect(all.data.map((row) => row.id)).toEqual([second.id, first.id]);
        const filtered = await listLeaveRequests(
          requesterActor(),
          { status: "SUBMITTED", leaveTypeId: annualTypeId },
          tx,
        );
        expect(filtered.data).toHaveLength(2);
        const byDate = await listLeaveRequests(
          requesterActor(),
          { from: "2026-02-09", to: "2026-02-09" },
          tx,
        );
        expect(byDate.data.map((row) => row.id)).toEqual([second.id]);
        const paged = await listLeaveRequests(
          requesterActor(),
          { limit: 1 },
          tx,
        );
        expect(paged.data).toHaveLength(1);
        expect(paged.nextCursor).toBe(second.id);
        const page2 = await listLeaveRequests(
          requesterActor(),
          { limit: 1, cursor: paged.nextCursor ?? undefined },
          tx,
        );
        expect(page2.data.map((row) => row.id)).toEqual([first.id]);
        const invalidStatus = await captureError(
          listLeaveRequests(requesterActor(), { status: "PENDING" }, tx),
        );
        expectErrorCode(invalidStatus, "VALIDATION_FAILED", 422);
        const invalidDate = await captureError(
          listLeaveRequests(requesterActor(), { from: "bad-date" }, tx),
        );
        expectErrorCode(invalidDate, "VALIDATION_FAILED", 422);
        const blankEmployee = await captureError(
          listLeaveRequests(requesterActor(), { employeeId: "   " }, tx),
        );
        expectErrorCode(blankEmployee, "VALIDATION_FAILED", 422);
        const blankType = await captureError(
          listLeaveRequests(requesterActor(), { leaveTypeId: "   " }, tx),
        );
        expectErrorCode(blankType, "VALIDATION_FAILED", 422);
      });
    },
    TEST_TIMEOUT,
  );
});
