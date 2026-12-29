"use server";
import { revalidatePath } from "next/cache";
import {
  cancelLeaveActionSchema,
  createCorrectionActionSchema,
  decideCorrectionActionSchema,
  decideLeaveActionSchema,
  resolveAttendanceActionError,
  submitLeaveActionSchema,
} from "@/components/attendance/schemas";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import {
  ActionError,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";
import { createCorrection, decideCorrection } from "./corrections";
import { cancelLeave, decideLeave, submitLeave } from "./leave-requests";

function rethrowAttendanceActionError(error: unknown): never {
  if (error instanceof ActionError) {
    throw error;
  }
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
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
    if (error.fields?.approver === "none") {
      throw new ActionError("attendance.errors.NO_APPROVER");
    }
    throw new ActionError(resolveAttendanceActionError(error.code));
  }
  throw new ActionError("errors.unexpected");
}

function revalidateAttendanceViews() {
  revalidatePath("/me/attendance");
  revalidatePath("/me/attendance/corrections");
  revalidatePath("/attendance/corrections");
  revalidatePath("/approvals");
}

function revalidateLeaveViews() {
  revalidatePath("/me/leave");
  revalidatePath("/me/leave/new");
  revalidatePath("/approvals");
  revalidatePath("/approvals", "layout");
}

export const createCorrectionAction = authActionClient
  .inputSchema(createCorrectionActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { clientRequestId, ...input } = parsedInput;
    try {
      if (clientRequestId) {
        const result = await withIdempotency(
          getPlatformPrisma(),
          {
            tenantId: ctx.actor.tenantId,
            scopeKey: "POST /api/v1/attendance/corrections",
            key: clientRequestId,
            requestHash: hashRequest({
              actorUserId: ctx.actor.userId,
              body: input,
            }),
          },
          async (tx) => ({
            status: 201,
            body: { data: await createCorrection(ctx.actor, input, { tx }) },
          }),
        );
        if (!result.body.data) {
          throw new ActionError("errors.unexpected");
        }
      } else {
        await createCorrection(ctx.actor, input);
      }
    } catch (error) {
      rethrowAttendanceActionError(error);
    }
    revalidateAttendanceViews();
    return { ok: true as const };
  });

export const submitLeaveAction = permissionActionClient("hris.leave.request")
  .inputSchema(submitLeaveActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { clientRequestId, ...input } = parsedInput;
    try {
      await submitLeave(ctx.actor, input, {
        idempotencyKey: clientRequestId,
        scopeKey: "POST /api/v1/leave/requests",
      });
    } catch (error) {
      rethrowAttendanceActionError(error);
    }
    revalidateLeaveViews();
    return { ok: true as const };
  });

export const cancelLeaveAction = authActionClient
  .inputSchema(cancelLeaveActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { requestId, reason, clientRequestId } = parsedInput;
    try {
      await cancelLeave(
        ctx.actor,
        requestId,
        { reason: reason && reason.length > 0 ? reason : undefined },
        {
          idempotencyKey: clientRequestId,
          scopeKey: `POST /api/v1/leave/requests/${requestId}/cancel`,
        },
      );
    } catch (error) {
      rethrowAttendanceActionError(error);
    }
    revalidateLeaveViews();
    return { ok: true as const };
  });

export const decideLeaveAction = permissionActionClient("hris.leave.approve")
  .inputSchema(decideLeaveActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { requestId, action, comment, clientRequestId } = parsedInput;
    try {
      await decideLeave(
        ctx.actor,
        requestId,
        {
          action,
          comment:
            comment && comment.trim().length > 0 ? comment.trim() : undefined,
        },
        {
          idempotencyKey: clientRequestId,
          scopeKey: `PATCH /api/v1/leave/requests/${requestId}/decision`,
        },
      );
    } catch (error) {
      rethrowAttendanceActionError(error);
    }
    revalidateLeaveViews();
    revalidateAttendanceViews();
    return { ok: true as const };
  });

export const decideCorrectionAction = permissionActionClient(
  "hris.attendance.correction.approve",
)
  .inputSchema(decideCorrectionActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { correctionId, action, comment, clientRequestId } = parsedInput;
    const input = {
      action,
      comment:
        comment && comment.trim().length > 0 ? comment.trim() : undefined,
    };
    try {
      if (clientRequestId) {
        const result = await withIdempotency(
          getPlatformPrisma(),
          {
            tenantId: ctx.actor.tenantId,
            scopeKey: `POST /api/v1/attendance/corrections/${correctionId}/decision`,
            key: clientRequestId,
            requestHash: hashRequest({
              actorUserId: ctx.actor.userId,
              body: { correctionId, ...input },
            }),
          },
          async (tx) => ({
            status: 200,
            body: {
              data: await decideCorrection(ctx.actor, correctionId, input, {
                tx,
              }),
            },
          }),
        );
        if (!result.body.data) {
          throw new ActionError("errors.unexpected");
        }
      } else {
        await decideCorrection(ctx.actor, correctionId, input);
      }
    } catch (error) {
      rethrowAttendanceActionError(error);
    }
    revalidateAttendanceViews();
    revalidateLeaveViews();
    return { ok: true as const };
  });
