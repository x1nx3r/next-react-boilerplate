import type { Prisma } from "@/generated/prisma/client";

export type CalcTrace = {
  formula: string;
  inputs: Record<string, unknown>;
  result: string;
};

export type CalcResult = {
  amount: Prisma.Decimal;
  trace: CalcTrace;
};
