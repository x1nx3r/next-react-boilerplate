import { roundHalfUp, weightedScore, type WeightedCriterion } from "./weighted";

export type ReviewerAggregationInput = {
  reviewerId: string;
  weight?: number;
  submitted: boolean;
  scores: readonly WeightedCriterion[];
};

export type Aggregation360Result = {
  overallRating: number;
  includedReviewers: string[];
  missingReviewers: string[];
  normalizedScores: Record<string, number>;
};

/**
 * br114: reviewer scores are normalized per reviewer (their criteria
 * weighted), then averaged with reviewer weights. Missing submissions are
 * excluded from the denominator and reported, never counted as zero.
 */
export function aggregate360(
  reviewers: readonly ReviewerAggregationInput[],
): Aggregation360Result {
  const normalizedScores: Record<string, number> = {};
  const includedReviewers: string[] = [];
  const missingReviewers: string[] = [];
  let numerator = 0;
  let denominator = 0;
  for (const reviewer of reviewers) {
    if (!reviewer.submitted) {
      missingReviewers.push(reviewer.reviewerId);
      continue;
    }
    const normalized = weightedScore(reviewer.scores);
    normalizedScores[reviewer.reviewerId] = normalized;
    includedReviewers.push(reviewer.reviewerId);
    const weight =
      typeof reviewer.weight === "number" &&
      Number.isFinite(reviewer.weight) &&
      reviewer.weight > 0
        ? reviewer.weight
        : 1;
    numerator += normalized * weight;
    denominator += weight;
  }
  const overallRating =
    denominator === 0 ? 0 : roundHalfUp(numerator / denominator, 4);
  return {
    overallRating,
    includedReviewers,
    missingReviewers,
    normalizedScores,
  };
}

export type AchievementVersion = {
  achievement: number;
  days: number;
};

/**
 * br056: duration-weighted proportion over goal versions,
 * sum(achievement_v * days_v) / sum(days_v).
 */
export function durationWeightedAchievement(
  versions: readonly AchievementVersion[],
): number {
  let numerator = 0;
  let denominator = 0;
  for (const version of versions) {
    if (!Number.isFinite(version.achievement)) continue;
    if (!Number.isFinite(version.days) || version.days <= 0) continue;
    numerator += version.achievement * version.days;
    denominator += version.days;
  }
  if (denominator === 0) return 0;
  return roundHalfUp(numerator / denominator, 4);
}

/** Whole-day count between two calendar dates; non-positive spans return 0. */
export function daysBetween(start: Date, end: Date): number {
  const diff = end.getTime() - start.getTime();
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.round(diff / 86_400_000);
}
export type GoalVersionWeight = {
  effectiveFrom: Date;
  weight: number;
};

/**
 * br056: effective weight per goal over the cycle, duration-weighted across
 * its append-only GoalVersion rows. Used to keep scoring consistent after a
 * mid-cycle target/weight change without rewriting submitted raw scores.
 */
export function effectiveGoalWeights(
  goals: ReadonlyArray<{
    id: string;
    versions: readonly GoalVersionWeight[];
  }>,
  periodEnd: Date,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const goal of goals) {
    if (goal.versions.length === 0) continue;
    const ordered = [...goal.versions].sort(
      (left, right) =>
        left.effectiveFrom.getTime() - right.effectiveFrom.getTime(),
    );
    const entries = ordered.map((version, index) => {
      const next = ordered[index + 1];
      const end = next ? next.effectiveFrom : periodEnd;
      return {
        achievement: version.weight,
        days: Math.max(1, daysBetween(version.effectiveFrom, end)),
      };
    });
    const effective = durationWeightedAchievement(entries);
    if (effective > 0) result[goal.id] = effective;
  }
  return result;
}

/** Resolves the effective weight for a stored/raw criterion against goal weights. */
export function effectiveWeightForCriterion(
  criterion: {
    criterionId?: unknown;
    goalId?: unknown;
    weight?: unknown;
    [key: string]: unknown;
  },
  goalWeights: Readonly<Record<string, number>>,
): number {
  const hasExplicitWeight =
    typeof criterion.weight === "number" && Number.isFinite(criterion.weight);
  // br100: a zero (or negative) criterion weight excludes the criterion from
  // both numerator and denominator; it must never be replaced by a default.
  if (hasExplicitWeight && (criterion.weight as number) <= 0) return 0;
  const rawId =
    typeof criterion.criterionId === "string"
      ? criterion.criterionId
      : typeof criterion.goalId === "string"
        ? criterion.goalId
        : "";
  const candidates = [
    rawId,
    rawId.startsWith("goal:") ? rawId.slice("goal:".length) : `goal:${rawId}`,
  ];
  for (const key of candidates) {
    if (!key) continue;
    if (!Object.prototype.hasOwnProperty.call(goalWeights, key)) continue;
    const weight = goalWeights[key];
    if (typeof weight === "number" && Number.isFinite(weight) && weight > 0) {
      return weight;
    }
  }
  if (hasExplicitWeight) return criterion.weight as number;
  return 1;
}
