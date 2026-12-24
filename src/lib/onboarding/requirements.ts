import type { Prisma } from "@/generated/prisma/client";

export type TaskRequirement = {
  required: boolean;
  requiresEvidence: boolean;
  ownerRole: string | null;
};

export const DEFAULT_TASK_REQUIREMENT: TaskRequirement = {
  required: true,
  requiresEvidence: false,
  ownerRole: null,
};

/**
 * Resolves the template metadata (required/requiresEvidence) for the employee's
 * onboarding task codes. Matches the employee's company/employment type first,
 * prefers active templates and the most specific match; unknown codes fail
 * closed as required so an activation gate cannot be bypassed by an edited or
 * removed template.
 */
export async function loadTaskRequirements(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    taskCodes: readonly string[];
  },
): Promise<Map<string, TaskRequirement>> {
  const codes = [...new Set(input.taskCodes.filter((code) => code.length > 0))];
  const result = new Map<string, TaskRequirement>();
  if (codes.length === 0) return result;
  const employee = await tx.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId },
    select: {
      companyId: true,
      employment: { select: { employmentTypeId: true } },
    },
  });
  const rows = await tx.onboardingTemplateTask.findMany({
    where: {
      code: { in: codes },
      template: { tenantId: input.tenantId },
    },
    include: {
      template: {
        select: {
          id: true,
          companyId: true,
          employmentTypeId: true,
          active: true,
          createdAt: true,
        },
      },
    },
  });
  const employmentTypeId = employee?.employment?.employmentTypeId ?? null;
  for (const code of codes) {
    const matching = rows.filter((row) => row.code === code);
    const compatible = matching.filter(
      (row) =>
        (row.template.companyId === null ||
          row.template.companyId === employee?.companyId) &&
        (row.template.employmentTypeId === null ||
          row.template.employmentTypeId === employmentTypeId),
    );
    if (compatible.length === 0) {
      // Fail closed: never borrow metadata from another company/employment
      // type; missing or incompatible rows keep the task required.
      result.set(code, DEFAULT_TASK_REQUIREMENT);
      continue;
    }
    const scored = compatible
      .map((row) => ({
        row,
        score:
          (row.template.active ? 8 : 0) +
          (employee && row.template.companyId === employee.companyId ? 4 : 0) +
          (employmentTypeId &&
          row.template.employmentTypeId === employmentTypeId
            ? 4
            : 0) +
          (row.template.companyId === null ? 1 : 0) +
          (row.template.employmentTypeId === null ? 1 : 0),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const timeDiff =
          b.row.template.createdAt.getTime() -
          a.row.template.createdAt.getTime();
        if (timeDiff !== 0) return timeDiff;
        return b.row.template.id.localeCompare(a.row.template.id);
      });
    const chosen = scored[0]?.row;
    if (!chosen) {
      result.set(code, DEFAULT_TASK_REQUIREMENT);
      continue;
    }
    result.set(code, {
      required: chosen.required,
      requiresEvidence: chosen.requiresEvidence,
      ownerRole: chosen.ownerRole,
    });
  }
  return result;
}
