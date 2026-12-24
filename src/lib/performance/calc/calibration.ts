import { ratingBand, type RatingBand } from "./rating";
import { roundHalfUp } from "./weighted";

export type FinalRatingInput = {
  calibratedRating?: number | null;
  overallRating?: number | null;
  weightedScore?: number | null;
};

export type FinalRatingResult = {
  rating: number | null;
  source: "CALIBRATED" | "OVERALL" | "WEIGHTED" | "NONE";
};

/** Calibrated rating wins; otherwise overall aggregate, then weighted score. */
export function resolveFinalRating(input: FinalRatingInput): FinalRatingResult {
  if (
    typeof input.calibratedRating === "number" &&
    Number.isFinite(input.calibratedRating)
  ) {
    return {
      rating: roundHalfUp(input.calibratedRating, 4),
      source: "CALIBRATED",
    };
  }
  if (
    typeof input.overallRating === "number" &&
    Number.isFinite(input.overallRating)
  ) {
    return {
      rating: roundHalfUp(input.overallRating, 4),
      source: "OVERALL",
    };
  }
  if (
    typeof input.weightedScore === "number" &&
    Number.isFinite(input.weightedScore)
  ) {
    return { rating: roundHalfUp(input.weightedScore, 4), source: "WEIGHTED" };
  }
  return { rating: null, source: "NONE" };
}

/** Calibrated ratings may be decimal but must stay inside the active scale. */
export function isValidCalibratedRating(
  value: unknown,
  ratingScale: number,
): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  return value >= 1 && value <= ratingScale;
}

export function calibrationDelta(
  overallRating: number | null | undefined,
  calibratedRating: number | null | undefined,
): number | null {
  if (
    typeof overallRating !== "number" ||
    !Number.isFinite(overallRating) ||
    typeof calibratedRating !== "number" ||
    !Number.isFinite(calibratedRating)
  ) {
    return null;
  }
  return roundHalfUp(calibratedRating - overallRating, 4);
}

export type RatingDistributionRow = { band: RatingBand; count: number };

/** Distribution by band, always returning all five bands in fixed order. */
export function ratingDistribution(
  ratings: readonly number[],
  ratingScale: number,
): RatingDistributionRow[] {
  const order: RatingBand[] = [
    "OUTSTANDING",
    "EXCEEDS_EXPECTATIONS",
    "MEETS_EXPECTATIONS",
    "NEEDS_IMPROVEMENT",
    "UNSATISFACTORY",
  ];
  const counts = new Map<RatingBand, number>(order.map((band) => [band, 0]));
  for (const rating of ratings) {
    if (typeof rating !== "number" || !Number.isFinite(rating)) continue;
    const band = ratingBand(rating, ratingScale);
    counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  return order.map((band) => ({ band, count: counts.get(band) ?? 0 }));
}
