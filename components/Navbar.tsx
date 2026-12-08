"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IUser } from "@/types/user";
import { getUserDesignation, isAuthorizedForEventProposal } from "@/lib/eventProposalPresets";

interface NavbarProps {
  user: IUser;
  onLogout?: () => void;
}

export default function Navbar({ user, onLogout }: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();

  // Prevent BFCache stale session restoration after logout (matching KSAC Gatepass)
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.location.reload();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      console.error(e);
    } finally {
      if (typeof window !== "undefined" && window.history?.replaceState) {
        window.history.replaceState(null, "", "/login");
      }
      if (onLogout) {
        onLogout();
      } else {
        router.replace("/login");
        router.refresh();
      }
    }
  };

  const roleLabel = getUserDesignation(user);
  const canAccessHub = isAuthorizedForEventProposal(user);
  const isLanding = pathname === "/landing";
  const isDashboard = pathname === "/dashboard";

  return (
    <div className="floating-nav-container">
      <nav className="floating-nav" aria-label="Primary Navigation">
        <div className="flex items-center justify-between w-full sm:w-auto gap-3 sm:gap-6">
          <Link
            href="/landing"
            className="flex items-center gap-2.5 sm:gap-3 group shrink-0"
            aria-label="Go to KSAC Office Home"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-zinc-900 rounded-xl flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-105 shrink-0">
              <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-sm sm:text-base font-semibold text-zinc-900 leading-none tracking-tight">
                KSAC OFFICE
              </span>
              <span className="text-[10px] font-medium text-zinc-500 tracking-wider uppercase mt-0.5">
                KIIT University
              </span>
            </div>
          </Link>

          {/* Desktop Route Switcher */}
          <div className="hidden sm:flex items-center gap-1 bg-zinc-100/90 p-1 rounded-xl border border-zinc-200/80 text-xs">
            <Link
              href="/landing"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                isLanding
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Event Calendar
            </Link>
            {canAccessHub && (
              <Link
                href="/dashboard"
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  isDashboard
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Office Hub
              </Link>
            )}
          </div>

          {/* Mobile Exit Button (keeps top row tidy) */}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Close Session"
            className="sm:hidden flex items-center justify-center gap-1.5 px-3 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors text-[11px] font-medium uppercase tracking-wider shrink-0 cursor-pointer"
          >
            <span>Exit</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>

        {/* Mobile Route Switcher */}
        <div className="flex sm:hidden items-center justify-between w-full gap-2 pt-1.5 border-t border-zinc-100">
          <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/80 text-xs flex-1">
            <Link
              href="/landing"
              className={`flex-1 text-center px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                isLanding ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600"
              }`}
            >
              Calendar
            </Link>
            {canAccessHub && (
              <Link
                href="/dashboard"
                className={`flex-1 text-center px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                  isDashboard ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600"
                }`}
              >
                Office Hub
              </Link>
            )}
          </div>
          <span className="text-[11px] font-medium text-zinc-600 bg-zinc-100 border border-zinc-200/80 px-2 py-1 rounded-md truncate max-w-[130px]">
            {roleLabel}
          </span>
        </div>

        {/* Desktop User Identity & Close Session */}
        <div className="hidden sm:flex items-center gap-3">
          <div className="hidden md:flex flex-col items-end text-right">
            <span className="text-xs font-semibold text-zinc-900">{user.name}</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/80">
                {roleLabel}
              </span>
              {user.rollNo && (
                <span className="text-[10px] font-mono tabular-nums text-zinc-500">
                  {user.rollNo}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Close Session"
            className="group flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors active:scale-[0.99] touch-btn shrink-0 cursor-pointer"
          >
            <span className="text-[11px] font-medium uppercase tracking-wider">
              Close Session
            </span>
            <svg className="w-3.5 h-3.5 text-zinc-300 group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </nav>
    </div>
  );
}
