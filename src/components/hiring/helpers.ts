import {
  encodeCursorHistory,
  parseCursorHistory,
} from "@/lib/identity/schemas";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { VacancyView } from "@/lib/hiring/vacancies";
import type { InterviewView } from "@/lib/hiring/interviews";
import type {
  CompanyOption,
  PipelineStageFormRow,
  ScorecardCriterionFormRow,
  StageOption,
} from "./types";

export type { TranslateFn } from "./types";

const BLOCKED_PROFILE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function firstSearchParam(
  value: string | string[] | undefined,
): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate !== "string") return undefined;
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function newClientRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `hiring-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const VACANCY_STATUS_VALUES = [
  "DRAFT",
  "OPEN",
  "ON_HOLD",
  "CLOSED",
  "ARCHIVED",
] as const;
export type VacancyStatusValue = (typeof VACANCY_STATUS_VALUES)[number];

const INTERVIEW_STATUS_VALUES = [
  "SCHEDULED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;
export type InterviewStatusValue = (typeof INTERVIEW_STATUS_VALUES)[number];

const OFFER_STATUS_VALUES = [
  "DRAFT",
  "READY_TO_SEND",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const;
export type OfferStatusValue = (typeof OFFER_STATUS_VALUES)[number];

export const DEFAULT_PIPELINE_STAGE_KEYS = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "ASSESSMENT",
  "USER_REVIEW",
  "OFFER",
  "HIRED",
] as const;

export const APPLICATION_STAGE_FILTER_VALUES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "ASSESSMENT",
  "USER_REVIEW",
  "OFFER",
  "HIRED",
] as const;

export function parseVacancyStatusFilter(
  value: string | string[] | undefined,
): VacancyStatusValue | undefined {
  const candidate = firstSearchParam(value);
  if (
    candidate &&
    (VACANCY_STATUS_VALUES as readonly string[]).includes(candidate)
  ) {
    return candidate as VacancyStatusValue;
  }
  return undefined;
}

export function parseInterviewStatusFilter(
  value: string | string[] | undefined,
): InterviewStatusValue | undefined {
  const candidate = firstSearchParam(value);
  if (
    candidate &&
    (INTERVIEW_STATUS_VALUES as readonly string[]).includes(candidate)
  ) {
    return candidate as InterviewStatusValue;
  }
  return undefined;
}

export function parseOfferStatusFilter(
  value: string | string[] | undefined,
): OfferStatusValue | undefined {
  const candidate = firstSearchParam(value);
  if (
    candidate &&
    (OFFER_STATUS_VALUES as readonly string[]).includes(candidate)
  ) {
    return candidate as OfferStatusValue;
  }
  return undefined;
}

export function parseBooleanFilter(
  value: string | string[] | undefined,
): boolean {
  const candidate = firstSearchParam(value);
  return candidate === "true" || candidate === "1";
}

const OFFERS_TABS = ["offers", "templates"] as const;
export type OffersTab = (typeof OFFERS_TABS)[number];
export function parseOffersTab(
  value: string | string[] | undefined,
): OffersTab {
  const candidate = firstSearchParam(value);
  return candidate && (OFFERS_TABS as readonly string[]).includes(candidate)
    ? (candidate as OffersTab)
    : "offers";
}

const VACANCY_DETAIL_TABS = ["overview", "pipeline", "scorecard"] as const;
export type VacancyDetailTab = (typeof VACANCY_DETAIL_TABS)[number];
export function parseVacancyDetailTab(
  value: string | string[] | undefined,
): VacancyDetailTab {
  const candidate = firstSearchParam(value);
  return candidate &&
    (VACANCY_DETAIL_TABS as readonly string[]).includes(candidate)
    ? (candidate as VacancyDetailTab)
    : "overview";
}

export function buildHiringHref(
  basePath: string,
  params: Record<string, string | number | undefined | null> = {},
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function parseHistoryParam(
  value: string | string[] | undefined,
): string[] {
  return parseCursorHistory(firstSearchParam(value));
}

export function serializeHistoryParam(history: readonly string[]): string {
  return encodeCursorHistory(history);
}

export function humanizeStageKey(key: string): string {
  return key
    .split("_")
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

export function defaultPipelineRows(): PipelineStageFormRow[] {
  return DEFAULT_PIPELINE_STAGE_KEYS.map((key) => ({
    key,
    label: humanizeStageKey(key),
    allowSkip: false,
    terminal: key === "HIRED",
  }));
}

export function formatDateTime(
  value: string | null | undefined,
  locale: string,
  timeZone?: string | null,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const resolvedTimeZone = timeZone?.trim() || APP_TIME_ZONE;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: resolvedTimeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: APP_TIME_ZONE,
    }).format(date);
  }
}

export function formatDateOnly(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function formatMoney(
  value: string | number | null | undefined,
  locale: string,
): string {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "—";
  const hasFraction = Math.abs(numeric - Math.trunc(numeric)) > 1e-9;
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return String(numeric);
  }
}

export function isFieldMasked(
  maskedFields: readonly string[] | undefined,
  field: string,
): boolean {
  return Boolean(maskedFields?.includes(field));
}

export function parseProfileEntries(
  profile: Record<string, unknown> | null | undefined,
): Array<{ key: string; value: string }> {
  if (!profile) return [];
  const entries: Array<{ key: string; value: string }> = [];
  for (const [key, value] of Object.entries(profile)) {
    if (BLOCKED_PROFILE_KEYS.has(key)) continue;
    if (value === undefined) continue;
    let display: string;
    if (value === null) display = "—";
    else if (typeof value === "string") display = value.trim() || "—";
    else if (typeof value === "number" || typeof value === "boolean") {
      display = String(value);
    } else {
      try {
        display = JSON.stringify(value);
      } catch {
        display = "—";
      }
    }
    entries.push({
      key,
      value: display.length > 400 ? `${display.slice(0, 397)}...` : display,
    });
  }
  return entries;
}

export function toIsoDateTime(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toISOString();
}

export function toDateTimeLocalValue(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function vacancyFormDefaults(
  vacancy: VacancyView | null,
  companies: readonly CompanyOption[],
  defaultPipeline: readonly StageOption[] = [],
): {
  companyId: string;
  title: string;
  positionId: string;
  orgUnitId: string;
  employmentTypeId: string;
  headcount: number;
  description: string;
  requirements: string;
  hiringManagerEmployeeId: string;
  pipelineStages: PipelineStageFormRow[];
  scorecardCriteria: ScorecardCriterionFormRow[];
} {
  if (!vacancy) {
    const fallbackPipeline =
      defaultPipeline.length > 0
        ? defaultPipeline.map((stage) => ({
            key: stage.key,
            label: stage.label,
            allowSkip: false,
            terminal: stage.terminal,
          }))
        : defaultPipelineRows();
    return {
      companyId: companies[0]?.id ?? "",
      title: "",
      positionId: "",
      orgUnitId: "",
      employmentTypeId: "",
      headcount: 1,
      description: "",
      requirements: "",
      hiringManagerEmployeeId: "",
      pipelineStages: fallbackPipeline,
      scorecardCriteria: [],
    };
  }
  return {
    companyId: vacancy.companyId,
    title: vacancy.title,
    positionId: vacancy.positionId ?? "",
    orgUnitId: vacancy.orgUnitId ?? "",
    employmentTypeId: vacancy.employmentTypeId ?? "",
    headcount: vacancy.headcount,
    description: vacancy.description,
    requirements: vacancy.requirements ?? "",
    hiringManagerEmployeeId: vacancy.hiringManagerEmployeeId ?? "",
    pipelineStages: vacancy.pipelineConfig.map((stage) => ({
      key: stage.key,
      label: stage.label,
      allowSkip: stage.allowSkip,
      terminal: stage.terminal,
    })),
    scorecardCriteria: vacancy.scorecardConfig.map((criterion) => ({
      key: criterion.key,
      label: criterion.label,
      weight: criterion.weight,
      maxScore: criterion.maxScore,
    })),
  };
}

export function stageLabel(
  stages: readonly StageOption[],
  key: string,
): string {
  const match = stages.find(
    (stage) => stage.key.toUpperCase() === key.toUpperCase(),
  );
  return match?.label ?? humanizeStageKey(key);
}

export function interviewDefaults(interview: InterviewView | null): {
  scheduledAt: string;
  durationMinutes: number;
  mode: "ONLINE" | "OFFLINE";
  locationOrUrl: string;
  interviewerEmployeeIds: string[];
} {
  if (!interview) {
    return {
      scheduledAt: "",
      durationMinutes: 60,
      mode: "ONLINE",
      locationOrUrl: "",
      interviewerEmployeeIds: [],
    };
  }
  return {
    scheduledAt: toDateTimeLocalValue(interview.scheduledAt),
    durationMinutes: interview.durationMinutes,
    mode: interview.mode === "OFFLINE" ? "OFFLINE" : "ONLINE",
    locationOrUrl: interview.locationOrUrl ?? "",
    interviewerEmployeeIds: [...interview.interviewerEmployeeIds],
  };
}
