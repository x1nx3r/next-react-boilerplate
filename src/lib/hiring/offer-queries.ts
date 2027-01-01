import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, hasAny, PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import { maskOfferForActor, type OfferView } from "@/lib/hiring/offers";
import {
  parseCursorParam,
  parseDateParam,
  parseLimitParam,
} from "@/lib/hiring/schemas";

const OFFER_STATUSES = [
  "DRAFT",
  "READY_TO_SEND",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const;

const OFFER_CHANNELS = ["EMAIL", "PORTAL", "WHATSAPP"] as const;

export type ListOffersFilter = {
  applicationId?: string;
  vacancyId?: string;
  candidateId?: string;
  status?: string;
  statuses?: readonly string[];
  channels?: readonly string[];
  candidateName?: string;
  vacancyTitle?: string;
  salaryMin?: number;
  salaryMax?: number;
  startFrom?: string | Date;
  startTo?: string | Date;
  expiryFrom?: string | Date;
  expiryTo?: string | Date;
  sentFrom?: string | Date;
  sentTo?: string | Date;
  sort?: string;
  cursor?: string;
  limit?: number | string;
};

function parseOfferDate(
  value: string | Date | undefined,
  field: string,
): Date | undefined {
  if (value === undefined || value === null) return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
    }
    return value;
  }
  return parseDateParam(value, field);
}

function parseOfferSort(
  raw: string | undefined,
): { key: string; direction: "asc" | "desc" } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const separator = trimmed.lastIndexOf(":");
  const key = separator > 0 ? trimmed.slice(0, separator).trim() : "";
  const direction = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
  const allowed = [
    "candidate",
    "vacancy",
    "status",
    "salary",
    "startDate",
    "expiryDate",
    "channel",
    "sentAt",
    "createdAt",
  ];
  if (!allowed.includes(key) || (direction !== "asc" && direction !== "desc")) {
    throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
  }
  return { key, direction };
}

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
  const vacancyScopeWhere = visibleVacancyWhere(scope);
  const applicationFilter: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: filters.vacancyTitle?.trim()
      ? {
          AND: [
            vacancyScopeWhere,
            {
              title: {
                contains: filters.vacancyTitle.trim().slice(0, 120),
                mode: "insensitive",
              },
            },
          ],
        }
      : vacancyScopeWhere,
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
  if (filters.candidateName?.trim()) {
    applicationFilter.candidate = {
      fullName: {
        contains: filters.candidateName.trim().slice(0, 120),
        mode: "insensitive",
      },
    };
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
  if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
    const statuses: Array<(typeof OFFER_STATUSES)[number]> = [];
    for (const raw of filters.statuses) {
      const status = raw.trim().toUpperCase();
      if (!(OFFER_STATUSES as readonly string[]).includes(status)) {
        throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
      }
      if (!statuses.includes(status as (typeof OFFER_STATUSES)[number])) {
        statuses.push(status as (typeof OFFER_STATUSES)[number]);
      }
    }
    if (statuses.length > 0) where.status = { in: statuses };
  }
  if (Array.isArray(filters.channels) && filters.channels.length > 0) {
    const channels: Array<(typeof OFFER_CHANNELS)[number]> = [];
    for (const raw of filters.channels) {
      const channel = raw.trim().toUpperCase();
      if (!(OFFER_CHANNELS as readonly string[]).includes(channel)) {
        throw domainError("VALIDATION_FAILED", { channel: "invalid_channel" });
      }
      if (!channels.includes(channel as (typeof OFFER_CHANNELS)[number])) {
        channels.push(channel as (typeof OFFER_CHANNELS)[number]);
      }
    }
    if (channels.length > 0) {
      where.deliveryChannel = { in: channels };
    }
  }
  const salaryMin = filters.salaryMin;
  const salaryMax = filters.salaryMax;
  if (salaryMin !== undefined || salaryMax !== undefined) {
    if (!can(actor, "hris.salary.view")) {
      throw domainError("VALIDATION_FAILED", {
        salary: "not_allowed",
      });
    }
    const salary: { gte?: number; lte?: number } = {};
    if (salaryMin !== undefined) {
      if (!Number.isFinite(salaryMin)) {
        throw domainError("VALIDATION_FAILED", { salaryMin: "invalid_number" });
      }
      salary.gte = salaryMin;
    }
    if (salaryMax !== undefined) {
      if (!Number.isFinite(salaryMax)) {
        throw domainError("VALIDATION_FAILED", { salaryMax: "invalid_number" });
      }
      salary.lte = salaryMax;
    }
    where.offeredSalary = salary;
  }
  for (const [field, fromValue, toValue] of [
    ["start", filters.startFrom, filters.startTo],
    ["expiry", filters.expiryFrom, filters.expiryTo],
    ["sent", filters.sentFrom, filters.sentTo],
  ] as const) {
    const gte = parseOfferDate(fromValue, `${field}From`);
    const lte = parseOfferDate(toValue, `${field}To`);
    if (!gte && !lte) continue;
    if (field === "start") {
      where.proposedStartDate = {
        ...(gte ? { gte } : {}),
        ...(lte ? { lte } : {}),
      };
    } else if (field === "expiry") {
      where.expiryDate = {
        ...(gte ? { gte } : {}),
        ...(lte ? { lte } : {}),
      };
    } else {
      where.sentAt = {
        ...(gte ? { gte } : {}),
        ...(lte ? { lte } : {}),
      };
    }
  }
  const sort = parseOfferSort(filters.sort);
  if (sort?.key === "salary" && !can(actor, "hris.salary.view")) {
    throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
  }
  const direction = sort?.direction ?? "desc";
  const orderBy: Prisma.OfferOrderByWithRelationInput[] =
    sort?.key === "candidate"
      ? [
          { application: { candidate: { fullName: direction } } },
          { id: direction },
        ]
      : sort?.key === "vacancy"
        ? [
            { application: { vacancy: { title: direction } } },
            { id: direction },
          ]
        : sort?.key === "status"
          ? [{ status: direction }, { id: direction }]
          : sort?.key === "salary"
            ? [{ offeredSalary: direction }, { id: direction }]
            : sort?.key === "startDate"
              ? [{ proposedStartDate: direction }, { id: direction }]
              : sort?.key === "expiryDate"
                ? [{ expiryDate: direction }, { id: direction }]
                : sort?.key === "channel"
                  ? [{ deliveryChannel: direction }, { id: direction }]
                  : sort?.key === "sentAt"
                    ? [{ sentAt: direction }, { id: direction }]
                    : sort?.key === "createdAt"
                      ? [{ createdAt: direction }, { id: direction }]
                      : [{ createdAt: "desc" }, { id: "desc" }];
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
    orderBy,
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
