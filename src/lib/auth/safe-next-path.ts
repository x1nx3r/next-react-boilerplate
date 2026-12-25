const DEFAULT_NEXT_PATH = "/settings/profile";
const MAX_DECODE_ROUNDS = 5;
const MAX_PATH_LENGTH = 2048;

function hasUnsafeShape(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return true;
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) {
    return true;
  }
  return value.split("/").some((segment) => segment === "..");
}

/**
 * Accepts only same-origin absolute paths without scheme-relative, backslash,
 * control-character, traversal or encoded-encoding tricks; anything else falls
 * back to the profile page.
 */
export function safeNextPath(next: string | undefined): string {
  if (!next) return DEFAULT_NEXT_PATH;
  const trimmed = next.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PATH_LENGTH) {
    return DEFAULT_NEXT_PATH;
  }
  let candidate = trimmed;
  for (let round = 0; round <= MAX_DECODE_ROUNDS; round += 1) {
    if (hasUnsafeShape(candidate)) return DEFAULT_NEXT_PATH;
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      return DEFAULT_NEXT_PATH;
    }
    if (decoded === candidate) {
      try {
        const parsed = new URL(candidate, "https://app.invalid");
        if (parsed.origin !== "https://app.invalid") return DEFAULT_NEXT_PATH;
        if (
          parsed.pathname.startsWith("//") ||
          parsed.pathname.includes("\\")
        ) {
          return DEFAULT_NEXT_PATH;
        }
      } catch {
        return DEFAULT_NEXT_PATH;
      }
      return trimmed;
    }
    candidate = decoded;
  }
  return DEFAULT_NEXT_PATH;
}
