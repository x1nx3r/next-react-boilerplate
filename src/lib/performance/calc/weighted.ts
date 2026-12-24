export type WeightedCriterion = {
  score: number;
  weight: number;
  category?: string;
};

export type CycleWeights = { kpi: number; competency: number };

/** Half-up decimal rounding, avoiding binary-float drift such as 1.005. */
export function roundHalfUp(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const rounded = Math.sign(scaled) * Math.floor(Math.abs(scaled) + 0.5 + 1e-9);
  return rounded / factor;
}

/**
 * br100: weighted average over applicable criteria. Criteria with weight <= 0
 * are excluded from both numerator and denominator.
 */
export function weightedScore(criteria: readonly WeightedCriterion[]): number {
  let numerator = 0;
  let denominator = 0;
  for (const criterion of criteria) {
    if (!Number.isFinite(criterion.score)) continue;
    if (!Number.isFinite(criterion.weight) || criterion.weight <= 0) continue;
    numerator += criterion.score * criterion.weight;
    denominator += criterion.weight;
  }
  if (denominator === 0) return 0;
  return numerator / denominator;
}

/** Per-category weighted averages (KPI / COMPETENCY) for composite rating. */
export function categoryScores(criteria: readonly WeightedCriterion[]): {
  kpi: number | null;
  competency: number | null;
} {
  const kpi = criteria.filter(
    (criterion) => (criterion.category ?? "KPI") === "KPI",
  );
  const competency = criteria.filter(
    (criterion) => criterion.category === "COMPETENCY",
  );
  const hasKpi = kpi.some(
    (criterion) => Number.isFinite(criterion.score) && criterion.weight > 0,
  );
  const hasCompetency = competency.some(
    (criterion) => Number.isFinite(criterion.score) && criterion.weight > 0,
  );
  return {
    kpi: hasKpi ? weightedScore(kpi) : null,
    competency: hasCompetency ? weightedScore(competency) : null,
  };
}

/** Composite rating: kpiScore * (kpiWeight/100) + competencyScore * (competencyWeight/100). */
export function compositeRating(
  scores: { kpiScore: number; competencyScore: number },
  weights: CycleWeights,
): number {
  return (
    scores.kpiScore * (weights.kpi / 100) +
    scores.competencyScore * (weights.competency / 100)
  );
}

/** Sum of every numeric weight value in a plain object, or null if malformed. */
export function sumWeightValues(value: unknown): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.values(value as Record<string, unknown>);
  if (entries.length === 0) return null;
  let sum = 0;
  for (const entry of entries) {
    if (typeof entry !== "number" || !Number.isFinite(entry) || entry < 0) {
      return null;
    }
    sum += entry;
  }
  return sum;
}

/** True when weights are a plain object of non-negative numbers summing to 100. */
export function weightsSumTo100(value: unknown): boolean {
  const sum = sumWeightValues(value);
  return sum !== null && Math.abs(sum - 100) < 1e-6;
}

/** Reads {kpi, competency} from {kpi, competency} or {kpiWeight, competencyWeight}. */
export function readCycleWeights(value: unknown): CycleWeights | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const kpi = record.kpi ?? record.kpiWeight;
  const competency = record.competency ?? record.competencyWeight;
  if (typeof kpi !== "number" || !Number.isFinite(kpi) || kpi < 0) return null;
  if (
    typeof competency !== "number" ||
    !Number.isFinite(competency) ||
    competency < 0
  ) {
    return null;
  }
  return { kpi, competency };
}
