import type { Application } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import { enqueueEvent } from "@/lib/platform/outbox";
import {
  assertActorWritable,
  loadApplicationForActor,
  redactIdentityText,
  requireActorIdentity,
  resolveHiringScope,
} from "@/lib/hiring/access";
import {
  assertPortalTenant,
  resolveCandidateForUser,
} from "@/lib/hiring/candidates";
import { getHiringSources } from "@/lib/hiring/config";
import { hiringError } from "@/lib/hiring/errors";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import { notifyCandidateStageChanged } from "@/lib/hiring/notify";
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import {
  moveApplicationStageSchema,
  parseWithSchema,
  submitApplicationSchema,
} from "@/lib/hiring/schemas";
import { evaluateStageMove, firstStageKey } from "@/lib/hiring/state";
import { resolvePublicTenant } from "@/lib/hiring/vacancy-queries";
export type ApplicationView = {
  applicationId: string;
  tenantId: string;
  vacancyId: string;
  candidateId: string;
  currentStage: string;
  status: string;
  source: string | null;
  sourceDetail: string | null;
  appliedAt: string;
  updatedAt: string;
};
function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
/**
 * Translates the database partial unique index violation
 * (`applications_one_active_per_candidate_vacancy`) into the documented
 * DUPLICATE_APPLICATION conflict when concurrent submissions race past the
 * pre-check. Any other error is returned unchanged.
 */
export function translateApplicationCreateError(error: unknown): unknown {
  if (isPrismaUniqueViolation(error)) {
    return hiringError("DUPLICATE_APPLICATION", {
      vacancyId: "duplicate_application",
    });
  }
  return error;
}
/**
 * Replays a stored idempotent response after a concurrent same-key request
 * lost a database race before withIdempotency could catch its unique
 * violation (for example, the application/candidate insert conflict). Returns
 * null when no live idempotency row exists for the key.
 */
async function readIdempotentReplay<T>(params: {
  tenantId: string;
  scopeKey: string;
  key: string;
  requestHash: string;
}): Promise<T | null> {
  const row = await getPlatformPrisma().idempotencyKey.findUnique({
    where: {
      tenantId_scopeKey_key: {
        tenantId: params.tenantId,
        scopeKey: params.scopeKey,
        key: params.key,
      },
    },
  });
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  if (row.requestHash !== params.requestHash) {
    throw domainError("IDEMPOTENCY_CONFLICT");
  }
  return row.responseBody as unknown as T;
}
function serializeApplication(application: Application): ApplicationView {
  return {
    applicationId: application.id,
    tenantId: application.tenantId,
    vacancyId: application.vacancyId,
    candidateId: application.candidateId,
    currentStage: application.currentStage,
    status: application.status,
    source: application.source,
    sourceDetail: application.sourceDetail,
    appliedAt: application.appliedAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
  };
}
/**
 * Candidate apply entry point. Requires an OPEN vacancy, one active
 * (IN_PROGRESS) application per candidate+vacancy and a source from the
 * configured HIRING.sources list. Stores the candidate profile snapshot and
 * audits APPLICATION_CREATED.
 */
export async function submitApplication(
  session: PortalCandidateSession,
  tenantCode: string,
  vacancyId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<ApplicationView> {
  const input = parseWithSchema(submitApplicationSchema, rawInput ?? {});
  const tenant = await resolvePublicTenant(tenantCode, options?.tx);
  assertPortalTenant(session, tenant);
  if (typeof vacancyId !== "string" || vacancyId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      vacancyId: "must_not_be_empty",
    });
  }
  const targetVacancyId = vacancyId.trim();
  const identity = {
    tenantId: tenant.id,
    userId: session.userId,
    requestId: options?.requestId,
  };
  const scopeKey = `POST /api/v1/public/${tenant.code}/vacancies/${targetVacancyId}/apply`;
  const payload = rawInput ?? {};
  const run = () =>
    runHiringMutation<ApplicationView>(
      identity,
      scopeKey,
      payload,
      options,
      async (tx) => {
        const vacancy = await tx.vacancy.findFirst({
          where: { id: targetVacancyId, tenantId: tenant.id },
        });
        if (!vacancy) throw domainError("NOT_FOUND");
        if (vacancy.status !== "OPEN") {
          throw hiringError("VACANCY_CLOSED", { vacancyId: "not_open" });
        }
        const sources = await getHiringSources(
          tenant.id,
          vacancy.companyId,
          tx,
        );
        const source = (
          input.source && input.source.trim().length > 0
            ? input.source
            : "CAREER_PORTAL"
        )
          .trim()
          .toUpperCase();
        if (!sources.includes(source)) {
          throw domainError("VALIDATION_FAILED", {
            source: "invalid_source",
          });
        }
        const candidate = await resolveCandidateForUser(tx, {
          tenantId: tenant.id,
          userId: session.userId,
          email: session.email,
          name: session.name,
        });
        if (!candidate) throw domainError("NOT_FOUND");
        const duplicate = await tx.application.findFirst({
          where: {
            tenantId: tenant.id,
            vacancyId: vacancy.id,
            candidateId: candidate.id,
            status: "IN_PROGRESS",
          },
          select: { id: true },
        });
        if (duplicate) {
          throw hiringError("DUPLICATE_APPLICATION", {
            vacancyId: "duplicate_application",
          });
        }
        const firstStage = firstStageKey(vacancy.pipelineConfig);
        const snapshot = {
          fullName: candidate.fullName,
          email: candidate.email,
          phone: candidate.phone,
          profile: candidate.profile ?? null,
          source,
        };
        let application: Application;
        try {
          application = await tx.application.create({
            data: {
              tenantId: tenant.id,
              vacancyId: vacancy.id,
              candidateId: candidate.id,
              currentStage: firstStage,
              status: "IN_PROGRESS",
              source,
              sourceDetail:
                input.sourceDetail && input.sourceDetail.trim().length > 0
                  ? input.sourceDetail.trim()
                  : null,
              snapshot: toJsonValue(snapshot),
              appliedAt: new Date(),
            },
          });
        } catch (error) {
          throw translateApplicationCreateError(error);
        }
        await writeAudit(tx, {
          tenantId: tenant.id,
          companyId: vacancy.companyId,
          actorUserId: session.userId,
          action: "APPLICATION_CREATED",
          entityType: "Application",
          entityId: application.id,
          after: {
            applicationId: application.id,
            vacancyId: vacancy.id,
            candidateId: candidate.id,
            currentStage: firstStage,
            status: "IN_PROGRESS",
            source,
          },
          requestId: options?.requestId ?? null,
        });
        return serializeApplication(application);
      },
      201,
    );
  const idempotencyKey = options?.idempotencyKey?.trim();
  const replayParams =
    idempotencyKey && !options?.tx
      ? {
          tenantId: tenant.id,
          scopeKey: options?.scopeKey ?? scopeKey,
          key: idempotencyKey,
          requestHash: hashRequest({
            actorUserId: session.userId,
            payload,
          }),
        }
      : null;
  const tryReplay = async (): Promise<ApplicationView | null> =>
    replayParams ? readIdempotentReplay<ApplicationView>(replayParams) : null;
  try {
    return await run();
  } catch (error) {
    const replayed = await tryReplay();
    if (replayed) return replayed;
    if (isPrismaUniqueViolation(error) && !options?.tx) {
      try {
        return await run();
      } catch (retryError) {
        const retryReplay = await tryReplay();
        if (retryReplay) return retryReplay;
        throw translateApplicationCreateError(retryError);
      }
    }
    throw translateApplicationCreateError(error);
  }
}
/**
 * Moves an application along the vacancy pipeline. Requires
 * hris.hiring.application.manage in company scope or the assigned hiring
 * manager. Enforces the stage machine, requires an ACCEPTED offer before
 * HIRED, audits before/after and enqueues candidate.hired on HIRED.
 */
export async function moveApplicationStage(
  actor: ActorContext,
  applicationId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<ApplicationView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(moveApplicationStageSchema, rawInput ?? {});
  const targets = [input.stage, input.toStage, input.status].filter(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
  if (targets.length === 0) {
    throw domainError("VALIDATION_FAILED", { stage: "required" });
  }
  if (targets.length > 1) {
    throw domainError("VALIDATION_FAILED", { stage: "provide_one_target" });
  }
  const target = targets[0];
  return runHiringMutation<ApplicationView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/hiring/applications/${applicationId}/stage`,
    rawInput ?? {},
    options,
    async (tx) => {
      const application = await loadApplicationForActor<Application>(
        tx,
        actor,
        applicationId,
      );
      const vacancy = await tx.vacancy.findUnique({
        where: { id: application.vacancyId },
      });
      if (!vacancy || vacancy.tenantId !== actor.tenantId) {
        throw domainError("NOT_FOUND");
      }
      const resource = {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      };
      let allowed = can(actor, "hris.hiring.application.manage", resource);
      if (!allowed && actor.permissions.has("hris.hiring.vacancy.read")) {
        const scope = await resolveHiringScope(actor, tx);
        if (
          !scope.companyScoped &&
          scope.actorEmployeeId &&
          vacancy.hiringManagerEmployeeId === scope.actorEmployeeId
        ) {
          allowed = true;
        }
      }
      if (!allowed) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Missing permission hris.hiring.application.manage or hiring manager assignment",
        );
      }
      const decision = evaluateStageMove({
        pipeline: vacancy.pipelineConfig,
        currentStage: application.currentStage,
        currentStatus: application.status,
        target,
        reason: input.reason,
      });
      if (decision.requiresAcceptedOffer) {
        const acceptedOffer = await tx.offer.findFirst({
          where: {
            tenantId: actor.tenantId,
            applicationId: application.id,
            status: "ACCEPTED",
          },
          select: { id: true },
        });
        if (!acceptedOffer) {
          throw hiringError("STAGE_TRANSITION_INVALID", {
            stage: "accepted_offer_required",
          });
        }
      }
      const moved = await tx.application.updateMany({
        where: {
          id: application.id,
          tenantId: actor.tenantId,
          currentStage: application.currentStage,
          status: application.status,
        },
        data: {
          currentStage: decision.nextStage,
          status: decision.nextStatus,
        },
      });
      if (moved.count !== 1) {
        throw domainError("CONFLICT_STATE", {
          applicationId: "stale_stage",
        });
      }
      const updated = await tx.application.findUniqueOrThrow({
        where: { id: application.id },
      });
      const candidateIdentity = await tx.candidate.findFirst({
        where: { id: application.candidateId, tenantId: actor.tenantId },
        select: { fullName: true, email: true, phone: true },
      });
      const reason = redactIdentityText(input.reason, [
        candidateIdentity?.fullName,
        candidateIdentity?.email,
        candidateIdentity?.phone,
      ]);
      await writeAudit(tx, {
        ctx: actor,
        companyId: vacancy.companyId,
        action: "APPLICATION_STAGE_CHANGED",
        entityType: "Application",
        entityId: application.id,
        before: {
          stage: application.currentStage,
          status: application.status,
        },
        after: {
          stage: updated.currentStage,
          status: updated.status,
        },
        reason,
      });
      if (decision.enqueueHired) {
        await enqueueEvent(tx, {
          tenantId: actor.tenantId,
          eventType: "candidate.hired",
          aggregateType: "Application",
          aggregateId: application.id,
          payload: {
            applicationId: application.id,
            candidateId: application.candidateId,
            vacancyId: vacancy.id,
            companyId: vacancy.companyId,
            stage: decision.nextStage,
          },
          correlationId: actor.requestId,
        });
      }
      await notifyCandidateStageChanged(tx, {
        tenantId: actor.tenantId,
        candidateId: application.candidateId,
        applicationId: application.id,
        vacancyTitle: vacancy.title,
        stage: decision.nextStage,
        status: decision.nextStatus,
      });
      return serializeApplication(updated);
    },
  );
}
