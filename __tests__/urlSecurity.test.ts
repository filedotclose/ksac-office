import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isValidInternalRedirect,
  sanitizeRedirectPath,
  hasPathTampering,
  hasTamperedQuerySyntax,
  isStaticAssetPath,
  validateApiRequestIntegrity,
} from "../lib/urlSecurity";

test("isValidInternalRedirect permits safe internal routes and blocks attacks", () => {
  assert.equal(isValidInternalRedirect("/dashboard"), true);
  assert.equal(isValidInternalRedirect("/landing"), true);

  // Rejects query tampering on protected paths
  assert.equal(isValidInternalRedirect("/dashboard?tampered=1"), false);
  assert.equal(isValidInternalRedirect("/landing?foo=bar"), false);

  // Rejects external protocols and open redirect tricks
  assert.equal(isValidInternalRedirect("//attacker.com"), false);
  assert.equal(isValidInternalRedirect("/\\attacker.com"), false);
  assert.equal(isValidInternalRedirect("https://attacker.com"), false);
  assert.equal(isValidInternalRedirect("javascript:alert(1)"), false);
  assert.equal(isValidInternalRedirect("../etc/passwd"), false);
  assert.equal(isValidInternalRedirect(""), false);
  assert.equal(isValidInternalRedirect(null), false);
  assert.equal(isValidInternalRedirect(undefined), false);
});

test("sanitizeRedirectPath falls back to /landing for invalid or omitted destinations", () => {
  assert.equal(sanitizeRedirectPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/landing"), "/landing");
  assert.equal(sanitizeRedirectPath("https://attacker.com"), "/landing");
  assert.equal(sanitizeRedirectPath("//evil.com"), "/landing");
  assert.equal(sanitizeRedirectPath(null), "/landing");
  assert.equal(sanitizeRedirectPath(undefined), "/landing");
  assert.equal(sanitizeRedirectPath(""), "/landing");
});

test("hasPathTampering detects traversal, double slashes, and null bytes", () => {
  assert.equal(hasPathTampering("/dashboard"), false);
  assert.equal(hasPathTampering("/login"), false);
  assert.equal(hasPathTampering("/landing"), false);

  // Traversal & encoding attacks
  assert.equal(hasPathTampering("/../etc/passwd"), true);
  assert.equal(hasPathTampering("/api/.."), true);
  assert.equal(hasPathTampering("/api//double"), true);
  assert.equal(hasPathTampering("/api\\backslash"), true);
  assert.equal(hasPathTampering("/api\0null"), true);
  assert.equal(hasPathTampering("/%2e%2e/bypass"), true);
});

test("hasTamperedQuerySyntax catches parameter pollution, prototype injection, and XSS", () => {
  const normalParams = new URLSearchParams("cat=tech&page=1");
  assert.equal(hasTamperedQuerySyntax("?cat=tech&page=1", normalParams), false);

  // Duplicate keys (HTTP Parameter Pollution)
  const duplicateParams = new URLSearchParams("role=admin&role=user");
  assert.equal(hasTamperedQuerySyntax("?role=admin&role=user", duplicateParams), true);

  // Prototype pollution
  const protoParams = new URLSearchParams("__proto__=bad");
  assert.equal(hasTamperedQuerySyntax("?__proto__=bad", protoParams), true);

  // XSS attack in parameter value
  const xssParams = new URLSearchParams("q=<script>alert(1)</script>");
  assert.equal(hasTamperedQuerySyntax("?q=<script>alert(1)</script>", xssParams), true);
});

test("isStaticAssetPath identifies whitelisted assets and protects routes", () => {
  assert.equal(isStaticAssetPath("/_next/static/chunks/app.js"), true);
  assert.equal(isStaticAssetPath("/logos/kiit-clean.png"), true);
  assert.equal(isStaticAssetPath("/images/kiit-logo.png"), true);
  assert.equal(isStaticAssetPath("/favicon.ico"), true);

  assert.equal(isStaticAssetPath("/dashboard"), false);
  assert.equal(isStaticAssetPath("/login"), false);
  assert.equal(isStaticAssetPath("/landing"), false);
});

test("validateApiRequestIntegrity locks HTTP methods and mutation endpoint queries", () => {
  const emptyParams = new URLSearchParams();

  // POST routes
  const validGateway = validateApiRequestIntegrity("/api/gateway", "", emptyParams, "POST");
  assert.equal(validGateway.allowed, true);

  const getGateway = validateApiRequestIntegrity("/api/gateway", "", emptyParams, "GET");
  assert.equal(getGateway.allowed, false);
  assert.equal(getGateway.status, 405);

  const queryGateway = validateApiRequestIntegrity("/api/gateway", "?attack=1", new URLSearchParams("attack=1"), "POST");
  assert.equal(queryGateway.allowed, false);
  assert.equal(queryGateway.status, 400);

  // /api/auth/me accepts GET
  const meCheck = validateApiRequestIntegrity("/api/auth/me", "", emptyParams, "GET");
  assert.equal(meCheck.allowed, true);
});

test("isValidInternalRedirect handles malformed, control character, and protocol-relative variations", () => {
  assert.equal(isValidInternalRedirect("///dashboard"), false);
  assert.equal(isValidInternalRedirect("/landing\0"), false);
  assert.equal(isValidInternalRedirect(" /landing"), false);
  assert.equal(isValidInternalRedirect("/landing "), false);
  assert.equal(isValidInternalRedirect("/landing#anchor"), false);
  assert.equal(isValidInternalRedirect("http://localhost/landing"), false);
  assert.equal(isValidInternalRedirect("javascript:void(0)"), false);
});
