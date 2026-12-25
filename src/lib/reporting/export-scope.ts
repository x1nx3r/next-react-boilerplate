import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

export const REQUESTED_COMPANY_IDS_KEY = "__requestedCompanyIds";

export type ExportJobScopeFields = {
  filters?: Prisma.JsonValue | Record<string, unknown> | null;
};

function normalizeCompanyIds(companyIds: readonly string[]): string[] {
  return [
    ...new Set(
      companyIds
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0),
    ),
  ].sort();
}

/** Stores the creator's company scope inside the existing filters JSON. */
export function withRequestedCompanyScope(
  filters: Record<string, unknown>,
  companyIds: readonly string[],
): Record<string, unknown> {
  return {
    ...filters,
    [REQUESTED_COMPANY_IDS_KEY]: normalizeCompanyIds(companyIds),
  };
}

/** Returns job filters without the reserved company-scope metadata key. */
export function stripRequestedCompanyScope(
  filters: unknown,
): Record<string, unknown> {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    return {};
  }
  const record = { ...(filters as Record<string, unknown>) };
  delete record[REQUESTED_COMPANY_IDS_KEY];
  return record;
}

function readRequestedCompanyIds(filters: unknown): string[] | null {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    return null;
  }
  const raw = (filters as Record<string, unknown>)[REQUESTED_COMPANY_IDS_KEY];
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  return normalizeCompanyIds(
    raw.filter((id): id is string => typeof id === "string"),
  );
}

function actorHasTenantWideScope(actor: ActorContext): boolean {
  return (actor.scopes ?? []).some(
    (scope) => scope.scopeType === "TENANT" || scope.scopeType === "GROUP",
  );
}

/**
 * Re-checks an export job's company filter and its creator-scope snapshot
 * against the actor's current companyIds. The snapshot lives in the existing
 * filters JSON under a reserved metadata key; legacy rows without it are only
 * allowed when the job is provably confined to a currently allowed company
 * filter or the actor holds a tenant-wide/group-wide scope.
 */
export function assertExportJobCompanyScope(
  actor: ActorContext,
  job: ExportJobScopeFields,
): void {
  const currentCompanyIds = new Set(actor.companyIds ?? []);
  const filters = stripRequestedCompanyScope(job.filters);
  const rawFilterCompanyId = filters.companyId;
  const filterCompanyId =
    typeof rawFilterCompanyId === "string" &&
    rawFilterCompanyId.trim().length > 0
      ? rawFilterCompanyId.trim()
      : null;
  if (filterCompanyId && !currentCompanyIds.has(filterCompanyId)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Export job is outside the actor's current company scope.",
    );
  }
  const snapshot = readRequestedCompanyIds(job.filters);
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
