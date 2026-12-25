import type {
  Application,
  Offer,
  Prisma,
  Vacancy,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { toJsonValue } from "@/lib/platform/json";
import { enqueueEvent } from "@/lib/platform/outbox";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertActorWritable,
  loadApplicationForActor,
  redactIdentityText,
  requireActorIdentity,
} from "@/lib/hiring/access";
import {
  resolveCandidateForUser,
  assertPortalTenant,
} from "@/lib/hiring/candidates";
import { getOfferExpiryDays } from "@/lib/hiring/config";
import { createGeneratedDocument } from "@/lib/documents/documents";
import { hiringError } from "@/lib/hiring/errors";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import { notifyOfferExpired, notifyOfferSent } from "@/lib/hiring/notify";
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import {
  assertNoPrototypeKeys,
  createOfferSchema,
  parseDateOnlyValue,
  parseMoneyDecimal,
  parseWithSchema,
  respondOfferSchema,
  sendOfferSchema,
  validateJsonPayload,
} from "@/lib/hiring/schemas";
import { resolvePublicTenant } from "@/lib/hiring/vacancy-queries";
import { renderTemplate } from "@/lib/notifications/templates";

export type OfferView = {
  offerId: string;
  tenantId: string;
  applicationId: string;
  vacancyId: string;
  vacancyTitle: string;
  companyId: string;
  candidateId: string;
  candidateName: string;
  templateId: string | null;
  fields: Record<string, unknown> | null;
  offeredSalary: string | null;
  proposedStartDate: string;
  expiryDate: string | null;
  status: string;
  documentId: string | null;
  deliveryChannel: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
  maskedFields?: string[];
};

type OfferWithContext = Offer & {
  application: Application & {
    candidate: { id: string; fullName: string };
    vacancy: Vacancy;
  };
};

function safeRecord(
  value: Prisma.JsonValue | null,
): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function dateOnlyString(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

function serializeOfferBase(row: OfferWithContext): OfferView {
  return {
    offerId: row.id,
    tenantId: row.tenantId,
    applicationId: row.applicationId,
    vacancyId: row.application.vacancyId,
    vacancyTitle: row.application.vacancy.title,
    companyId: row.application.vacancy.companyId,
    candidateId: row.application.candidateId,
    candidateName: row.application.candidate.fullName,
    templateId: row.templateId,
    fields: safeRecord(row.fields),
    offeredSalary: row.offeredSalary ? row.offeredSalary.toFixed(2) : null,
    proposedStartDate: row.proposedStartDate.toISOString().slice(0, 10),
    expiryDate: dateOnlyString(row.expiryDate),
    status: row.status,
    documentId: row.documentId,
    deliveryChannel: row.deliveryChannel,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Masks offered salary (and a salary placeholder in fields) unless the actor
 * holds hris.salary.view; masked field names are returned in maskedFields.
 */
export function maskOfferForActor(
  actor: ActorContext,
  row: OfferWithContext,
): OfferView {
  const view = serializeOfferBase(row);
  if (can(actor, "hris.salary.view")) return view;
  const maskedFields: string[] = [];
  if (view.offeredSalary !== null) {
    view.offeredSalary = null;
    maskedFields.push("offeredSalary");
  }
  if (
    view.fields &&
    Object.prototype.hasOwnProperty.call(view.fields, "salary")
  ) {
    view.fields = { ...view.fields, salary: null };
    maskedFields.push("fields.salary");
  }
  return maskedFields.length > 0 ? { ...view, maskedFields } : view;
}

function todayDateOnlyInTimezone(now: Date, timeZone: string): Date {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (year && month && day) {
      return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    }
  } catch {
    // fall through to UTC
  }
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate()),
  );
}

function formatSalaryForTemplate(value: string | null): string {
  if (!value) return "";
  const [integer, fraction = ""] = value.split(".");
  return `${integer}.${fraction.padEnd(2, "0")}`;
}

function renderOfferVariables(input: {
  candidateName: string;
  positionTitle: string;
  proposedStartDate: Date;
  offeredSalary: string | null;
  fields: Record<string, unknown> | null;
}): Record<string, unknown> {
  const variables: Record<string, unknown> = {
    candidate_name: input.candidateName,
    position: input.positionTitle,
    start_date: input.proposedStartDate.toISOString().slice(0, 10),
    salary: formatSalaryForTemplate(input.offeredSalary),
  };
  if (input.fields) {
    const reserved = new Set([
      "candidate_name",
      "position",
      "start_date",
      "salary",
    ]);
    for (const [key, value] of Object.entries(input.fields)) {
      if (reserved.has(key)) continue;
      if (value === null || value === undefined) continue;
      if (
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean"
      ) {
        variables[key] = value;
      }
    }
  }
  return variables;
}

export async function createOffer(
  actor: ActorContext,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<OfferView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(createOfferSchema, rawInput ?? {});
  const offeredSalary = parseMoneyDecimal(input.offeredSalary, "offeredSalary");
  if (input.fields !== undefined) {
    assertNoPrototypeKeys(input.fields, "fields");
    validateJsonPayload(input.fields, "fields");
  }
  const proposedStartDate = parseDateOnlyValue(
    input.proposedStartDate,
    "proposedStartDate",
  );
  const explicitExpiry =
    input.expiryDate === undefined
      ? undefined
      : input.expiryDate === null
        ? null
        : parseDateOnlyValue(input.expiryDate, "expiryDate");
  return runHiringMutation<OfferView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "POST /api/v1/hiring/offers",
    rawInput ?? {},
    options,
    async (tx) => {
      const application = await loadApplicationForActor<Application>(
        tx,
        actor,
        input.applicationId,
      );
      const vacancy = await tx.vacancy.findUnique({
        where: { id: application.vacancyId },
        include: {
          company: { select: { timezone: true } },
          position: { select: { title: true } },
          tenant: { select: { defaultTimezone: true } },
        },
      });
      if (!vacancy || vacancy.tenantId !== actor.tenantId) {
        throw domainError("NOT_FOUND");
      }
      requirePermission(actor, "hris.hiring.offer.manage", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (
        application.status !== "IN_PROGRESS" ||
        application.currentStage.trim().toUpperCase() !== "OFFER"
      ) {
        throw domainError("CONFLICT_STATE", {
          stage: "application_not_in_offer_stage",
        });
      }
      const candidate = await tx.candidate.findFirst({
        where: { id: application.candidateId, tenantId: actor.tenantId },
      });
      if (!candidate) throw domainError("NOT_FOUND");
      const template = await (async () => {
        if (input.templateId) {
          const found = await tx.offerTemplate.findFirst({
            where: {
              id: input.templateId.trim(),
              tenantId: actor.tenantId,
              active: true,
            },
          });
          if (!found)
            throw hiringError("TEMPLATE_NOT_FOUND", {
              templateId: "not_found",
            });
          return found;
        }
        const fallback = await tx.offerTemplate.findFirst({
          where: { tenantId: actor.tenantId, active: true },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        });
        if (!fallback)
          throw hiringError("TEMPLATE_NOT_FOUND", { template: "not_found" });
        return fallback;
      })();
      const timeZone =
        vacancy.company.timezone || vacancy.tenant?.defaultTimezone || "UTC";
      let expiryDate: Date | null;
      if (explicitExpiry === undefined) {
        const offerExpiryDays = await getOfferExpiryDays(
          actor.tenantId,
          vacancy.companyId,
          tx,
        );
        expiryDate = addUtcDays(
          todayDateOnlyInTimezone(new Date(), timeZone),
          offerExpiryDays,
        );
      } else {
        expiryDate = explicitExpiry;
      }
      const fields = input.fields
        ? (input.fields as Record<string, unknown>)
        : null;
      const offeredSalaryString =
        offeredSalary === undefined ? null : offeredSalary;
      const variables = renderOfferVariables({
        candidateName: candidate.fullName,
        positionTitle: vacancy.position?.title ?? vacancy.title,
        proposedStartDate,
        offeredSalary: offeredSalaryString,
        fields,
      });
      const bodyText = renderTemplate(template.bodyTemplate, variables);
      const offer = await tx.offer.create({
        data: {
          tenantId: actor.tenantId,
          applicationId: application.id,
          templateId: template.id,
          fields: toJsonValue(fields ?? {}),
          offeredSalary: offeredSalaryString,
          proposedStartDate,
          expiryDate,
          status: input.status ?? "DRAFT",
        },
      });
      const document = await createGeneratedDocument(
        {
          tenantId: actor.tenantId,
          companyId: vacancy.companyId,
          documentTypeCode: "OFFER_LETTER",
          entityType: "Offer",
          entityId: offer.id,
          title: "Offer letter",
          fileName: `offer-${offer.id}.txt`,
          mimeType: "text/plain",
          bytes: Buffer.from(bodyText, "utf8"),
          uploadedBy: actor.userId,
        },
        tx,
      );
      const updated = await tx.offer.update({
        where: { id: offer.id },
        data: { documentId: document.id },
        include: {
          application: {
            include: {
              candidate: { select: { id: true, fullName: true } },
              vacancy: true,
            },
          },
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: "OFFER_CREATED",
        entityType: "Offer",
        entityId: offer.id,
        after: {
          offerId: offer.id,
          applicationId: application.id,
          templateId: template.id,
          status: updated.status,
          offeredSalary: offeredSalaryString,
          proposedStartDate: proposedStartDate.toISOString().slice(0, 10),
          expiryDate: expiryDate ? expiryDate.toISOString().slice(0, 10) : null,
          documentId: document.id,
        },
      });
      return maskOfferForActor(actor, updated);
    },
    201,
  );
}

export async function sendOffer(
  actor: ActorContext,
  offerId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<OfferView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(sendOfferSchema, rawInput ?? {});
  const deliveryChannel = input.deliveryChannel;
  if (deliveryChannel === "WHATSAPP") {
    throw hiringError("CHANNEL_DISABLED", {
      deliveryChannel: "whatsapp_disabled",
    });
  }
  const now = new Date();
  return runHiringMutation<OfferView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/hiring/offers/${offerId}/send`,
    rawInput ?? {},
    options,
    async (tx) => {
      if (typeof offerId !== "string" || offerId.trim().length === 0) {
        throw domainError("VALIDATION_FAILED", {
          offerId: "must_not_be_empty",
        });
      }
      const offer = await tx.offer.findUnique({
        where: { id: offerId.trim() },
        include: {
          application: {
            include: {
              candidate: { select: { id: true, fullName: true } },
              vacancy: true,
            },
          },
        },
      });
      if (!offer) throw domainError("NOT_FOUND");
      if (offer.tenantId !== actor.tenantId) {
        throw domainError("TENANT_SCOPE_VIOLATION", {
          offerId: "not_in_tenant",
        });
      }
      const { application } = offer;
      requirePermission(actor, "hris.hiring.offer.manage", {
        tenantId: offer.tenantId,
        companyId: application.vacancy.companyId,
      });
      if (offer.status !== "READY_TO_SEND") {
        throw domainError("CONFLICT_STATE", {
          status: "offer_not_ready_to_send",
        });
      }
      const sendResult = await tx.offer.updateMany({
        where: { id: offer.id, status: "READY_TO_SEND" },
        data: {
          status: "SENT",
          deliveryChannel,
          sentAt: now,
        },
      });
      if (sendResult.count === 0) {
        throw domainError("CONFLICT_STATE", {
          status: "offer_not_ready_to_send",
        });
      }
      const updated = await tx.offer.findUniqueOrThrow({
        where: { id: offer.id },
        include: {
          application: {
            include: {
              candidate: { select: { id: true, fullName: true } },
              vacancy: true,
            },
          },
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: application.vacancy.companyId,
        action: "OFFER_SENT",
        entityType: "Offer",
        entityId: offer.id,
        before: { status: offer.status },
        after: {
          status: updated.status,
          deliveryChannel: updated.deliveryChannel,
          sentAt: now.toISOString(),
        },
      });
      await notifyOfferSent(tx, {
        tenantId: actor.tenantId,
        candidateId: application.candidateId,
        applicationId: application.id,
        offerId: offer.id,
        vacancyTitle: application.vacancy.title,
        deliveryChannel,
      });
      return maskOfferForActor(actor, updated);
    },
  );
}

export async function respondOffer(
  session: PortalCandidateSession,
  tenantCode: string,
  offerId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<OfferView> {
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(respondOfferSchema, rawInput ?? {});
  const targets = [input.response, input.decision, input.status].filter(
    (value): value is "ACCEPTED" | "DECLINED" =>
      value === "ACCEPTED" || value === "DECLINED",
  );
  if (targets.length === 0) {
    throw domainError("VALIDATION_FAILED", { response: "required" });
  }
  if (targets.length > 1) {
    throw domainError("VALIDATION_FAILED", {
      response: "provide_one_response",
    });
  }
  const decision = targets[0];
  const tenant = await resolvePublicTenant(tenantCode, options?.tx);
  assertPortalTenant(session, tenant);
  if (typeof offerId !== "string" || offerId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      offerId: "must_not_be_empty",
    });
  }
  const scopeKey = `POST /api/v1/public/${tenant.code}/offers/${offerId.trim()}/respond`;
  return runHiringMutation<OfferView>(
    {
      tenantId: tenant.id,
      userId: session.userId,
      requestId: options?.requestId,
    },
    scopeKey,
    rawInput ?? {},
    options,
    async (tx) => {
      const candidate = await resolveCandidateForUser(
        tx,
        {
          tenantId: tenant.id,
          userId: session.userId,
          email: session.email,
          name: session.name,
        },
        { create: false, link: false },
      );
      if (!candidate) throw domainError("NOT_FOUND");
      const offer = await tx.offer.findFirst({
        where: {
          id: offerId.trim(),
          tenantId: tenant.id,
          application: {
            tenantId: tenant.id,
            candidateId: candidate.id,
          },
        },
        include: {
          application: {
            include: {
              candidate: { select: { id: true, fullName: true } },
              vacancy: true,
            },
          },
        },
      });
      if (!offer) throw domainError("NOT_FOUND");
      if (offer.status !== "SENT") {
        throw domainError("CONFLICT_STATE", {
          status: "offer_not_pending_response",
        });
      }
      const now = new Date();
      const updatedCount = await tx.offer.updateMany({
        where: { id: offer.id, status: "SENT" },
        data: { status: decision, respondedAt: now },
      });
      if (updatedCount.count === 0) {
        throw domainError("CONFLICT_STATE", {
          status: "offer_not_pending_response",
        });
      }
      const updated = await tx.offer.findUniqueOrThrow({
        where: { id: offer.id },
        include: {
          application: {
            include: {
              candidate: { select: { id: true, fullName: true } },
              vacancy: true,
            },
          },
        },
      });
      const note = redactIdentityText(input.note, [
        candidate.fullName,
        candidate.email,
        candidate.phone,
      ]);
      await writeAudit(tx, {
        tenantId: tenant.id,
        companyId: offer.application.vacancy.companyId,
        actorUserId: session.userId,
        action: "OFFER_RESPONDED",
        entityType: "Offer",
        entityId: offer.id,
        before: { status: offer.status },
        after: {
          status: updated.status,
          respondedAt: now.toISOString(),
        },
        reason: note,
        requestId: options?.requestId ?? null,
      });
      if (decision === "ACCEPTED") {
        await enqueueEvent(tx, {
          tenantId: tenant.id,
          eventType: "candidate.hired",
          aggregateType: "Application",
          aggregateId: offer.applicationId,
          payload: {
            applicationId: offer.applicationId,
            candidateId: offer.application.candidateId,
            vacancyId: offer.application.vacancyId,
            companyId: offer.application.vacancy.companyId,
            offerId: offer.id,
            stage: offer.application.currentStage,
          },
          correlationId: options?.requestId,
        });
      }
      return serializeOfferBase(updated);
    },
  );
}

export async function expireOffers(
  now: Date = new Date(),
  tx?: Prisma.TransactionClient,
): Promise<{ expired: number; offerIds: string[] }> {
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const candidates = await db.offer.findMany({
    where: { status: "SENT", expiryDate: { not: null } },
    include: {
      application: {
        include: {
          vacancy: {
            include: {
              company: { select: { timezone: true } },
              tenant: { select: { defaultTimezone: true } },
            },
          },
        },
      },
    },
    orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
  });
  const expiredIds: string[] = [];
  for (const offer of candidates) {
    if (!offer.expiryDate) continue;
    const timeZone =
      offer.application.vacancy.company.timezone ||
      offer.application.vacancy.tenant?.defaultTimezone ||
      "UTC";
    const today = todayDateOnlyInTimezone(now, timeZone);
    if (offer.expiryDate.getTime() >= today.getTime()) continue;
    const updatedCount = await db.offer.updateMany({
      where: { id: offer.id, status: "SENT" },
      data: { status: "EXPIRED" },
    });
    if (updatedCount.count === 0) continue;
    expiredIds.push(offer.id);
    await writeAudit(db, {
      tenantId: offer.tenantId,
      companyId: offer.application.vacancy.companyId,
      action: "OFFER_EXPIRED",
      entityType: "Offer",
      entityId: offer.id,
      before: { status: "SENT" },
      after: {
        status: "EXPIRED",
        expiryDate: offer.expiryDate.toISOString().slice(0, 10),
      },
      reason: "offer_expiry_job",
    });
    await notifyOfferExpired(db, {
      tenantId: offer.tenantId,
      companyId: offer.application.vacancy.companyId,
      offerId: offer.id,
      applicationId: offer.applicationId,
      vacancyTitle: offer.application.vacancy.title,
      createdByUserId: offer.application.vacancy.createdBy,
    });
  }
  return { expired: expiredIds.length, offerIds: expiredIds };
}
