/**
 * Rigid URL, Route, and Query Parameter Security Firewall
 * Adapted for KSAC Office institutional event planning and documentation platform.
 */

export const VALID_PAGE_ROUTES = new Set([
  "/",
  "/login",
  "/landing",
  "/dashboard",
  "/manifest.webmanifest",
]);

export const STATIC_FILE_PREFIXES = [
  "/_next/",
  "/icons/",
  "/images/",
  "/logos/",
];

export const STATIC_EXACT_FILES = new Set([
  "/favicon.ico",
  "/TECHNOVA_2026_Approval_Document.html",
  "/TECHNOVA_2026_Approval_Document.pdf",
]);

export const POST_ONLY_API_ROUTES = new Set([
  "/api/gateway",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/refresh",
]);

/**
 * Checks if a pathname is a permitted static asset.
 */
export function isStaticAssetPath(pathname: string): boolean {
  if (STATIC_EXACT_FILES.has(pathname)) return true;
  for (const prefix of STATIC_FILE_PREFIXES) {
    if (pathname.startsWith(prefix)) return true;
  }
  return false;
}

/**
 * Detects path traversal, double slashes, null bytes, or encoded traversal tricks.
 */
export function hasPathTampering(pathname: string, rawUrl?: string): boolean {
  if (!pathname || typeof pathname !== "string") return true;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }

  if (
    pathname.includes("..") ||
    decoded.includes("..") ||
    pathname.includes("//") ||
    decoded.includes("//") ||
    pathname.includes("\\") ||
    decoded.includes("\\") ||
    pathname.includes("\0") ||
    decoded.includes("\0") ||
    /[\x00-\x1F\x7F]/.test(decoded)
  ) {
    return true;
  }

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.pathname.includes("//") || /%2e%2e|%2f|%5c|%00/i.test(parsed.pathname)) {
        return true;
      }
    } catch {
      return true;
    }
  }

  return false;
}

/**
 * Detects query parameter pollution, bracket/prototype injection, or suspicious characters in query strings.
 */
export function hasTamperedQuerySyntax(rawSearch: string, searchParams: URLSearchParams): boolean {
  if (!rawSearch || rawSearch === "") return false;

  const seenKeys = new Set<string>();
  for (const [key, value] of searchParams.entries()) {
    if (seenKeys.has(key)) {
      return true;
    }
    seenKeys.add(key);

    if (!/^[a-zA-Z0-9_]+$/.test(key) || key === "__proto__" || key === "constructor" || key === "prototype") {
      return true;
    }

    if (
      /[<>'"`;$\\{}]/.test(value) ||
      value.includes("..") ||
      /javascript:|data:|vbscript:|onerror|onload/i.test(value) ||
      /[\x00-\x1F\x7F]/.test(value)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates whether a redirect target is a safe, whitelisted internal path.
 */
export function isValidInternalRedirect(raw: unknown): boolean {
  if (typeof raw !== "string" || !raw.trim() || raw !== raw.trim()) return false;
  const trimmed = raw.trim();

  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return false;
  }

  if (
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    /[\x00-\x1F\x7F]/.test(trimmed) ||
    /[<>'"`;$]/.test(trimmed) ||
    /javascript:|data:|http:|https:/i.test(trimmed)
  ) {
    return false;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return false;

    if (parsed.pathname === "/dashboard" || parsed.pathname === "/landing") {
      return parsed.search === "" && parsed.hash === "";
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Sanitizes a redirect parameter, falling back to "/landing" if invalid or tampered.
 */
export function sanitizeRedirectPath(raw: unknown): string {
  if (isValidInternalRedirect(raw)) {
    return (raw as string).trim();
  }
  return "/landing";
}

/**
 * Enforces API method integrity and blocks query string tampering on mutation endpoints.
 */
export function validateApiRequestIntegrity(
  pathname: string,
  rawSearch: string,
  searchParams: URLSearchParams,
  method: string
): { allowed: boolean; message?: string; status?: number } {
  if (POST_ONLY_API_ROUTES.has(pathname)) {
    if (method !== "POST") {
      return { allowed: false, message: `Method ${method} not allowed.`, status: 405 };
    }
    if (rawSearch && rawSearch !== "") {
      return { allowed: false, message: "Query parameters are not permitted on this API endpoint.", status: 400 };
    }
    return { allowed: true };
  }

  if (pathname === "/api/auth/me") {
    if (method !== "GET" && method !== "POST") {
      return { allowed: false, message: `Method ${method} not allowed.`, status: 405 };
    }
    return { allowed: true };
  }

  return { allowed: true };
}
