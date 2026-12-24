export type CompetencyLevelDefinition = {
  level: number;
  label: string;
  description?: string;
};
export type CompetencyGapInput = {
  expectedLevel?: number | null;
  currentLevel?: number | null;
  required?: boolean;
  leveled?: boolean;
};
export type CompetencyGapResult = {
  expectedLevel: number | null;
  currentLevel: number | null;
  gap: number | null;
  incomplete: boolean;
};
export type ShineTemplateCompetency = {
  code: string;
  name: string;
  category: string;
  description: string;
  levels: CompetencyLevelDefinition[];
};
function finiteLevel(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}
/** Validates the optional levels JSON: unique positive integer levels with labels. */
export function isValidCompetencyLevels(
  value: unknown,
): value is CompetencyLevelDefinition[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  const seen = new Set<number>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const record = item as Record<string, unknown>;
    const level = record.level;
    if (typeof level !== "number" || !Number.isInteger(level) || level < 1) {
      return false;
    }
    if (seen.has(level)) return false;
    seen.add(level);
    if (typeof record.label !== "string" || record.label.trim().length === 0) {
      return false;
    }
    if (
      record.description !== undefined &&
      record.description !== null &&
      typeof record.description !== "string"
    ) {
      return false;
    }
  }
  return true;
}
export function isLeveledCompetency(levels: unknown): boolean {
  return Array.isArray(levels) && levels.length > 0;
}
/**
 * br058: leveled gap is expected - current; binary gap is 1 when the
 * competency is required and current < expected, else 0. Missing data never
 * invents a gap: gap is null and incomplete is true.
 */
export function computeCompetencyGap(
  input: CompetencyGapInput,
): CompetencyGapResult {
  const expectedLevel = finiteLevel(input.expectedLevel);
  const currentLevel = finiteLevel(input.currentLevel);
  if (expectedLevel === null || currentLevel === null) {
    return {
      expectedLevel,
      currentLevel,
      gap: null,
      incomplete: true,
    };
  }
  if (input.leveled === false) {
    return {
      expectedLevel,
      currentLevel,
      gap: input.required !== false && currentLevel < expectedLevel ? 1 : 0,
      incomplete: false,
    };
  }
  return {
    expectedLevel,
    currentLevel,
    gap: expectedLevel - currentLevel,
    incomplete: false,
  };
}
function readScoreValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.score === "number" && Number.isFinite(record.score)) {
      return record.score;
    }
    if (typeof record.level === "number" && Number.isFinite(record.level)) {
      return record.level;
    }
  }
  return null;
}
/**
 * Extracts the latest assessment level for one competency from a stored
 * PerformanceReview.scores payload. Supports array criteria keyed by
 * criterionId/competencyId/id (with or without the "competency:" prefix) and
 * plain object maps keyed by competency id.
 */
export function extractCompetencyLevel(
  scores: unknown,
  competencyId: string,
): number | null {
  if (!competencyId) return null;
  const prefixed = `competency:${competencyId}`;
  const matches = (value: unknown): boolean =>
    typeof value === "string" && (value === competencyId || value === prefixed);
  if (Array.isArray(scores)) {
    for (const item of scores) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      const key =
        record.competencyId ?? record.criterionId ?? record.goalId ?? record.id;
      if (!matches(key)) continue;
      const score = readScoreValue(record);
      if (score !== null) return score;
    }
    return null;
  }
  if (scores && typeof scores === "object") {
    const record = scores as Record<string, unknown>;
    const direct = record[competencyId] ?? record[prefixed];
    return readScoreValue(direct);
  }
  return null;
}
const SHINE_LEVELS: CompetencyLevelDefinition[] = [
  {
    level: 1,
    label: "Awareness",
    description: "Understands the basics with guidance.",
  },
  {
    level: 2,
    label: "Working knowledge",
    description: "Applies the competency in routine situations.",
  },
  {
    level: 3,
    label: "Proficient",
    description: "Delivers consistently and independently.",
  },
  {
    level: 4,
    label: "Advanced",
    description: "Coaches others and handles complex situations.",
  },
  {
    level: 5,
    label: "Role model",
    description: "Shapes standards and exemplify the competency.",
  },
];
/** Built-in SHINE competency template cloned when a framework requests it. */
export const SHINE_COMPETENCY_TEMPLATE: readonly ShineTemplateCompetency[] = [
  {
    code: "SHINE_INTEGRITY",
    name: "Integrity",
    category: "CORE",
    description:
      "Acts honestly, transparently and in line with company values.",
    levels: SHINE_LEVELS,
  },
  {
    code: "SHINE_CUSTOMER",
    name: "Customer Focus",
    category: "CORE",
    description:
      "Anticipates and delivers value to internal and external customers.",
    levels: SHINE_LEVELS,
  },
  {
    code: "SHINE_COLLABORATION",
    name: "Collaboration",
    category: "CORE",
    description: "Works across teams to reach shared outcomes.",
    levels: SHINE_LEVELS,
  },
  {
    code: "SHINE_EXCELLENCE",
    name: "Excellence",
    category: "CORE",
    description: "Takes ownership and improves outcomes continuously.",
    levels: SHINE_LEVELS,
  },
  {
    code: "SHINE_INNOVATION",
    name: "Innovation",
    category: "CORE",
    description: "Experiments, learns and applies better ways of working.",
    levels: SHINE_LEVELS,
  },
];
