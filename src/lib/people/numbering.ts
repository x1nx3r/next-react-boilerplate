import { ulid } from "ulid";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { employeeModuleError } from "@/lib/people/employee-errors";
import {
  assertActorWritable,
  parseWithSchema,
  requireActorIdentity,
  withOptionalTransaction,
} from "@/lib/people/org-schemas";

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

export const EMPLOYEE_CODE_TEMPLATE_PREFIX_PATTERN =
  /^[A-Za-z0-9][A-Za-z0-9-_]{0,31}$/;

const templateInputSchema = z.object({
  prefix: z
    .string()
    .trim()
    .regex(EMPLOYEE_CODE_TEMPLATE_PREFIX_PATTERN, "invalid_prefix")
    .optional(),
  sequenceLength: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_at_least_1")
    .max(10, "must_be_at_most_10")
    .optional(),
  yearFlag: z.boolean({ error: "must_be_boolean" }).optional(),
  resetPolicy: z
    .enum(["YEARLY", "NEVER"], { error: "invalid_value" })
    .optional(),
  startSequence: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_at_least_1")
    .optional(),
  nextSequence: z
    .number({ error: "must_be_integer" })
    .int({ error: "must_be_integer" })
    .min(1, "must_be_at_least_1")
    .optional(),
});

export type UpsertEmployeeCodeTemplateInput = {
  prefix?: string;
  sequenceLength?: number;
  yearFlag?: boolean;
  resetPolicy?: "YEARLY" | "NEVER";
  startSequence?: number;
  nextSequence?: number;
  sequence_length?: number;
  year_flag?: boolean;
  reset_policy?: "YEARLY" | "NEVER";
  start_sequence?: number;
  next_sequence?: number;
};

export type EmployeeCodeTemplateView = {
  id: string;
  tenantId: string;
  prefix: string;
  sequenceLength: number;
  yearFlag: boolean;
  resetPolicy: "YEARLY" | "NEVER";
  nextSequence: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type EmployeeCodeTemplateRecord = {
  id: string;
  tenantId: string;
  prefix: string;
  sequenceLength: number;
  yearFlag: boolean;
  resetPolicy: "YEARLY" | "NEVER";
  nextSequence: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function serializeEmployeeCodeTemplate(
  template: EmployeeCodeTemplateRecord,
): EmployeeCodeTemplateView {
  return {
    id: template.id,
    tenantId: template.tenantId,
    prefix: template.prefix,
    sequenceLength: template.sequenceLength,
    yearFlag: template.yearFlag,
    resetPolicy: template.resetPolicy,
    nextSequence: template.nextSequence,
    active: template.active,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

function normalizeTemplateInput(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const source = { ...(input as Record<string, unknown>) };
  const alias = (target: string, sourceKey: string) => {
    if (source[target] === undefined && source[sourceKey] !== undefined) {
      source[target] = source[sourceKey];
    }
    delete source[sourceKey];
  };
  alias("sequenceLength", "sequence_length");
  alias("yearFlag", "year_flag");
  alias("resetPolicy", "reset_policy");
  alias("startSequence", "start_sequence");
  alias("nextSequence", "next_sequence");
  return source;
}

function requireNumberingPermission(actor: ActorContext): void {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.numbering.configure", {
    tenantId: actor.tenantId,
  });
}

/**
 * Lists employee code templates for the actor's tenant. Active templates are
 * returned by default; pass `{ active: false }` or `{ active: undefined }` to
 * include inactive history.
 */
export async function listEmployeeCodeTemplates(
  actor: ActorContext,
  filter: { active?: boolean } = { active: true },
  tx?: Prisma.TransactionClient,
): Promise<EmployeeCodeTemplateView[]> {
  requireNumberingPermission(actor);
  const db = tx ?? getPlatformPrisma();
  const rows = await db.employeeCodeTemplate.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filter.active === undefined ? {} : { active: filter.active }),
    },
    orderBy: [{ active: "desc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(serializeEmployeeCodeTemplate);
}

/** Returns the active employee code template for the tenant, or null. */
export async function getActiveEmployeeCodeTemplate(
  actor: ActorContext,
  tx?: Prisma.TransactionClient,
): Promise<EmployeeCodeTemplateView | null> {
  requireNumberingPermission(actor);
  const db = tx ?? getPlatformPrisma();
  const template = await db.employeeCodeTemplate.findFirst({
    where: { tenantId: actor.tenantId, active: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return template ? serializeEmployeeCodeTemplate(template) : null;
}

/**
 * Creates the tenant's active employee code template or updates the existing
 * active row in place. Updates preserve omitted fields and the stored start
 * sequence unless `startSequence`/`nextSequence` is explicitly supplied.
 * Writes EMPLOYEE_CODE_TEMPLATE_UPDATED with before/after in the same
 * transaction.
 */
export async function upsertEmployeeCodeTemplate(
  actor: ActorContext,
  input: UpsertEmployeeCodeTemplateInput,
  tx?: Prisma.TransactionClient,
): Promise<EmployeeCodeTemplateView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  requireNumberingPermission(actor);
  const normalized = normalizeTemplateInput(input);
  const parsed = parseWithSchema(templateInputSchema, normalized);
  if (
    parsed.startSequence !== undefined &&
    parsed.nextSequence !== undefined &&
    parsed.startSequence !== parsed.nextSequence
  ) {
    throw domainError("VALIDATION_FAILED", {
      startSequence: "must_match_next_sequence",
    });
  }
  const requestedNextSequence = parsed.startSequence ?? parsed.nextSequence;
  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<EmployeeCodeTemplateView> => {
    await db.$queryRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
      "employee_code_template",
      actor.tenantId,
    );
    const existing = await db.employeeCodeTemplate.findFirst({
      where: { tenantId: actor.tenantId, active: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (!existing) {
      if (parsed.prefix === undefined) {
        throw domainError("VALIDATION_FAILED", {
          prefix: "must_not_be_empty",
        });
      }
      if (parsed.sequenceLength === undefined) {
        throw domainError("VALIDATION_FAILED", {
          sequenceLength: "must_not_be_empty",
        });
      }
      const created = await db.employeeCodeTemplate.create({
        data: {
          tenantId: actor.tenantId,
          prefix: parsed.prefix,
          sequenceLength: parsed.sequenceLength,
          yearFlag: parsed.yearFlag ?? false,
          resetPolicy: parsed.resetPolicy ?? "NEVER",
          nextSequence: requestedNextSequence ?? 1,
          active: true,
        },
      });
      const after = serializeEmployeeCodeTemplate(created);
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        action: "EMPLOYEE_CODE_TEMPLATE_UPDATED",
        entityType: "EmployeeCodeTemplate",
        entityId: created.id,
        after,
      });
      return after;
    }
    const data: Prisma.EmployeeCodeTemplateUpdateInput = {};
    if (parsed.prefix !== undefined) data.prefix = parsed.prefix;
    if (parsed.sequenceLength !== undefined) {
      data.sequenceLength = parsed.sequenceLength;
    }
    if (parsed.yearFlag !== undefined) data.yearFlag = parsed.yearFlag;
    if (parsed.resetPolicy !== undefined) data.resetPolicy = parsed.resetPolicy;
    if (requestedNextSequence !== undefined) {
      data.nextSequence = requestedNextSequence;
    }
    const updated = await db.employeeCodeTemplate.update({
      where: { id: existing.id },
      data,
    });
    const before = serializeEmployeeCodeTemplate(existing);
    const after = serializeEmployeeCodeTemplate(updated);
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      action: "EMPLOYEE_CODE_TEMPLATE_UPDATED",
      entityType: "EmployeeCodeTemplate",
      entityId: updated.id,
      before,
      after,
    });
    return after;
  };
  return withOptionalTransaction(tx, run);
}

/** Alias kept for the documented MOD-001 command name. */
export const updateEmployeeCodeTemplate = upsertEmployeeCodeTemplate;
