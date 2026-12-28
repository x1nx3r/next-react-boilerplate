import {
  resolveFinalRating,
  ratingBand,
  ratingDistribution,
  type RatingBand,
} from "@/lib/performance/calc";
import {
  isOutstandingReviewStatus,
  isResolvedReviewStatus,
} from "@/lib/performance/state";
import type { CareerPathView, GoalView, ReviewView } from "./types";

export type TranslateFn = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export type PerformanceTab = string;

function parsePerformanceTab<T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (candidate && (allowed as readonly string[]).includes(candidate)) {
    return candidate as T;
  }
  return fallback;
}

const MY_TABS = ["goals", "self", "peers", "result"] as const;
export type MyTab = (typeof MY_TABS)[number];
export function parseMyTab(value: string | string[] | undefined): MyTab {
  return parsePerformanceTab(value, MY_TABS, "goals");
}

export const COMPETENCY_TABS = ["gaps", "frameworks", "mappings"] as const;
export type CompetencyTab = (typeof COMPETENCY_TABS)[number];
export function parseCompetencyTab(
  value: string | string[] | undefined,
): CompetencyTab {
  return parsePerformanceTab(value, COMPETENCY_TABS, "gaps");
}

const CAREER_TABS = ["readiness", "paths"] as const;
export type CareerTab = (typeof CAREER_TABS)[number];
export function parseCareerTab(
  value: string | string[] | undefined,
): CareerTab {
  return parsePerformanceTab(value, CAREER_TABS, "readiness");
}

const CYCLE_DETAIL_TABS = ["reviews", "participants", "goals"] as const;
export type CycleDetailTab = (typeof CYCLE_DETAIL_TABS)[number];
export function parseCycleDetailTab(
  value: string | string[] | undefined,
): CycleDetailTab {
  return parsePerformanceTab(value, CYCLE_DETAIL_TABS, "reviews");
}

const CYCLE_STATUS_VALUES = [
  "DRAFT",
  "PUBLISHED",
  "IN_PROGRESS",
  "CALIBRATION",
  "FINALIZED",
  "CLOSED",
] as const;
export type CycleStatusValue = (typeof CYCLE_STATUS_VALUES)[number];
export function parseCycleStatusFilter(
  value: string | string[] | undefined,
): CycleStatusValue | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    candidate &&
    (CYCLE_STATUS_VALUES as readonly string[]).includes(candidate)
  ) {
    return candidate as CycleStatusValue;
  }
  return undefined;
}

export function buildPerformanceHref(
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

export function parseOptionalNumberInput(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseRequiredNumberInput(value: unknown): number {
  if (value === null || value === undefined) return Number.NaN;
  const trimmed = String(value).trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed);
}

export function parseOptionalIntegerInput(value: unknown): number | null {
  const parsed = parseOptionalNumberInput(value);
  if (parsed === null) return null;
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

export function sumWeights(
  values: readonly (number | null | undefined)[],
): number {
  let total = 0;
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) total += value;
  }
  return Math.round(total * 10000) / 10000;
}

export function buildBehavioralRef(
  descriptions: Record<string, string>,
  ratingScale: number,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (let score = 1; score <= ratingScale; score += 1) {
    result[String(score)] = (descriptions[String(score)] ?? "").trim();
  }
  return result;
}

export function isFieldMasked(
  maskedFields: readonly string[] | undefined,
  field: string,
): boolean {
  return Boolean(maskedFields?.includes(field));
}

export function formatRating(
  value: number | null | undefined,
  scale?: number | null,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  return scale && Number.isFinite(scale)
    ? `${rounded} / ${scale}`
    : String(rounded);
}

export function formatPeriod(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  if (!start && !end) return "—";
  return `${start ?? "—"} – ${end ?? "—"}`;
}

export function latestGoalVersion(goal: GoalView) {
  if (goal.versions.length === 0) return null;
  return goal.versions[goal.versions.length - 1] ?? null;
}

export function parseScoreRecords(value: unknown): Array<{
  criterionId: string;
  score: number;
}> {
  if (!Array.isArray(value)) return [];
  const records: Array<{ criterionId: string; score: number }> = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (
      typeof record.criterionId === "string" &&
      typeof record.score === "number" &&
      Number.isFinite(record.score)
    ) {
      records.push({ criterionId: record.criterionId, score: record.score });
    }
  }
  return records;
}

export type CycleReviewSummary = {
  distribution: Array<{ band: RatingBand; count: number }>;
  results: Array<{
    employeeId: string;
    rating: number | null;
    band: RatingBand | null;
    source: string;
  }>;
  progress: {
    total: number;
    draft: number;
    submitted: number;
    inReview: number;
    calibrated: number;
    final: number;
    resolved: number;
    outstanding: number;
  };
};

export function summarizeCycleReviews(
  reviews: readonly ReviewView[],
  ratingScale: number,
): CycleReviewSummary {
  const progress = {
    total: reviews.length,
    draft: 0,
    submitted: 0,
    inReview: 0,
    calibrated: 0,
    final: 0,
    resolved: 0,
    outstanding: 0,
  };
  const byEmployee = new Map<string, ReviewView[]>();
  for (const review of reviews) {
    if (review.status === "DRAFT") progress.draft += 1;
    else if (review.status === "SUBMITTED") progress.submitted += 1;
    else if (review.status === "IN_REVIEW") progress.inReview += 1;
    else if (review.status === "CALIBRATED") progress.calibrated += 1;
    else if (review.status === "FINAL") progress.final += 1;
    if (isOutstandingReviewStatus(review.status as never)) {
      progress.outstanding += 1;
    }
    if (isResolvedReviewStatus(review.status as never)) {
      progress.resolved += 1;
    }
    const group = byEmployee.get(review.employeeId);
    if (group) group.push(review);
    else byEmployee.set(review.employeeId, [review]);
  }
  const results = [...byEmployee.entries()].map(([employeeId, entries]) => {
    const calibrated = entries.find(
      (entry) => typeof entry.calibratedRating === "number",
    );
    const managerEntry = entries.find(
      (entry) => entry.reviewType === "MANAGER",
    );
    const chosen = calibrated ?? managerEntry ?? entries[0];
    const resolved = resolveFinalRating({
      calibratedRating: chosen?.calibratedRating ?? null,
      overallRating: chosen?.overallRating ?? null,
      weightedScore: chosen?.weightedScore ?? null,
    });
    return {
      employeeId,
      rating: resolved.rating,
      band:
        resolved.rating === null
          ? null
          : ratingBand(resolved.rating, ratingScale),
      source: resolved.source,
    };
  });
  const ratings = results
    .map((result) => result.rating)
    .filter((rating): rating is number => rating !== null);
  return {
    distribution: ratingDistribution(ratings, ratingScale),
    results,
    progress,
  };
}

export function firstSearchParam(
  value: string | string[] | undefined,
): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : undefined;
}

export function parseDevelopmentPlanItems(value: unknown): Array<{
  action: string;
  type: string;
  targetDate: string | null;
  successMeasure: string;
  competencyId: string | null;
}> {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => ({
      action: typeof item.action === "string" ? item.action : "",
      type: typeof item.type === "string" ? item.type : "",
      targetDate: typeof item.targetDate === "string" ? item.targetDate : null,
      successMeasure:
        typeof item.successMeasure === "string" ? item.successMeasure : "",
      competencyId:
        typeof item.competencyId === "string" ? item.competencyId : null,
    }));
}

export function newClientRequestId(): string {
  const cryptoApi = globalThis.crypto as
    { randomUUID?: () => string } | undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function parseCycleWeights(value: unknown): {
  kpi: number;
  competency: number;
} {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const kpi =
    typeof record.kpi === "number" && Number.isFinite(record.kpi)
      ? record.kpi
      : 70;
  const competency =
    typeof record.competency === "number" && Number.isFinite(record.competency)
      ? record.competency
      : 30;
  return { kpi, competency };
}

export function cycleFormDefaults(
  cycle?: {
    companyId: string;
    name: string;
    periodStart: string | null;
    periodEnd: string | null;
    frequency: string;
    weights: unknown;
    ratingScale: number;
    enable360: boolean;
    enableCalibration: boolean;
  } | null,
  defaultCompanyId = "",
) {
  if (cycle) {
    const weights = parseCycleWeights(cycle.weights);
    return {
      companyId: cycle.companyId,
      name: cycle.name,
      periodStart: cycle.periodStart ?? "",
      periodEnd: cycle.periodEnd ?? "",
      frequency: cycle.frequency,
      kpiWeight: weights.kpi,
      competencyWeight: weights.competency,
      ratingScale: cycle.ratingScale,
      enable360: cycle.enable360,
      enableCalibration: cycle.enableCalibration,
    };
  }
  return {
    companyId: defaultCompanyId,
    name: "",
    periodStart: "",
    periodEnd: "",
    frequency: "ANNUAL",
    kpiWeight: 70,
    competencyWeight: 30,
    ratingScale: 5,
    enable360: false,
    enableCalibration: false,
  };
}

export function selectDefaultCycle<T extends { status: string }>(
  cycles: readonly T[],
): T | undefined {
  return (
    cycles.find((cycle) => cycle.status === "IN_PROGRESS") ??
    cycles.find((cycle) => cycle.status === "PUBLISHED") ??
    cycles[0]
  );
}

export function visiblePeerReviews<
  T extends { reviewType: string; status: string },
>(reviews: readonly T[]): T[] {
  return reviews.filter(
    (review) => review.reviewType === "PEER" && review.status !== "DRAFT",
  );
}

export function readinessBadgeKey(status: string): string {
  if (status === "READY") return "ready";
  if (status === "NOT_READY") return "notReady";
  return "insufficientData";
}

export function criterionLabelKey(criterion: string): string {
  const known: Record<string, string> = {
    minPerformanceRating: "criteria.minPerformanceRating",
    maxCompetencyGap: "criteria.maxCompetencyGap",
    minTenureYears: "criteria.minTenureYears",
    maxOpenDevelopmentPlans: "criteria.maxOpenDevelopmentPlans",
  };
  return known[criterion] ?? "career.unknown";
}

export function missingDataLabelKey(missing: string): string {
  const known: Record<string, string> = {
    performanceRating: "missing.performanceRating",
    tenureYears: "missing.tenureYears",
    competencyGaps: "missing.competencyGaps",
  };
  return known[missing] ?? "career.unknown";
}

export type NextRoleFormRow = {
  positionId: string;
  notes: string;
};

function parseNextRolesForm(value: unknown): NextRoleFormRow[] {
  if (Array.isArray(value)) {
    const rows: NextRoleFormRow[] = [];
    for (const item of value) {
      if (typeof item === "string" && item.trim().length > 0) {
        rows.push({ positionId: item, notes: "" });
      } else if (item && typeof item === "object" && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        const positionId =
          typeof record.positionId === "string"
            ? record.positionId
            : typeof record.id === "string"
              ? record.id
              : "";
        rows.push({
          positionId,
          notes: typeof record.notes === "string" ? record.notes : "",
        });
      }
    }
    return rows.length > 0 ? rows : [{ positionId: "", notes: "" }];
  }
  if (value && typeof value === "object") {
    const rows = Object.entries(value as Record<string, unknown>).map(
      ([positionId, notes]) => ({
        positionId,
        notes:
          typeof notes === "string"
            ? notes
            : notes === null || notes === undefined
              ? ""
              : JSON.stringify(notes),
      }),
    );
    return rows.length > 0 ? rows : [{ positionId: "", notes: "" }];
  }
  return [{ positionId: "", notes: "" }];
}

export function buildNextRolesPayload(
  rows: readonly NextRoleFormRow[],
): Array<{ positionId: string; notes?: string }> {
  const seen = new Set<string>();
  const result: Array<{ positionId: string; notes?: string }> = [];
  for (const row of rows) {
    const positionId = row.positionId.trim();
    if (!positionId || seen.has(positionId)) continue;
    seen.add(positionId);
    const notes = row.notes.trim();
    result.push(notes ? { positionId, notes } : { positionId });
  }
  return result;
}

export function nextRolesPositionIds(value: unknown): string[] {
  return [
    ...new Set(
      parseNextRolesForm(value)
        .map((row) => row.positionId)
        .filter((id) => id.length > 0),
    ),
  ];
}

export function nextRolesRows(value: unknown): NextRoleFormRow[] {
  return parseNextRolesForm(value).filter((row) => row.positionId.length > 0);
}

export type ReadinessCriteriaFormValues = {
  minPerformanceRating: number | null;
  maxCompetencyGap: number | null;
  minTenureYears: number | null;
  maxOpenDevelopmentPlans: number | null;
};

function parseReadinessCriteriaForm(
  value: unknown,
): ReadinessCriteriaFormValues {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const read = (keys: string[]): number | null => {
    for (const key of keys) {
      const raw = record[key];
      if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    }
    return null;
  };
  return {
    minPerformanceRating: read([
      "minPerformanceRating",
      "minRating",
      "minimumPerformanceRating",
    ]),
    maxCompetencyGap: read([
      "maxCompetencyGap",
      "maxGap",
      "maximumCompetencyGap",
    ]),
    minTenureYears: read(["minTenureYears", "minTenure", "minimumTenureYears"]),
    maxOpenDevelopmentPlans: read([
      "maxOpenDevelopmentPlans",
      "maxOpenPlans",
      "maximumOpenDevelopmentPlans",
    ]),
  };
}

export function buildReadinessCriteriaPayload(
  values: ReadinessCriteriaFormValues,
): Record<string, number> | null {
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      result[key] = value;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function careerPathSummary(path: CareerPathView): {
  fromPositionId: string | null;
  jobFamilyId: string | null;
  nextRoles: NextRoleFormRow[];
  criteria: ReadinessCriteriaFormValues;
  active: boolean;
} {
  return {
    fromPositionId: path.fromPositionId,
    jobFamilyId: path.jobFamilyId,
    nextRoles: parseNextRolesForm(path.nextRoles),
    criteria: parseReadinessCriteriaForm(path.readinessCriteria),
    active: path.active,
  };
}

/** Filters performance employee options for the searchable picker. */
export function filterEmployeeOptions<T extends { id: string; label: string }>(
  options: readonly T[],
  query: string,
  limit = 50,
): T[] {
  const normalized = query.trim().toLowerCase();
  const matches = normalized
    ? options.filter(
        (option) =>
          option.label.toLowerCase().includes(normalized) ||
          option.id.toLowerCase().includes(normalized),
      )
    : options;
  return matches.slice(0, Math.max(1, limit));
}
