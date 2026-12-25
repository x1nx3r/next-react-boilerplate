const DEFAULT_NEXT_PATH = "/settings/profile";

/**
 * Accepts only same-origin absolute paths without scheme-relative, backslash
 * or control-character tricks; anything else falls back to the profile page.
 */
export function safeNextPath(next: string | undefined): string {
  if (!next) return DEFAULT_NEXT_PATH;
  const trimmed = next.trim();
  if (trimmed.length === 0) return DEFAULT_NEXT_PATH;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return DEFAULT_NEXT_PATH;
  }
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return DEFAULT_NEXT_PATH;
  }
  try {
    const parsed = new URL(trimmed, "https://app.invalid");
    if (parsed.origin !== "https://app.invalid") return DEFAULT_NEXT_PATH;
    const decoded = decodeURIComponent(parsed.pathname);
    if (decoded.startsWith("//") || decoded.includes("\\")) {
      return DEFAULT_NEXT_PATH;
    }
  } catch {
    return DEFAULT_NEXT_PATH;
  }
  return trimmed;
}
