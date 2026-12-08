import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import {
  VALID_PAGE_ROUTES,
  isStaticAssetPath,
  hasPathTampering,
  hasTamperedQuerySyntax,
  isValidInternalRedirect,
  validateApiRequestIntegrity,
} from "@/lib/urlSecurity";
import { DEFAULT_JWT_SECRET } from "@/lib/jwt";

function getAccessSecret(): Uint8Array | null {
  const isProd = process.env.NODE_ENV === "production";
  const rawSecret = process.env.JWT_SECRET || (!isProd ? DEFAULT_JWT_SECRET : undefined);
  return rawSecret ? new TextEncoder().encode(rawSecret) : null;
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Permissions-Policy", "camera=(self), geolocation=(self)");
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

async function verifyEdgeToken(request: NextRequest): Promise<{ valid: boolean; role?: string }> {
  const token = request.cookies.get("accessToken")?.value;
  const secret = getAccessSecret();
  if (!token || !secret) return { valid: false };
  try {
    const { payload } = await jwtVerify(token, secret);
    return { valid: true, role: payload.role as string };
  } catch {
    return { valid: false };
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search: rawSearch, searchParams } = request.nextUrl;

  // 1. Block path traversal, double slashes, null bytes, or encoded path tampering
  if (hasPathTampering(pathname, request.url)) {
    if (pathname.startsWith("/api")) {
      return applySecurityHeaders(
        NextResponse.json({ message: "Security Alert: Malformed URL path blocked." }, { status: 400 })
      );
    }
    return applySecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
  }

  // 2. Allow permitted static assets
  if (isStaticAssetPath(pathname)) {
    return applySecurityHeaders(NextResponse.next());
  }

  // 3. API endpoint whitelist, method lock, and query tampering check
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    const apiCheck = validateApiRequestIntegrity(pathname, rawSearch, searchParams, request.method);
    if (!apiCheck.allowed) {
      return applySecurityHeaders(
        NextResponse.json(
          { message: apiCheck.message || "API request blocked." },
          { status: apiCheck.status || 400 }
        )
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  // 4. Strict page route whitelist
  if (!VALID_PAGE_ROUTES.has(pathname)) {
    const auth = await verifyEdgeToken(request);
    const target = auth.valid ? "/landing" : "/login";
    return applySecurityHeaders(NextResponse.redirect(new URL(target, request.url)));
  }

  // 5. Query syntax tampering on page routes
  if (hasTamperedQuerySyntax(rawSearch, searchParams)) {
    return applySecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
  }

  // 6. Entry point /: "first create a login like the ksac-gatepass we had, then have the landing page"
  if (pathname === "/") {
    const auth = await verifyEdgeToken(request);
    if (auth.valid) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/landing", request.url)));
    }
    return applySecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
  }

  // 7. Login route: Anti-backtracking & query sanitization
  if (pathname === "/login") {
    const isSessionExpiredRedirect = searchParams.get("session") === "expired";
    if (isSessionExpiredRedirect) {
      const keys = Array.from(searchParams.keys());
      const redirectParam = searchParams.get("redirect");
      const hasValidRedirect =
        keys.length === 2 &&
        searchParams.has("session") &&
        searchParams.has("redirect") &&
        isValidInternalRedirect(redirectParam);

      if (keys.length > 1 && !hasValidRedirect) {
        const cleanResp = NextResponse.redirect(new URL("/login?session=expired", request.url));
        cleanResp.cookies.delete("accessToken");
        cleanResp.cookies.delete("refreshToken");
        return applySecurityHeaders(cleanResp);
      }
      const resp = NextResponse.next();
      resp.cookies.delete("accessToken");
      resp.cookies.delete("refreshToken");
      return applySecurityHeaders(resp);
    }

    const auth = await verifyEdgeToken(request);
    if (auth.valid) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/landing", request.url)));
    }

    if (rawSearch && rawSearch !== "") {
      const keys = Array.from(searchParams.keys());
      const redirectParam = searchParams.get("redirect");
      if (keys.length !== 1 || keys[0] !== "redirect" || !isValidInternalRedirect(redirectParam)) {
        return applySecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
      }
    }

    return applySecurityHeaders(NextResponse.next());
  }

  // 8. Protect & sanitize /dashboard
  if (pathname === "/dashboard") {
    const auth = await verifyEdgeToken(request);
    if (!auth.valid) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/login?redirect=/dashboard", request.url)));
    }

    if (rawSearch && rawSearch !== "") {
      return applySecurityHeaders(NextResponse.redirect(new URL("/dashboard", request.url)));
    }

    const response = NextResponse.next();
    if (auth.role) {
      response.headers.set("x-user-role", auth.role);
    }
    return applySecurityHeaders(response);
  }

  // 9. Protected Landing Page /landing: Requires authentication (First login, then landing page)
  if (pathname === "/landing") {
    const auth = await verifyEdgeToken(request);
    if (!auth.valid) {
      return applySecurityHeaders(NextResponse.redirect(new URL("/login?redirect=/landing", request.url)));
    }

    if (rawSearch && rawSearch !== "") {
      return applySecurityHeaders(NextResponse.redirect(new URL("/landing", request.url)));
    }

    const response = NextResponse.next();
    if (auth.role) {
      response.headers.set("x-user-role", auth.role);
    }
    return applySecurityHeaders(response);
  }

  return applySecurityHeaders(NextResponse.next());
}

export const middleware = proxy;
export default proxy;

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
