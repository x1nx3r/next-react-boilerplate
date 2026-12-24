import "server-only";
import { notFound, redirect } from "next/navigation";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";

/**
 * Page-level error policy: scope and tenant violations redirect to /403 (never
 * the error boundary); missing records render not-found.
 */
export function redirectPerformancePageError(error: unknown): never {
  const code =
    error instanceof DomainError
      ? error.code
      : error instanceof PermissionError
        ? error.code
        : null;
  if (code === "FORBIDDEN_SCOPE" || code === "TENANT_SCOPE_VIOLATION") {
    redirect("/403");
  }
  if (code === "NOT_FOUND") {
    notFound();
  }
  throw error;
}
