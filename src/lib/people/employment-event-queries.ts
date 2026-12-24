import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  getAllowedTenantIds,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  serializeEmploymentEvent,
  type SerializedEmploymentEvent,
} from "@/lib/people/employment-event-serializer";

const TIMELINE_STATUSES = ["APPLIED", "PENDING_APPROVAL", "SCHEDULED"] as const;
const EVENT_STATUS_VALUES = [
  "PENDING_APPROVAL",
  "SCHEDULED",
  "APPLIED",
  "REJECTED",
  "CANCELLED",
];

type EmployeeScopeRow = {
  id: string;
  tenantId: string;
  companyId: string;
};

type QueryDb = Prisma.TransactionClient | ReturnType<typeof getPlatformPrisma>;

async function resolveScopedEmployee(
  actor: ActorContext,
  employeeId: string,
  db: QueryDb,
): Promise<EmployeeScopeRow> {
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "validation.required",
    });
  }
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, tenantId: true, companyId: true },
  });
  if (!employee) throw domainError("NOT_FOUND");
  if (employee.tenantId !== actor.tenantId) {
    const allowedTenantIds = await getAllowedTenantIds(
      actor,
      db as unknown as ScopeDb,
    );
    if (!allowedTenantIds.includes(employee.tenantId)) {
      throw new PermissionError(
        "TENANT_SCOPE_VIOLATION",
        "Resource belongs to another tenant",
      );
    }
    if (
      !can(actor, "hris.timeline.read", {
        tenantId: actor.tenantId,
        companyId: employee.companyId,
      })
    ) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Resource is outside the actor's company scope",
      );
    }
  } else {
    requirePermission(actor, "hris.timeline.read", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
  }
  await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
  return employee;
}

/**
 * Returns applied and pending employment events for an employee ordered by
 * effective date. Requires hris.timeline.read and employee data scope.
 */
export async function getEmployeeTimeline(
  actor: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
): Promise<SerializedEmploymentEvent[]> {
  const db = tx ?? getPlatformPrisma();
  const employee = await resolveScopedEmployee(actor, employeeId, db);
  const events = await db.employmentEvent.findMany({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      status: {
        in: [...TIMELINE_STATUSES] as Array<
          "APPLIED" | "PENDING_APPROVAL" | "SCHEDULED"
        >,
      },
    },
    orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }],
  });
  return events.map(serializeEmploymentEvent);
}

/**
 * Lists all employment events for an employee with an optional status filter.
 * Uses the same permission and scope checks as the timeline query.
 */
export async function listEmploymentEvents(
  actor: ActorContext,
  employeeId: string,
  options: { status?: string; tx?: Prisma.TransactionClient } = {},
): Promise<SerializedEmploymentEvent[]> {
  const db = options.tx ?? getPlatformPrisma();
  const employee = await resolveScopedEmployee(actor, employeeId, db);
  let statusFilter: string | undefined;
  if (typeof options.status === "string" && options.status.trim().length > 0) {
    const status = options.status.trim();
    if (!EVENT_STATUS_VALUES.includes(status)) {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalidValue",
      });
    }
    statusFilter = status;
  }
  const where: Prisma.EmploymentEventWhereInput = {
    tenantId: employee.tenantId,
    employeeId: employee.id,
  };
  if (statusFilter) {
    where.status = statusFilter as Prisma.EmploymentEventWhereInput["status"];
  }
  const events = await db.employmentEvent.findMany({
    where,
    orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }],
  });
  return events.map(serializeEmploymentEvent);
}
