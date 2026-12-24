import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { hasAny, PermissionError } from "@/lib/identity/authorize";
import { getConfig, invalidateConfigCache } from "@/lib/platform/config";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { hiringError } from "@/lib/hiring/errors";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import {
  hiringConfigUpdateSchema,
  parseWithSchema,
} from "@/lib/hiring/schemas";
import { assertActorWritable, requireActorIdentity } from "@/lib/hiring/access";
import {
  normalizeHiringSources,
  normalizePipelineConfig,
  normalizePublicStageLabels,
  resolveDefaultPipeline,
  type PipelineStageConfig,
} from "@/lib/hiring/state";
const DEFAULT_OFFER_EXPIRY_DAYS = 7;
const DEFAULT_REUSABLE_DOCUMENT_TYPES = [
  "CV",
  "CERTIFICATE",
  "OFFER_LETTER",
] as const;

export async function getOfferExpiryDays(
  tenantId: string,
  companyId: string | null,
  tx?: Prisma.TransactionClient,
): Promise<number> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "HIRING",
    "offer_expiry_days",
    tx,
  );
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 1
    ? Math.trunc(parsed)
    : DEFAULT_OFFER_EXPIRY_DAYS;
}

export async function getReusableDocumentTypes(
  tenantId: string,
  companyId: string | null,
  tx?: Prisma.TransactionClient,
): Promise<string[]> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "DOCUMENTS",
    "reusable_document_types",
    tx,
  );
  if (value === null || value === undefined || !Array.isArray(value)) {
    return [...DEFAULT_REUSABLE_DOCUMENT_TYPES];
  }
  const normalized = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toUpperCase())
    .filter((item) => item.length > 0);
  return [...new Set(normalized)];
}

export type HiringConfigView = {
  sources: string[];
  defaultPipeline: PipelineStageConfig[];
  publicStageLabels: Record<string, string>;
};
export async function getHiringSources(
  tenantId: string,
  companyId: string | null,
  tx?: Prisma.TransactionClient,
): Promise<string[]> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "HIRING",
    "sources",
    tx,
  );
  return normalizeHiringSources(value);
}
export async function getDefaultPipeline(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<PipelineStageConfig[]> {
  const value = await getConfig<unknown>(
    tenantId,
    null,
    "HIRING",
    "default_pipeline",
    tx,
  );
  return resolveDefaultPipeline(value);
}
export async function getPublicStageLabels(
  tenantId: string,
  tx?: Prisma.TransactionClient,
): Promise<Record<string, string>> {
  const value = await getConfig<unknown>(
    tenantId,
    null,
    "HIRING",
    "public_stage_labels",
    tx,
  );
  return normalizePublicStageLabels(value);
}
export async function getHiringConfig(
  actor: ActorContext,
  tx?: Prisma.TransactionClient,
): Promise<HiringConfigView> {
  requireActorIdentity(actor);
  if (
    !hasAny(actor, [
      "hris.hiring.vacancy.read",
      "hris.hiring.config.manage",
      "hris.hiring.portal.manage",
    ])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission to read hiring configuration",
    );
  }
  const [sources, defaultPipeline, publicStageLabels] = await Promise.all([
    getHiringSources(actor.tenantId, null, tx),
    getDefaultPipeline(actor.tenantId, tx),
    getPublicStageLabels(actor.tenantId, tx),
  ]);
  return { sources, defaultPipeline, publicStageLabels };
}
async function writeHiringConfigEntry(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  key: string,
  value: unknown,
  previous: unknown,
): Promise<void> {
  const now = new Date();
  const entry = await tx.configEntry.create({
    data: {
      tenantId: actor.tenantId,
      companyId: null,
      area: "HIRING",
      key,
      value: toJsonValue(value),
      effectiveFrom: now,
      createdBy: actor.userId,
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    tenantId: actor.tenantId,
    action: "CONFIG_UPDATED",
    entityType: "ConfigEntry",
    entityId: entry.id,
    before:
      previous === undefined ? null : { area: "HIRING", key, value: previous },
    after: { area: "HIRING", key, value },
  });
}
export async function updateHiringConfig(
  actor: ActorContext,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<HiringConfigView> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const input = parseWithSchema(hiringConfigUpdateSchema, rawInput);
  const hasSources = input.sources !== undefined;
  const hasPipeline = input.defaultPipeline !== undefined;
  const hasLabels = input.publicStageLabels !== undefined;
  if (!hasSources && !hasPipeline && !hasLabels) {
    throw domainError("VALIDATION_FAILED", {
      input: "must_change_a_field",
    });
  }
  if (
    (hasSources || hasPipeline) &&
    !hasAny(actor, ["hris.hiring.config.manage", "hris.config.manage"])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission hris.hiring.config.manage",
    );
  }
  if (
    hasLabels &&
    !hasAny(actor, ["hris.hiring.portal.manage", "hris.config.manage"])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission hris.hiring.portal.manage",
    );
  }
  let sources: string[] | undefined;
  if (hasSources) {
    sources = normalizeHiringSources(input.sources);
    if (!Array.isArray(input.sources) || input.sources.length === 0) {
      throw domainError("VALIDATION_FAILED", { sources: "must_not_be_empty" });
    }
  }
  let defaultPipeline: PipelineStageConfig[] | undefined;
  if (hasPipeline) {
    defaultPipeline = normalizePipelineConfig(input.defaultPipeline);
    const keys = new Set(defaultPipeline.map((stage) => stage.key));
    if (!keys.has("APPLIED") || !keys.has("HIRED")) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        defaultPipeline: "requires_applied_and_hired",
      });
    }
  }
  let publicStageLabels: Record<string, string> | undefined;
  if (hasLabels) {
    publicStageLabels = normalizePublicStageLabels(input.publicStageLabels);
  }
  const result = await runHiringMutation<HiringConfigView>(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    "PATCH /api/v1/hiring/config",
    rawInput,
    options,
    async (tx) => {
      if (sources !== undefined) {
        const previous = await getConfig<unknown>(
          actor.tenantId,
          null,
          "HIRING",
          "sources",
          tx,
        );
        await writeHiringConfigEntry(
          tx,
          actor,
          "sources",
          sources,
          previous ?? undefined,
        );
      }
      if (defaultPipeline !== undefined) {
        const previous = await getConfig<unknown>(
          actor.tenantId,
          null,
          "HIRING",
          "default_pipeline",
          tx,
        );
        await writeHiringConfigEntry(
          tx,
          actor,
          "default_pipeline",
          defaultPipeline.map((stage) => stage.key),
          previous ?? undefined,
        );
      }
      if (publicStageLabels !== undefined) {
        const previous = await getConfig<unknown>(
          actor.tenantId,
          null,
          "HIRING",
          "public_stage_labels",
          tx,
        );
        await writeHiringConfigEntry(
          tx,
          actor,
          "public_stage_labels",
          publicStageLabels,
          previous ?? undefined,
        );
      }
      const [resolvedSources, resolvedPipeline, resolvedLabels] =
        await Promise.all([
          getHiringSources(actor.tenantId, null, tx),
          getDefaultPipeline(actor.tenantId, tx),
          getPublicStageLabels(actor.tenantId, tx),
        ]);
      return {
        sources: resolvedSources,
        defaultPipeline: resolvedPipeline,
        publicStageLabels: resolvedLabels,
      };
    },
  );
  invalidateConfigCache(actor.tenantId);
  return result;
}
