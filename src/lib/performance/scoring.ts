import type { Prisma } from "@/generated/prisma/client";
import {
  aggregate360,
  categoryScores,
  compositeRating,
  effectiveGoalWeights,
  effectiveWeightForCriterion,
  roundHalfUp,
  weightedScore,
  type CycleWeights,
  type WeightedCriterion,
} from "@/lib/performance/calc";
import { toNumber } from "@/lib/performance/serialize";

export function storedScoreRecords(
  scores: unknown,
): Array<Record<string, unknown>> {
  if (!Array.isArray(scores)) return [];
  return scores.filter(
    (item): item is Record<string, unknown> =>
      item !== null && typeof item === "object" && !Array.isArray(item),
  );
}

/**
 * Resolves raw stored criteria into weighted criteria using the current
 * effective goal weights (duration-weighted GoalVersions). Explicit zero
 * weights are preserved so br100 excludes them.
 */
function resolveCriteria(
  scores: unknown,
  goalWeights: Readonly<Record<string, number>> = {},
): WeightedCriterion[] {
  const criteria: WeightedCriterion[] = [];
  for (const record of storedScoreRecords(scores)) {
    if (typeof record.score !== "number") continue;
    criteria.push({
      score: record.score,
      weight: effectiveWeightForCriterion(record, goalWeights),
      category: typeof record.category === "string" ? record.category : "KPI",
    });
  }
  return criteria;
}

function summarizeCriteria(
  criteria: readonly WeightedCriterion[],
  weights: CycleWeights,
): { weightedScore: number; overallRating: number } {
  const weighted = roundHalfUp(weightedScore(criteria), 4);
  const categories = categoryScores(criteria);
  const overall =
    categories.kpi !== null && categories.competency !== null
      ? roundHalfUp(
          compositeRating(
            {
              kpiScore: categories.kpi,
              competencyScore: categories.competency,
            },
            weights,
          ),
          4,
        )
      : roundHalfUp(weighted, 4);
  return { weightedScore: weighted, overallRating: overall };
}

type ScoringReview = {
  id: string;
  status: string;
  scores: unknown;
};

type ReviewScoreResult = {
  weightedScore: number | null;
  overallRating: number | null;
};

type EmployeeScoringResult = {
  results: Record<string, ReviewScoreResult>;
  includedReviewers: string[];
  missingReviewers: string[];
};

/**
 * Single deterministic scoring path shared by aggregateReview,
 * changeGoalTarget and closeCycle: per-review weighted/composite score plus
 * optional 360 aggregation. Scoreless reviews (e.g. waived DRAFT peer rows)
 * yield null aggregates and are excluded from the 360 denominator.
 */
export function computeEmployeeScores(
  reviews: readonly ScoringReview[],
  weights: CycleWeights,
  goalWeights: Readonly<Record<string, number>> = {},
  enable360 = false,
): EmployeeScoringResult {
  const prepared = reviews.map((review) => {
    const criteria = resolveCriteria(review.scores, goalWeights);
    return {
      review,
      criteria,
      summary:
        criteria.length > 0 ? summarizeCriteria(criteria, weights) : null,
    };
  });
  let includedReviewers: string[] = [];
  let missingReviewers: string[] = [];
  let aggregated360: number | null = null;
  if (enable360) {
    const aggregation = aggregate360(
      prepared.map((entry) => ({
        reviewerId: entry.review.id,
        submitted: entry.criteria.length > 0 && entry.review.status !== "DRAFT",
        scores: entry.criteria,
      })),
    );
    includedReviewers = aggregation.includedReviewers;
    missingReviewers = aggregation.missingReviewers;
    if (aggregation.includedReviewers.length > 1) {
      aggregated360 = aggregation.overallRating;
    }
  }
  const results: Record<string, ReviewScoreResult> = {};
  for (const entry of prepared) {
    if (entry.summary === null) {
      results[entry.review.id] = { weightedScore: null, overallRating: null };
      continue;
    }
    results[entry.review.id] = {
      weightedScore: entry.summary.weightedScore,
      overallRating: aggregated360 ?? entry.summary.overallRating,
    };
  }
  return { results, includedReviewers, missingReviewers };
}

/** Loads effective (duration-weighted) goal weights for one employee+cycle. */
export async function loadEmployeeGoalWeights(
  tx: Prisma.TransactionClient,
  tenantId: string,
  cycle: { id: string; periodEnd: Date },
  employeeId: string,
): Promise<Record<string, number>> {
  const goals = await tx.goal.findMany({
    where: { tenantId, cycleId: cycle.id, employeeId },
    include: {
      versions: {
        orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  return effectiveGoalWeights(
    goals.map((goal) => ({
      id: goal.id,
      versions: goal.versions.map((version) => ({
        effectiveFrom: version.effectiveFrom,
        weight: toNumber(version.weight) ?? 0,
      })),
    })),
    cycle.periodEnd,
  );
}
