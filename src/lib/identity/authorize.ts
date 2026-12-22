import { PERMISSION_REGISTRY } from "@/lib/identity/permission-registry";

export type PermissionErrorCode = "FORBIDDEN_SCOPE" | "TENANT_SCOPE_VIOLATION";

/**
 * Typed authorization failure with the HTTP 403 semantics from the HRIS
 * error-code table (docs/hris/00-build-spec.md §2.4).
 */
export class PermissionError extends Error {
  readonly code: PermissionErrorCode;
  readonly status = 403 as const;
  readonly httpStatus = 403 as const;

  constructor(code: PermissionErrorCode, message?: string) {
    super(message ?? code);
    this.name = "PermissionError";
    this.code = code;
  }
}

export type AuthorizeActor = {
  tenantId?: string | null;
  companyIds?: readonly string[];
  permissions: ReadonlySet<string> | readonly string[];
};

export type AuthorizeResource = {
  tenantId?: string | null;
  companyId?: string | null;
};

const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set(
  PERMISSION_REGISTRY.map((definition) => definition.key),
);

function actorPermissions(
  actor: AuthorizeActor | null | undefined,
): ReadonlySet<string> | null {
  if (!actor || !actor.permissions) return null;
  if (Array.isArray(actor.permissions)) {
    return new Set(actor.permissions);
  }
  if (typeof (actor.permissions as ReadonlySet<string>).has === "function") {
    return actor.permissions as ReadonlySet<string>;
  }
  return null;
}

function actorHasToken(
  actor: AuthorizeActor | null | undefined,
  token: string,
): boolean {
  if (typeof token !== "string" || !KNOWN_PERMISSIONS.has(token)) return false;
  return actorPermissions(actor)?.has(token) ?? false;
}

function actorTenantId(
  actor: AuthorizeActor | null | undefined,
): string | null {
  if (!actor || typeof actor.tenantId !== "string") return null;
  return actor.tenantId.length > 0 ? actor.tenantId : null;
}

function tenantMatches(
  actor: AuthorizeActor | null | undefined,
  resource?: AuthorizeResource | null,
): boolean {
  if (!resource || resource.tenantId == null) return true;
  const tenantId = actorTenantId(actor);
  return tenantId !== null && tenantId === resource.tenantId;
}

function companyMatches(
  actor: AuthorizeActor | null | undefined,
  resource?: AuthorizeResource | null,
): boolean {
  if (!resource || resource.companyId == null) return true;
  const companyIds = actor?.companyIds;
  if (!companyIds || companyIds.length === 0) return false;
  return companyIds.includes(resource.companyId);
}

/**
 * Returns whether the actor holds a known permission token and, when a
 * resource is supplied, whether the resource is inside the actor's tenant and
 * resolved company scope. Fail-closed: a missing actor, missing permission set
 * or unknown token returns false.
 */
export function can(
  actor: AuthorizeActor | null | undefined,
  token: string,
  resource?: AuthorizeResource | null,
): boolean {
  if (!actor) return false;
  if (!actorHasToken(actor, token)) return false;
  if (!tenantMatches(actor, resource)) return false;
  if (!companyMatches(actor, resource)) return false;
  return true;
}

/**
 * Throws TENANT_SCOPE_VIOLATION unless the actor is bound to the given
 * tenant. A missing actor or tenant is a violation.
 */
export function assertTenant(
  actor: AuthorizeActor | null | undefined,
  tenantId: string | null | undefined,
): void {
  const actorTenant = actorTenantId(actor);
  if (!tenantId || actorTenant === null || actorTenant !== tenantId) {
    throw new PermissionError(
      "TENANT_SCOPE_VIOLATION",
      "Resource belongs to another tenant",
    );
  }
}

/**
 * Enforces a permission token and optional resource scope. Throws
 * PermissionError with code TENANT_SCOPE_VIOLATION for a tenant mismatch and
 * FORBIDDEN_SCOPE for an unknown token, missing permission or company outside
 * the actor's scope. Fail-closed for a missing actor.
 */
export function requirePermission(
  actor: AuthorizeActor | null | undefined,
  token: string,
  resource?: AuthorizeResource | null,
): void {
  if (!actor) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Actor is missing");
  }
  if (resource?.tenantId != null) {
    assertTenant(actor, resource.tenantId);
  }
  if (!tenantMatches(actor, resource)) {
    throw new PermissionError(
      "TENANT_SCOPE_VIOLATION",
      "Resource belongs to another tenant",
    );
  }
  if (!companyMatches(actor, resource)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Resource is outside the actor's company scope",
    );
  }
  if (!actorHasToken(actor, token)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      `Missing permission: ${token}`,
    );
  }
}

export function hasAll(
  actor: AuthorizeActor | null | undefined,
  tokens: readonly string[],
  resource?: AuthorizeResource | null,
): boolean {
  if (!tokens || tokens.length === 0) return false;
  return tokens.every((token) => can(actor, token, resource));
}

export function hasAny(
  actor: AuthorizeActor | null | undefined,
  tokens: readonly string[],
  resource?: AuthorizeResource | null,
): boolean {
  if (!tokens || tokens.length === 0) return false;
  return tokens.some((token) => can(actor, token, resource));
}
