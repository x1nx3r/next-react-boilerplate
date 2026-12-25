type SignedDownloadResult =
  { ok: true; fileName: string } | { ok: false; code: string };
function decodeHeaderFileName(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
export function parseContentDispositionFilename(
  header: string | null,
): string | null {
  if (!header) return null;
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (extended?.[1]) return decodeHeaderFileName(extended[1].trim());
  const quoted = /filename="([^"]+)"/i.exec(header);
  if (quoted?.[1]) return quoted[1].trim();
  const bare = /filename=([^;]+)/i.exec(header);
  if (bare?.[1]) return bare[1].trim();
  return null;
}
export function extractErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.code === "string" && record.code.trim().length > 0) {
    return record.code.trim();
  }
  const error = record.error;
  if (error && typeof error === "object") {
    const nested = (error as Record<string, unknown>).code;
    if (typeof nested === "string" && nested.trim().length > 0) {
      return nested.trim();
    }
  }
  return null;
}
/**
 * Downloads a signed export artifact without relying on the session cookie:
 * the signed token route verifies the HMAC token, expiry and job access on its
 * own. Errors surface as domain codes instead of a raw JSON browser page.
 */
export async function downloadSignedExport(
  url: string,
): Promise<SignedDownloadResult> {
  try {
    const response = await fetch(url, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) {
      let code = "INTERNAL_ERROR";
      try {
        const payload: unknown = await response.json();
        code = extractErrorCode(payload) ?? code;
      } catch {
        // keep the mapped fallback code
      }
      return { ok: false, code };
    }
    const blob = await response.blob();
    const fileName =
      parseContentDispositionFilename(
        response.headers.get("content-disposition"),
      ) ?? "report-export";
    const objectUrl = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    return { ok: true, fileName };
  } catch {
    return { ok: false, code: "INTERNAL_ERROR" };
  }
}
