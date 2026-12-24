import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  createTalentReviewSchema,
  parsePerformanceInput,
  updateTalentReviewSchema,
  type CreateTalentReviewInput,
  type UpdateTalentReviewInput,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import { serializeTalentReview } from "@/lib/performance/serialize";
const TALENT_REVIEW = "hris.talent.review";
async function resolveCycle(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string | undefined,
): Promise<{ id: string; companyId: string } | null> {
  if (!cycleId) return null;
  const cycle = await tx.performanceCycle.findFirst({
    where: { id: cycleId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (cycle) return cycle;
  const probe = await tx.performanceCycle.findUnique({
    where: { id: cycleId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("VALIDATION_FAILED", { cycleId: "not_found" });
}
async function resolveTalentReview(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  reviewId: string,
) {
  const review = await tx.talentReview.findFirst({
    where: { id: reviewId, tenantId: actor.tenantId },
  });
  if (review) return review;
  const probe = await tx.talentReview.findUnique({
    where: { id: reviewId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}
export async function createTalentReview(
  actor: ActorContext,
  input: CreateTalentReviewInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, TALENT_REVIEW, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(createTalentReviewSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/talent-reviews",
    input,
    rawOptions,
    201,
    async (tx) => {
      if ((actor.companyIds ?? []).length === 0) {
        throw domainError("FORBIDDEN_SCOPE");
      }
      const cycle = await resolveCycle(tx, actor, parsed.cycleId);
      if (!cycle) {
        throw domainError("VALIDATION_FAILED", {
          cycleId: "validation.required",
        });
      }
      if (!(actor.companyIds ?? []).includes(cycle.companyId)) {
        throw domainError("FORBIDDEN_SCOPE");
      }
      const review = await tx.talentReview.create({
        data: {
          tenantId: actor.tenantId,
          cycleId: cycle?.id ?? null,
          name: parsed.name,
          status: "DRAFT",
          placements: toJsonValue(parsed.placements ?? []),
        },
      });
      const serialized = serializeTalentReview(review);
      await writeAudit(tx, {
        ctx: actor,
        companyId: cycle?.companyId ?? null,
        action: "TALENT_REVIEW_CREATED",
        entityType: "TalentReview",
        entityId: review.id,
        after: serialized,
      });
      return serialized;
    },
  );
}
export async function updateTalentReview(
  actor: ActorContext,
  reviewId: string,
  input: UpdateTalentReviewInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, TALENT_REVIEW, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(updateTalentReviewSchema, input);
  return runPerformanceMutation(
    actor,
    `PATCH /api/v1/performance/talent-reviews/${reviewId}`,
    { reviewId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    async (tx) => {
      if ((actor.companyIds ?? []).length === 0) {
        throw domainError("FORBIDDEN_SCOPE");
      }
      const existing = await resolveTalentReview(tx, actor, reviewId);
      if (!existing.cycleId) {
        throw domainError("FORBIDDEN_SCOPE");
      }
      let cycleCompanyId: string | null = null;
      {
        const cycle = await tx.performanceCycle.findFirst({
          where: { id: existing.cycleId, tenantId: actor.tenantId },
          select: { companyId: true },
        });
        if (!cycle) {
          const probe = await tx.performanceCycle.findUnique({
            where: { id: existing.cycleId },
            select: { tenantId: true },
          });
          if (probe && probe.tenantId !== actor.tenantId) {
            throw domainError("TENANT_SCOPE_VIOLATION");
          }
          throw domainError("NOT_FOUND");
        }
        cycleCompanyId = cycle.companyId;
        if (!(actor.companyIds ?? []).includes(cycleCompanyId)) {
          throw domainError("FORBIDDEN_SCOPE");
        }
      }
      const updated = await tx.talentReview.update({
        where: { id: existing.id },
        data: {
          ...(parsed.name !== undefined ? { name: parsed.name } : {}),
          ...(parsed.status !== undefined ? { status: parsed.status } : {}),
          ...(parsed.placements !== undefined
            ? { placements: toJsonValue(parsed.placements) }
            : {}),
        },
      });
      const serialized = serializeTalentReview(updated);
      await writeAudit(tx, {
        ctx: actor,
        companyId: cycleCompanyId,
        action: "TALENT_REVIEW_UPDATED",
        entityType: "TalentReview",
        entityId: existing.id,
        before: serializeTalentReview(existing),
        after: serialized,
      });
      return serialized;
    },
  );
}
