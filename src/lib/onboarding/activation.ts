import type { Prisma } from "@/generated/prisma/client";
import {
  DEFAULT_TASK_REQUIREMENT,
  loadTaskRequirements,
} from "@/lib/onboarding/requirements";
import { onboardingError } from "@/lib/onboarding/errors";
import { getConfig } from "@/lib/platform/config";

type OnboardingActivationGateInput = {
  tenantId: string;
  employeeId: string;
  companyId?: string | null;
  fromStatus: string;
  toStatus: string;
};

/**
 * Onboarding activation gate: when EMPLOYMENT.onboarding_gate_activation is
 * true, moving an employment from PREBOARDING to PROBATION/ACTIVE is blocked
 * with ONBOARDING_INCOMPLETE (409) while any required onboarding task is still
 * open (neither COMPLETED nor WAIVED).
 */
export async function assertOnboardingActivationGate(
  tx: Prisma.TransactionClient,
  input: OnboardingActivationGateInput,
): Promise<void> {
  if (input.fromStatus !== "PREBOARDING") return;
  if (input.toStatus !== "PROBATION" && input.toStatus !== "ACTIVE") return;
  const employee = await tx.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId },
    select: {
      companyId: true,
      employment: { select: { employmentTypeId: true } },
    },
  });
  if (!employee) return;
  const companyId = input.companyId ?? employee.companyId;
  const enabled = await getConfig<unknown>(
    input.tenantId,
    companyId,
    "EMPLOYMENT",
    "onboarding_gate_activation",
    tx,
  );
  if (enabled !== true) return;
  const openTasks = await tx.onboardingTask.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      status: { notIn: ["COMPLETED", "WAIVED"] },
    },
    select: { taskCode: true },
  });
  if (openTasks.length === 0) return;
  const requirements = await loadTaskRequirements(tx, {
    tenantId: input.tenantId,
    employeeId: input.employeeId,
    taskCodes: openTasks.map((task) => task.taskCode),
  });
  const blocking = openTasks
    .map((task) => task.taskCode)
    .filter(
      (code) => (requirements.get(code) ?? DEFAULT_TASK_REQUIREMENT).required,
    )
    .sort();
  if (blocking.length > 0) {
    throw onboardingError(
      "ONBOARDING_INCOMPLETE",
      409,
      { onboarding: "incomplete", openTasks: blocking.join(",") },
      "Required onboarding tasks must be completed or waived before activation.",
    );
  }
}
