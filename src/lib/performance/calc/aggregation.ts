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

/** Whole-day count between two calendar dates (inclusive boundaries collapse to 1). */
export function daysBetween(start: Date, end: Date): number {
  const diff = end.getTime() - start.getTime();
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.round(diff / 86_400_000);
}
