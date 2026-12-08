"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getClientDeviceFingerprint } from "@/lib/clientSecurity";
import { sanitizeRedirectPath } from "@/lib/urlSecurity";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();

  const [redirectTarget] = useState<string>(() =>
    sanitizeRedirectPath(searchParams?.get("redirect"))
  );

  // Scrub query parameters and lock history against backtracking (KSAC Gatepass parity)
  useEffect(() => {
    if (typeof window !== "undefined" && window.history?.replaceState) {
      window.history.replaceState({ ksacLoginLocked: true }, "", "/login");
      window.history.pushState({ ksacLoginLocked: true }, "", "/login");
    }

    const handlePopState = () => {
      if (typeof window !== "undefined" && window.history?.pushState) {
        window.history.pushState({ ksacLoginLocked: true }, "", "/login");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const cleanEmail = email.trim().toLowerCase();

    // Strict institutional college email enforcement (matching KSAC Gatepass)
    if (!cleanEmail.endsWith("@kiit.ac.in")) {
      setError("Only official @kiit.ac.in email addresses are permitted.");
      setLoading(false);
      return;
    }

    try {
      const deviceId = getClientDeviceFingerprint();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password, deviceId }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        router.replace(redirectTarget);
        router.refresh();
      } else {
        setError(data.message || "Invalid email or password. Please check your credentials.");
        setLoading(false);
      }
    } catch {
      setError("An unexpected network error occurred. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 md:p-10 relative overflow-hidden bg-zinc-50 text-zinc-900">
      {/* Subtle architectural dot pattern */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{ backgroundImage: "radial-gradient(#09090b 1px, transparent 1px)", backgroundSize: "28px 28px" }}
      />

      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 lg:gap-12 items-center relative z-10">
        {/* Left: Desktop Institutional Showcase (KSAC Gatepass 2-column structure) */}
        <div className="hidden lg:block space-y-8 animate-entrance">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="bg-zinc-900 text-white text-[11px] font-medium px-2.5 py-1 rounded-md uppercase tracking-wider">
                KIIT University
              </span>
              <span className="text-xs font-medium text-zinc-500">
                KSAC Office &amp; Sanctions
              </span>
            </div>

            <h1 className="text-4xl xl:text-5xl font-semibold text-zinc-900 leading-[1.12] tracking-tight">
              KSAC Digital <br />
              Office &amp; Notesheets.
            </h1>

            <p className="text-base text-zinc-600 leading-relaxed max-w-md">
              Role-based portal for KIIT students, society office bearers, Faculty In-Charge, KSAC faculty, Dean KSAC, and administration.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1 bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
              <p className="text-3xl font-semibold text-zinc-900 font-mono tabular-nums">31+</p>
              <p className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                Active KSAC Societies
              </p>
            </div>
            <div className="space-y-1 bg-white p-4 rounded-2xl border border-zinc-200/80 shadow-xs">
              <p className="text-3xl font-semibold text-zinc-900 font-mono tabular-nums">100%</p>
              <p className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                Digital Sanctions
              </p>
            </div>
          </div>
        </div>

        {/* Right / Main: Clean Gatekeeper Card */}
        <div className="bg-white p-6 sm:p-8 md:p-10 rounded-2xl sm:rounded-3xl border border-zinc-200/80 shadow-sm relative animate-entrance">
          <div className="space-y-2 mb-6 sm:mb-8 text-center lg:text-left">
            <div className="inline-flex lg:hidden items-center justify-center mb-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-700 bg-zinc-100 px-2.5 py-1 rounded-md border border-zinc-200/80">
                KSAC Office Portal
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight">
              Access Portal
            </h2>
            <p className="text-zinc-500 text-xs sm:text-sm">
              Sign in with your official KIIT college email ID.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 sm:space-y-5">
            <div className="space-y-1.5">
              <div className="flex justify-between items-center ml-0.5">
                <label
                  htmlFor="login-email"
                  className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider"
                >
                  KIIT Campus Email
                </label>
                <span className="text-[10px] font-medium text-zinc-600 bg-zinc-100 border border-zinc-200/80 px-1.5 py-0.5 rounded font-mono">
                  @kiit.ac.in
                </span>
              </div>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="rollno@kiit.ac.in"
                className="w-full bg-zinc-50/80 border border-zinc-200 p-3.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 focus:bg-white transition-colors font-normal text-zinc-900 placeholder:text-zinc-400 text-xs sm:text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider ml-0.5 block"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full bg-zinc-50/80 border border-zinc-200 p-3.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 focus:bg-white transition-colors font-normal text-zinc-900 placeholder:text-zinc-400 text-xs sm:text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 sm:p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium flex items-center gap-2"
              >
                <svg className="w-4 h-4 shrink-0 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-zinc-900 text-white font-medium py-3.5 rounded-xl hover:bg-zinc-800 transition-colors active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2.5 tracking-wider uppercase text-xs touch-btn cursor-pointer"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/25 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Authenticate with KIIT ID</span>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </>
              )}
            </button>
          </form>

          <p className="mt-6 sm:mt-8 pt-5 border-t border-zinc-100 text-center text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
            KIIT Student Activity Centre &amp; Central Administration
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-50" />}>
      <LoginForm />
    </Suspense>
  );
}
