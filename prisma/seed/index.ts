import type { PrismaClient } from "../../src/generated/prisma/client";
import { seedAttendanceLeaveExt } from "./attendance-leave";
import {
  seedAuditExt,
  seedDocumentsExt,
  seedNotificationsExt,
  seedPlatformHistoryExt,
  seedReportingExt,
} from "./comm-reports";
import { createSeedContext, type SeedContext } from "./context";
import { seedHiringExt } from "./hiring";
import { seedOrgPeopleExt, type TenantOrgData } from "./org-people";
import { seedPayrollExt } from "./payroll";
import { seedPerformanceExt } from "./performance";
import { validateSeed } from "./validate";
import {
  seedWorkflowDefinitionsExt,
  seedWorkflowDelegations,
} from "./workflows";

export type ExtensiveSeedOptions = {
  passwordHash: string;
  profile?: string;
  anchor?: string;
};

export async function seedExtensive(
  prisma: PrismaClient,
  options: ExtensiveSeedOptions,
): Promise<void> {
  const ctx = await createSeedContext(prisma, options.passwordHash, {
    profile: options.profile,
    anchor: options.anchor,
  });
  if (ctx.profile === "minimal") {
    console.log("[seed] profile=minimal: skipped extensive modules");
    await validateSeed(ctx);
    return;
  }
  const startedAt = Date.now();
  console.log(
    `[seed] profile=${ctx.profile} anchor=${ctx.anchor.toISOString()} starting extensive seed`,
  );
  await seedWorkflowDefinitionsExt(ctx);
  const org = await seedOrgPeopleExt(ctx);
  await seedWorkflowDelegations(ctx, org);
  await seedAttendanceLeaveExt(
    ctx,
    org as Record<"STC" | "TCN" | "TCL", TenantOrgData>,
  );
  await seedPayrollExt(ctx, org);
  await seedHiringExt(ctx, org);
  await seedPerformanceExt(ctx, org);
  await seedDocumentsExt(ctx, org);
  await seedNotificationsExt(ctx, org);
  await seedAuditExt(ctx, org);
  await seedReportingExt(ctx, org);
  await seedPlatformHistoryExt(ctx, org);
  await validateSeed(ctx);
  console.log(
    `[seed] extensive seed complete in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
  );
}

export type { SeedContext };
