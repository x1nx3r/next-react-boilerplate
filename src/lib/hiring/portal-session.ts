import { getSession } from "@/lib/identity/session";
import { domainError } from "@/lib/platform/errors";
export type PortalCandidateSession = {
  userId: string;
  tenantId: string;
  email: string;
  name: string;
};
/**
 * Resolves the Better Auth session for candidate portal routes. Only
 * `accountType = CANDIDATE` accounts may use the candidate area; HRIS
 * accounts are rejected with FORBIDDEN_SCOPE.
 */
export async function requirePortalCandidateSession(): Promise<PortalCandidateSession> {
  const session = await getSession();
  if (!session) throw domainError("UNAUTHORIZED");
  if (session.user.accountType !== "CANDIDATE") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Candidate portal requires a candidate account.",
    );
  }
  if (!session.user.tenantId) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Candidate account is not bound to a tenant.",
    );
  }
  return {
    userId: session.user.id,
    tenantId: session.user.tenantId,
    email: session.user.email,
    name: session.user.name,
  };
}
