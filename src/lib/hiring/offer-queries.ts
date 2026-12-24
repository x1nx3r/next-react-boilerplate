import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { hasAny, PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import { maskOfferForActor, type OfferView } from "@/lib/hiring/offers";
import { parseCursorParam, parseLimitParam } from "@/lib/hiring/schemas";

const OFFER_STATUSES = [
  "DRAFT",
  "READY_TO_SEND",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const;

export type ListOffersFilter = {
  applicationId?: string;
  vacancyId?: string;
  candidateId?: string;
  status?: string;
  cursor?: string;
  limit?: number | string;
};

function assertOfferReader(actor: ActorContext): void {
  if (
    !hasAny(actor, ["hris.hiring.offer.manage", "hris.hiring.candidate.read"])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission to read offers",
    );
  }
}

function resolveLimit(value: number | string | undefined): number {
  if (typeof value === "string") return parseLimitParam(value, 20, 100);
  if (value === undefined) return 20;
  if (!Number.isFinite(value) || Math.trunc(value) < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(Math.trunc(value), 100);
}

const OFFER_INCLUDE = {
  application: {
    include: {
      candidate: { select: { id: true, fullName: true } },
      vacancy: true,
    },
  },
} satisfies Prisma.OfferInclude;

export async function listOffers(
  actor: ActorContext,
  filters: ListOffersFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: OfferView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  assertOfferReader(actor);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const scope = await resolveHiringScope(actor, tx);
  const applicationFilter: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: visibleVacancyWhere(scope),
  };
  if (filters.applicationId && filters.applicationId.trim().length > 0) {
    applicationFilter.id = filters.applicationId.trim();
  }
  if (filters.vacancyId && filters.vacancyId.trim().length > 0) {
    applicationFilter.vacancyId = filters.vacancyId.trim();
  }
  if (filters.candidateId && filters.candidateId.trim().length > 0) {
    applicationFilter.candidateId = filters.candidateId.trim();
  }
  const where: Prisma.OfferWhereInput = {
    tenantId: actor.tenantId,
    application: applicationFilter,
  };
  if (filters.status && filters.status.trim().length > 0) {
    const status = filters.status.trim().toUpperCase();
    if (!(OFFER_STATUSES as readonly string[]).includes(status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    where.status = status as (typeof OFFER_STATUSES)[number];
  }
  const limit = resolveLimit(filters.limit);
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.offer.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.offer.findMany({
    where,
    include: OFFER_INCLUDE,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return {
    data: page.map((row) => maskOfferForActor(actor, row)),
    nextCursor,
  };
}

export async function getOffer(
  actor: ActorContext,
  offerId: string,
  tx?: Prisma.TransactionClient,
): Promise<OfferView> {
  requireActorIdentity(actor);
  assertOfferReader(actor);
  if (typeof offerId !== "string" || offerId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { offerId: "must_not_be_empty" });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const offer = await db.offer.findUnique({
    where: { id: offerId.trim() },
    include: OFFER_INCLUDE,
  });
  if (!offer) throw domainError("NOT_FOUND");
  if (offer.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      offerId: "not_in_tenant",
    });
  }
  await assertVacancyInScope(actor, offer.application.vacancy, tx);
  return maskOfferForActor(actor, offer);
}
