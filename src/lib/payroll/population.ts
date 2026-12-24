import type { PopulationEligibility, Prisma } from "@/generated/prisma/client";
import {
  buildPopulationList,
  type PopulationMember,
} from "@/lib/payroll/calc/population";

type LoadPopulationInput = {
  tenantId: string;
  companyId: string;
  periodStart: Date;
  periodEnd: Date;
  cutOffDate: Date;
  employeeIds?: readonly string[];
};

/**
 * Loads employments for a company and classifies them into the immutable
 * population snapshot list (JOINER/RESIGNER/ELIGIBLE). Deterministic ordering
 * is employeeId ascending.
 */
export async function loadPopulation(
  db: Prisma.TransactionClient,
  input: LoadPopulationInput,
): Promise<PopulationMember[]> {
  const employments = await db.employment.findMany({
    where: {
      tenantId: input.tenantId,
      companyId: input.companyId,
      startDate: { lte: input.cutOffDate },
      ...(input.employeeIds && input.employeeIds.length > 0
        ? { employeeId: { in: [...input.employeeIds] } }
        : {}),
    },
    select: {
      employeeId: true,
      startDate: true,
      endDate: true,
      status: true,
      statusEffectiveAt: true,
    },
  });
  return buildPopulationList(
    employments.map((employment) => ({
      employeeId: employment.employeeId,
      startDate: employment.startDate,
      endDate: employment.endDate,
      status: employment.status,
      statusEffectiveAt: employment.statusEffectiveAt,
    })),
    {
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      cutOffDate: input.cutOffDate,
    },
  );
}

export async function createPopulationSnapshots(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    periodId: string;
    runId?: string | null;
    members: readonly PopulationMember[];
    snapshotAt?: Date;
  },
): Promise<number> {
  const snapshotAt = input.snapshotAt ?? new Date();
  for (const member of input.members) {
    await db.populationSnapshot.create({
      data: {
        tenantId: input.tenantId,
        periodId: input.periodId,
        runId: input.runId ?? null,
        employeeId: member.employeeId,
        eligibility: member.eligibility as PopulationEligibility,
        snapshotAt,
      },
    });
  }
  return input.members.length;
}
