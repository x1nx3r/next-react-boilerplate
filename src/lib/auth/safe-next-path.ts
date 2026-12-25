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
 * back to the provided default path.
 */
export function safeNextPath(
  next: string | undefined,
  fallback: string = DEFAULT_NEXT_PATH,
): string {
  if (!next) return fallback;
  const trimmed = next.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PATH_LENGTH) {
    return fallback;
  }
  let candidate = trimmed;
  for (let round = 0; round <= MAX_DECODE_ROUNDS; round += 1) {
    if (hasUnsafeShape(candidate)) return fallback;
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      return fallback;
    }
    if (decoded === candidate) {
      try {
        const parsed = new URL(candidate, "https://app.invalid");
        if (parsed.origin !== "https://app.invalid") return fallback;
        if (
          parsed.pathname.startsWith("//") ||
          parsed.pathname.includes("\\")
        ) {
          return fallback;
        }
      } catch {
        return fallback;
      }
      return trimmed;
    }
    candidate = decoded;
  }
  return fallback;
}
