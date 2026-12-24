"use server";
import { revalidatePath } from "next/cache";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, can } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";
import { upsertCareerPath } from "@/lib/performance/career";
import type { UpsertCareerPathInput } from "@/lib/performance/schemas";
import {
  computeCompetencyGaps,
  upsertCompetency,
  upsertCompetencyFramework,
  upsertCompetencyMapping,
} from "@/lib/performance/competencies";
import {
  closeCycle,
  createCycle,
  publishCycle,
  updateCycle,
} from "@/lib/performance/cycles";
import {
  closeDevelopmentPlan,
  createDevelopmentPlan,
  submitDevelopmentPlan,
  updateDevelopmentPlan,
} from "@/lib/performance/development";
import { changeGoalTarget, setGoals } from "@/lib/performance/goals";
import {
  aggregateReview,
  assignPeerReviewers,
  calibrateReview,
  submitAssessment,
} from "@/lib/performance/reviews";
import {
  assessmentActionSchema,
  assignPeerReviewersActionSchema,
  calibrateReviewActionSchema,
  changeGoalTargetActionSchema,
  closeCycleActionSchema,
  closeDevelopmentPlanActionSchema,
  computeGapsActionSchema,
  createCycleActionSchema,
  createDevelopmentPlanActionSchema,
  cycleActionSchema,
  developmentPlanActionSchema,
  reviewActionSchema,
  setGoalsActionSchema,
  updateCycleActionSchema,
  updateDevelopmentPlanActionSchema,
  upsertCareerPathActionSchema,
  upsertCompetencyActionSchema,
  upsertFrameworkActionSchema,
  upsertMappingActionSchema,
} from "@/components/performance/schemas";

const KNOWN_ACTION_ERROR_CODES = new Set([
  "WEIGHT_CONFIG_INVALID",
  "ASSESSMENT_WINDOW_CLOSED",
  "SCORE_OUT_OF_RANGE",
  "CALIBRATION_NOT_ENABLED",
  "CONFLICT_STATE",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "IDEMPOTENCY_CONFLICT",
]);

function rethrowActionError(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  if (error instanceof ActionError) throw error;
  if (error instanceof DomainError) {
    if (
      error.code === "FORBIDDEN_SCOPE" ||
      error.code === "TENANT_SCOPE_VIOLATION"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (error.code === "UNAUTHORIZED") {
      throw new ActionError("errors.unauthorized");
    }
    if (KNOWN_ACTION_ERROR_CODES.has(error.code)) {
      throw new ActionError(`errors.${error.code}`);
    }
    throw new ActionError("errors.unexpected");
  }
  throw new ActionError("errors.unexpected");
}

function assertAnyPermission(
  actor: ActorContext,
  tokens: readonly string[],
): void {
  if (!tokens.some((token) => can(actor, token))) {
    throw new ActionError("errors.forbidden");
  }
}

function revalidatePerformancePaths(...paths: string[]): void {
  for (const path of new Set(paths)) revalidatePath(path);
}

export const createCycleAction = permissionActionClient(
  "hris.performance.cycle.manage",
)
  .inputSchema(createCycleActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await createCycle(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/cycles",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance");
    return { ok: true };
  });

export const updateCycleAction = permissionActionClient(
  "hris.performance.cycle.manage",
)
  .inputSchema(updateCycleActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { cycleId, client_request_id, ...payload } = parsedInput;
    try {
      await updateCycle(ctx.actor, cycleId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/performance/cycles/${cycleId}`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance",
      `/performance/cycles/${cycleId}`,
    );
    return { ok: true };
  });

export const publishCycleAction = permissionActionClient(
  "hris.performance.cycle.manage",
)
  .inputSchema(cycleActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await publishCycle(ctx.actor, parsedInput.cycleId, {
        idempotencyKey: parsedInput.client_request_id,
        scopeKey: `POST /api/v1/performance/cycles/${parsedInput.cycleId}/publish`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance",
      `/performance/cycles/${parsedInput.cycleId}`,
    );
    return { ok: true };
  });

export const closeCycleAction = permissionActionClient(
  "hris.performance.cycle.manage",
)
  .inputSchema(closeCycleActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { cycleId, waivers, client_request_id } = parsedInput;
    try {
      await closeCycle(
        ctx.actor,
        cycleId,
        { waivers: waivers ?? [] },
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/performance/cycles/${cycleId}/close`,
        },
      );
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance",
      `/performance/cycles/${cycleId}`,
    );
    return { ok: true };
  });

export const aggregateReviewAction = permissionActionClient(
  "hris.performance.cycle.manage",
)
  .inputSchema(reviewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await aggregateReview(ctx.actor, parsedInput.reviewId, {
        idempotencyKey: parsedInput.client_request_id,
        scopeKey: `POST /api/v1/performance/reviews/${parsedInput.reviewId}/aggregate`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance");
    return { ok: true };
  });

export const calibrateReviewAction = permissionActionClient(
  "hris.performance.calibrate",
)
  .inputSchema(calibrateReviewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { reviewId, client_request_id, ...payload } = parsedInput;
    try {
      await calibrateReview(ctx.actor, reviewId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `POST /api/v1/performance/reviews/${reviewId}/calibrate`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance");
    return { ok: true };
  });

async function submitAssessmentWithType(
  reviewType: "SELF" | "MANAGER" | "PEER",
  parsedInput: {
    cycleId: string;
    employeeId?: string;
    scores: Array<{
      criterionId: string;
      score: number;
      weight?: number;
      category?: "KPI" | "COMPETENCY";
    }>;
    comments?: string;
    draft?: boolean;
    client_request_id: string;
  },
  actor: ActorContext,
) {
  const { client_request_id, ...payload } = parsedInput;
  try {
    await submitAssessment(
      actor,
      { ...payload, reviewType },
      {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/reviews",
      },
    );
  } catch (error) {
    rethrowActionError(error);
  }
  revalidatePerformancePaths(
    "/performance/my",
    "/performance/team",
    `/performance/cycles/${parsedInput.cycleId}`,
  );
  return { ok: true };
}

export const submitSelfAssessmentAction = permissionActionClient(
  "hris.performance.assessment.self",
)
  .inputSchema(assessmentActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    return submitAssessmentWithType("SELF", parsedInput, ctx.actor);
  });

export const submitManagerAssessmentAction = permissionActionClient(
  "hris.performance.assessment.manager",
)
  .inputSchema(assessmentActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    return submitAssessmentWithType("MANAGER", parsedInput, ctx.actor);
  });

export const submitPeerAssessmentAction = permissionActionClient(
  "hris.performance.assessment.peer",
)
  .inputSchema(assessmentActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    return submitAssessmentWithType("PEER", parsedInput, ctx.actor);
  });

export const assignPeerReviewersAction = authActionClient
  .inputSchema(assignPeerReviewersActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertAnyPermission(ctx.actor, [
      "hris.performance.cycle.manage",
      "hris.performance.assessment.manager",
    ]);
    const { client_request_id, ...payload } = parsedInput;
    try {
      await assignPeerReviewers(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `POST /api/v1/performance/cycles/${parsedInput.cycleId}/peer-assignments`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance/team",
      `/performance/cycles/${parsedInput.cycleId}`,
    );
    return { ok: true };
  });

export const setGoalsAction = permissionActionClient(
  "hris.performance.goal.manage",
)
  .inputSchema(setGoalsActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await setGoals(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `POST /api/v1/performance/cycles/${parsedInput.cycleId}/goals`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance/team",
      "/performance/my",
      `/performance/cycles/${parsedInput.cycleId}`,
    );
    return { ok: true };
  });

export const changeGoalTargetAction = permissionActionClient(
  "hris.performance.goal.manage",
)
  .inputSchema(changeGoalTargetActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { goalId, client_request_id, ...payload } = parsedInput;
    try {
      await changeGoalTarget(ctx.actor, goalId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `POST /api/v1/performance/goals/${goalId}/target`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths(
      "/performance/team",
      "/performance/my",
      "/performance",
    );
    return { ok: true };
  });

export const upsertFrameworkAction = permissionActionClient(
  "hris.competency.framework.manage",
)
  .inputSchema(upsertFrameworkActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await upsertCompetencyFramework(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/competency-frameworks",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/competency");
    return { ok: true };
  });

export const upsertCompetencyAction = permissionActionClient(
  "hris.competency.framework.manage",
)
  .inputSchema(upsertCompetencyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await upsertCompetency(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/competencies",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/competency");
    return { ok: true };
  });

export const upsertMappingAction = permissionActionClient(
  "hris.competency.mapping.manage",
)
  .inputSchema(upsertMappingActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await upsertCompetencyMapping(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/competency-mappings",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/competency");
    return { ok: true };
  });

export const computeGapsAction = authActionClient
  .inputSchema(computeGapsActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertAnyPermission(ctx.actor, [
      "hris.competency.mapping.manage",
      "hris.competency.gap.read",
    ]);
    const { client_request_id, ...payload } = parsedInput;
    try {
      await computeCompetencyGaps(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/competency-gaps",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/competency");
    return { ok: true };
  });

export const createDevelopmentPlanAction = permissionActionClient(
  "hris.developmentplan.manage",
)
  .inputSchema(createDevelopmentPlanActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await createDevelopmentPlan(ctx.actor, payload, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/development-plans",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/development");
    return { ok: true };
  });

export const updateDevelopmentPlanAction = permissionActionClient(
  "hris.developmentplan.manage",
)
  .inputSchema(updateDevelopmentPlanActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { planId, client_request_id, ...payload } = parsedInput;
    try {
      await updateDevelopmentPlan(ctx.actor, planId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/performance/development-plans/${planId}`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/development");
    return { ok: true };
  });

export const submitDevelopmentPlanAction = permissionActionClient(
  "hris.developmentplan.manage",
)
  .inputSchema(developmentPlanActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await submitDevelopmentPlan(ctx.actor, parsedInput.planId, {
        idempotencyKey: parsedInput.client_request_id,
        scopeKey: `POST /api/v1/performance/development-plans/${parsedInput.planId}/submit`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/development");
    return { ok: true };
  });

export const closeDevelopmentPlanAction = permissionActionClient(
  "hris.developmentplan.manage",
)
  .inputSchema(closeDevelopmentPlanActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { planId, client_request_id, ...payload } = parsedInput;
    try {
      await closeDevelopmentPlan(ctx.actor, planId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `POST /api/v1/performance/development-plans/${planId}/close`,
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/development");
    return { ok: true };
  });

export const upsertCareerPathAction = permissionActionClient(
  "hris.careerpath.manage",
)
  .inputSchema(upsertCareerPathActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...payload } = parsedInput;
    try {
      await upsertCareerPath(ctx.actor, payload as UpsertCareerPathInput, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/performance/career-paths",
      });
    } catch (error) {
      rethrowActionError(error);
    }
    revalidatePerformancePaths("/performance/career");
    return { ok: true };
  });
