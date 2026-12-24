import type {
  ApplicationStatus,
  VacancyStatus,
} from "@/generated/prisma/client";
import { hiringError } from "@/lib/hiring/errors";
export const DEFAULT_PIPELINE_STAGES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "ASSESSMENT",
  "USER_REVIEW",
  "OFFER",
  "HIRED",
] as const;
export const DEFAULT_HIRING_SOURCES = [
  "CAREER_PORTAL",
  "REFERRAL",
  "JOB_BOARD",
  "SOCIAL",
  "OTHER",
] as const;
export const DEFAULT_PUBLIC_STAGE_LABELS: Record<string, string> = {
  applied: "Diterima",
  screening: "Sedang ditinjau",
  interview: "Wawancara",
  offer: "Penawaran",
  hired: "Diterima kerja",
  rejected: "Belum sesuai",
  withdrawn: "Dibatalkan",
};
const STAGE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;
export type PipelineStageConfig = {
  key: string;
  label: string;
  allowSkip: boolean;
  terminal: boolean;
};
export type ScorecardCriterionConfig = {
  key: string;
  label: string;
  weight: number;
  maxScore: number;
};
export type VacancyAction = "PUBLISH" | "HOLD" | "CLOSE" | "ARCHIVE";
const VACANCY_TRANSITIONS: Record<
  VacancyStatus,
  Partial<Record<VacancyAction, VacancyStatus>>
> = {
  DRAFT: { PUBLISH: "OPEN", ARCHIVE: "ARCHIVED" },
  OPEN: { HOLD: "ON_HOLD", CLOSE: "CLOSED" },
  ON_HOLD: { PUBLISH: "OPEN", CLOSE: "CLOSED" },
  CLOSED: { ARCHIVE: "ARCHIVED" },
  ARCHIVED: {},
};
export function vacancyTransitionTarget(
  status: VacancyStatus,
  action: VacancyAction,
): VacancyStatus | null {
  return VACANCY_TRANSITIONS[status]?.[action] ?? null;
}
export function isTerminalApplicationStatus(
  status: ApplicationStatus,
): boolean {
  return status === "HIRED" || status === "REJECTED" || status === "WITHDRAWN";
}
function humanizeStageKey(key: string): string {
  return key
    .split("_")
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}
/**
 * Accepts pipeline JSON as an array of stage keys or stage objects
 * (`{ key, label?, allowSkip? }`) and returns canonical stage records in
 * order. Throws PIPELINE_CONFIG_INVALID on structural problems.
 */
export function normalizePipelineConfig(value: unknown): PipelineStageConfig[] {
  if (!Array.isArray(value)) {
    throw hiringError("PIPELINE_CONFIG_INVALID", {
      pipelineConfig: "must_be_an_array",
    });
  }
  if (value.length === 0) {
    throw hiringError("PIPELINE_CONFIG_INVALID", {
      pipelineConfig: "must_not_be_empty",
    });
  }
  if (value.length > 50) {
    throw hiringError("PIPELINE_CONFIG_INVALID", {
      pipelineConfig: "too_many_stages",
    });
  }
  const stages: PipelineStageConfig[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const raw = value[index];
    let rawKey: unknown;
    let rawLabel: unknown;
    let rawAllowSkip: unknown;
    let rawTerminal: unknown;
    if (typeof raw === "string") {
      rawKey = raw;
    } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const record = raw as Record<string, unknown>;
      rawKey = record.key ?? record.stage;
      rawLabel = record.label;
      rawAllowSkip = record.allowSkip;
      rawTerminal = record.terminal;
    }
    const key = typeof rawKey === "string" ? rawKey.trim().toUpperCase() : "";
    if (!STAGE_KEY_PATTERN.test(key)) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        pipelineConfig: `stage_${index}_invalid_key`,
      });
    }
    if (seen.has(key)) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        pipelineConfig: `duplicate_stage_${key}`,
      });
    }
    seen.add(key);
    const label =
      typeof rawLabel === "string" && rawLabel.trim().length > 0
        ? rawLabel.trim()
        : humanizeStageKey(key);
    if (label.length > 100) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        pipelineConfig: `stage_${index}_label_too_long`,
      });
    }
    stages.push({
      key,
      label,
      allowSkip: rawAllowSkip === true,
      terminal: rawTerminal === true || key === "HIRED",
    });
  }
  return stages;
}
export function resolveDefaultPipeline(value: unknown): PipelineStageConfig[] {
  if (Array.isArray(value) && value.length > 0) {
    try {
      return normalizePipelineConfig(value);
    } catch {
      // Fall back to the documented default when stored config is malformed.
    }
  }
  return normalizePipelineConfig([...DEFAULT_PIPELINE_STAGES]);
}
export function normalizeScorecardConfig(
  value: unknown,
): ScorecardCriterionConfig[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    throw hiringError("PIPELINE_CONFIG_INVALID", {
      scorecardConfig: "must_be_an_array",
    });
  }
  if (value.length > 50) {
    throw hiringError("PIPELINE_CONFIG_INVALID", {
      scorecardConfig: "too_many_criteria",
    });
  }
  const criteria: ScorecardCriterionConfig[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const raw = value[index];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `criterion_${index}_invalid`,
      });
    }
    const record = raw as Record<string, unknown>;
    const key = typeof record.key === "string" ? record.key.trim() : "";
    const label = typeof record.label === "string" ? record.label.trim() : "";
    const weight = record.weight;
    const maxScore = record.maxScore;
    if (!key || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `criterion_${index}_invalid_key`,
      });
    }
    if (seen.has(key.toUpperCase())) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `duplicate_criterion_${key}`,
      });
    }
    seen.add(key.toUpperCase());
    if (!label || label.length > 100) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `criterion_${index}_invalid_label`,
      });
    }
    if (
      typeof weight !== "number" ||
      !Number.isFinite(weight) ||
      weight <= 0 ||
      weight > 1000
    ) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `criterion_${index}_invalid_weight`,
      });
    }
    if (
      typeof maxScore !== "number" ||
      !Number.isFinite(maxScore) ||
      maxScore <= 0 ||
      maxScore > 1000
    ) {
      throw hiringError("PIPELINE_CONFIG_INVALID", {
        scorecardConfig: `criterion_${index}_invalid_max_score`,
      });
    }
    criteria.push({ key, label, weight, maxScore });
  }
  return criteria;
}
/**
 * Publishing requires a pipeline with at least APPLIED and HIRED stages
 * (APPLIED before HIRED) and a non-empty scorecard config.
 */
export function assertPublishableVacancyConfig(
  pipelineValue: unknown,
  scorecardValue: unknown,
): { pipeline: PipelineStageConfig[]; scorecard: ScorecardCriterionConfig[] } {
  const pipeline = normalizePipelineConfig(pipelineValue);
  const scorecard = normalizeScorecardConfig(scorecardValue);
  const fields: Record<string, string> = {};
  const appliedIndex = pipeline.findIndex((stage) => stage.key === "APPLIED");
  const hiredIndex = pipeline.findIndex((stage) => stage.key === "HIRED");
  if (appliedIndex < 0 || hiredIndex < 0) {
    fields.pipelineConfig = "requires_applied_and_hired";
  } else if (hiredIndex <= appliedIndex) {
    fields.pipelineConfig = "hired_after_applied";
  }
  if (scorecard.length === 0) {
    fields.scorecardConfig = "must_not_be_empty";
  }
  if (Object.keys(fields).length > 0) {
    throw hiringError("PIPELINE_CONFIG_INVALID", fields);
  }
  return { pipeline, scorecard };
}
export function firstStageKey(pipelineValue: unknown): string {
  const pipeline = normalizePipelineConfig(pipelineValue);
  return pipeline[0].key;
}
export type StageMoveInput = {
  pipeline: unknown;
  currentStage: string;
  currentStatus: ApplicationStatus;
  target: string;
  reason?: string | null;
};
export type StageMoveDecision = {
  nextStage: string;
  nextStatus: ApplicationStatus;
  requiresAcceptedOffer: boolean;
  enqueueHired: boolean;
};
/**
 * Validates an application stage move against the vacancy pipeline. Forward
 * moves and adjacent moves are allowed; skipping requires `allowSkip` on the
 * target stage. Terminal outcomes REJECTED and WITHDRAWN require a reason.
 */
export function evaluateStageMove(input: StageMoveInput): StageMoveDecision {
  if (isTerminalApplicationStatus(input.currentStatus)) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      status: "application_terminal",
    });
  }
  const target =
    typeof input.target === "string" ? input.target.trim().toUpperCase() : "";
  if (!target) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      stage: "must_not_be_empty",
    });
  }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (target === "REJECTED" || target === "WITHDRAWN") {
    if (!reason) {
      throw hiringError("STAGE_TRANSITION_INVALID", { reason: "required" });
    }
    return {
      nextStage: input.currentStage,
      nextStatus: target,
      requiresAcceptedOffer: false,
      enqueueHired: false,
    };
  }
  const pipeline = normalizePipelineConfig(input.pipeline);
  const targetIndex = pipeline.findIndex((stage) => stage.key === target);
  if (targetIndex < 0) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      stage: "unknown_stage",
    });
  }
  const currentStage = String(input.currentStage ?? "")
    .trim()
    .toUpperCase();
  const currentIndex = pipeline.findIndex(
    (stage) => stage.key === currentStage,
  );
  if (currentIndex < 0) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      currentStage: "unknown_stage",
    });
  }
  if (targetIndex <= currentIndex) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      stage: "backward_transition",
    });
  }
  const targetStage = pipeline[targetIndex];
  if (targetIndex - currentIndex > 1 && !targetStage.allowSkip) {
    throw hiringError("STAGE_TRANSITION_INVALID", {
      stage: "skip_not_allowed",
    });
  }
  if (targetStage.terminal) {
    if (!reason) {
      throw hiringError("STAGE_TRANSITION_INVALID", { reason: "required" });
    }
    return {
      nextStage: targetStage.key,
      nextStatus: "HIRED",
      requiresAcceptedOffer: true,
      enqueueHired: true,
    };
  }
  return {
    nextStage: targetStage.key,
    nextStatus: "IN_PROGRESS",
    requiresAcceptedOffer: false,
    enqueueHired: false,
  };
}
export function normalizeHiringSources(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_HIRING_SOURCES];
  const sources = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toUpperCase())
    .filter((item) => item.length > 0);
  const unique = [...new Set(sources)];
  return unique.length > 0 ? unique : [...DEFAULT_HIRING_SOURCES];
}
export function normalizePublicStageLabels(
  value: unknown,
): Record<string, string> {
  const labels: Record<string, string> = { ...DEFAULT_PUBLIC_STAGE_LABELS };
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return labels;
  }
  for (const [rawKey, rawLabel] of Object.entries(
    value as Record<string, unknown>,
  )) {
    const key = rawKey.trim().toLowerCase();
    if (key.length === 0) continue;
    if (typeof rawLabel === "string" && rawLabel.trim().length > 0) {
      labels[key] = rawLabel.trim();
    }
  }
  return labels;
}
export function resolvePublicStageLabel(input: {
  stage: string;
  status: ApplicationStatus;
  labels?: unknown;
  fallbackLabel?: string | null;
}): string {
  const labels = normalizePublicStageLabels(input.labels);
  const statusKey = String(input.status ?? "")
    .trim()
    .toLowerCase();
  if (labels[statusKey]) return labels[statusKey];
  const stageKey = String(input.stage ?? "")
    .trim()
    .toLowerCase();
  if (labels[stageKey]) return labels[stageKey];
  if (
    typeof input.fallbackLabel === "string" &&
    input.fallbackLabel.trim().length > 0
  ) {
    return input.fallbackLabel.trim();
  }
  return String(input.stage ?? "");
}
export function stageLabelFor(
  pipelineValue: unknown,
  stage: string,
): string | null {
  try {
    const pipeline = normalizePipelineConfig(pipelineValue);
    const match = pipeline.find(
      (entry) => entry.key === stage.trim().toUpperCase(),
    );
    return match?.label ?? null;
  } catch {
    return null;
  }
}
