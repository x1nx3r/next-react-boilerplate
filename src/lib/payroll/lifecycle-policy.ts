export type PayrollRunStatusValue =
  | "DRAFT"
  | "CALCULATING"
  | "REVIEW"
  | "VERIFIED"
  | "APPROVED"
  | "FINALIZED"
  | "PAID";

export const RUN_TRANSITIONS: Record<
  PayrollRunStatusValue,
  readonly PayrollRunStatusValue[]
> = {
  DRAFT: ["CALCULATING"],
  CALCULATING: ["REVIEW"],
  REVIEW: ["VERIFIED"],
  VERIFIED: ["APPROVED"],
  APPROVED: ["FINALIZED"],
  FINALIZED: ["PAID"],
  PAID: [],
};

export function isRunTransitionAllowed(
  from: PayrollRunStatusValue,
  to: PayrollRunStatusValue,
): boolean {
  return RUN_TRANSITIONS[from]?.includes(to) ?? false;
}

export type RunSeparationAction =
  "VERIFY" | "APPROVE" | "FINANCE_SIGN_OFF" | "FINALIZE";

export type RunSeparationActors = {
  createdBy?: string | null;
  verifiedBy?: string | null;
  approvedBy?: string | null;
  financeSignOffBy?: string | null;
  finalizedBy?: string | null;
};

export type RunSeparationViolation =
  "SEPARATION_OF_DUTIES_VIOLATION" | "SELF_APPROVAL_FORBIDDEN";

const STEP_CONFLICTS: Record<
  RunSeparationAction,
  readonly (keyof RunSeparationActors)[]
> = {
  VERIFY: ["approvedBy", "financeSignOffBy", "finalizedBy"],
  APPROVE: ["verifiedBy", "financeSignOffBy", "finalizedBy"],
  FINANCE_SIGN_OFF: ["verifiedBy", "approvedBy", "finalizedBy"],
  FINALIZE: ["verifiedBy", "approvedBy", "financeSignOffBy"],
};

/**
 * Pure separation-of-duties evaluation for run lifecycle steps. Conflicting
 * recorded actors are rejected first (SEPARATION_OF_DUTIES_VIOLATION); acting
 * on a run you requested is self-approval (SELF_APPROVAL_FORBIDDEN).
 */
export function evaluateRunSeparationOfDuties(input: {
  action: RunSeparationAction;
  actorUserId: string;
  actors: RunSeparationActors;
}): RunSeparationViolation | null {
  const conflicts = STEP_CONFLICTS[input.action];
  for (const key of conflicts) {
    if (input.actors[key] && input.actors[key] === input.actorUserId) {
      return "SEPARATION_OF_DUTIES_VIOLATION";
    }
  }
  if (
    (input.action === "APPROVE" ||
      input.action === "FINANCE_SIGN_OFF" ||
      input.action === "FINALIZE") &&
    input.actors.createdBy &&
    input.actors.createdBy === input.actorUserId
  ) {
    return "SELF_APPROVAL_FORBIDDEN";
  }
  return null;
}

export function formatPayslipNumber(
  periodMonth: string,
  sequence: number,
  padding = 5,
): string {
  const safePadding = Math.max(1, Math.trunc(padding));
  const padded = String(Math.max(1, Math.trunc(sequence))).padStart(
    safePadding,
    "0",
  );
  return `PS-${periodMonth.replace(/[^0-9A-Za-z]/g, "")}-${padded}`;
}
