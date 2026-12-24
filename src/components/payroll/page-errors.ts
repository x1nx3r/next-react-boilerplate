import { notFound, redirect } from "next/navigation";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";

/** Maps payroll page failures to /403, not-found or a generic error boundary. */
export function handlePayrollPageError(error: unknown): never {
  if (error instanceof PermissionError) {
    redirect("/403");
  }
  if (error instanceof DomainError) {
    if (error.code === "NOT_FOUND") {
      notFound();
    }
    if (
      error.code === "FORBIDDEN_SCOPE" ||
      error.code === "TENANT_SCOPE_VIOLATION"
    ) {
      redirect("/403");
    }
  }
  throw error;
}
