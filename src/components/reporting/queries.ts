import "server-only";
import type { ActorContext } from "@/lib/identity/actor-core";
import { prisma } from "@/lib/db/prisma";
/** Company timezone used for locale-aware date rendering on reporting screens. */
export async function getReportingTimezone(
  actor: ActorContext,
): Promise<string | undefined> {
  const companyId = (actor.companyIds ?? []).find(
    (id): id is string => typeof id === "string" && id.length > 0,
  );
  if (!companyId) return undefined;
  const company = await prisma.company.findFirst({
    where: { id: companyId, tenantId: actor.tenantId },
    select: { timezone: true },
  });
  return company?.timezone || undefined;
}
