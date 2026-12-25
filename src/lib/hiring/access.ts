import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { isEffective } from "@/lib/identity/actor-core";
import { can, PermissionError } from "@/lib/identity/authorize";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
const HIRING_MANAGEMENT_TOKENS = [
  "hris.hiring.vacancy.edit",
  "hris.hiring.application.manage",
  "hris.hiring.offer.manage",
  "hris.hiring.convert",
  "hris.hiring.config.manage",
] as const;
export type HiringScope = {
  tenantId: string;
  companyScoped: boolean;
  companyIds: string[];
  actorEmployeeId: string | null;
};
export function requireActorIdentity(actor: ActorContext): void {
  if (
    !actor ||
    typeof actor.userId !== "string" ||
    actor.userId.length === 0 ||
    typeof actor.tenantId !== "string" ||
    actor.tenantId.length === 0
  ) {
    throw domainError("UNAUTHORIZED");
  }
}
export function assertActorWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify records.",
    );
  }
}
/**
 * Recruiters and tenant-wide readers see vacancies in their resolved company
 * scope; hiring managers without management tokens see only vacancies where
 * they are the assigned hiring manager.
 */
export async function resolveHiringScope(
  actor: ActorContext,
  db?: Prisma.TransactionClient,
): Promise<HiringScope> {
  const now = new Date();
  const hasManagementToken = HIRING_MANAGEMENT_TOKENS.some((token) =>
    can(actor, token),
  );
  const tenantWide = (actor.scopes ?? []).some(
    (scope) =>
      isEffective(scope, now) &&
      (scope.scopeType === "TENANT" || scope.scopeType === "GROUP"),
  );
  const companyScoped = hasManagementToken || tenantWide;
  const actorEmployeeId = companyScoped
    ? null
    : await resolveActorEmployeeId(actor, db as unknown as ScopeDb | undefined);
  return {
    tenantId: actor.tenantId,
    companyScoped,
    companyIds: actor.companyIds ?? [],
    actorEmployeeId,
  };
}
export function visibleVacancyWhere(
  scope: HiringScope,
): Prisma.VacancyWhereInput {
  if (scope.companyScoped) {
    if (scope.companyIds.length === 0) {
      return { tenantId: scope.tenantId, id: { in: [] } };
    }
    return {
      tenantId: scope.tenantId,
      companyId: { in: scope.companyIds },
    };
  }
  if (!scope.actorEmployeeId) {
    return { tenantId: scope.tenantId, id: { in: [] } };
  }
  return {
    tenantId: scope.tenantId,
    hiringManagerEmployeeId: scope.actorEmployeeId,
  };
}
export type ScopedVacancy = {
  tenantId: string;
  companyId: string;
  hiringManagerEmployeeId: string | null;
};
export async function assertVacancyInScope(
  actor: ActorContext,
  vacancy: ScopedVacancy,
  db?: Prisma.TransactionClient,
): Promise<void> {
  const scope = await resolveHiringScope(actor, db);
  if (scope.companyScoped) {
    if (!scope.companyIds.includes(vacancy.companyId)) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Vacancy is outside the actor's company scope",
      );
    }
    return;
  }
  if (
    !scope.actorEmployeeId ||
    vacancy.hiringManagerEmployeeId !== scope.actorEmployeeId
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Vacancy is not assigned to this hiring manager",
    );
  }
}
export async function loadVacancyForActor<
  T extends ScopedVacancy & { id: string },
>(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  vacancyId: string,
): Promise<T> {
  if (typeof vacancyId !== "string" || vacancyId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      vacancyId: "must_not_be_empty",
    });
  }
  const vacancy = (await db.vacancy.findUnique({
    where: { id: vacancyId },
  })) as T | null;
  if (!vacancy) throw domainError("NOT_FOUND");
  if (vacancy.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      vacancyId: "not_in_tenant",
    });
  }
  return vacancy;
}
export async function loadApplicationForActor<
  T extends { id: string; tenantId: string; vacancyId: string },
>(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  applicationId: string,
): Promise<T> {
  if (typeof applicationId !== "string" || applicationId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      applicationId: "must_not_be_empty",
    });
  }
  const application = (await db.application.findUnique({
    where: { id: applicationId },
  })) as T | null;
  if (!application) throw domainError("NOT_FOUND");
  if (application.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      applicationId: "not_in_tenant",
    });
  }
  return application;
}
/**
 * Replaces known identity values (candidate name/email/phone) inside free-text
 * audit reasons with "[REDACTED]" so audit rows never carry candidate PII in
 * the reason column. Non-identity text is preserved.
 */
export function redactIdentityText(
  value: string | null | undefined,
  identityValues: ReadonlyArray<string | null | undefined>,
): string | null {
  if (typeof value !== "string") return null;
  let output = value;
  for (const raw of identityValues) {
    const identity = typeof raw === "string" ? raw.trim() : "";
    if (identity.length === 0) continue;
    const escaped = identity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    output = output.replace(new RegExp(escaped, "gi"), "[REDACTED]");
  }
  const trimmed = output.trim();
  return trimmed.length > 0 ? trimmed : null;
}
