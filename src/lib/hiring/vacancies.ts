import type { Prisma, Vacancy } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  assertActorWritable,
  loadVacancyForActor,
  redactIdentityText,
  requireActorIdentity,
} from "@/lib/hiring/access";
import { getDefaultPipeline } from "@/lib/hiring/config";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import { notifyCandidateStageChanged } from "@/lib/hiring/notify";
import {
  closeVacancySchema,
  createVacancySchema,
  parseWithSchema,
  updateVacancySchema,
  vacancyTransitionSchema,
} from "@/lib/hiring/schemas";
import {
  assertPublishableVacancyConfig,
  normalizePipelineConfig,
  normalizeScorecardConfig,
  vacancyTransitionTarget,
  type PipelineStageConfig,
  type ScorecardCriterionConfig,
} from "@/lib/hiring/state";
export type VacancyView = {
  vacancyId: string;
  tenantId: string;
  companyId: string;
  title: string;
  positionId: string | null;
  orgUnitId: string | null;
  employmentTypeId: string | null;
  headcount: number;
  description: string;
  requirements: string | null;
  hiringManagerEmployeeId: string | null;
  pipelineConfig: PipelineStageConfig[];
  scorecardConfig: ScorecardCriterionConfig[];
  status: string;
  publishedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};
function safePipeline(value: unknown): PipelineStageConfig[] {
  try {
    return normalizePipelineConfig(value);
  } catch {
    return [];
  }
}
function safeScorecard(value: unknown): ScorecardCriterionConfig[] {
  try {
    return normalizeScorecardConfig(value);
  } catch {
    return [];
  }
}
export function serializeVacancy(vacancy: Vacancy): VacancyView {
  return {
    vacancyId: vacancy.id,
    tenantId: vacancy.tenantId,
    companyId: vacancy.companyId,
    title: vacancy.title,
    positionId: vacancy.positionId,
    orgUnitId: vacancy.orgUnitId,
    employmentTypeId: vacancy.employmentTypeId,
    headcount: vacancy.headcount,
    description: vacancy.description,
    requirements: vacancy.requirements,
    hiringManagerEmployeeId: vacancy.hiringManagerEmployeeId,
    pipelineConfig: safePipeline(vacancy.pipelineConfig),
    scorecardConfig: safeScorecard(vacancy.scorecardConfig),
    status: vacancy.status,
    publishedAt: vacancy.publishedAt ? vacancy.publishedAt.toISOString() : null,
    createdBy: vacancy.createdBy,
    createdAt: vacancy.createdAt.toISOString(),
    updatedAt: vacancy.updatedAt.toISOString(),
  };
}
async function loadVacancyCandidateIdentities(
  tx: Prisma.TransactionClient,
  tenantId: string,
  vacancyId: string,
): Promise<string[]> {
  const applications = await tx.application.findMany({
    where: { tenantId, vacancyId },
    select: { candidateId: true },
  });
  const candidateIds = [
    ...new Set(applications.map((application) => application.candidateId)),
  ];
  if (candidateIds.length === 0) return [];
  const candidates = await tx.candidate.findMany({
    where: { tenantId, id: { in: candidateIds } },
    select: { fullName: true, email: true, phone: true },
  });
  return candidates
    .flatMap((candidate) => [
      candidate.fullName,
      candidate.email,
      candidate.phone,
    ])
    .filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
}

async function assertCompanyReference(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  companyId: string,
): Promise<void> {
  const company = await tx.company.findUnique({
    where: { id: companyId },
    select: { tenantId: true, status: true },
  });
  if (!company) {
    throw domainError("VALIDATION_FAILED", { companyId: "invalid_company" });
  }
  if (company.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
  if (company.status !== "ACTIVE") {
    throw domainError("VALIDATION_FAILED", { companyId: "inactive_company" });
  }
}
async function assertPositionReference(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  positionId: string | null | undefined,
): Promise<void> {
  if (!positionId) return;
  const position = await tx.position.findUnique({
    where: { id: positionId },
    select: { tenantId: true },
  });
  if (!position) {
    throw domainError("VALIDATION_FAILED", { positionId: "invalid_position" });
  }
  if (position.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      positionId: "not_in_tenant",
    });
  }
}
async function assertOrgUnitReference(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  orgUnitId: string | null | undefined,
): Promise<void> {
  if (!orgUnitId) return;
  const unit = await tx.organizationUnit.findUnique({
    where: { id: orgUnitId },
    select: { tenantId: true },
  });
  if (!unit) {
    throw domainError("VALIDATION_FAILED", { orgUnitId: "invalid_org_unit" });
  }
  if (unit.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      orgUnitId: "not_in_tenant",
    });
  }
}

async function assertPositionOrgUnitMatch(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  positionId: string | null | undefined,
  orgUnitId: string | null | undefined,
): Promise<void> {
  if (!positionId || !orgUnitId) return;
  const [position, unit] = await Promise.all([
    tx.position.findUnique({
      where: { id: positionId },
      select: { tenantId: true, companyId: true, orgUnitId: true },
    }),
    tx.organizationUnit.findUnique({
      where: { id: orgUnitId },
      select: { id: true, tenantId: true, companyId: true },
    }),
  ]);
  if (
    !position ||
    !unit ||
    position.tenantId !== actor.tenantId ||
    unit.tenantId !== actor.tenantId
  ) {
    return;
  }
  if (
    (position.orgUnitId !== null && position.orgUnitId !== unit.id) ||
    (position.companyId !== null && position.companyId !== unit.companyId)
  ) {
    throw domainError("VALIDATION_FAILED", {
      positionId: "invalid_position",
    });
  }
}
async function assertEmploymentTypeReference(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employmentTypeId: string | null | undefined,
): Promise<void> {
  if (!employmentTypeId) return;
  const master = await tx.masterValue.findUnique({
    where: { id: employmentTypeId },
    select: { tenantId: true, type: true, active: true },
  });
  if (!master) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "invalid_employment_type",
    });
  }
  if (master.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      employmentTypeId: "not_in_tenant",
    });
  }
  if (master.type !== "EMPLOYMENT_TYPE" || !master.active) {
    throw domainError("VALIDATION_FAILED", {
      employmentTypeId: "invalid_employment_type",
    });
  }
}
async function assertHiringManagerReference(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string | null | undefined,
): Promise<void> {
  if (!employeeId) return;
  const employee = await tx.employee.findUnique({
    where: { id: employeeId },
    select: { tenantId: true },
  });
  if (!employee) {
    throw domainError("VALIDATION_FAILED", {
      hiringManagerEmployeeId: "invalid_employee",
    });
  }
  if (employee.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      hiringManagerEmployeeId: "not_in_tenant",
    });
  }
}
/**
 * Creates a DRAFT vacancy with tenant-checked references, a default pipeline
 * from HIRING.default_pipeline when omitted, and audit VACANCY_CREATED.
 */
export async function createVacancy(
  actor: ActorContext,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<VacancyView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(createVacancySchema, rawInput);
  return runHiringMutation<VacancyView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "POST /api/v1/hiring/vacancies",
    rawInput,
    options,
    async (tx) => {
      requirePermission(actor, "hris.hiring.vacancy.edit", {
        tenantId: actor.tenantId,
        companyId: input.companyId,
      });
      await assertCompanyReference(tx, actor, input.companyId);
      await assertPositionReference(tx, actor, input.positionId);
      await assertOrgUnitReference(tx, actor, input.orgUnitId);
      await assertPositionOrgUnitMatch(
        tx,
        actor,
        input.positionId,
        input.orgUnitId,
      );
      await assertEmploymentTypeReference(tx, actor, input.employmentTypeId);
      await assertHiringManagerReference(
        tx,
        actor,
        input.hiringManagerEmployeeId,
      );
      const pipeline =
        input.pipelineConfig !== undefined
          ? normalizePipelineConfig(input.pipelineConfig)
          : await getDefaultPipeline(actor.tenantId, tx);
      const scorecard =
        input.scorecardConfig !== undefined
          ? normalizeScorecardConfig(input.scorecardConfig)
          : [];
      const vacancy = await tx.vacancy.create({
        data: {
          tenantId: actor.tenantId,
          companyId: input.companyId,
          title: input.title,
          positionId: input.positionId ?? null,
          orgUnitId: input.orgUnitId ?? null,
          employmentTypeId: input.employmentTypeId ?? null,
          headcount: input.headcount ?? 1,
          description: input.description,
          requirements: input.requirements ?? null,
          hiringManagerEmployeeId: input.hiringManagerEmployeeId ?? null,
          pipelineConfig: toJsonValue(pipeline),
          scorecardConfig: toJsonValue(scorecard),
          status: "DRAFT",
          createdBy: actor.userId,
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: vacancy.companyId,
        action: "VACANCY_CREATED",
        entityType: "Vacancy",
        entityId: vacancy.id,
        after: {
          vacancyId: vacancy.id,
          companyId: vacancy.companyId,
          title: vacancy.title,
          status: vacancy.status,
          pipelineConfig: pipeline.map((stage) => stage.key),
        },
      });
      return serializeVacancy(vacancy);
    },
    201,
  );
}
/**
 * Updates vacancy content and configuration while the vacancy is not closed
 * or archived. References are tenant-checked and audit VACANCY_UPDATED is
 * written with before/after snapshots.
 */
export async function updateVacancy(
  actor: ActorContext,
  vacancyId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<VacancyView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(updateVacancySchema, rawInput);
  return runHiringMutation<VacancyView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `PATCH /api/v1/hiring/vacancies/${vacancyId}`,
    rawInput,
    options,
    async (tx) => {
      const vacancy = await loadVacancyForActor<Vacancy>(tx, actor, vacancyId);
      requirePermission(actor, "hris.hiring.vacancy.edit", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (vacancy.status === "CLOSED" || vacancy.status === "ARCHIVED") {
        throw domainError("CONFLICT_STATE", {
          status: "vacancy_not_editable",
        });
      }
      if (input.positionId !== undefined) {
        await assertPositionReference(tx, actor, input.positionId);
      }
      if (input.orgUnitId !== undefined) {
        await assertOrgUnitReference(tx, actor, input.orgUnitId);
      }
      if (input.positionId !== undefined || input.orgUnitId !== undefined) {
        const nextPositionId =
          input.positionId !== undefined
            ? input.positionId
            : vacancy.positionId;
        const nextOrgUnitId =
          input.orgUnitId !== undefined ? input.orgUnitId : vacancy.orgUnitId;
        await assertPositionOrgUnitMatch(
          tx,
          actor,
          nextPositionId,
          nextOrgUnitId,
        );
      }
      if (input.employmentTypeId !== undefined) {
        await assertEmploymentTypeReference(tx, actor, input.employmentTypeId);
      }
      if (input.hiringManagerEmployeeId !== undefined) {
        await assertHiringManagerReference(
          tx,
          actor,
          input.hiringManagerEmployeeId,
        );
      }
      const data: Prisma.VacancyUncheckedUpdateInput = {};
      if (input.title !== undefined) data.title = input.title;
      if (input.positionId !== undefined) data.positionId = input.positionId;
      if (input.orgUnitId !== undefined) data.orgUnitId = input.orgUnitId;
      if (input.employmentTypeId !== undefined) {
        data.employmentTypeId = input.employmentTypeId;
      }
      if (input.headcount !== undefined) data.headcount = input.headcount;
      if (input.description !== undefined) data.description = input.description;
      if (input.requirements !== undefined) {
        data.requirements = input.requirements;
      }
      if (input.hiringManagerEmployeeId !== undefined) {
        data.hiringManagerEmployeeId = input.hiringManagerEmployeeId;
      }
      if (input.pipelineConfig !== undefined) {
        data.pipelineConfig = toJsonValue(
          normalizePipelineConfig(input.pipelineConfig),
        );
      }
      if (input.scorecardConfig !== undefined) {
        data.scorecardConfig = toJsonValue(
          normalizeScorecardConfig(input.scorecardConfig),
        );
      }
      if (Object.keys(data).length === 0) {
        return serializeVacancy(vacancy);
      }
      const before = serializeVacancy(vacancy);
      const updated = await tx.vacancy.update({
        where: { id: vacancy.id },
        data,
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: updated.companyId,
        action: "VACANCY_UPDATED",
        entityType: "Vacancy",
        entityId: updated.id,
        before,
        after: serializeVacancy(updated),
      });
      return serializeVacancy(updated);
    },
  );
}
async function transitionVacancy<T extends VacancyView>(
  actor: ActorContext,
  vacancyId: string,
  options: HiringMutationOptions | undefined,
  scopeKey: string,
  payload: unknown,
  run: (tx: Prisma.TransactionClient, vacancy: Vacancy) => Promise<T>,
): Promise<T> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  return runHiringMutation(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    scopeKey,
    payload,
    options,
    async (tx) => {
      const vacancy = await loadVacancyForActor<Vacancy>(tx, actor, vacancyId);
      requirePermission(actor, "hris.hiring.vacancy.edit", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      return run(tx, vacancy);
    },
  );
}
export async function publishVacancy(
  actor: ActorContext,
  vacancyId: string,
  rawInput: unknown = {},
  options?: HiringMutationOptions,
) {
  const input = parseWithSchema(vacancyTransitionSchema, rawInput ?? {});
  return transitionVacancy(
    actor,
    vacancyId,
    options,
    `POST /api/v1/hiring/vacancies/${vacancyId}/publish`,
    rawInput ?? {},
    async (tx, vacancy) => {
      const target = vacancyTransitionTarget(vacancy.status, "PUBLISH");
      if (!target) {
        throw domainError("CONFLICT_STATE", {
          status: `cannot_publish_from_${vacancy.status.toLowerCase()}`,
        });
      }
      assertPublishableVacancyConfig(
        vacancy.pipelineConfig,
        vacancy.scorecardConfig,
      );
      const candidateIdentities = await loadVacancyCandidateIdentities(
        tx,
        vacancy.tenantId,
        vacancy.id,
      );
      const updated = await tx.vacancy.update({
        where: { id: vacancy.id },
        data: {
          status: target,
          publishedAt: vacancy.publishedAt ?? new Date(),
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: updated.companyId,
        action: "VACANCY_PUBLISHED",
        entityType: "Vacancy",
        entityId: updated.id,
        before: {
          status: vacancy.status,
          publishedAt: vacancy.publishedAt
            ? vacancy.publishedAt.toISOString()
            : null,
        },
        after: {
          status: updated.status,
          publishedAt: updated.publishedAt
            ? updated.publishedAt.toISOString()
            : null,
        },
        reason: redactIdentityText(input.reason, candidateIdentities),
      });
      return serializeVacancy(updated);
    },
  );
}
export async function holdVacancy(
  actor: ActorContext,
  vacancyId: string,
  rawInput: unknown = {},
  options?: HiringMutationOptions,
) {
  const input = parseWithSchema(vacancyTransitionSchema, rawInput ?? {});
  return transitionVacancy(
    actor,
    vacancyId,
    options,
    `POST /api/v1/hiring/vacancies/${vacancyId}/hold`,
    rawInput ?? {},
    async (tx, vacancy) => {
      const target = vacancyTransitionTarget(vacancy.status, "HOLD");
      if (!target) {
        throw domainError("CONFLICT_STATE", {
          status: `cannot_hold_from_${vacancy.status.toLowerCase()}`,
        });
      }
      const candidateIdentities = await loadVacancyCandidateIdentities(
        tx,
        vacancy.tenantId,
        vacancy.id,
      );
      const updated = await tx.vacancy.update({
        where: { id: vacancy.id },
        data: { status: target },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: updated.companyId,
        action: "VACANCY_HELD",
        entityType: "Vacancy",
        entityId: updated.id,
        before: { status: vacancy.status },
        after: { status: updated.status },
        reason: redactIdentityText(input.reason, candidateIdentities),
      });
      return serializeVacancy(updated);
    },
  );
}
export async function closeVacancy(
  actor: ActorContext,
  vacancyId: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
) {
  const input = parseWithSchema(closeVacancySchema, rawInput ?? {});
  const mode = input.activeApplications ?? "HOLD";
  return transitionVacancy(
    actor,
    vacancyId,
    options,
    `POST /api/v1/hiring/vacancies/${vacancyId}/close`,
    rawInput ?? {},
    async (tx, vacancy) => {
      const target = vacancyTransitionTarget(vacancy.status, "CLOSE");
      if (!target) {
        throw domainError("CONFLICT_STATE", {
          status: `cannot_close_from_${vacancy.status.toLowerCase()}`,
        });
      }
      const activeApplications = await tx.application.findMany({
        where: {
          tenantId: vacancy.tenantId,
          vacancyId: vacancy.id,
          status: "IN_PROGRESS",
        },
        orderBy: [{ appliedAt: "asc" }, { id: "asc" }],
      });
      const candidateIdentities = await loadVacancyCandidateIdentities(
        tx,
        vacancy.tenantId,
        vacancy.id,
      );
      let rejectedApplications = 0;
      if (mode === "REJECT") {
        for (const application of activeApplications) {
          const candidateIdentity = await tx.candidate.findFirst({
            where: { id: application.candidateId, tenantId: vacancy.tenantId },
            select: { fullName: true, email: true, phone: true },
          });
          const updatedApplication = await tx.application.update({
            where: { id: application.id },
            data: { status: "REJECTED" },
          });
          rejectedApplications += 1;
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
              stage: updatedApplication.currentStage,
              status: updatedApplication.status,
            },
            reason: redactIdentityText(input.reason, [
              candidateIdentity?.fullName,
              candidateIdentity?.email,
              candidateIdentity?.phone,
            ]),
          });
          await notifyCandidateStageChanged(tx, {
            tenantId: vacancy.tenantId,
            candidateId: application.candidateId,
            applicationId: application.id,
            vacancyTitle: vacancy.title,
            stage: application.currentStage,
            status: "REJECTED",
          });
        }
      }
      const updated = await tx.vacancy.update({
        where: { id: vacancy.id },
        data: { status: target },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: updated.companyId,
        action: "VACANCY_CLOSED",
        entityType: "Vacancy",
        entityId: updated.id,
        before: { status: vacancy.status },
        after: {
          status: updated.status,
          activeApplications: mode,
          rejectedApplications,
        },
        reason: redactIdentityText(input.reason, candidateIdentities),
      });
      return {
        ...serializeVacancy(updated),
        activeApplicationsMode: mode,
        rejectedApplications,
      };
    },
  );
}
export async function archiveVacancy(
  actor: ActorContext,
  vacancyId: string,
  rawInput: unknown = {},
  options?: HiringMutationOptions,
) {
  const input = parseWithSchema(vacancyTransitionSchema, rawInput ?? {});
  return transitionVacancy(
    actor,
    vacancyId,
    options,
    `POST /api/v1/hiring/vacancies/${vacancyId}/archive`,
    rawInput ?? {},
    async (tx, vacancy) => {
      const target = vacancyTransitionTarget(vacancy.status, "ARCHIVE");
      if (!target) {
        throw domainError("CONFLICT_STATE", {
          status: `cannot_archive_from_${vacancy.status.toLowerCase()}`,
        });
      }
      const candidateIdentities = await loadVacancyCandidateIdentities(
        tx,
        vacancy.tenantId,
        vacancy.id,
      );
      const updated = await tx.vacancy.update({
        where: { id: vacancy.id },
        data: { status: target },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: updated.companyId,
        action: "VACANCY_ARCHIVED",
        entityType: "Vacancy",
        entityId: updated.id,
        before: { status: vacancy.status },
        after: { status: updated.status },
        reason: redactIdentityText(input.reason, candidateIdentities),
      });
      return serializeVacancy(updated);
    },
  );
}
