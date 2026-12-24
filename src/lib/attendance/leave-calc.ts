export type LeaveBalanceAmounts = {
  opening: number;
  granted: number;
  carriedForward: number;
  used: number;
  pending: number;
  expired: number;
};

const CENT = 100;
/** Converts Prisma Decimal/string/number values to a finite JS number. */
export function toLeaveNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const candidate = value as {
    toNumber?: () => number;
    toString?: () => string;
  };
  if (typeof candidate.toNumber === "function") {
    const parsed = candidate.toNumber();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}
/** Rounds day/hour amounts to the schema's two decimal places. */
export function roundLeaveAmount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded = Math.round((Math.abs(value) + Number.EPSILON) * CENT) / CENT;
  if (rounded === 0) return 0;
  return sign * rounded;
}

/** available = opening + granted + carriedForward - used - pending - expired */
export function computeAvailable(balance: LeaveBalanceAmounts): number {
  return roundLeaveAmount(
    balance.opening +
      balance.granted +
      balance.carriedForward -
      balance.used -
      balance.pending -
      balance.expired,
  );
}

/** One twelfth of the annual quota, rounded to two decimals. */
export function monthlyAccrualAmount(annualQuota: number | null): number {
  if (
    annualQuota === null ||
    !Number.isFinite(annualQuota) ||
    annualQuota <= 0
  ) {
    return 0;
  }
  return roundLeaveAmount(annualQuota / 12);
}

/**
 * Amount to grant for a period. MONTHLY grants one twelfth capped by the
 * remaining annual quota; ANNUAL_GRANT tops up to the annual quota once per
 * year; NONE never grants.
 */
export function computeAccrualGrant(input: {
  accrualMethod: "ANNUAL_GRANT" | "MONTHLY" | "NONE" | string;
  annualQuota: number | null;
  granted: number;
}): number {
  if (input.accrualMethod === "NONE") return 0;
  if (
    input.annualQuota === null ||
    !Number.isFinite(input.annualQuota) ||
    input.annualQuota <= 0
  ) {
    return 0;
  }
  const remaining = roundLeaveAmount(input.annualQuota - input.granted);
  if (remaining <= 0) return 0;
  if (input.accrualMethod === "ANNUAL_GRANT") return remaining;
  if (input.accrualMethod === "MONTHLY") {
    return roundLeaveAmount(
      Math.min(monthlyAccrualAmount(input.annualQuota), remaining),
    );
  }
  return 0;
}

/**
 * Carry-forward = min(positive previous available * pct%, absolute cap).
 * A null cap means the percentage is the only limit.
 */
export function computeCarryForward(input: {
  previousAvailable: number;
  carryForwardPct: number;
  carryForwardCap: number | null;
}): number {
  const available = Math.max(0, roundLeaveAmount(input.previousAvailable));
  const pct = input.carryForwardPct;
  if (available <= 0 || !Number.isFinite(pct) || pct <= 0) return 0;
  let amount = roundLeaveAmount(available * (Math.min(pct, 100) / 100));
  if (input.carryForwardCap !== null) {
    const cap = Math.max(0, roundLeaveAmount(input.carryForwardCap));
    amount = Math.min(amount, cap);
  }
  return Math.max(0, roundLeaveAmount(amount));
}

/**
 * Expiry of unused carried-forward days: bounded by remaining carry-forward
 * (carriedForward - expired) and the balance still available at expiry time.
 */
export function computeCarryForwardExpiry(input: {
  carriedForward: number;
  expired: number;
  availableBeforeExpiry: number;
}): number {
  const remainingCarry = Math.max(
    0,
    roundLeaveAmount(input.carriedForward - input.expired),
  );
  const available = Math.max(0, roundLeaveAmount(input.availableBeforeExpiry));
  return roundLeaveAmount(Math.min(remainingCarry, available));
}

/** Carry-forward days still exposed to expiry for balance display. */
export function computeExpiring(input: {
  carriedForward: number;
  expired: number;
  available: number;
}): number {
  return computeCarryForwardExpiry({
    carriedForward: input.carriedForward,
    expired: input.expired,
    availableBeforeExpiry: input.available,
  });
}
