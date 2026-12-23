import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import { domainError } from "@/lib/platform/errors";
import { employeeModuleError } from "@/lib/people/employee-errors";

export type EmployeeCodeFormatTemplate = {
  prefix: string;
  sequenceLength: number;
  yearFlag: boolean;
};

/**
 * Pure code formatter: prefix + zero-padded sequence, with a hyphenated year
 * suffix when the template enables the year flag.
 */
export function formatEmployeeCode(
  template: EmployeeCodeFormatTemplate,
  sequence: number,
  year: number | string = new Date().getUTCFullYear(),
): string {
  if (
    !Number.isFinite(sequence) ||
    !Number.isInteger(sequence) ||
    sequence < 1
  ) {
    throw domainError("VALIDATION_FAILED", {
      sequence: "must_be_positive_integer",
    });
  }
  const rawLength = Number(template.sequenceLength);
  const sequenceLength =
    Number.isFinite(rawLength) && rawLength > 0 ? Math.trunc(rawLength) : 1;
  const padded = String(sequence).padStart(sequenceLength, "0");
  const yearSuffix = template.yearFlag ? `-${year}` : "";
  return `${template.prefix}${padded}${yearSuffix}`;
}

function yearInTimezone(
  now: Date,
  timeZone: string | null | undefined,
): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
      }).formatToParts(now);
      const yearPart = parts.find((part) => part.type === "year")?.value;
      const parsed = Number(yearPart);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } catch {
      // Fall back to UTC for an unknown tenant timezone.
    }
  }
  return now.getUTCFullYear();
}

async function initialiseStart(
  tx: Prisma.TransactionClient,
  tenantId: string,
  key: string,
  firstSequence: number,
): Promise<void> {
  const initialLast = Math.max(0, Math.trunc(firstSequence) - 1);
  await tx.$executeRaw`
    INSERT INTO number_sequences (id, tenant_id, key, next_value, created_at, updated_at)
    VALUES (${ulid()}, ${tenantId}, ${key}, ${initialLast}, NOW(), NOW())
    ON CONFLICT (tenant_id, key) DO NOTHING
  `;
}

async function incrementSequence(
  tx: Prisma.TransactionClient,
  tenantId: string,
  key: string,
): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ next_value: number }>>`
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
  return value;
}

/**
 * Allocates the next employee code for a tenant from the active
 * EmployeeCodeTemplate. YEARLY templates use a per-year counter key
 * `${templateId}:${year}` evaluated in the tenant timezone; NEVER templates
 * use `${templateId}`. The counter is created if missing and incremented
 * through a row-locked UPDATE ... RETURNING inside the caller's transaction.
 * A collision with an existing employee code is retried once before failing
 * with EMPLOYEE_CODE_CONFLICT (409).
 */
export async function nextEmployeeCode(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<string> {
  if (typeof tenantId !== "string" || tenantId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { tenantId: "must_not_be_empty" });
  }
  const template = await tx.employeeCodeTemplate.findFirst({
    where: { tenantId, active: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (!template) {
    throw employeeModuleError(
      "EMPLOYEE_CODE_TEMPLATE_MISSING",
      422,
      { employeeCodeTemplate: "active_template_missing" },
      "No active employee code template is configured for this tenant.",
    );
  }
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { defaultTimezone: true },
  });
  const year = yearInTimezone(new Date(), tenant?.defaultTimezone);
  const key =
    template.resetPolicy === "YEARLY" ? `${template.id}:${year}` : template.id;
  const firstSequence =
    Number.isInteger(template.nextSequence) && template.nextSequence > 0
      ? template.nextSequence
      : 1;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await initialiseStart(tx, tenantId, key, firstSequence);
    const sequence = await incrementSequence(tx, tenantId, key);
    const code = formatEmployeeCode(template, sequence, year);
    const existing = await tx.employee.findUnique({
      where: { tenantId_employeeCode: { tenantId, employeeCode: code } },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw employeeModuleError(
    "EMPLOYEE_CODE_CONFLICT",
    409,
    { employeeCode: "conflict" },
    "Could not allocate a unique employee code.",
  );
}
