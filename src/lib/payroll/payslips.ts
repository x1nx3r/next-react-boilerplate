import { ulid } from "ulid";
import { Prisma } from "@/generated/prisma/client";
import type {
  PayrollRun,
  PayrollPeriod,
  Payslip,
  Prisma as PrismaTypes,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { createGeneratedDocument } from "@/lib/documents/documents";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { assertCompanyAccess, canViewSalary } from "@/lib/payroll/access";
import { formatPayslipNumber } from "@/lib/payroll/lifecycle-policy";
import { roundHalfUp } from "@/lib/payroll/calc/money";
import { decodeIdCursor, encodeIdCursor } from "@/lib/payroll/cursor";
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
type RunWithPeriod = PayrollRun & {
  period: PayrollPeriod & {
    company: {
      id: string;
      tenantId: string;
      timezone: string;
      currency: string;
    };
  };
};
type PayslipItemBreakdown = {
  componentCode: string;
  amount: string;
};
export type PayslipRenderInput = {
  companyName: string;
  periodMonth: string;
  employeeName: string;
  employeeCode: string;
  payslipNumber: string;
  currency: string;
  gross: string;
  deductionsTotal: string;
  net: string;
  earnings: readonly PayslipItemBreakdown[];
  deductions: readonly PayslipItemBreakdown[];
  note?: string | null;
};
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
/** Renders the printable HTML payslip artifact stored as a Document. */
export function renderPayslipHtml(input: PayslipRenderInput): string {
  const rows = (items: readonly PayslipItemBreakdown[]) =>
    items
      .map(
        (item) =>
          `<tr><td>${escapeHtml(item.componentCode)}</td><td class="amount">${escapeHtml(item.amount)}</td></tr>`,
      )
      .join("");
  const noteRow = input.note
    ? `<div class="meta">${escapeHtml(input.note)}</div>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Payslip ${escapeHtml(input.payslipNumber)}</title>
<style>
body { font-family: Arial, sans-serif; color: #111827; margin: 24px; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 15px; margin: 20px 0 8px; }
table { border-collapse: collapse; width: 100%; margin-bottom: 12px; }
td, th { border-bottom: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; }
.amount { text-align: right; white-space: nowrap; }
.meta { color: #6b7280; font-size: 13px; }
.total { font-weight: 700; }
.adjustment { background: #f9fafb; }
</style>
</head>
<body>
<h1>${escapeHtml(input.companyName)}</h1>
<div class="meta">Payslip ${escapeHtml(input.payslipNumber)} &middot; Period ${escapeHtml(input.periodMonth)}</div>
<div class="meta">${escapeHtml(input.employeeName)} (${escapeHtml(input.employeeCode)})</div>
${noteRow}
<h2>Earnings</h2>
<table><tbody>${rows(input.earnings)}</tbody></table>
<h2>Deductions</h2>
<table><tbody>${rows(input.deductions)}</tbody></table>
<table><tbody>
<tr><td>Gross</td><td class="amount">${escapeHtml(input.currency)} ${escapeHtml(input.gross)}</td></tr>
<tr><td>Total deductions</td><td class="amount">${escapeHtml(input.currency)} ${escapeHtml(input.deductionsTotal)}</td></tr>
<tr class="total"><td>Net pay</td><td class="amount">${escapeHtml(input.currency)} ${escapeHtml(input.net)}</td></tr>
</tbody></table>
</body>
</html>`;
}
async function allocatePayslipNumber(
  db: PrismaTypes.TransactionClient,
  tenantId: string,
  periodMonth: string,
): Promise<string> {
  const key = `payslip:${periodMonth}`;
  await db.$executeRaw`
    INSERT INTO number_sequences (id, tenant_id, key, next_value, created_at, updated_at)
    VALUES (${ulid()}, ${tenantId}, ${key}, 0, NOW(), NOW())
    ON CONFLICT (tenant_id, key) DO NOTHING
  `;
  const rows = await db.$queryRaw<Array<{ next_value: number }>>`
    UPDATE number_sequences
    SET next_value = next_value + 1, updated_at = NOW()
    WHERE tenant_id = ${tenantId} AND key = ${key}
    RETURNING next_value
  `;
  const value = Number(rows[0]?.next_value);
  if (!Number.isInteger(value) || value < 1) {
    throw domainError("INTERNAL_ERROR", {
      numberSequence: "increment_failed",
    });
  }
  return formatPayslipNumber(periodMonth, value);
}
export async function generatePayslipsForRun(
  db: PrismaTypes.TransactionClient,
  actor: ActorContext,
  run: RunWithPeriod,
  finalizedAt: Date,
) {
  const periodMonth = run.period.periodMonth;
  const snapshots = await db.populationSnapshot.findMany({
    where: { tenantId: actor.tenantId, runId: run.id },
    select: { employeeId: true },
    orderBy: { employeeId: "asc" },
  });
  const employeeIds = snapshots.map((snapshot) => snapshot.employeeId);
  const [items, employees, company] = await Promise.all([
    db.payrollItem.findMany({
      where: { tenantId: actor.tenantId, runId: run.id },
      orderBy: [{ employeeId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    }),
    db.employee.findMany({
      where: { tenantId: actor.tenantId, id: { in: employeeIds } },
      select: {
        id: true,
        employeeCode: true,
        person: { select: { legalName: true } },
      },
    }),
    db.company.findFirst({
      where: { id: run.companyId, tenantId: actor.tenantId },
      select: { name: true },
    }),
  ]);
  const employeeById = new Map(
    employees.map((employee) => [employee.id, employee]),
  );
  const itemsByEmployee = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByEmployee.get(item.employeeId) ?? [];
    list.push(item);
    itemsByEmployee.set(item.employeeId, list);
  }
  const companyName = company?.name ?? run.companyId;
  const currency = run.period.company.currency;
  const created: Payslip[] = [];
  for (const snapshot of snapshots) {
    const employee = employeeById.get(snapshot.employeeId);
    if (!employee) {
      throw domainError("INPUT_DATA_MISSING", {
        [snapshot.employeeId]: "employee_missing",
      });
    }
    const employeeItems = itemsByEmployee.get(snapshot.employeeId) ?? [];
    const earnings = employeeItems.filter((item) => item.type === "EARNING");
    const deductions = employeeItems.filter(
      (item) => item.type === "DEDUCTION",
    );
    const gross = roundHalfUp(
      earnings.reduce(
        (total, item) => total.plus(item.amount),
        new Prisma.Decimal(0),
      ),
      2,
    );
    const deductionRows: PayslipItemBreakdown[] = deductions.map((item) => ({
      componentCode: item.componentCode,
      amount: item.amount.toFixed(2),
    }));
    const deductionsTotal = roundHalfUp(
      deductions.reduce(
        (total, item) => total.plus(item.amount),
        new Prisma.Decimal(0),
      ),
      2,
    );
    const net = roundHalfUp(gross.minus(deductionsTotal), 2);
    const payslipNumber = await allocatePayslipNumber(
      db,
      actor.tenantId,
      periodMonth,
    );
    const html = renderPayslipHtml({
      companyName,
      periodMonth,
      employeeName: employee.person.legalName,
      employeeCode: employee.employeeCode,
      payslipNumber,
      currency,
      gross: gross.toFixed(2),
      deductionsTotal: deductionsTotal.toFixed(2),
      net: net.toFixed(2),
      earnings: earnings.map((item) => ({
        componentCode: item.componentCode,
        amount: item.amount.toFixed(2),
      })),
      deductions: deductionRows,
    });
    const document = await createGeneratedDocument(
      {
        tenantId: actor.tenantId,
        companyId: run.companyId,
        documentTypeCode: "PAYSLIP",
        entityType: "EMPLOYEE",
        entityId: snapshot.employeeId,
        title: `Payslip ${payslipNumber} ${periodMonth}`,
        fileName: `payslip-${payslipNumber}.html`,
        mimeType: "text/html",
        bytes: Buffer.from(html, "utf8"),
        uploadedBy: actor.userId,
      },
      db,
    );
    const generated = await db.payslip.create({
      data: {
        tenantId: actor.tenantId,
        runId: run.id,
        employeeId: snapshot.employeeId,
        payslipNumber,
        gross,
        deductions: deductionRows,
        net,
        status: "GENERATED",
        documentId: document.id,
      },
    });
    const issued = await db.payslip.update({
      where: { id: generated.id },
      data: { status: "ISSUED", issuedAt: finalizedAt },
    });
    created.push(issued);
  }
  return created;
}
export async function generateAdjustmentDocument(
  db: PrismaTypes.TransactionClient,
  input: {
    tenantId: string;
    companyId: string;
    employeeId: string;
    runId: string;
    periodMonth: string;
    payslipNumber: string | null;
    companyName: string;
    currency: string;
    employeeName: string;
    employeeCode: string;
    original: {
      gross: Prisma.Decimal;
      net: Prisma.Decimal;
      deductions: Prisma.JsonValue;
    };
    originalEarnings?: readonly PayslipItemBreakdown[];
    originalDeductions?: readonly PayslipItemBreakdown[];
    adjustmentType: "EARNING" | "DEDUCTION";
    amount: Prisma.Decimal;
    reason: string;
    uploadedBy: string;
  },
): Promise<string> {
  const isEarning = input.adjustmentType === "EARNING";
  const adjustmentRow: PayslipItemBreakdown = {
    componentCode: isEarning ? "ADJUSTMENT_EARNING" : "ADJUSTMENT_DEDUCTION",
    amount: roundHalfUp(input.amount, 2).toFixed(2),
  };
  const baseDeductions = roundHalfUp(
    input.original.gross.minus(input.original.net),
    2,
  );
  const adjustedGross = roundHalfUp(
    isEarning ? input.original.gross.plus(input.amount) : input.original.gross,
    2,
  );
  const totalDeductions = roundHalfUp(
    isEarning ? baseDeductions : baseDeductions.plus(input.amount),
    2,
  );
  const adjustedNet = roundHalfUp(
    isEarning
      ? input.original.net.plus(input.amount)
      : input.original.net.minus(input.amount),
    2,
  );
  const earnings = isEarning
    ? [...(input.originalEarnings ?? []), adjustmentRow]
    : [...(input.originalEarnings ?? [])];
  const deductions = isEarning
    ? [...(input.originalDeductions ?? [])]
    : [...(input.originalDeductions ?? []), adjustmentRow];
  const html = renderPayslipHtml({
    companyName: input.companyName,
    periodMonth: input.periodMonth,
    employeeName: input.employeeName,
    employeeCode: input.employeeCode,
    payslipNumber: `${input.payslipNumber ?? input.runId}-ADJ`,
    currency: input.currency,
    gross: adjustedGross.toFixed(2),
    deductionsTotal: totalDeductions.toFixed(2),
    net: adjustedNet.toFixed(2),
    earnings,
    deductions,
    note: `Adjustment ${input.adjustmentType}: ${input.reason}`,
  });
  const document = await createGeneratedDocument(
    {
      tenantId: input.tenantId,
      companyId: input.companyId,
      documentTypeCode: "PAYSLIP",
      entityType: "EMPLOYEE",
      entityId: input.employeeId,
      title: `Adjustment payslip ${input.periodMonth}`,
      fileName: `payslip-adjustment-${input.runId}-${input.employeeId}.html`,
      mimeType: "text/html",
      bytes: Buffer.from(html, "utf8"),
      uploadedBy: input.uploadedBy,
    },
    db,
  );
  return document.id;
}
function scopeCoversCompany(actor: ActorContext, companyId: string): boolean {
  return actor.scopes.some(
    (scope) =>
      scope.scopeType === "TENANT" ||
      scope.scopeType === "GROUP" ||
      (scope.scopeType === "COMPANY" &&
        (scope.companyId === null || scope.companyId === companyId)),
  );
}
function belongsToCompanyScope(
  actor: ActorContext,
  companyId: string,
): boolean {
  if (actor.companyIds.includes(companyId)) return true;
  return actor.scopes.some(
    (scope) => scope.scopeType === "TENANT" || scope.scopeType === "GROUP",
  );
}
/**
 * Own-payslip visibility applies to personal scopes (employee/manager), not
 * company-wide read-only roles such as an auditor linked to an employee.
 */
function hasPersonalPayslipScope(actor: ActorContext): boolean {
  const personal = actor.scopes.some(
    (scope) =>
      scope.scopeType === "OWN" || scope.scopeType === "DIRECT_REPORTS",
  );
  const companyWide = actor.scopes.some(
    (scope) =>
      scope.scopeType === "COMPANY" ||
      scope.scopeType === "TENANT" ||
      scope.scopeType === "GROUP",
  );
  return personal && !companyWide;
}
function maskPayslip<T extends Payslip>(payslip: T, unmasked: boolean) {
  if (unmasked) return payslip;
  return {
    ...payslip,
    gross: null,
    deductions: null,
    net: null,
    maskedFields: ["gross", "deductions", "net"],
  };
}
const payslipInclude = {
  run: {
    select: {
      id: true,
      companyId: true,
      periodId: true,
      status: true,
      period: { select: { periodMonth: true } },
    },
  },
} satisfies PrismaTypes.PayslipInclude;
export async function getPayslip(
  actor: ActorContext,
  payslipId: string,
  tx?: PrismaTypes.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.payslip.read", {
    tenantId: actor.tenantId,
  });
  if (typeof payslipId !== "string" || payslipId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { payslipId: "must_not_be_empty" });
  }
  const run = async (db: PrismaTypes.TransactionClient) => {
    const payslip = await db.payslip.findUnique({
      where: { id: payslipId },
      include: payslipInclude,
    });
    if (!payslip) throw domainError("NOT_FOUND");
    if (payslip.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    const ownEmployeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    const own = ownEmployeeId === payslip.employeeId;
    const companyId = payslip.run.companyId;
    const wide = scopeCoversCompany(actor, companyId);
    if (!own && !wide) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    if (!own && !belongsToCompanyScope(actor, companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    const unmasked =
      canViewSalary(actor) || (own && hasPersonalPayslipScope(actor));
    await writeAudit(db, {
      ctx: actor,
      companyId,
      action: "PAYSLIP_ACCESSED",
      entityType: "Payslip",
      entityId: payslip.id,
      after: {
        runId: payslip.runId,
        employeeId: payslip.employeeId,
        own,
        masked: !unmasked,
      },
      sensitive: true,
    });
    return maskPayslip(payslip, unmasked);
  };
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}
export async function listPayslips(
  actor: ActorContext,
  filter: {
    runId?: string;
    employeeId?: string;
    companyId?: string | null;
    status?: string;
    limit?: number;
    cursor?: string;
  } = {},
  tx?: PrismaTypes.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.payslip.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  let companyIds = actor.companyIds;
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    companyIds = [company.id];
  }
  const ownEmployeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  const wide =
    (actor.scopes.some(
      (scope) =>
        scope.scopeType === "TENANT" ||
        scope.scopeType === "GROUP" ||
        scope.scopeType === "COMPANY",
    ) &&
      companyIds.length > 0) ||
    actor.scopes.some(
      (scope) => scope.scopeType === "TENANT" || scope.scopeType === "GROUP",
    );
  const where: PrismaTypes.PayslipWhereInput = {
    tenantId: actor.tenantId,
    run: { companyId: { in: companyIds } },
  };
  if (filter.runId) where.runId = filter.runId;
  if (filter.employeeId) where.employeeId = filter.employeeId;
  if (filter.status) {
    const statuses = ["GENERATED", "ISSUED", "PAID", "FAILED", "REVOKED"];
    if (!statuses.includes(filter.status)) {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalid_status",
      });
    }
    where.status = filter.status as PrismaTypes.PayslipWhereInput["status"];
  }
  if (!wide) {
    if (!ownEmployeeId) {
      return { data: [], nextCursor: null };
    }
    if (filter.employeeId && filter.employeeId !== ownEmployeeId) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    where.employeeId = ownEmployeeId;
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.payslip.findMany({
    where,
    include: payslipInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const canSeeAllAmounts = canViewSalary(actor);
  const canSeeOwnUnmasked = hasPersonalPayslipScope(actor);
  return {
    data: page.map((payslip) =>
      maskPayslip(
        payslip,
        canSeeAllAmounts ||
          (payslip.employeeId === ownEmployeeId && canSeeOwnUnmasked),
      ),
    ),
    nextCursor:
      hasMore && page.length > 0
        ? encodeIdCursor(page[page.length - 1].id)
        : null,
  };
}
