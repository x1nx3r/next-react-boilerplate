import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

export type NotificationChannelValue = "IN_APP" | "EMAIL";

/**
 * Replaces {{name}} placeholders. Unknown placeholders are left literal so a
 * template author can see missing variables instead of silent blanks.
 */
export function renderTemplate(
  template: string,
  variables: Record<string, unknown> | null | undefined,
): string {
  if (typeof template !== "string") return "";
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (match, rawKey: string) => {
      if (!variables) return match;
      if (Object.prototype.hasOwnProperty.call(variables, rawKey)) {
        const value = variables[rawKey];
        return value === null || value === undefined ? "" : String(value);
      }
      const parts = rawKey.split(".");
      let current: unknown = variables;
      for (const part of parts) {
        if (
          current !== null &&
          typeof current === "object" &&
          Object.prototype.hasOwnProperty.call(current, part)
        ) {
          current = (current as Record<string, unknown>)[part];
        } else {
          return match;
        }
      }
      return current === null || current === undefined ? "" : String(current);
    },
  );
}

function normalizeLocale(locale: string | undefined): string {
  const trimmed = typeof locale === "string" ? locale.trim().toLowerCase() : "";
  return trimmed.length > 0 ? trimmed : "en";
}

export async function getTemplate(
  tenantId: string,
  code: string,
  channel: NotificationChannelValue,
  locale: string,
  tx?: Prisma.TransactionClient,
) {
  if (!tenantId || !code) return null;
  const db = tx ?? getPlatformPrisma();
  const normalized = normalizeLocale(locale);
  const findLocale = (target: string) =>
    db.notificationTemplate.findFirst({
      where: { tenantId, code, channel, locale: target, active: true },
    });
  const exact = await findLocale(normalized);
  if (exact) return exact;
  if (normalized !== "en") {
    return findLocale("en");
  }
  return null;
}

export type ListTemplatesFilter = {
  code?: string;
  channel?: NotificationChannelValue;
  locale?: string;
  active?: boolean;
};

export async function listTemplates(
  actor: ActorContext,
  filter: ListTemplatesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.notification.template.manage", {
    tenantId: actor.tenantId,
  });
  if (
    filter.channel !== undefined &&
    filter.channel !== "IN_APP" &&
    filter.channel !== "EMAIL"
  ) {
    throw domainError("VALIDATION_FAILED", { channel: "not_allowed" });
  }
  const db = tx ?? getPlatformPrisma();
  return db.notificationTemplate.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filter.code ? { code: filter.code } : {}),
      ...(filter.channel ? { channel: filter.channel } : {}),
      ...(filter.locale ? { locale: normalizeLocale(filter.locale) } : {}),
      ...(filter.active !== undefined ? { active: filter.active } : {}),
    },
    orderBy: [{ code: "asc" }, { channel: "asc" }, { locale: "asc" }],
  });
}

export type UpsertTemplateInput = {
  code: string;
  channel: NotificationChannelValue;
  locale: string;
  subject?: string | null;
  body: string;
  mandatory?: boolean;
  active?: boolean;
};

export async function upsertTemplate(
  actor: ActorContext,
  input: UpsertTemplateInput,
  tx?: Prisma.TransactionClient,
) {
  if (!actor || !actor.userId || !actor.tenantId) {
    throw domainError("UNAUTHORIZED");
  }
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot edit notification templates.",
    );
  }
  requirePermission(actor, "hris.notification.template.manage", {
    tenantId: actor.tenantId,
  });
  const code = typeof input.code === "string" ? input.code.trim() : "";
  if (!code) {
    throw domainError("VALIDATION_FAILED", { code: "must_not_be_empty" });
  }
  if (input.channel !== "IN_APP" && input.channel !== "EMAIL") {
    throw domainError("VALIDATION_FAILED", { channel: "not_allowed" });
  }
  const locale = normalizeLocale(input.locale);
  const body = typeof input.body === "string" ? input.body : "";
  if (body.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { body: "must_not_be_empty" });
  }
  const subject = input.subject ?? null;
  const mandatory = input.mandatory ?? false;
  const active = input.active ?? true;

  const run = async (db: Prisma.TransactionClient) => {
    const where = {
      tenantId_code_channel_locale: {
        tenantId: actor.tenantId,
        code,
        channel: input.channel,
        locale,
      },
    };
    const existing = await db.notificationTemplate.findUnique({ where });
    const row = await db.notificationTemplate.upsert({
      where,
      update: { subject, body, mandatory, active },
      create: {
        tenantId: actor.tenantId,
        code,
        channel: input.channel,
        locale,
        subject,
        body,
        mandatory,
        active,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      action: "NOTIFICATION_TEMPLATE_UPDATED",
      entityType: "NotificationTemplate",
      entityId: row.id,
      before: existing
        ? {
            subject: existing.subject,
            body: existing.body,
            mandatory: existing.mandatory,
            active: existing.active,
          }
        : null,
      after: {
        subject,
        body,
        mandatory,
        active,
        code,
        channel: input.channel,
        locale,
      },
    });
    return row;
  };

  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}
