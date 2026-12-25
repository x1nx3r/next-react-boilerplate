"use server";
import { revalidatePath } from "next/cache";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";
import { moveApplicationStage } from "@/lib/hiring/applications";
import { convertApplication } from "@/lib/hiring/convert";
import {
  cancelInterview,
  scheduleInterview,
  submitScorecard,
  updateInterview,
} from "@/lib/hiring/interviews";
import {
  createOfferTemplate,
  updateOfferTemplate,
} from "@/lib/hiring/offer-templates";
import { createOffer, sendOffer } from "@/lib/hiring/offers";
import {
  archiveVacancy,
  closeVacancy,
  createVacancy,
  holdVacancy,
  publishVacancy,
  updateVacancy,
} from "@/lib/hiring/vacancies";
import {
  buildStageMovePayload,
  cancelInterviewActionSchema,
  closeVacancyActionSchema,
  convertApplicationActionSchema,
  createOfferActionSchema,
  createOfferTemplateActionSchema,
  createVacancyActionSchema,
  moveStageActionSchema,
  scheduleInterviewActionSchema,
  sendOfferActionSchema,
  submitScorecardActionSchema,
  updateInterviewActionSchema,
  updateOfferTemplateActionSchema,
  updateVacancyActionSchema,
  vacancyActionSchema,
  resolveHiringActionError,
} from "@/components/hiring/schemas";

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
    throw new ActionError(resolveHiringActionError(error.code));
  }
  throw new ActionError("errors.unexpected");
}

function revalidateHiringPaths(...paths: string[]): void {
  for (const path of new Set(paths)) revalidatePath(path);
}

export const createVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(createVacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...rest } = parsedInput;
    try {
      const created = await createVacancy(ctx.actor, rest, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/hiring/vacancies",
      });
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${created.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true, vacancyId: created.vacancyId };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const updateVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(updateVacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { vacancyId, client_request_id, ...rest } = parsedInput;
    try {
      const updated = await updateVacancy(ctx.actor, vacancyId, rest, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/hiring/vacancies/${vacancyId}`,
      });
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${updated.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const publishVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(vacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await publishVacancy(
        ctx.actor,
        parsedInput.vacancyId,
        {},
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/vacancies/${parsedInput.vacancyId}/publish`,
        },
      );
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${parsedInput.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const holdVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(vacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await holdVacancy(
        ctx.actor,
        parsedInput.vacancyId,
        {},
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/vacancies/${parsedInput.vacancyId}/hold`,
        },
      );
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${parsedInput.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const closeVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(closeVacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await closeVacancy(
        ctx.actor,
        parsedInput.vacancyId,
        {
          reason: parsedInput.reason,
          activeApplications: parsedInput.activeApplications,
        },
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/vacancies/${parsedInput.vacancyId}/close`,
        },
      );
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${parsedInput.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const archiveVacancyAction = permissionActionClient(
  "hris.hiring.vacancy.edit",
)
  .inputSchema(vacancyActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      await archiveVacancy(
        ctx.actor,
        parsedInput.vacancyId,
        {},
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/vacancies/${parsedInput.vacancyId}/archive`,
        },
      );
      revalidateHiringPaths(
        "/hiring/vacancies",
        `/hiring/vacancies/${parsedInput.vacancyId}`,
        "/hiring/pipeline",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

/**
 * Stage moves use the authenticated client only: the domain command enforces
 * `hris.hiring.application.manage` or assigned hiring-manager scope, so the UI
 * action mirrors the API rather than inventing a second gate.
 */
export const moveApplicationStageAction = authActionClient
  .inputSchema(moveStageActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const updated = await moveApplicationStage(
        ctx.actor,
        parsedInput.applicationId,
        buildStageMovePayload(parsedInput.targetStage, parsedInput.reason),
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/applications/${parsedInput.applicationId}/stage`,
        },
      );
      revalidateHiringPaths(
        "/hiring/pipeline",
        "/hiring/candidates",
        `/hiring/candidates/${updated.candidateId}`,
        `/hiring/vacancies/${updated.vacancyId}`,
        "/hiring/offers",
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const scheduleInterviewAction = permissionActionClient(
  "hris.hiring.application.manage",
)
  .inputSchema(scheduleInterviewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...rest } = parsedInput;
    try {
      const created = await scheduleInterview(ctx.actor, rest, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/hiring/interviews",
      });
      revalidateHiringPaths(
        "/hiring/interviews",
        `/hiring/candidates/${created.candidateId}`,
      );
      return {
        ok: true,
        warnings: created.warnings?.length ?? 0,
      };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const updateInterviewAction = permissionActionClient(
  "hris.hiring.application.manage",
)
  .inputSchema(updateInterviewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { interviewId, client_request_id, ...rest } = parsedInput;
    try {
      const updated = await updateInterview(ctx.actor, interviewId, rest, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/hiring/interviews/${interviewId}`,
      });
      revalidateHiringPaths(
        "/hiring/interviews",
        `/hiring/candidates/${updated.candidateId}`,
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const cancelInterviewAction = permissionActionClient(
  "hris.hiring.application.manage",
)
  .inputSchema(cancelInterviewActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const cancelled = await cancelInterview(
        ctx.actor,
        parsedInput.interviewId,
        parsedInput.reason.trim() ? { reason: parsedInput.reason } : {},
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/interviews/${parsedInput.interviewId}/cancel`,
        },
      );
      revalidateHiringPaths(
        "/hiring/interviews",
        `/hiring/candidates/${cancelled.candidateId}`,
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const submitScorecardAction = permissionActionClient(
  "hris.hiring.scorecard.submit",
)
  .inputSchema(submitScorecardActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { interviewId, client_request_id, scores, recommendation, notes } =
      parsedInput;
    try {
      await submitScorecard(
        ctx.actor,
        interviewId,
        {
          scores,
          recommendation,
          ...(notes !== undefined ? { notes } : {}),
        },
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/hiring/interviews/${interviewId}/scorecard`,
        },
      );
      revalidateHiringPaths("/hiring/interviews");
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const createOfferTemplateAction = permissionActionClient(
  "hris.hiring.offer.manage",
)
  .inputSchema(createOfferTemplateActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...rest } = parsedInput;
    try {
      await createOfferTemplate(
        ctx.actor,
        {
          name: rest.name,
          bodyTemplate: rest.bodyTemplate,
          active: rest.active,
        },
        {
          idempotencyKey: client_request_id,
          scopeKey: "POST /api/v1/hiring/offer-templates",
        },
      );
      revalidateHiringPaths("/hiring/offers");
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const updateOfferTemplateAction = permissionActionClient(
  "hris.hiring.offer.manage",
)
  .inputSchema(updateOfferTemplateActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { templateId, client_request_id, ...rest } = parsedInput;
    const payload: Record<string, unknown> = {};
    if (rest.name !== undefined) payload.name = rest.name;
    if (rest.bodyTemplate !== undefined)
      payload.bodyTemplate = rest.bodyTemplate;
    if (rest.active !== undefined) payload.active = rest.active;
    try {
      await updateOfferTemplate(ctx.actor, templateId, payload, {
        idempotencyKey: client_request_id,
        scopeKey: `PATCH /api/v1/hiring/offer-templates/${templateId}`,
      });
      revalidateHiringPaths("/hiring/offers");
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const createOfferAction = permissionActionClient(
  "hris.hiring.offer.manage",
)
  .inputSchema(createOfferActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { client_request_id, ...rest } = parsedInput;
    try {
      const created = await createOffer(ctx.actor, rest, {
        idempotencyKey: client_request_id,
        scopeKey: "POST /api/v1/hiring/offers",
      });
      revalidateHiringPaths(
        "/hiring/offers",
        `/hiring/candidates/${created.candidateId}`,
      );
      return { ok: true, offerId: created.offerId };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const sendOfferAction = permissionActionClient(
  "hris.hiring.offer.manage",
)
  .inputSchema(sendOfferActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const sent = await sendOffer(
        ctx.actor,
        parsedInput.offerId,
        { deliveryChannel: parsedInput.deliveryChannel },
        {
          idempotencyKey: parsedInput.client_request_id,
          scopeKey: `POST /api/v1/hiring/offers/${parsedInput.offerId}/send`,
        },
      );
      revalidateHiringPaths(
        "/hiring/offers",
        `/hiring/candidates/${sent.candidateId}`,
      );
      return { ok: true };
    } catch (error) {
      rethrowActionError(error);
    }
  });

export const convertApplicationAction = permissionActionClient(
  "hris.hiring.convert",
)
  .inputSchema(convertApplicationActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { applicationId, client_request_id, ...rest } = parsedInput;
    try {
      const converted = await convertApplication(
        ctx.actor,
        applicationId,
        rest,
        {
          idempotencyKey: client_request_id,
          scopeKey: `POST /api/v1/hiring/applications/${applicationId}/convert`,
        },
      );
      revalidateHiringPaths(
        "/hiring/candidates",
        `/hiring/candidates/${converted.candidateId}`,
        "/hiring/offers",
        "/people",
      );
      return {
        ok: true,
        alreadyConverted: converted.alreadyConverted,
        employeeCode: converted.employeeCode,
      };
    } catch (error) {
      rethrowActionError(error);
    }
  });
