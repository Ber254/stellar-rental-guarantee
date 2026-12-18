/**
 * Post-login destination, taken from `?next=`.
 *
 * Only internal absolute paths are accepted: a crafted
 * `?next=https://evil.example` (or `//evil.example`, which browsers treat as a
 * protocol-relative URL) must never turn the login form into an open redirect.
 */
export function safeNextPath(
  raw: string | string[] | undefined,
  fallback = "/dashboard",
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return fallback;
  // Backslashes are folded to `/` by some browsers before resolving.
  const normalized = value.replace(/\\/g, "/");
  if (!normalized.startsWith("/")) return fallback;
  if (normalized.startsWith("//")) return fallback;
  // A path that starts with a control character is not something we ever
  // generate, and it is what redirect-based exploits reach for.
  if (/^\/[\x00-\x1f]/.test(normalized)) return fallback;
  return normalized;
}
