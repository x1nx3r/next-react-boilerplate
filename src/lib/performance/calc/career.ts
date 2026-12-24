import { roundHalfUp } from "./weighted";
export type ReadinessStatus = "INSUFFICIENT_DATA" | "NOT_READY" | "READY";
export type ReadinessCriteria = {
  minPerformanceRating?: number;
  maxCompetencyGap?: number;
  minTenureYears?: number;
  maxOpenDevelopmentPlans?: number;
};
export type PromotionReadinessInput = {
  performanceRating?: number | null;
  ratingScale?: number | null;
  competencyGaps?: readonly (number | null)[] | null;
  tenureYears?: number | null;
  openDevelopmentPlans?: number;
  criteria?: ReadinessCriteria | null;
};
export type PromotionReadinessResult = {
  status: ReadinessStatus;
  sufficientData: boolean;
  summary: string;
  missingData: string[];
  failedCriteria: string[];
  maxCompetencyGap: number | null;
};
const CRITERIA_KEYS = [
  "minPerformanceRating",
  "maxCompetencyGap",
  "minTenureYears",
  "maxOpenDevelopmentPlans",
] as const;
function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return value;
}
const CRITERIA_ALIASES: Record<keyof ReadinessCriteria, readonly string[]> = {
  minPerformanceRating: [
    "minPerformanceRating",
    "minRating",
    "minimumPerformanceRating",
  ],
  maxCompetencyGap: ["maxCompetencyGap", "maxGap", "maximumCompetencyGap"],
  minTenureYears: ["minTenureYears", "minTenure", "minimumTenureYears"],
  maxOpenDevelopmentPlans: [
    "maxOpenDevelopmentPlans",
    "maxOpenPlans",
    "maximumOpenDevelopmentPlans",
  ],
};
export function isValidReadinessCriteria(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  for (const aliases of Object.values(CRITERIA_ALIASES)) {
    for (const alias of aliases) {
      if (record[alias] === undefined || record[alias] === null) continue;
      const numeric = finiteNumber(record[alias]);
      if (numeric === undefined || numeric < 0) return false;
    }
  }
  return true;
}
export function parseReadinessCriteria(value: unknown): ReadinessCriteria {
  if (!isValidReadinessCriteria(value) || !value) return {};
  const record = value as Record<string, unknown>;
  const criteria: ReadinessCriteria = {};
  for (const key of CRITERIA_KEYS) {
    for (const alias of CRITERIA_ALIASES[key]) {
      if (record[alias] === undefined || record[alias] === null) continue;
      const numeric = finiteNumber(record[alias]);
      if (numeric !== undefined && numeric >= 0) {
        criteria[key] = numeric;
        break;
      }
    }
  }
  return criteria;
}
/** Whole years in a position/employment, rounded to 2 decimals; invalid -> null. */
export function computeTenureYears(
  startDate: Date | string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (startDate === null || startDate === undefined) return null;
  const start = startDate instanceof Date ? startDate : new Date(startDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) {
    return null;
  }
  const diff = now.getTime() - start.getTime();
  if (diff < 0) return 0;
  return roundHalfUp(diff / (365.25 * 86_400_000), 2);
}
/**
 * Descriptive promotion readiness (never triggers promotion). Missing
 * performance rating or tenure yields INSUFFICIENT_DATA; otherwise criteria
 * from the career path are evaluated against rating, gaps, tenure and open
 * development plans.
 */
export function evaluatePromotionReadiness(
  input: PromotionReadinessInput,
): PromotionReadinessResult {
  const missingData: string[] = [];
  const rating = finiteNumber(input.performanceRating);
  if (rating === null || rating === undefined) {
    missingData.push("performanceRating");
  }
  const tenureYears = finiteNumber(input.tenureYears);
  if (tenureYears === null || tenureYears === undefined) {
    missingData.push("tenureYears");
  }
  const rawGaps = input.competencyGaps;
  const finiteGaps: number[] = [];
  let incompleteGaps = false;
  if (rawGaps === undefined || rawGaps === null || rawGaps.length === 0) {
    incompleteGaps = true;
  } else {
    for (const gap of rawGaps) {
      if (typeof gap === "number" && Number.isFinite(gap)) {
        finiteGaps.push(gap);
      } else {
        incompleteGaps = true;
      }
    }
  }
  if (incompleteGaps) {
    missingData.push("competencyGaps");
  }
  const maxGap = finiteGaps.length > 0 ? Math.max(...finiteGaps, 0) : 0;
  const openPlans =
    typeof input.openDevelopmentPlans === "number" &&
    Number.isFinite(input.openDevelopmentPlans)
      ? Math.max(0, Math.trunc(input.openDevelopmentPlans))
      : 0;
  if (missingData.length > 0) {
    return {
      status: "INSUFFICIENT_DATA",
      sufficientData: false,
      summary: "insufficient data",
      missingData,
      failedCriteria: [],
      maxCompetencyGap: finiteGaps.length > 0 ? maxGap : null,
    };
  }
  const criteria = parseReadinessCriteria(input.criteria);
  const failedCriteria: string[] = [];
  if (
    criteria.minPerformanceRating !== undefined &&
    (rating as number) < criteria.minPerformanceRating
  ) {
    failedCriteria.push("minPerformanceRating");
  }
  if (
    criteria.maxCompetencyGap !== undefined &&
    maxGap > criteria.maxCompetencyGap
  ) {
    failedCriteria.push("maxCompetencyGap");
  }
  if (
    criteria.minTenureYears !== undefined &&
    (tenureYears as number) < criteria.minTenureYears
  ) {
    failedCriteria.push("minTenureYears");
  }
  if (
    criteria.maxOpenDevelopmentPlans !== undefined &&
    openPlans > criteria.maxOpenDevelopmentPlans
  ) {
    failedCriteria.push("maxOpenDevelopmentPlans");
  }
  if (failedCriteria.length > 0) {
    return {
      status: "NOT_READY",
      sufficientData: true,
      summary: "not ready",
      missingData: [],
      failedCriteria,
      maxCompetencyGap: finiteGaps.length > 0 ? maxGap : null,
    };
  }
  return {
    status: "READY",
    sufficientData: true,
    summary: "ready",
    missingData: [],
    failedCriteria: [],
    maxCompetencyGap: finiteGaps.length > 0 ? maxGap : null,
  };
}
/** Validates nextRoles JSON: non-empty array of position ids/objects or a map. */
export function isValidCareerNextRoles(value: unknown): boolean {
  if (Array.isArray(value)) {
    if (value.length === 0) return false;
    return value.every((item) => {
      if (typeof item === "string") return item.trim().length > 0;
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return false;
      }
      const record = item as Record<string, unknown>;
      const positionId = record.positionId ?? record.id;
      if (typeof positionId !== "string" || positionId.trim().length === 0) {
        return false;
      }
      if (
        record.notes !== undefined &&
        record.notes !== null &&
        typeof record.notes !== "string"
      ) {
        return false;
      }
      return true;
    });
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return false;
    return entries.every(
      ([key, notes]) =>
        key.trim().length > 0 &&
        (notes === null ||
          notes === undefined ||
          typeof notes === "string" ||
          typeof notes === "object"),
    );
  }
  return false;
}
