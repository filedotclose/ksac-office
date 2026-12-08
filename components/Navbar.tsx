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
        <div className="flex items-center justify-between w-full lg:w-auto gap-3 lg:gap-5 min-w-0 shrink-0">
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
              <span className="text-sm sm:text-base font-semibold text-zinc-900 leading-none tracking-tight whitespace-nowrap">
                KSAC OFFICE
              </span>
              <span className="text-[10px] font-medium text-zinc-500 tracking-wider uppercase mt-0.5 whitespace-nowrap">
                KIIT University
              </span>
            </div>
          </Link>

          {/* Desktop Route Switcher */}
          <div className="hidden lg:flex items-center gap-1 bg-zinc-100/90 p-1 rounded-xl border border-zinc-200/80 text-xs shrink-0">
            <Link
              href="/landing"
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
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
                className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
                  isDashboard
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Office Hub
              </Link>
            )}
          </div>

          {/* Mobile & Tablet Exit Button */}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Close Session"
            className="lg:hidden flex items-center justify-center gap-1.5 px-3 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors text-xs font-medium shrink-0 cursor-pointer"
          >
            <span className="whitespace-nowrap">Sign Out</span>
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>

        {/* Mobile & Tablet Route Switcher + Identity Row */}
        <div className="flex lg:hidden items-center justify-between w-full gap-2.5 pt-2 border-t border-zinc-100 min-w-0">
          <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/80 text-xs shrink-0">
            <Link
              href="/landing"
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                isLanding ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Calendar
            </Link>
            {canAccessHub && (
              <Link
                href="/dashboard"
                className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                  isDashboard ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Office Hub
              </Link>
            )}
          </div>
          <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1 overflow-hidden">
            <span className="hidden sm:inline text-[11px] font-semibold text-zinc-900 truncate min-w-0">{user.name}</span>
            <span className="text-[10px] font-medium text-zinc-600 bg-zinc-100 border border-zinc-200/80 px-1.5 py-0.5 rounded-md truncate max-w-[160px] sm:max-w-[200px] shrink-0">
              {roleLabel}
            </span>
          </div>
        </div>

        {/* Desktop User Identity & Sign Out */}
        <div className="hidden lg:flex items-center justify-end gap-3 min-w-0 flex-1">
          <div className="flex flex-col items-end text-right min-w-0">
            <span className="text-xs font-semibold text-zinc-900 truncate max-w-[190px] xl:max-w-[240px]">
              {user.name}
            </span>
            <div className="flex items-center justify-end gap-1.5 mt-0.5 max-w-full min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium truncate max-w-[180px] xl:max-w-[220px] bg-zinc-100 text-zinc-700 border border-zinc-200/80">
                {roleLabel}
              </span>
              {user.rollNo && (
                <span className="hidden xl:inline-block text-[10px] font-mono tabular-nums whitespace-nowrap text-zinc-500 shrink-0">
                  {user.rollNo}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Close Session"
            className="group flex items-center justify-center gap-2 px-3.5 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors active:scale-[0.99] shrink-0 cursor-pointer"
          >
            <span className="text-xs font-medium whitespace-nowrap">
              Sign Out
            </span>
            <svg className="w-3.5 h-3.5 text-zinc-300 group-hover:translate-x-0.5 transition-transform shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
