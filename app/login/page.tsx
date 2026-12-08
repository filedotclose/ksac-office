"use client";

import React, { useState, useEffect, Suspense } from "react";
import Image from "next/image";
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
    <main className="office-shell grid min-h-[calc(100dvh-var(--sat)-var(--sab))] place-items-center py-5 sm:py-10">
      <div className="w-full max-w-5xl rounded-2xl border border-zinc-200 bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
        <div className="flex min-w-0 flex-col rounded-t-2xl border-zinc-200 lg:rounded-r-none lg:rounded-l-2xl lg:border-r">
          <div className="flex items-center gap-3 px-5 py-4 sm:px-8 lg:px-10">
            <Image src="/logos/ksac-clean.png" width={50} height={36} alt="" className="rounded-sm" priority />
            <span className="text-xl font-semibold tracking-tight text-[#123b29]">KSAC Office</span>
          </div>
          <div className="office-masthead flex flex-1 items-center py-5 sm:py-8 lg:rounded-bl-2xl">
            <div className="office-facets" aria-hidden="true"><span /><span /><span /><span /></div>
            <div className="office-masthead-copy">
              <p className="office-eyebrow">KIIT Student Activity Centre</p>
              <p className="office-masthead-title lg:text-5xl">Student affairs<br />and events</p>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col justify-center p-5 sm:p-8 lg:min-h-[30rem] lg:p-12">
          <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-zinc-600">Use your official KIIT email address.</p>
          <form onSubmit={handleLogin} className="mt-6 space-y-4" aria-busy={loading}>
            <label className="block space-y-1.5 text-sm font-medium" htmlFor="login-email">
              KIIT email
              <input id="login-email" type="email" autoComplete="username" placeholder="rollno@kiit.ac.in" className="office-field mt-1.5 font-normal" value={email} onChange={(e) => setEmail(e.target.value)} required aria-describedby={error ? "login-error" : undefined} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium" htmlFor="login-password">
              Password
              <input id="login-password" type="password" autoComplete="current-password" className="office-field mt-1.5 font-normal" value={password} onChange={(e) => setPassword(e.target.value)} required aria-describedby={error ? "login-error" : undefined} />
            </label>
            {error && <p id="login-error" role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            <button type="submit" className="office-button office-button-primary min-h-11 w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <LoginForm />
    </Suspense>
  );
}
