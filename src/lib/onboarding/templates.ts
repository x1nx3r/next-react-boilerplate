import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  parseOnboardingInput,
  upsertOnboardingTemplateSchema,
  type UpsertOnboardingTemplateInput,
  type UpsertOnboardingTemplateParsed,
} from "@/lib/onboarding/schemas";

type TemplateWithTasks = Prisma.OnboardingTemplateGetPayload<{
  include: { tasks: true };
}>;

export type ListOnboardingTemplatesFilter = {
  companyId?: string;
  employmentTypeId?: string;
  active?: boolean;
  q?: string;
};

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify onboarding templates.",
    );
  }
}

function orderedTasks(
  tasks: ReadonlyArray<{
    id: string;
    code: string;
    title: string;
    ownerRole: string | null;
    dueOffsetDays: number | null;
    required: boolean;
    requiresEvidence: boolean;
  }>,
) {
  return tasks.map((task, index) => ({ ...task, order: index }));
}

function serializeTemplate(template: TemplateWithTasks) {
  const tasks = orderedTasks(template.tasks).map((task) => ({
    id: task.id,
    code: task.code,
    title: task.title,
    ownerRole: task.ownerRole,
    dueOffsetDays: task.dueOffsetDays,
    required: task.required,
    requiresEvidence: task.requiresEvidence,
    order: task.order,
  }));
  return {
    id: template.id,
    tenantId: template.tenantId,
    companyId: template.companyId,
    employmentTypeId: template.employmentTypeId,
    name: template.name,
    active: template.active,
    tasks,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

async function loadTemplate(
  db: Prisma.TransactionClient,
  templateId: string,
): Promise<TemplateWithTasks | null> {
  return db.onboardingTemplate.findUnique({
    where: { id: templateId },
    include: {
      tasks: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
}

function requireOnboardingRead(
  actor: ActorContext,
  resource: { tenantId: string; companyId: string | null },
): void {
  if (
    can(actor, "hris.onboarding.read", resource) ||
    can(actor, "hris.onboarding.manage", resource)
  ) {
    return;
  }
  requirePermission(actor, "hris.onboarding.read", resource);
}

async function validateCompany(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  companyId: string | null,
): Promise<void> {
  if (!companyId) return;
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { tenantId: true },
  });
  if (!company) {
    throw domainError("VALIDATION_FAILED", { companyId: "not_found" });
  }
  if (company.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
}

async function validateEmploymentType(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  employmentTypeId: string | null,
): Promise<void> {
  if (!employmentTypeId) return;
  const master = await db.masterValue.findFirst({
    where: {
      id: employmentTypeId,
      tenantId: actor.tenantId,
      type: "EMPLOYMENT_TYPE",
    },
    select: { id: true },
  });
  if (!master) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "invalid_employment_type",
    });
  }
}

async function replaceTemplateTasks(
  tx: Prisma.TransactionClient,
  templateId: string,
  tasks: ReadonlyArray<{
    code: string;
    title: string;
    ownerRole?: string | null;
    dueOffsetDays?: number | null;
    required?: boolean;
    requiresEvidence?: boolean;
  }>,
): Promise<void> {
  await tx.onboardingTemplateTask.deleteMany({ where: { templateId } });
  const base = Date.now();
  for (let index = 0; index < tasks.length; index += 1) {
    const task = tasks[index];
    await tx.onboardingTemplateTask.create({
      data: {
        templateId,
        code: task.code,
        title: task.title,
        ownerRole: task.ownerRole ?? null,
        dueOffsetDays: task.dueOffsetDays ?? null,
        required: task.required ?? true,
        requiresEvidence: task.requiresEvidence ?? false,
        createdAt: new Date(base + index),
      },
    });
  }
}

function applyTemplateFields(
  input: UpsertOnboardingTemplateParsed,
  existing?: TemplateWithTasks,
): {
  name?: string;
  companyId?: string | null;
  employmentTypeId?: string | null;
  active?: boolean;
} {
  const data: {
    name?: string;
    companyId?: string | null;
    employmentTypeId?: string | null;
    active?: boolean;
  } = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.active !== undefined) data.active = input.active;
  if (Object.prototype.hasOwnProperty.call(input, "companyId")) {
    data.companyId = input.companyId ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(input, "employmentTypeId")) {
    data.employmentTypeId = input.employmentTypeId ?? null;
  }
  if (!existing && data.name === undefined) {
    throw domainError("VALIDATION_FAILED", { name: "must_not_be_empty" });
  }
  return data;
}

/**
 * Creates or updates a tenant-scoped onboarding template and its ordered task
 * list. Requires hris.onboarding.manage; validates company and employment type
 * ownership, writes ONBOARDING_TEMPLATE_UPDATED audit in the same transaction
 * and preserves the submitted task order through createdAt ordering.
 */
export async function upsertOnboardingTemplate(
  actor: ActorContext,
  input: UpsertOnboardingTemplateInput,
  tx?: Prisma.TransactionClient,
) {
  assertWritable(actor);
  const parsed = parseOnboardingInput(upsertOnboardingTemplateSchema, input);
  const run = async (db: Prisma.TransactionClient) => {
    let existing: TemplateWithTasks | null = null;
    if (parsed.templateId) {
      existing = await loadTemplate(db, parsed.templateId);
      if (!existing) throw domainError("NOT_FOUND");
      if (existing.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION");
      }
      requirePermission(actor, "hris.onboarding.manage", {
        tenantId: existing.tenantId,
        companyId: existing.companyId,
      });
    }
    const fields = applyTemplateFields(parsed, existing ?? undefined);
    const nextCompanyId =
      fields.companyId !== undefined
        ? fields.companyId
        : (existing?.companyId ?? null);
    const nextEmploymentTypeId =
      fields.employmentTypeId !== undefined
        ? fields.employmentTypeId
        : (existing?.employmentTypeId ?? null);
    await validateCompany(db, actor, nextCompanyId);
    await validateEmploymentType(db, actor, nextEmploymentTypeId);
    requirePermission(actor, "hris.onboarding.manage", {
      tenantId: actor.tenantId,
      companyId: nextCompanyId,
    });
    const before = existing ? serializeTemplate(existing) : undefined;
    let templateId: string;
    if (existing) {
      await db.onboardingTemplate.update({
        where: { id: existing.id },
        data: fields,
      });
      templateId = existing.id;
    } else {
      const created = await db.onboardingTemplate.create({
        data: {
          tenantId: actor.tenantId,
          companyId: fields.companyId ?? null,
          employmentTypeId: fields.employmentTypeId ?? null,
          name: fields.name ?? "",
          active: fields.active ?? true,
        },
      });
      templateId = created.id;
    }
    if (parsed.tasks !== undefined) {
      await replaceTemplateTasks(db, templateId, parsed.tasks);
    } else if (!existing) {
      await replaceTemplateTasks(db, templateId, []);
    }
    const saved = await loadTemplate(db, templateId);
    if (!saved) throw domainError("NOT_FOUND");
    const after = serializeTemplate(saved);
    await writeAudit(db, {
      ctx: actor,
      companyId: saved.companyId,
      action: "ONBOARDING_TEMPLATE_UPDATED",
      entityType: "OnboardingTemplate",
      entityId: saved.id,
      before,
      after,
    });
    return after;
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

/** Lists onboarding templates visible to the actor's tenant and company scope. */
export async function listOnboardingTemplates(
  actor: ActorContext,
  filter: ListOnboardingTemplatesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  if (!filter || typeof filter !== "object" || Array.isArray(filter)) {
    throw domainError("VALIDATION_FAILED", { filter: "must_be_an_object" });
  }
  if (filter.companyId !== undefined) {
    if (
      typeof filter.companyId !== "string" ||
      filter.companyId.trim() === ""
    ) {
      throw domainError("VALIDATION_FAILED", {
        companyId: "must_not_be_empty",
      });
    }
    requireOnboardingRead(actor, {
      tenantId: actor.tenantId,
      companyId: filter.companyId,
    });
  } else {
    requireOnboardingRead(actor, {
      tenantId: actor.tenantId,
      companyId: null,
    });
  }
  const db = tx ?? getPlatformPrisma();
  const where: Prisma.OnboardingTemplateWhereInput = {
    tenantId: actor.tenantId,
  };
  if (filter.companyId !== undefined) {
    where.companyId = filter.companyId;
  } else {
    where.OR = [
      { companyId: null },
      ...(actor.companyIds.length > 0
        ? [{ companyId: { in: actor.companyIds } }]
        : []),
    ];
  }
  if (filter.employmentTypeId !== undefined) {
    where.employmentTypeId = filter.employmentTypeId;
  }
  if (filter.active !== undefined) {
    where.active = filter.active;
  }
  if (typeof filter.q === "string" && filter.q.trim().length > 0) {
    where.name = { contains: filter.q.trim(), mode: "insensitive" };
  }
  const rows = await db.onboardingTemplate.findMany({
    where,
    include: {
      tasks: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(serializeTemplate);
}

/** Reads one onboarding template with tenant and company scope checks. */
export async function getOnboardingTemplate(
  actor: ActorContext,
  templateId: string,
  tx?: Prisma.TransactionClient,
) {
  if (typeof templateId !== "string" || templateId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      templateId: "must_not_be_empty",
    });
  }
  const db = tx ?? getPlatformPrisma();
  const template = await loadTemplate(db, templateId);
  if (!template) throw domainError("NOT_FOUND");
  if (template.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  requireOnboardingRead(actor, {
    tenantId: template.tenantId,
    companyId: template.companyId,
  });
  return serializeTemplate(template);
}

/** Archives (soft-deletes) an onboarding template so it stops generating tasks. */
export async function archiveOnboardingTemplate(
  actor: ActorContext,
  templateId: string,
  tx?: Prisma.TransactionClient,
) {
  assertWritable(actor);
  if (typeof templateId !== "string" || templateId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      templateId: "must_not_be_empty",
    });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await loadTemplate(db, templateId);
    if (!existing) throw domainError("NOT_FOUND");
    if (existing.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    requirePermission(actor, "hris.onboarding.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    const before = serializeTemplate(existing);
    const updated = await db.onboardingTemplate.update({
      where: { id: existing.id },
      data: { active: false },
      include: {
        tasks: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      },
    });
    const after = serializeTemplate(updated);
    await writeAudit(db, {
      ctx: actor,
      companyId: updated.companyId,
      action: "ONBOARDING_TEMPLATE_ARCHIVED",
      entityType: "OnboardingTemplate",
      entityId: updated.id,
      before,
      after,
    });
    return after;
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}
