export const DEFAULT_RATING_SCALE = 5;
export const TEN_POINT_RATING_SCALE = 10;

export type RatingBand =
  | "OUTSTANDING"
  | "EXCEEDS_EXPECTATIONS"
  | "MEETS_EXPECTATIONS"
  | "NEEDS_IMPROVEMENT"
  | "UNSATISFACTORY";

/** br055: default 1-5; 1-10 only when tenant config enables it. */
export function isAllowedRatingScale(
  scale: unknown,
  allowTenPointScale: boolean,
): scale is number {
  if (typeof scale !== "number" || !Number.isInteger(scale)) return false;
  if (scale === DEFAULT_RATING_SCALE) return true;
  return scale === TEN_POINT_RATING_SCALE && allowTenPointScale;
}

/** br055: assessment scores must be integers within 1..ratingScale. */
export function isValidScoreValue(
  score: unknown,
  ratingScale: number,
): score is number {
  if (typeof score !== "number" || !Number.isInteger(score)) return false;
  return score >= 1 && score <= ratingScale;
}

/** Maps a numeric rating onto a five-band scale relative to the active scale. */
export function ratingBand(
  score: number,
  ratingScale: number = DEFAULT_RATING_SCALE,
): RatingBand {
  if (!Number.isFinite(score) || ratingScale <= 0) return "UNSATISFACTORY";
  const ratio = score / ratingScale;
  if (ratio >= 0.9) return "OUTSTANDING";
  if (ratio >= 0.7) return "EXCEEDS_EXPECTATIONS";
  if (ratio >= 0.5) return "MEETS_EXPECTATIONS";
  if (ratio >= 0.3) return "NEEDS_IMPROVEMENT";
  return "UNSATISFACTORY";
}
