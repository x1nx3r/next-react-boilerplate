import { Prisma } from "@/generated/prisma/client";

export type MoneyInput = Prisma.Decimal | string | number;

const MONEY_SCALE = 2;

export function toDecimal(value: MoneyInput): Prisma.Decimal {
  if (Prisma.Decimal.isDecimal(value)) {
    return new Prisma.Decimal(value as Prisma.Decimal);
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new RangeError("Money amount must be finite.");
  }
  return new Prisma.Decimal(value);
}

export function roundHalfUp(
  value: Prisma.Decimal,
  scale = MONEY_SCALE,
): Prisma.Decimal {
  return value.toDecimalPlaces(scale, Prisma.Decimal.ROUND_HALF_UP);
}

export function divideHalfUp(
  numerator: Prisma.Decimal,
  denominator: Prisma.Decimal,
  scale = MONEY_SCALE,
): Prisma.Decimal {
  if (denominator.isZero()) {
    throw new RangeError("Cannot divide by zero.");
  }
  return numerator
    .div(denominator)
    .toDecimalPlaces(scale, Prisma.Decimal.ROUND_HALF_UP);
}

export function sumDecimals(values: readonly Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce(
    (total, value) => total.plus(value),
    new Prisma.Decimal(0),
  );
}

export function decimalString(value: Prisma.Decimal): string {
  return value.toFixed(MONEY_SCALE);
}
