/**
 * Client-safe mapping for global error codes to translation keys shared by
 * route-adjacent UI resolvers and safe-action. Module-specific namespaces are
 * still resolved by their module helpers.
 */
export function sharedActionErrorKey(code: string): string | null {
  switch (code) {
    case "UNAUTHORIZED":
    case "SESSION_REVOKED":
      return "errors.unauthorized";
    case "FORBIDDEN_SCOPE":
    case "TENANT_SCOPE_VIOLATION":
      return "errors.forbidden";
    case "FIELD_RESTRICTED":
      return "errors.FIELD_RESTRICTED";
    case "RATE_LIMITED":
      return "errors.RATE_LIMITED";
    case "AUDIT_UNAVAILABLE":
      return "errors.AUDIT_UNAVAILABLE";
    case "EXPORT_EXPIRED":
      return "errors.EXPORT_EXPIRED";
    case "INTERNAL_ERROR":
      return "errors.INTERNAL_ERROR";
    default:
      return null;
  }
}
