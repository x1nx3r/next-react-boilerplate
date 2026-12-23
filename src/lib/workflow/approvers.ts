import type { Prisma } from "@/generated/prisma/client";
import type { WorkflowStepConfig } from "@/lib/workflow/definitions";
/** Deterministic sorted unique user ids, excluding the requester when needed. */
export function normalizeApproverIds(
  userIds: Iterable<string>,
  options: { requesterUserId?: string | null; allowSelfApproval: boolean },
): string[] {
  const excluded =
    !options.allowSelfApproval && options.requesterUserId
      ? options.requesterUserId
      : null;
  const ids = new Set<string>();
  for (const id of userIds) {
    if (typeof id !== "string") continue;
    const trimmed = id.trim();
    if (!trimmed || trimmed === excluded) continue;
    ids.add(trimmed);
  }
  return [...ids].sort();
}
/** First sorted candidate not excluded (used by SLA escalation). */
export function pickEscalationAssignee(
  candidateUserIds: readonly string[],
  excludedUserIds: readonly string[],
): string | null {
  const excluded = new Set(
    excludedUserIds.filter((id): id is string => Boolean(id)),
  );
  const sorted = [...new Set(candidateUserIds)].sort();
  return sorted.find((id) => !excluded.has(id)) ?? null;
}
async function resolveEmployeeIdForUser(
  db: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
): Promise<string | null> {
  const user = await db.user.findFirst({
    where: { id: userId, tenantId },
    select: { email: true },
  });
  const email = user?.email?.trim();
  if (!email) return null;
  const employee = await db.employee.findFirst({
    where: {
      tenantId,
      person: {
        tenantId,
        personalEmail: { equals: email, mode: "insensitive" },
      },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return employee?.id ?? null;
}
async function resolveUserIdForEmployee(
  db: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person?.personalEmail?.trim();
  if (!email) return null;
  const user = await db.user.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      email: { equals: email, mode: "insensitive" },
    },
    select: { id: true },
  });
  return user?.id ?? null;
}
export type RoleCandidateInput = {
  tenantId: string;
  roleCode: string;
  companyId?: string | null;
  now?: Date;
};
/** Active tenant users holding roleCode via an effective company/tenant role. */
export async function resolveRoleApproverCandidates(
  db: Prisma.TransactionClient,
  input: RoleCandidateInput,
): Promise<string[]> {
  const now = input.now ?? new Date();
  const roles = await db.role.findMany({
    where: {
      code: input.roleCode,
      OR: [{ tenantId: input.tenantId }, { tenantId: null }],
    },
    select: { id: true },
  });
  if (roles.length === 0) return [];
  const roleIds = roles.map((role) => role.id);
  const assignments = await db.userRole.findMany({
    where: {
      AND: [
        { roleId: { in: roleIds } },
        { effectiveFrom: { lte: now } },
        { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        input.companyId
          ? { OR: [{ companyId: null }, { companyId: input.companyId }] }
          : { companyId: null },
        { user: { tenantId: input.tenantId, status: "ACTIVE" } },
      ],
    },
    select: { userId: true },
  });
  return normalizeApproverIds(
    assignments.map((assignment) => assignment.userId),
    { allowSelfApproval: true },
  );
}
export type ResolveStepApproversInput = {
  tenantId: string;
  requesterUserId: string;
  requesterEmployeeId?: string | null;
  companyId?: string | null;
  step: Pick<WorkflowStepConfig, "approverSource" | "roleCode" | "userId">;
  allowSelfApproval: boolean;
  now?: Date;
};
export async function resolveStepApprovers(
  db: Prisma.TransactionClient,
  input: ResolveStepApproversInput,
): Promise<string[]> {
  const now = input.now ?? new Date();
  let candidates: string[] = [];
  if (input.step.approverSource === "MANAGER") {
    const employeeId =
      input.requesterEmployeeId ??
      (await resolveEmployeeIdForUser(
        db,
        input.tenantId,
        input.requesterUserId,
      ));
    if (!employeeId) {
      candidates = [];
    } else {
      const assignment = await db.reportingAssignment.findFirst({
        where: {
          tenantId: input.tenantId,
          employeeId,
          type: "PRIMARY",
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
        select: { managerEmployeeId: true },
      });
      const managerUserId = assignment
        ? await resolveUserIdForEmployee(
            db,
            input.tenantId,
            assignment.managerEmployeeId,
          )
        : null;
      candidates = managerUserId ? [managerUserId] : [];
    }
  } else if (input.step.approverSource === "ROLE") {
    if (input.step.roleCode) {
      candidates = await resolveRoleApproverCandidates(db, {
        tenantId: input.tenantId,
        roleCode: input.step.roleCode,
        companyId: input.companyId ?? null,
        now,
      });
    }
  } else if (input.step.approverSource === "USER") {
    if (input.step.userId) {
      const user = await db.user.findFirst({
        where: {
          id: input.step.userId,
          tenantId: input.tenantId,
          status: "ACTIVE",
        },
        select: { id: true },
      });
      candidates = user ? [user.id] : [];
    }
  }
  return normalizeApproverIds(candidates, {
    requesterUserId: input.requesterUserId,
    allowSelfApproval: input.allowSelfApproval,
  });
}
