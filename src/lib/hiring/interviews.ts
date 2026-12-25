import type {
  Application,
  Interview,
  InterviewInterviewer,
  Prisma,
  Scorecard,
  Vacancy,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  can,
  PermissionError,
  requirePermission,
} from "@/lib/identity/authorize";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import {
  assertActorWritable,
  loadApplicationForActor,
  redactIdentityText,
  requireActorIdentity,
} from "@/lib/hiring/access";
import { hiringError } from "@/lib/hiring/errors";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import { notifyInterviewEvent } from "@/lib/hiring/notify";
import {
  assertNoPrototypeKeys,
  cancelInterviewSchema,
  parseDateTimeValue,
  parseWithSchema,
  scheduleInterviewSchema,
  submitScorecardSchema,
  updateInterviewSchema,
} from "@/lib/hiring/schemas";
import {
  normalizeScorecardConfig,
  type ScorecardCriterionConfig,
} from "@/lib/hiring/state";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

const ACTIVE_EMPLOYEE_STATUSES = new Set(["ACTIVE", "PROBATION"]);
const HOUR_MS = 60 * 60 * 1000;
const CONFLICT_LOOKBACK_MS = 24 * HOUR_MS;

export type InterviewConflictWarning = {
  code: "INTERVIEWER_CONFLICT";
  interviewerEmployeeId: string;
  interviewId: string;
  scheduledAt: string;
  durationMinutes: number;
};

export type InterviewView = {
  interviewId: string;
  tenantId: string;
  applicationId: string;
  vacancyId: string;
  vacancyTitle: string;
  companyId: string;
  candidateId: string;
  candidateName: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  locationOrUrl: string | null;
  status: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  interviewerEmployeeIds: string[];
  scorecards?: ScorecardView[];
  warnings?: InterviewConflictWarning[];
};

export type ScorecardView = {
  scorecardId: string;
  interviewId: string;
  interviewerEmployeeId: string;
  scores: unknown;
  recommendation: string;
  notes: string | null;
  status: string;
  version: number;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InterviewMutationOptions = HiringMutationOptions & {
  now?: Date;
};

type InterviewWithRelations = Interview & {
  interviewers: InterviewInterviewer[];
  scorecards?: Scorecard[];
};

function safeJson(value: Prisma.JsonValue | null): unknown {
  return value ?? null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function interviewAuditSnapshot(
  interview: Pick<
    Interview,
    | "id"
    | "applicationId"
    | "scheduledAt"
    | "durationMinutes"
    | "mode"
    | "locationOrUrl"
    | "status"
  >,
  interviewerEmployeeIds: readonly string[],
): Record<string, unknown> {
  return {
    interviewId: interview.id,
    applicationId: interview.applicationId,
    scheduledAt: interview.scheduledAt.toISOString(),
    durationMinutes: interview.durationMinutes,
    mode: interview.mode,
    locationOrUrl: interview.locationOrUrl,
    status: interview.status,
    interviewerEmployeeIds: [...interviewerEmployeeIds],
  };
}

function serializeScorecard(scorecard: Scorecard): ScorecardView {
  return {
    scorecardId: scorecard.id,
    interviewId: scorecard.interviewId,
    interviewerEmployeeId: scorecard.interviewerEmployeeId,
    scores: safeJson(scorecard.scores),
    recommendation: scorecard.recommendation,
    notes: scorecard.notes,
    status: scorecard.status,
    version: scorecard.version,
    submittedAt: scorecard.submittedAt
      ? scorecard.submittedAt.toISOString()
      : null,
    createdAt: scorecard.createdAt.toISOString(),
    updatedAt: scorecard.updatedAt.toISOString(),
  };
}

export function serializeInterview(
  interview: InterviewWithRelations,
  extras: {
    vacancy: Vacancy;
    candidateId: string;
    candidateName: string;
  },
  warnings?: InterviewConflictWarning[],
): InterviewView {
  const view: InterviewView = {
    interviewId: interview.id,
    tenantId: interview.tenantId,
    applicationId: interview.applicationId,
    vacancyId: extras.vacancy.id,
    vacancyTitle: extras.vacancy.title,
    companyId: extras.vacancy.companyId,
    candidateId: extras.candidateId,
    candidateName: extras.candidateName,
    scheduledAt: interview.scheduledAt.toISOString(),
    durationMinutes: interview.durationMinutes,
    mode: interview.mode,
    locationOrUrl: interview.locationOrUrl,
    status: interview.status,
    createdBy: interview.createdBy,
    createdAt: interview.createdAt.toISOString(),
    updatedAt: interview.updatedAt.toISOString(),
    interviewerEmployeeIds: interview.interviewers.map((row) => row.employeeId),
  };
  if (interview.scorecards) {
    view.scorecards = interview.scorecards.map(serializeScorecard);
  }
  if (warnings !== undefined) view.warnings = warnings;
  return view;
}

interface InterviewContext {
  interview: Interview & { interviewers: InterviewInterviewer[] };
  application: Application;
  vacancy: Vacancy;
  candidateName: string;
  candidateEmail: string | null;
  candidatePhone: string | null;
}

async function loadInterviewContext(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  interviewId: string,
): Promise<InterviewContext> {
  if (typeof interviewId !== "string" || interviewId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      interviewId: "must_not_be_empty",
    });
  }
  const interview = await tx.interview.findUnique({
    where: { id: interviewId.trim() },
    include: { interviewers: true },
  });
  if (!interview) throw domainError("NOT_FOUND");
  if (interview.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      interviewId: "not_in_tenant",
    });
  }
  const application = await loadApplicationForActor<Application>(
    tx,
    actor,
    interview.applicationId,
  );
  const vacancy = await tx.vacancy.findUnique({
    where: { id: application.vacancyId },
  });
  if (!vacancy || vacancy.tenantId !== actor.tenantId) {
    throw domainError("NOT_FOUND");
  }
  const candidate = await tx.candidate.findFirst({
    where: { id: application.candidateId, tenantId: actor.tenantId },
    select: { fullName: true, email: true, phone: true },
  });
  return {
    interview,
    application,
    vacancy,
    candidateName: candidate?.fullName ?? "",
    candidateEmail: candidate?.email ?? null,
    candidatePhone: candidate?.phone ?? null,
  };
}

async function assertActiveInterviewers(
  tx: Prisma.TransactionClient,
  tenantId: string,
  interviewerEmployeeIds: readonly string[],
): Promise<string[]> {
  const ids = [
    ...new Set(
      interviewerEmployeeIds
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0),
    ),
  ];
  if (ids.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      interviewerEmployeeIds: "must_not_be_empty",
    });
  }
  const employees = await tx.employee.findMany({
    where: { id: { in: ids } },
    select: { id: true, tenantId: true, status: true },
  });
  const byId = new Map(employees.map((employee) => [employee.id, employee]));
  const fields: Record<string, string> = {};
  for (const id of ids) {
    const employee = byId.get(id);
    if (!employee) {
      fields[`interviewerEmployeeIds.${id}`] = "invalid_employee";
      continue;
    }
    if (employee.tenantId !== tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION", {
        interviewerEmployeeIds: "not_in_tenant",
      });
    }
    if (!ACTIVE_EMPLOYEE_STATUSES.has(employee.status)) {
      fields[`interviewerEmployeeIds.${id}`] = "not_active_employee";
    }
  }
  if (Object.keys(fields).length > 0) {
    throw domainError("VALIDATION_FAILED", fields);
  }
  return ids;
}

async function findInterviewerConflicts(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    interviewerEmployeeIds: readonly string[];
    start: Date;
    durationMinutes: number;
    excludeInterviewId?: string;
  },
): Promise<InterviewConflictWarning[]> {
  if (input.interviewerEmployeeIds.length === 0) return [];
  const end = new Date(input.start.getTime() + input.durationMinutes * 60_000);
  const lookback = new Date(input.start.getTime() - CONFLICT_LOOKBACK_MS);
  const existing = await tx.interview.findMany({
    where: {
      tenantId: input.tenantId,
      status: "SCHEDULED",
      ...(input.excludeInterviewId
        ? { id: { not: input.excludeInterviewId } }
        : {}),
      scheduledAt: { gte: lookback, lt: end },
      interviewers: {
        some: { employeeId: { in: [...input.interviewerEmployeeIds] } },
      },
    },
    include: { interviewers: { select: { employeeId: true } } },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
  });
  const warnings: InterviewConflictWarning[] = [];
  for (const row of existing) {
    const existingEnd = new Date(
      row.scheduledAt.getTime() + row.durationMinutes * 60_000,
    );
    if (existingEnd.getTime() <= input.start.getTime()) continue;
    if (row.scheduledAt.getTime() >= end.getTime()) continue;
    for (const interviewer of row.interviewers) {
      if (!input.interviewerEmployeeIds.includes(interviewer.employeeId)) {
        continue;
      }
      warnings.push({
        code: "INTERVIEWER_CONFLICT",
        interviewerEmployeeId: interviewer.employeeId,
        interviewId: row.id,
        scheduledAt: row.scheduledAt.toISOString(),
        durationMinutes: row.durationMinutes,
      });
    }
  }
  return warnings;
}

export async function scheduleInterview(
  actor: ActorContext,
  rawInput: unknown,
  options?: InterviewMutationOptions,
): Promise<InterviewView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(scheduleInterviewSchema, rawInput ?? {});
  const scheduledAt = parseDateTimeValue(input.scheduledAt, "scheduledAt");
  const now = options?.now ?? new Date();
  if (scheduledAt.getTime() <= now.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      scheduledAt: "must_be_in_future",
    });
  }
  return runHiringMutation<InterviewView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "POST /api/v1/hiring/interviews",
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
      });
      if (!vacancy || vacancy.tenantId !== actor.tenantId) {
        throw domainError("NOT_FOUND");
      }
      requirePermission(actor, "hris.hiring.application.manage", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (application.status !== "IN_PROGRESS") {
        throw domainError("CONFLICT_STATE", {
          status: "application_terminal",
        });
      }
      const interviewerEmployeeIds = await assertActiveInterviewers(
        tx,
        actor.tenantId,
        input.interviewerEmployeeIds,
      );
      const warnings = await findInterviewerConflicts(tx, {
        tenantId: actor.tenantId,
        interviewerEmployeeIds,
        start: scheduledAt,
        durationMinutes: input.durationMinutes,
      });
      const locationOrUrl =
        input.locationOrUrl && input.locationOrUrl.trim().length > 0
          ? input.locationOrUrl.trim()
          : null;
      const created = await tx.interview.create({
        data: {
          tenantId: actor.tenantId,
          applicationId: application.id,
          scheduledAt,
          durationMinutes: input.durationMinutes,
          mode: input.mode,
          locationOrUrl,
          status: "SCHEDULED",
          createdBy: actor.userId,
        },
        include: { interviewers: true },
      });
      for (const employeeId of interviewerEmployeeIds) {
        await tx.interviewInterviewer.create({
          data: { interviewId: created.id, employeeId },
        });
      }
      const withInterviewers = await tx.interview.findUniqueOrThrow({
        where: { id: created.id },
        include: { interviewers: true },
      });
      const candidate = await tx.candidate.findFirst({
        where: { id: application.candidateId, tenantId: actor.tenantId },
        select: { fullName: true },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: "INTERVIEW_SCHEDULED",
        entityType: "Interview",
        entityId: created.id,
        after: {
          interviewId: created.id,
          applicationId: application.id,
          vacancyId: vacancy.id,
          scheduledAt: scheduledAt.toISOString(),
          durationMinutes: input.durationMinutes,
          mode: input.mode,
          interviewerEmployeeIds,
          status: "SCHEDULED",
        },
      });
      await notifyInterviewEvent(tx, {
        tenantId: actor.tenantId,
        candidateId: application.candidateId,
        applicationId: application.id,
        interviewId: created.id,
        vacancyTitle: vacancy.title,
        scheduledAt,
        interviewerEmployeeIds,
        templateCode: "interview.scheduled",
        fallbackSubject: "Interview scheduled",
        fallbackBody: "Your interview is scheduled for {{scheduled_at}}.",
      });
      return serializeInterview(
        withInterviewers,
        {
          vacancy,
          candidateId: application.candidateId,
          candidateName: candidate?.fullName ?? "",
        },
        warnings,
      );
    },
    201,
  );
}

export async function updateInterview(
  actor: ActorContext,
  interviewId: string,
  rawInput: unknown,
  options?: InterviewMutationOptions,
): Promise<InterviewView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(updateInterviewSchema, rawInput ?? {});
  const hasScheduledAt = input.scheduledAt !== undefined;
  const hasDuration = input.durationMinutes !== undefined;
  const hasMode = input.mode !== undefined;
  const hasLocation = input.locationOrUrl !== undefined;
  const hasInterviewers = input.interviewerEmployeeIds !== undefined;
  if (
    !hasScheduledAt &&
    !hasDuration &&
    !hasMode &&
    !hasLocation &&
    !hasInterviewers
  ) {
    throw domainError("VALIDATION_FAILED", {
      input: "must_change_a_field",
    });
  }
  const now = options?.now ?? new Date();
  const scheduledAt = hasScheduledAt
    ? parseDateTimeValue(input.scheduledAt, "scheduledAt")
    : undefined;
  if (scheduledAt && scheduledAt.getTime() <= now.getTime()) {
    throw domainError("VALIDATION_FAILED", {
      scheduledAt: "must_be_in_future",
    });
  }
  return runHiringMutation<InterviewView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `PATCH /api/v1/hiring/interviews/${interviewId}`,
    rawInput ?? {},
    options,
    async (tx) => {
      const context = await loadInterviewContext(tx, actor, interviewId);
      const { interview, application, vacancy } = context;
      requirePermission(actor, "hris.hiring.application.manage", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (interview.status !== "SCHEDULED") {
        throw domainError("CONFLICT_STATE", {
          status: "interview_not_scheduled",
        });
      }
      const before = interviewAuditSnapshot(
        interview,
        interview.interviewers.map((row) => row.employeeId),
      );
      const nextInterviewerIds = hasInterviewers
        ? await assertActiveInterviewers(
            tx,
            actor.tenantId,
            input.interviewerEmployeeIds ?? [],
          )
        : interview.interviewers.map((row) => row.employeeId);
      const nextStart = scheduledAt ?? interview.scheduledAt;
      const nextDuration = input.durationMinutes ?? interview.durationMinutes;
      const warnings = await findInterviewerConflicts(tx, {
        tenantId: actor.tenantId,
        interviewerEmployeeIds: nextInterviewerIds,
        start: nextStart,
        durationMinutes: nextDuration,
        excludeInterviewId: interview.id,
      });
      const updateResult = await tx.interview.updateMany({
        where: { id: interview.id, status: "SCHEDULED" },
        data: {
          ...(scheduledAt ? { scheduledAt } : {}),
          ...(input.durationMinutes !== undefined
            ? { durationMinutes: input.durationMinutes }
            : {}),
          ...(input.mode !== undefined ? { mode: input.mode } : {}),
          ...(input.locationOrUrl !== undefined
            ? {
                locationOrUrl:
                  input.locationOrUrl && input.locationOrUrl.trim().length > 0
                    ? input.locationOrUrl.trim()
                    : null,
              }
            : {}),
        },
      });
      if (updateResult.count === 0) {
        throw domainError("CONFLICT_STATE", {
          status: "interview_not_scheduled",
        });
      }
      if (hasInterviewers) {
        await tx.interviewInterviewer.deleteMany({
          where: { interviewId: interview.id },
        });
        for (const employeeId of nextInterviewerIds) {
          await tx.interviewInterviewer.create({
            data: { interviewId: interview.id, employeeId },
          });
        }
      }
      const withInterviewers = await tx.interview.findUniqueOrThrow({
        where: { id: interview.id },
        include: { interviewers: true },
      });
      const after = serializeInterview(withInterviewers, {
        vacancy,
        candidateId: application.candidateId,
        candidateName: context.candidateName,
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: "INTERVIEW_UPDATED",
        entityType: "Interview",
        entityId: interview.id,
        before,
        after: interviewAuditSnapshot(withInterviewers, nextInterviewerIds),
      });
      await notifyInterviewEvent(tx, {
        tenantId: actor.tenantId,
        candidateId: application.candidateId,
        applicationId: application.id,
        interviewId: interview.id,
        vacancyTitle: vacancy.title,
        scheduledAt: withInterviewers.scheduledAt,
        interviewerEmployeeIds: nextInterviewerIds,
        templateCode: "interview.rescheduled",
        fallbackSubject: "Interview rescheduled",
        fallbackBody:
          "Your interview has been rescheduled to {{scheduled_at}}.",
      });
      return { ...after, warnings };
    },
  );
}

export async function cancelInterview(
  actor: ActorContext,
  interviewId: string,
  rawInput: unknown = {},
  options?: InterviewMutationOptions,
): Promise<InterviewView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(cancelInterviewSchema, rawInput ?? {});
  return runHiringMutation<InterviewView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/hiring/interviews/${interviewId}/cancel`,
    rawInput ?? {},
    options,
    async (tx) => {
      const context = await loadInterviewContext(tx, actor, interviewId);
      const { interview, application, vacancy } = context;
      requirePermission(actor, "hris.hiring.application.manage", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (interview.status !== "SCHEDULED") {
        throw domainError("CONFLICT_STATE", {
          status: "interview_not_scheduled",
        });
      }
      const cancelResult = await tx.interview.updateMany({
        where: { id: interview.id, status: "SCHEDULED" },
        data: { status: "CANCELLED" },
      });
      if (cancelResult.count === 0) {
        throw domainError("CONFLICT_STATE", {
          status: "interview_not_scheduled",
        });
      }
      const updated = await tx.interview.findUniqueOrThrow({
        where: { id: interview.id },
        include: { interviewers: true },
      });
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: "INTERVIEW_CANCELLED",
        entityType: "Interview",
        entityId: interview.id,
        before: { status: interview.status },
        after: { status: updated.status },
        reason: redactIdentityText(input.reason, [
          context.candidateName,
          context.candidateEmail,
          context.candidatePhone,
        ]),
      });
      const interviewerEmployeeIds = updated.interviewers.map(
        (row) => row.employeeId,
      );
      await notifyInterviewEvent(tx, {
        tenantId: actor.tenantId,
        candidateId: application.candidateId,
        applicationId: application.id,
        interviewId: interview.id,
        vacancyTitle: vacancy.title,
        scheduledAt: updated.scheduledAt,
        interviewerEmployeeIds,
        templateCode: "interview.cancelled",
        fallbackSubject: "Interview cancelled",
        fallbackBody: "Your interview for {{vacancy_title}} was cancelled.",
      });
      return serializeInterview(updated, {
        vacancy,
        candidateId: application.candidateId,
        candidateName: context.candidateName,
      });
    },
  );
}

export type NormalizedScore = {
  key: string;
  score: number;
  comment: string | null;
};

export type ScorecardSummary = {
  weightedScore: number | null;
  totalWeight: number;
  criteria: Array<{
    key: string;
    label: string;
    weight: number;
    maxScore: number;
    score: number;
  }>;
};

function normalizeScoreInput(
  rawScores: unknown,
  criteria: readonly ScorecardCriterionConfig[],
): Map<string, NormalizedScore> {
  const map = new Map<string, NormalizedScore>();
  const byKey = new Map(
    criteria.map((criterion) => [criterion.key.toUpperCase(), criterion]),
  );
  const recordScore = (
    keyRaw: unknown,
    scoreRaw: unknown,
    commentRaw: unknown,
  ) => {
    if (typeof keyRaw !== "string" || keyRaw.trim().length === 0) {
      throw domainError("VALIDATION_FAILED", {
        scores: "invalid_criterion_key",
      });
    }
    const key = keyRaw.trim();
    const criterion = byKey.get(key.toUpperCase());
    if (!criterion) {
      throw domainError("VALIDATION_FAILED", { scores: "unknown_criterion" });
    }
    if (map.has(criterion.key)) {
      throw domainError("VALIDATION_FAILED", {
        scores: "duplicate_criterion",
      });
    }
    let score: number;
    if (typeof scoreRaw === "number") {
      score = scoreRaw;
    } else if (typeof scoreRaw === "string" && scoreRaw.trim().length > 0) {
      score = Number(scoreRaw);
    } else {
      throw domainError("VALIDATION_FAILED", {
        [`scores.${criterion.key}`]: "invalid_score",
      });
    }
    if (!Number.isFinite(score)) {
      throw domainError("VALIDATION_FAILED", {
        [`scores.${criterion.key}`]: "invalid_score",
      });
    }
    if (score < 0 || score > criterion.maxScore) {
      throw domainError("VALIDATION_FAILED", {
        [`scores.${criterion.key}`]: "out_of_range",
      });
    }
    let comment: string | null = null;
    if (commentRaw !== undefined && commentRaw !== null) {
      if (typeof commentRaw !== "string") {
        throw domainError("VALIDATION_FAILED", {
          [`scores.${criterion.key}.comment`]: "invalid_string",
        });
      }
      const trimmed = commentRaw.trim();
      if (trimmed.length > 2000) {
        throw domainError("VALIDATION_FAILED", {
          [`scores.${criterion.key}.comment`]: "too_long",
        });
      }
      comment = trimmed.length > 0 ? trimmed : null;
    }
    map.set(criterion.key, { key: criterion.key, score, comment });
  };

  if (Array.isArray(rawScores)) {
    for (let index = 0; index < rawScores.length; index += 1) {
      const entry = rawScores[index];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw domainError("VALIDATION_FAILED", {
          [`scores.${index}`]: "invalid_entry",
        });
      }
      assertNoPrototypeKeys(entry, `scores.${index}`);
      const record = entry as Record<string, unknown>;
      const key = record.key ?? record.criterionKey ?? record.criterion;
      recordScore(key, record.score, record.comment);
    }
  } else if (
    rawScores &&
    typeof rawScores === "object" &&
    !Array.isArray(rawScores)
  ) {
    assertNoPrototypeKeys(rawScores, "scores");
    for (const [key, value] of Object.entries(
      rawScores as Record<string, unknown>,
    )) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const record = value as Record<string, unknown>;
        recordScore(key, record.score, record.comment);
      } else {
        recordScore(key, value, undefined);
      }
    }
  } else {
    throw domainError("VALIDATION_FAILED", { scores: "invalid_scores" });
  }

  const missing: Record<string, string> = {};
  for (const criterion of criteria) {
    if (!map.has(criterion.key)) {
      missing[`scores.${criterion.key}`] = "required";
    }
  }
  if (Object.keys(missing).length > 0) {
    throw hiringError("SCORECARD_INCOMPLETE", missing);
  }
  return map;
}

export function calculateScorecardSummary(
  criteria: readonly ScorecardCriterionConfig[],
  scores: readonly NormalizedScore[],
): ScorecardSummary {
  const scoreByKey = new Map(scores.map((entry) => [entry.key, entry.score]));
  let weighted = 0;
  let totalWeight = 0;
  const rows = criteria.map((criterion) => {
    const score = scoreByKey.get(criterion.key) ?? 0;
    const normalized = criterion.maxScore > 0 ? score / criterion.maxScore : 0;
    weighted += normalized * criterion.weight;
    totalWeight += criterion.weight;
    return {
      key: criterion.key,
      label: criterion.label,
      weight: criterion.weight,
      maxScore: criterion.maxScore,
      score,
    };
  });
  return {
    weightedScore:
      totalWeight > 0
        ? Math.round((weighted / totalWeight) * 10000) / 10000
        : null,
    totalWeight,
    criteria: rows,
  };
}

export async function submitScorecard(
  actor: ActorContext,
  interviewId: string,
  rawInput: unknown,
  options?: InterviewMutationOptions,
): Promise<ScorecardView & { summary: ScorecardSummary }> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertNoPrototypeKeys(rawInput, "body");
  const input = parseWithSchema(submitScorecardSchema, rawInput ?? {});
  const now = options?.now ?? new Date();
  return runHiringMutation<ScorecardView & { summary: ScorecardSummary }>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/hiring/interviews/${interviewId}/scorecard`,
    rawInput ?? {},
    options,
    async (tx) => {
      const context = await loadInterviewContext(tx, actor, interviewId);
      const { interview, vacancy } = context;
      requirePermission(actor, "hris.hiring.scorecard.submit", {
        tenantId: vacancy.tenantId,
        companyId: vacancy.companyId,
      });
      if (interview.status === "CANCELLED" || interview.status === "NO_SHOW") {
        throw domainError("CONFLICT_STATE", {
          status: "interview_not_evaluable",
        });
      }
      if (
        !can(actor, "hris.hiring.scorecard.submit", {
          tenantId: vacancy.tenantId,
          companyId: vacancy.companyId,
        })
      ) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Missing permission hris.hiring.scorecard.submit",
        );
      }
      const actorEmployeeId = await resolveActorEmployeeId(
        actor,
        tx as unknown as ScopeDb,
      );
      if (!actorEmployeeId) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Scorecard submission requires an employee record.",
        );
      }
      const isAssignedInterviewer = interview.interviewers.some(
        (row) => row.employeeId === actorEmployeeId,
      );
      const isHiringManager =
        vacancy.hiringManagerEmployeeId === actorEmployeeId;
      if (!isAssignedInterviewer && !isHiringManager) {
        throw new PermissionError(
          "FORBIDDEN_SCOPE",
          "Interviewer is not assigned to this interview.",
        );
      }
      const criteria = normalizeScorecardConfig(vacancy.scorecardConfig);
      if (criteria.length === 0) {
        throw hiringError("SCORECARD_INCOMPLETE", {
          scorecardConfig: "no_criteria",
        });
      }
      const scoreMap = normalizeScoreInput(input.scores, criteria);
      const normalizedScores = criteria.map((criterion) => {
        const entry = scoreMap.get(criterion.key);
        return {
          key: criterion.key,
          score: entry?.score ?? 0,
          comment: entry?.comment ?? null,
        };
      });
      const summary = calculateScorecardSummary(criteria, normalizedScores);
      const notes =
        input.notes && input.notes.trim().length > 0
          ? input.notes.trim()
          : null;
      const existing = await tx.scorecard.findUnique({
        where: {
          interviewId_interviewerEmployeeId: {
            interviewId: interview.id,
            interviewerEmployeeId: actorEmployeeId,
          },
        },
      });
      let saved: Scorecard;
      let auditAction: "SCORECARD_SUBMITTED" | "SCORECARD_RESUBMITTED" =
        "SCORECARD_SUBMITTED";
      let auditBefore: {
        version: number;
        scores: Prisma.JsonValue;
        status: string;
      } | null = null;
      if (existing) {
        const isResubmit = existing.status === "SUBMITTED";
        const nextVersion = isResubmit
          ? existing.version + 1
          : Math.max(1, existing.version);
        const updateResult = await tx.scorecard.updateMany({
          where: { id: existing.id, version: existing.version },
          data: {
            scores: normalizedScores,
            recommendation: input.recommendation,
            notes,
            status: "SUBMITTED",
            version: nextVersion,
            submittedAt: now,
          },
        });
        if (updateResult.count === 0) {
          throw domainError("CONFLICT_STATE", {
            scorecard: "concurrent_update",
          });
        }
        saved = await tx.scorecard.findUniqueOrThrow({
          where: { id: existing.id },
        });
        auditAction = isResubmit
          ? "SCORECARD_RESUBMITTED"
          : "SCORECARD_SUBMITTED";
        auditBefore = {
          version: existing.version,
          scores: existing.scores,
          status: existing.status,
        };
      } else {
        await tx.$executeRawUnsafe("SAVEPOINT scorecard_submit");
        try {
          saved = await tx.scorecard.create({
            data: {
              tenantId: actor.tenantId,
              interviewId: interview.id,
              interviewerEmployeeId: actorEmployeeId,
              scores: normalizedScores,
              recommendation: input.recommendation,
              notes,
              status: "SUBMITTED",
              version: 1,
              submittedAt: now,
            },
          });
          await tx.$executeRawUnsafe("RELEASE SAVEPOINT scorecard_submit");
        } catch (error) {
          await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT scorecard_submit");
          await tx.$executeRawUnsafe("RELEASE SAVEPOINT scorecard_submit");
          if (!isUniqueViolation(error)) throw error;
          const raced = await tx.scorecard.findUnique({
            where: {
              interviewId_interviewerEmployeeId: {
                interviewId: interview.id,
                interviewerEmployeeId: actorEmployeeId,
              },
            },
          });
          if (!raced) {
            throw domainError("CONFLICT_STATE", {
              scorecard: "concurrent_submission",
            });
          }
          const isResubmit = raced.status === "SUBMITTED";
          const nextVersion = isResubmit
            ? raced.version + 1
            : Math.max(1, raced.version);
          const updateResult = await tx.scorecard.updateMany({
            where: { id: raced.id, version: raced.version },
            data: {
              scores: normalizedScores,
              recommendation: input.recommendation,
              notes,
              status: "SUBMITTED",
              version: nextVersion,
              submittedAt: now,
            },
          });
          if (updateResult.count === 0) {
            throw domainError("CONFLICT_STATE", {
              scorecard: "concurrent_update",
            });
          }
          saved = await tx.scorecard.findUniqueOrThrow({
            where: { id: raced.id },
          });
          auditAction = isResubmit
            ? "SCORECARD_RESUBMITTED"
            : "SCORECARD_SUBMITTED";
          auditBefore = {
            version: raced.version,
            scores: raced.scores,
            status: raced.status,
          };
        }
      }
      await writeAudit(tx, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: vacancy.companyId,
        action: auditAction,
        entityType: "Scorecard",
        entityId: saved.id,
        before: auditBefore,
        after: {
          version: saved.version,
          scores: normalizedScores,
          status: saved.status,
        },
      });
      return { ...serializeScorecard(saved), summary };
    },
  );
}

/**
 * Queues interview reminders for SCHEDULED interviews starting within the
 * next 24 hours. Idempotent per interview via an existing interview.reminder
 * notification message carrying the interview id; safe to run repeatedly.
 */
// Deliberate documented business default (docs/hris/33 business deviations):
// one reminder 24 hours before an interview starts; already-past interviews
// are skipped. The docs specify no cadence beyond reminder notifications.
const INTERVIEW_REMINDER_LEAD_MS = 24 * HOUR_MS;

export async function runInterviewReminders(
  now: Date = new Date(),
  tx?: Prisma.TransactionClient,
): Promise<{ checked: number; reminded: number }> {
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const until = new Date(now.getTime() + INTERVIEW_REMINDER_LEAD_MS);
  const interviews = await db.interview.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { gt: now, lte: until },
    },
    include: {
      interviewers: { select: { employeeId: true } },
      application: {
        select: {
          id: true,
          candidateId: true,
          vacancy: { select: { id: true, title: true } },
        },
      },
    },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
  });
  let reminded = 0;
  for (const interview of interviews) {
    const already = await db.notificationMessage.findFirst({
      where: {
        tenantId: interview.tenantId,
        templateCode: "interview.reminder",
        payload: { path: ["interview_id"], equals: interview.id },
      },
      select: { id: true },
    });
    if (already) continue;
    await notifyInterviewEvent(db, {
      tenantId: interview.tenantId,
      candidateId: interview.application.candidateId,
      applicationId: interview.application.id,
      interviewId: interview.id,
      vacancyTitle: interview.application.vacancy.title,
      scheduledAt: interview.scheduledAt,
      interviewerEmployeeIds: interview.interviewers.map(
        (row) => row.employeeId,
      ),
      templateCode: "interview.reminder",
      fallbackSubject: "Interview reminder",
      fallbackBody:
        "Reminder: your interview for {{vacancy_title}} is scheduled for {{scheduled_at}}.",
    });
    reminded += 1;
  }
  return { checked: interviews.length, reminded };
}
