import { domainError } from "@/lib/platform/errors";

type HeaderSource = { get(name: string): string | null };

export type OriginCheckOptions = {
  /** Reject cross-site/same-site Sec-Fetch-Site metadata even without Origin. */
  checkFetchMetadata?: boolean;
};

const ALLOWED_ENV_ORIGINS = [
  "BETTER_AUTH_URL",
  "NEXT_PUBLIC_APP_URL",
  "MANUS_PREVIEW_URL",
] as const;

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function headerHosts(headers: HeaderSource): string[] {
  const hosts: string[] = [];
  for (const name of ["x-forwarded-host", "host"]) {
    const raw = headers.get(name);
    if (!raw) continue;
    for (const part of raw.split(",")) {
      const host = part.trim().toLowerCase();
      if (host.length > 0 && host.length <= 255 && !/[\s/\\]/.test(host)) {
        hosts.push(host);
      }
    }
  }
  return hosts;
}

function isHostOriginAllowed(origin: string, headers: HeaderSource): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = url.host.toLowerCase();
  return headerHosts(headers).includes(host);
}

/**
 * Validates the request Origin against the request host and configured app
 * origins. Requests without an Origin header are allowed (non-browser clients,
 * unit tests, same-origin GET navigation); malformed or mismatched origins
 * fail closed. Sec-Fetch-Site is only enforced when checkFetchMetadata is set
 * (mutating requests), so cross-site GET navigation still reaches the app.
 */
export function isTrustedRequestOrigin(
  headers: HeaderSource,
  requestUrl?: string,
  options: OriginCheckOptions = {},
): boolean {
  if (options.checkFetchMetadata) {
    const secFetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
    if (
      secFetchSite &&
      secFetchSite !== "same-origin" &&
      secFetchSite !== "none"
    ) {
      return false;
    }
  }
  const rawOrigin = headers.get("origin");
  if (rawOrigin === null || rawOrigin === "") return true;
  const origin = normalizeOrigin(rawOrigin);
  if (!origin) return false;
  const requestOrigin = normalizeOrigin(requestUrl);
  if (requestOrigin && origin === requestOrigin) return true;
  if (isHostOriginAllowed(origin, headers)) return true;
  for (const name of ALLOWED_ENV_ORIGINS) {
    const allowed = normalizeOrigin(process.env[name]);
    if (allowed && origin === allowed) return true;
  }
  return false;
}

export function isMutatingMethod(method: string | undefined): boolean {
  const normalized = (method ?? "").toUpperCase();
  return (
    normalized === "POST" ||
    normalized === "PUT" ||
    normalized === "PATCH" ||
    normalized === "DELETE"
  );
}

/**
 * Enforces same-origin for a mutating route handler call. Throws
 * FORBIDDEN_SCOPE (403) so every module error mapper returns the standard
 * error envelope.
 */
export function assertSameOriginRequest(request: Request): void {
  if (request.method && !isMutatingMethod(request.method)) return;
  if (
    !isTrustedRequestOrigin(request.headers, request.url, {
      checkFetchMetadata: true,
    })
  ) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Cross-origin request is not allowed.",
    );
  }
}
