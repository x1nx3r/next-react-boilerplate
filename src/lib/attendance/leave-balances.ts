import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import {
  computeAvailable,
  computeExpiring,
  roundLeaveAmount,
  toLeaveNumber,
  type LeaveBalanceAmounts,
} from "@/lib/attendance/leave-calc";
import { resolveEffectiveLeaveQuota } from "@/lib/attendance/employee-policies";
import {
  assertLeaveWritable,
  leaveError,
  requireLeavePermission,
} from "@/lib/attendance/leave-errors";
import {
  adjustLeaveBalanceSchema,
  zodValidationFields,
  type AdjustLeaveBalanceInput,
  type AdjustLeaveBalanceParsed,
} from "@/lib/attendance/leave-schemas";
type LeaveBalanceLike = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  periodYear: number;
  opening: unknown;
  granted: unknown;
  carriedForward: unknown;
  used: unknown;
  pending: unknown;
  expired: unknown;
  version: number;
};
type LeaveTypeLike = {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  unit: string;
  paid: boolean;
  accrualMethod: string;
  annualQuota: unknown;
  carryForwardCap: unknown;
  expiryPolicy: unknown;
  requiresAttachment: boolean;
  payrollImpact: boolean;
  eligibleEmploymentTypes: string[];
  active: boolean;
};
type BalanceField =
  "opening" | "granted" | "carriedForward" | "used" | "pending" | "expired";
type BalanceFieldPatch = Partial<Record<BalanceField, number>>;
type LedgerBucket =
  | "OPENING"
  | "GRANT"
  | "CARRY_FORWARD"
  | "USE"
  | "PENDING"
  | "RELEASE"
  | "EXPIRE"
  | "ADJUST";
type LedgerWrite = {
  bucket: LedgerBucket;
  delta: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
};
type LeaveBalanceMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
};
type ListLeaveBalancesFilter = {
  employeeId?: string;
  leaveTypeId?: string;
  periodYear?: number;
  limit?: number;
  offset?: number;
};
function balanceAmounts(balance: LeaveBalanceLike): LeaveBalanceAmounts {
  return {
    opening: toLeaveNumber(balance.opening),
    granted: toLeaveNumber(balance.granted),
    carriedForward: toLeaveNumber(balance.carriedForward),
    used: toLeaveNumber(balance.used),
    pending: toLeaveNumber(balance.pending),
    expired: toLeaveNumber(balance.expired),
  };
}
function balanceAuditSnapshot(balance: LeaveBalanceLike) {
  const amounts = balanceAmounts(balance);
  return {
    id: balance.id,
    employeeId: balance.employeeId,
    leaveTypeId: balance.leaveTypeId,
    periodYear: balance.periodYear,
    ...amounts,
    available: computeAvailable(amounts),
    version: balance.version,
  };
}
function assertPositiveDays(days: number): void {
  if (!Number.isFinite(days) || days <= 0) {
    throw domainError("VALIDATION_FAILED", { days: "must_be_positive" });
  }
}
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
function hasRawSql(tx: Prisma.TransactionClient): boolean {
  const raw = tx as unknown as {
    $queryRawUnsafe?: unknown;
    $executeRawUnsafe?: unknown;
  };
  return (
    typeof raw.$queryRawUnsafe === "function" &&
    typeof raw.$executeRawUnsafe === "function"
  );
}
/**
 * Serializes all balance/ledger mutations for one employee+type+year within
 * the caller transaction so concurrent reserves/grants/adjustments read the
 * committed balance instead of failing on a stale version comparison.
 */
async function lockLeaveBalanceKey(
  tx: Prisma.TransactionClient,
  key: string,
): Promise<void> {
  if (!hasRawSql(tx)) return;
  await tx.$queryRawUnsafe(
    "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
    "leave_balance",
    key,
  );
}
function balanceLockKey(balance: {
  employeeId: string;
  leaveTypeId: string;
  periodYear: number;
}): string {
  return `${balance.employeeId}:${balance.leaveTypeId}:${balance.periodYear}`;
}
async function applyBalanceChange(
  tx: Prisma.TransactionClient,
  balance: LeaveBalanceLike,
  expectedVersion: number | undefined,
  patch: BalanceFieldPatch,
  ledger: LedgerWrite,
): Promise<LeaveBalanceLike> {
  if (expectedVersion !== undefined && balance.version !== expectedVersion) {
    throw domainError("CONFLICT_STATE", { version: "stale" });
  }
  const data: Prisma.LeaveBalanceUpdateManyMutationInput = {
    version: { increment: 1 },
  };
  for (const field of Object.keys(patch) as BalanceField[]) {
    const value = patch[field];
    if (value !== undefined) data[field] = roundLeaveAmount(value);
  }
  const result = await tx.leaveBalance.updateMany({
    where: { id: balance.id, version: balance.version },
    data,
  });
  if (result.count === 0) {
    throw domainError("CONFLICT_STATE", { version: "stale" });
  }
  await tx.leaveBalanceLedger.create({
    data: {
      tenantId: balance.tenantId,
      balanceId: balance.id,
      employeeId: balance.employeeId,
      leaveTypeId: balance.leaveTypeId,
      delta: roundLeaveAmount(ledger.delta),
      bucket: ledger.bucket,
      reason: ledger.reason,
      referenceType: ledger.referenceType ?? null,
      referenceId: ledger.referenceId ?? null,
    },
  });
  const saved = await tx.leaveBalance.findUnique({
    where: { id: balance.id },
  });
  if (!saved) throw domainError("NOT_FOUND");
  return saved;
}
async function loadBalance(
  tx: Prisma.TransactionClient,
  balanceId: string,
): Promise<LeaveBalanceLike> {
  if (typeof balanceId !== "string" || balanceId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      balanceId: "must_not_be_empty",
    });
  }
  const initial = await tx.leaveBalance.findUnique({
    where: { id: balanceId },
  });
  if (!initial) throw domainError("NOT_FOUND");
  await lockLeaveBalanceKey(tx, balanceLockKey(initial));
  const balance = await tx.leaveBalance.findUnique({
    where: { id: balanceId },
  });
  if (!balance) throw domainError("NOT_FOUND");
  return balance;
}
/** Finds the unique balance row or creates a zeroed row atomically. */
export async function getOrCreateLeaveBalance(
  tx: Prisma.TransactionClient,
  key: {
    tenantId: string;
    employeeId: string;
    leaveTypeId: string;
    periodYear: number;
  },
): Promise<LeaveBalanceLike> {
  const where = {
    employeeId_leaveTypeId_periodYear: {
      employeeId: key.employeeId,
      leaveTypeId: key.leaveTypeId,
      periodYear: key.periodYear,
    },
  };
  await lockLeaveBalanceKey(tx, balanceLockKey(key));
  const existing = await tx.leaveBalance.findUnique({ where });
  if (existing) return existing;
  const canSavepoint =
    typeof (tx as unknown as { $executeRawUnsafe?: unknown })
      .$executeRawUnsafe === "function";
  if (canSavepoint) {
    await tx.$executeRawUnsafe("SAVEPOINT leave_balance_create");
  }
  try {
    const created = await tx.leaveBalance.create({
      data: {
        tenantId: key.tenantId,
        employeeId: key.employeeId,
        leaveTypeId: key.leaveTypeId,
        periodYear: key.periodYear,
      },
    });
    if (canSavepoint) {
      await tx.$executeRawUnsafe("RELEASE SAVEPOINT leave_balance_create");
    }
    return created;
  } catch (error) {
    if (canSavepoint) {
      await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT leave_balance_create");
      await tx.$executeRawUnsafe("RELEASE SAVEPOINT leave_balance_create");
    }
    if (!isUniqueViolation(error)) throw error;
    const raced = await tx.leaveBalance.findUnique({ where });
    if (raced) return raced;
    throw error;
  }
}
type GrantParams = {
  balanceId: string;
  days: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  expectedVersion?: number;
};
/** Adds accrued days to granted and appends a GRANT ledger row. */
export async function grantLeaveBalance(
  tx: Prisma.TransactionClient,
  params: GrantParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    { granted: current.granted + params.days },
    {
      bucket: "GRANT",
      delta: params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
/** Adds carried-forward days and appends a CARRY_FORWARD ledger row. */
export async function carryForwardLeaveBalance(
  tx: Prisma.TransactionClient,
  params: GrantParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    { carriedForward: current.carriedForward + params.days },
    {
      bucket: "CARRY_FORWARD",
      delta: params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
/** Expires unused days and appends an EXPIRE ledger row (expired += days). */
export async function expireLeaveBalance(
  tx: Prisma.TransactionClient,
  params: GrantParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    { expired: current.expired + params.days },
    {
      bucket: "EXPIRE",
      delta: params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
type ReserveParams = GrantParams & {
  enforceAvailable?: boolean;
};
/** Reserves days as pending; refuses when available balance is insufficient. */
export async function reserveLeaveBalance(
  tx: Prisma.TransactionClient,
  params: ReserveParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  if (
    params.enforceAvailable !== false &&
    computeAvailable(current) < params.days
  ) {
    throw leaveError("INSUFFICIENT_LEAVE_BALANCE", 422, {
      available: "insufficient",
    });
  }
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    { pending: current.pending + params.days },
    {
      bucket: "PENDING",
      delta: params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
/** Converts reserved days to used (pending -= days, used += days). */
export async function consumeLeaveBalance(
  tx: Prisma.TransactionClient,
  params: GrantParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  if (current.pending < params.days) {
    throw domainError("CONFLICT_STATE", { pending: "insufficient_reserved" });
  }
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    {
      pending: current.pending - params.days,
      used: current.used + params.days,
    },
    {
      bucket: "USE",
      delta: params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
type ReleaseParams = GrantParams & { from: "PENDING" | "USED" };
/**
 * Refunds days: pre-approval cancels release pending, post-approval cancels
 * restore used. Both write a RELEASE ledger row with a negative delta.
 */
export async function releaseLeaveBalance(
  tx: Prisma.TransactionClient,
  params: ReleaseParams,
): Promise<LeaveBalanceLike> {
  assertPositiveDays(params.days);
  const balance = await loadBalance(tx, params.balanceId);
  const current = balanceAmounts(balance);
  if (params.from === "PENDING") {
    if (current.pending < params.days) {
      throw domainError("CONFLICT_STATE", { pending: "insufficient_reserved" });
    }
    return applyBalanceChange(
      tx,
      balance,
      params.expectedVersion,
      { pending: current.pending - params.days },
      {
        bucket: "RELEASE",
        delta: -params.days,
        reason: params.reason,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
      },
    );
  }
  if (current.used < params.days) {
    throw domainError("CONFLICT_STATE", { used: "insufficient_used" });
  }
  return applyBalanceChange(
    tx,
    balance,
    params.expectedVersion,
    { used: current.used - params.days },
    {
      bucket: "RELEASE",
      delta: -params.days,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
    },
  );
}
function formatLeaveBalance(
  balance: LeaveBalanceLike,
  leaveType: LeaveTypeLike,
  asOf: Date,
  effectiveAnnualQuota?: number | null,
) {
  const amounts = balanceAmounts(balance);
  const available = computeAvailable(amounts);
  const quota =
    effectiveAnnualQuota !== undefined
      ? effectiveAnnualQuota
      : leaveType.annualQuota === null || leaveType.annualQuota === undefined
        ? null
        : toLeaveNumber(leaveType.annualQuota);
  const entitlement =
    quota === null
      ? roundLeaveAmount(
          amounts.opening + amounts.granted + amounts.carriedForward,
        )
      : quota;
  const expiring = computeExpiring({
    carriedForward: amounts.carriedForward,
    expired: amounts.expired,
    available,
  });
  return {
    id: balance.id,
    employeeId: balance.employeeId,
    leaveTypeId: balance.leaveTypeId,
    periodYear: balance.periodYear,
    leaveType: {
      id: leaveType.id,
      code: leaveType.code,
      name: leaveType.name,
      unit: leaveType.unit,
      paid: leaveType.paid,
      accrualMethod: leaveType.accrualMethod,
      annualQuota:
        leaveType.annualQuota === null || leaveType.annualQuota === undefined
          ? null
          : toLeaveNumber(leaveType.annualQuota),
      carryForwardCap:
        leaveType.carryForwardCap === null ||
        leaveType.carryForwardCap === undefined
          ? null
          : toLeaveNumber(leaveType.carryForwardCap),
      expiryPolicy: leaveType.expiryPolicy ?? null,
      requiresAttachment: leaveType.requiresAttachment,
      payrollImpact: leaveType.payrollImpact,
      eligibleEmploymentTypes: leaveType.eligibleEmploymentTypes,
      active: leaveType.active,
    },
    entitlement,
    accrued: amounts.granted,
    opening: amounts.opening,
    granted: amounts.granted,
    used: amounts.used,
    pending: amounts.pending,
    reserved: amounts.pending,
    carriedForward: amounts.carriedForward,
    expired: amounts.expired,
    expiring,
    available,
    asOf: asOf.toISOString(),
    version: balance.version,
  };
}
export async function listLeaveBalances(
  actor: ActorContext,
  filter: ListLeaveBalancesFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{
  data: Array<ReturnType<typeof formatLeaveBalance>>;
  asOf: string;
  total: number;
}> {
  requireLeavePermission(actor, ["hris.leave.read"], {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const where: Prisma.LeaveBalanceWhereInput = { tenantId: actor.tenantId };
  if (filter.employeeId) {
    const employee = await db.employee.findUnique({
      where: { id: filter.employeeId },
      select: { id: true, tenantId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    await assertEmployeeInScope(actor, employee.id, scopeDb);
    where.employeeId = employee.id;
  } else {
    where.employee = await employeeScopeWhere(actor, scopeDb);
  }
  if (filter.leaveTypeId) where.leaveTypeId = filter.leaveTypeId;
  if (filter.periodYear !== undefined) {
    if (!Number.isInteger(filter.periodYear)) {
      throw domainError("VALIDATION_FAILED", { periodYear: "invalid" });
    }
    where.periodYear = filter.periodYear;
  }
  const limit = filter.limit;
  const offset = filter.offset;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
  }
  if (offset !== undefined && (!Number.isInteger(offset) || offset < 0)) {
    throw domainError("VALIDATION_FAILED", { offset: "invalid_offset" });
  }
  const paginated = limit !== undefined || offset !== undefined;
  const [rows, total] = await Promise.all([
    db.leaveBalance.findMany({
      where,
      include: { leaveType: true },
      orderBy: [
        { periodYear: "desc" },
        { leaveType: { code: "asc" } },
        { employeeId: "asc" },
      ],
      ...(limit !== undefined ? { take: limit } : {}),
      ...(offset !== undefined && offset > 0 ? { skip: offset } : {}),
    }),
    paginated ? db.leaveBalance.count({ where }) : Promise.resolve(0),
  ]);
  const asOf = new Date();
  const employeeIds = [...new Set(rows.map((row) => row.employeeId))];
  const leaveTypeIds = [...new Set(rows.map((row) => row.leaveTypeId))];
  const periodYears = [...new Set(rows.map((row) => row.periodYear))];
  const overrides =
    rows.length === 0
      ? []
      : await db.employeeLeaveQuotaOverride.findMany({
          where: {
            tenantId: actor.tenantId,
            employeeId: { in: employeeIds },
            leaveTypeId: { in: leaveTypeIds },
            periodYear: { in: periodYears },
          },
          select: {
            employeeId: true,
            leaveTypeId: true,
            periodYear: true,
            annualQuota: true,
          },
        });
  const overrideMap = new Map(
    overrides.map((row) => [
      `${row.employeeId}|${row.leaveTypeId}|${row.periodYear}`,
      toLeaveNumber(row.annualQuota),
    ]),
  );
  return {
    data: rows.map((row) =>
      formatLeaveBalance(
        row,
        row.leaveType,
        asOf,
        overrideMap.get(
          `${row.employeeId}|${row.leaveTypeId}|${row.periodYear}`,
        ),
      ),
    ),
    asOf: asOf.toISOString(),
    total: paginated ? total : rows.length,
  };
}
export async function listLeaveAdjustments(
  actor: ActorContext,
  filter: ListLeaveBalancesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireLeavePermission(
    actor,
    ["hris.leave.read", "hris.leave.balance.adjust"],
    { tenantId: actor?.tenantId ?? undefined },
  );
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const where: Prisma.LeaveBalanceLedgerWhereInput = {
    tenantId: actor.tenantId,
    bucket: "ADJUST",
  };
  if (filter.employeeId) {
    const employee = await db.employee.findUnique({
      where: { id: filter.employeeId },
      select: { id: true, tenantId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    await assertEmployeeInScope(actor, employee.id, scopeDb);
    where.employeeId = employee.id;
  } else {
    where.employee = await employeeScopeWhere(actor, scopeDb);
  }
  if (filter.leaveTypeId) where.leaveTypeId = filter.leaveTypeId;
  if (filter.periodYear !== undefined) {
    where.balance = { is: { periodYear: filter.periodYear } };
  }
  const rows = await db.leaveBalanceLedger.findMany({
    where,
    include: {
      balance: { select: { periodYear: true, version: true } },
      leaveType: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return {
    data: rows.map((row) => ({
      id: row.id,
      balanceId: row.balanceId,
      employeeId: row.employeeId,
      leaveTypeId: row.leaveTypeId,
      leaveType: row.leaveType,
      periodYear: row.balance.periodYear,
      delta: toLeaveNumber(row.delta),
      bucket: row.bucket,
      reason: row.reason,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      createdAt: row.createdAt,
    })),
  };
}
async function runAdjustmentMutation<T>(
  actor: ActorContext,
  payload: unknown,
  options: LeaveBalanceMutationOptions | undefined,
  status: number,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (options?.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  if (options?.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? "POST /api/v1/leave/adjustments",
        key,
        requestHash: hashRequest(payload),
      },
      async (tx) => ({ status, body: await run(tx) }),
    );
    return result.body;
  }
  return prisma.$transaction(run);
}
function parseAdjustment(input: AdjustLeaveBalanceInput): {
  parsed: AdjustLeaveBalanceParsed;
  reason: string;
} {
  const result = adjustLeaveBalanceSchema.safeParse(input);
  if (!result.success) {
    throw domainError(
      "VALIDATION_FAILED",
      zodValidationFields(result.error.issues, "body"),
    );
  }
  const reason =
    typeof result.data.reason === "string" ? result.data.reason.trim() : "";
  if (!reason) {
    throw leaveError("REASON_REQUIRED", 422, { reason: "required" });
  }
  return { parsed: result.data, reason };
}
export async function adjustLeaveBalance(
  actor: ActorContext,
  input: AdjustLeaveBalanceInput,
  options?: LeaveBalanceMutationOptions,
) {
  requireLeavePermission(actor, ["hris.leave.balance.adjust"], {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertLeaveWritable(actor);
  const { parsed, reason } = parseAdjustment(input);
  return runAdjustmentMutation(actor, input, options, 201, async (tx) => {
    const employee = await tx.employee.findUnique({
      where: { id: parsed.employeeId },
      select: { id: true, tenantId: true, companyId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    if (employee.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    requireLeavePermission(actor, ["hris.leave.balance.adjust"], {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeInScope(actor, employee.id, tx as unknown as ScopeDb);
    const leaveType = await tx.leaveType.findUnique({
      where: { id: parsed.leaveTypeId },
    });
    if (!leaveType) throw domainError("NOT_FOUND");
    if (leaveType.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    const periodYear = parsed.periodYear ?? new Date().getUTCFullYear();
    const balance = await getOrCreateLeaveBalance(tx, {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      periodYear,
    });
    if (
      parsed.expectedVersion !== undefined &&
      balance.version !== parsed.expectedVersion
    ) {
      throw domainError("CONFLICT_STATE", { version: "stale" });
    }
    const current = balanceAmounts(balance);
    const updated = await applyBalanceChange(
      tx,
      balance,
      parsed.expectedVersion,
      { opening: current.opening + parsed.delta },
      {
        bucket: "ADJUST",
        delta: parsed.delta,
        reason,
        referenceType: "MANUAL_ADJUSTMENT",
        referenceId: actor.userId,
      },
    );
    await writeAudit(tx, {
      ctx: actor,
      companyId: employee.companyId,
      action: "LEAVE_BALANCE_ADJUSTED",
      entityType: "LeaveBalance",
      entityId: updated.id,
      before: balanceAuditSnapshot(balance),
      after: balanceAuditSnapshot(updated),
      reason,
    });
    const effectiveQuota = await resolveEffectiveLeaveQuota(tx, {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      periodYear,
      leaveTypeAnnualQuota: leaveType.annualQuota,
    });
    return formatLeaveBalance(
      updated,
      leaveType,
      new Date(),
      effectiveQuota.annualQuota,
    );
  });
}
