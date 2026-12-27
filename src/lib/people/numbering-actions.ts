"use server";

import { z } from "zod";
import { upsertEmployeeCodeTemplate } from "@/lib/people/numbering";
import { DomainError } from "@/lib/platform/errors";
import {
  actionKeyForDomainCode,
  normalizeActionError,
  permissionActionClient,
} from "@/lib/safe-action";

type ActionFailure = {
  ok: false;
  code: string;
  fields?: Record<string, string>;
};

function failureFromError(error: unknown): ActionFailure {
  if (error instanceof DomainError) {
    return {
      ok: false,
      code: actionKeyForDomainCode(error.code),
      ...(error.fields ? { fields: error.fields } : {}),
    };
  }
  const mapped = normalizeActionError(error);
  if (mapped) {
    return {
      ok: false,
      code: mapped.code,
      ...(mapped.fields ? { fields: mapped.fields } : {}),
    };
  }
  throw error;
}

const updateEmployeeCodeTemplateActionSchema = z.object({
  prefix: z.string().trim().min(1).max(32).optional(),
  sequenceLength: z.number().int().min(1).max(10).optional(),
  yearFlag: z.boolean().optional(),
  resetPolicy: z.enum(["YEARLY", "NEVER"]).optional(),
  startSequence: z.number().int().min(1).optional(),
  nextSequence: z.number().int().min(1).optional(),
});

export const updateEmployeeCodeTemplateAction = permissionActionClient(
  "hris.numbering.configure",
)
  .inputSchema(updateEmployeeCodeTemplateActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const template = await upsertEmployeeCodeTemplate(ctx.actor, parsedInput);
      return { ok: true as const, template };
    } catch (error) {
      return failureFromError(error);
    }
  });
