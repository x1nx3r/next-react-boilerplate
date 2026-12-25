import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

export type ExportJobScopeFields = {
  filters?: Prisma.JsonValue | Record<string, unknown> | null;
  requestedCompanyIds?: Prisma.JsonValue | null;
};

function parseRequestedCompanyIds(value: unknown): string[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value)) return null;
  const ids = value
    .filter((id): id is string => typeof id === "string" && id.trim() !== "")
    .map((id) => id.trim());
  return [...new Set(ids)];
}

function actorHasTenantWideScope(actor: ActorContext): boolean {
  return (actor.scopes ?? []).some(
    (scope) => scope.scopeType === "TENANT" || scope.scopeType === "GROUP",
  );
}

/**
 * Re-checks an export job's company filter and its creator-scope snapshot
 * against the actor's current companyIds. New jobs record the creator's
 * companyIds; legacy rows with a null snapshot are only allowed when the job
 * is provably confined to a currently allowed company filter or the actor
 * holds a tenant-wide/group-wide scope.
 */
export function assertExportJobCompanyScope(
  actor: ActorContext,
  job: ExportJobScopeFields,
): void {
  const currentCompanyIds = new Set(actor.companyIds ?? []);
  let filterCompanyId: string | null = null;
  if (
    job.filters &&
    typeof job.filters === "object" &&
    !Array.isArray(job.filters)
  ) {
    const raw = (job.filters as Record<string, unknown>).companyId;
    if (typeof raw === "string" && raw.trim().length > 0) {
      filterCompanyId = raw.trim();
    }
  }
  if (filterCompanyId && !currentCompanyIds.has(filterCompanyId)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job is outside the actor's current company scope.",
    );
  }
  const snapshot = parseRequestedCompanyIds(job.requestedCompanyIds);
  if (snapshot === null) {
    if (filterCompanyId) return;
    if (actorHasTenantWideScope(actor)) return;
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job has no recorded company scope.",
    );
  }
  if (snapshot.length === 0) {
    if (currentCompanyIds.size > 0) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Export job is outside the actor's current company scope.",
      );
    }
    return;
  }
  for (const companyId of snapshot) {
    if (!currentCompanyIds.has(companyId)) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Export job is outside the actor's current company scope.",
      );
    }
  }
}
