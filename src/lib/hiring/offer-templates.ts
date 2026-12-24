import type { OfferTemplate, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  hasAny,
  PermissionError,
  requirePermission,
} from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { assertActorWritable, requireActorIdentity } from "@/lib/hiring/access";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import {
  assertNoPrototypeKeys,
  createOfferTemplateSchema,
  parseCursorParam,
  parseLimitParam,
  parseWithSchema,
  updateOfferTemplateSchema,
} from "@/lib/hiring/schemas";

export type OfferTemplateView = {
  templateId: string;
  tenantId: string;
  name: string;
  bodyTemplate: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

function serializeOfferTemplate(template: OfferTemplate): OfferTemplateView {
  return {
    templateId: template.id,
    tenantId: template.tenantId,
    name: template.name,
    bodyTemplate: template.bodyTemplate,
    active: template.active,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}

function assertTemplateReader(actor: ActorContext): void {
  if (
    !hasAny(actor, [
      "hris.hiring.offer.manage",
      "hris.hiring.config.manage",
      "hris.hiring.vacancy.read",
    ])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission to read offer templates",
    );
  }
}

export async function listOfferTemplates(
  actor: ActorContext,
  filters: {
    active?: boolean | string;
    cursor?: string;
    limit?: number | string;
  } = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: OfferTemplateView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  assertTemplateReader(actor);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const limit =
    typeof filters.limit === "string"
      ? parseLimitParam(filters.limit, 20, 100)
      : filters.limit !== undefined
        ? Math.min(Math.max(1, Math.trunc(filters.limit)), 100)
        : 20;
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.offerTemplate.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const activeFilter =
    filters.active === undefined
      ? undefined
      : filters.active === true || filters.active === "true"
        ? true
        : filters.active === false || filters.active === "false"
          ? false
          : undefined;
  const rows = await db.offerTemplate.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(activeFilter !== undefined ? { active: activeFilter } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return { data: page.map(serializeOfferTemplate), nextCursor };
}

export async function getOfferTemplate(
  actor: ActorContext,
  templateId: string,
  tx?: Prisma.TransactionClient,
): Promise<OfferTemplateView> {
  requireActorIdentity(actor);
  assertTemplateReader(actor);
  if (typeof templateId !== "string" || templateId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      templateId: "must_not_be_empty",
    });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const template = await db.offerTemplate.findUnique({
    where: { id: templateId.trim() },
  });
  if (!template) throw domainError("NOT_FOUND");
  if (template.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      templateId: "not_in_tenant",
    });
  }
  return serializeOfferTemplate(template);
}

export async function createOfferTemplate(
  actor: ActorContext,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<OfferTemplateView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(createOfferTemplateSchema, rawInput ?? {});
  return runHiringMutation<OfferTemplateView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "POST /api/v1/hiring/offer-templates",
    rawInput ?? {},
    options,
    async (tx) => {
      requirePermission(actor, "hris.hiring.offer.manage", {
        tenantId: actor.tenantId,
      });
      const created = await tx.offerTemplate.create({
        data: {
          tenantId: actor.tenantId,
          name: input.name,
          bodyTemplate: input.bodyTemplate,
          active: input.active ?? true,
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        action: "OFFER_TEMPLATE_CREATED",
        entityType: "OfferTemplate",
        entityId: created.id,
        after: {
          templateId: created.id,
          name: created.name,
          active: created.active,
          bodyTemplateLength: created.bodyTemplate.length,
        },
      });
      return serializeOfferTemplate(created);
    },
    201,
  );
}

export async function updateOfferTemplate(
  actor: ActorContext,
  templateId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<OfferTemplateView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(updateOfferTemplateSchema, rawInput ?? {});
  const hasName = input.name !== undefined;
  const hasBody = input.bodyTemplate !== undefined;
  const hasActive = input.active !== undefined;
  if (!hasName && !hasBody && !hasActive) {
    throw domainError("VALIDATION_FAILED", {
      input: "must_change_a_field",
    });
  }
  return runHiringMutation<OfferTemplateView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `PATCH /api/v1/hiring/offer-templates/${templateId}`,
    rawInput ?? {},
    options,
    async (tx) => {
      requirePermission(actor, "hris.hiring.offer.manage", {
        tenantId: actor.tenantId,
      });
      if (typeof templateId !== "string" || templateId.trim().length === 0) {
        throw domainError("VALIDATION_FAILED", {
          templateId: "must_not_be_empty",
        });
      }
      const existing = await tx.offerTemplate.findUnique({
        where: { id: templateId.trim() },
      });
      if (!existing) throw domainError("NOT_FOUND");
      if (existing.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION", {
          templateId: "not_in_tenant",
        });
      }
      const updated = await tx.offerTemplate.update({
        where: { id: existing.id },
        data: {
          ...(hasName ? { name: input.name } : {}),
          ...(hasBody ? { bodyTemplate: input.bodyTemplate } : {}),
          ...(hasActive ? { active: input.active } : {}),
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        action: "OFFER_TEMPLATE_UPDATED",
        entityType: "OfferTemplate",
        entityId: updated.id,
        before: {
          name: existing.name,
          active: existing.active,
          bodyTemplateLength: existing.bodyTemplate.length,
        },
        after: {
          name: updated.name,
          active: updated.active,
          bodyTemplateLength: updated.bodyTemplate.length,
        },
      });
      return serializeOfferTemplate(updated);
    },
  );
}
