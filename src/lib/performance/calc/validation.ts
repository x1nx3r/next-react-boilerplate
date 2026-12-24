export type BehavioralRef = Record<string, string>;

/**
 * Every goal needs a behavioral definition: descriptions for each integer
 * score on the active rating scale.
 */
export function isValidBehavioralRef(
  value: unknown,
  ratingScale: number,
): value is BehavioralRef {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  for (let score = 1; score <= ratingScale; score += 1) {
    const description = record[String(score)];
    if (typeof description !== "string" || description.trim().length === 0) {
      return false;
    }
  }
  return true;
}

export type PopulationFilter = {
  companyId?: string;
  companyIds?: string[];
  orgUnitIds?: string[];
  employmentTypeIds?: string[];
};

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" && item.trim().length > 0)
  );
}

/** Population JSON filter: company / org units / employment types, all optional. */
export function isValidPopulationFilter(
  value: unknown,
): value is PopulationFilter {
  if (value === undefined || value === null) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const allowedKeys = new Set([
    "companyId",
    "companyIds",
    "orgUnitIds",
    "employmentTypeIds",
  ]);
  for (const key of Object.keys(record)) {
    if (!allowedKeys.has(key)) return false;
  }
  if (
    record.companyId !== undefined &&
    (typeof record.companyId !== "string" ||
      record.companyId.trim().length === 0)
  ) {
    return false;
  }
  for (const key of [
    "companyIds",
    "orgUnitIds",
    "employmentTypeIds",
  ] as const) {
    if (record[key] !== undefined && !isStringArray(record[key])) return false;
  }
  return true;
}

export function isPeriodOrdered(start: Date, end: Date): boolean {
  return (
    start instanceof Date &&
    end instanceof Date &&
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime()) &&
    start.getTime() < end.getTime()
  );
}
