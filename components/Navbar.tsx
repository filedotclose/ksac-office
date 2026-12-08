"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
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
    <header className="relative z-30 border-b border-zinc-200 bg-white">
      <nav aria-label="Primary navigation" className="office-shell grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Link href="/landing" className="col-start-1 row-start-1 flex w-fit items-center gap-2 text-lg font-semibold tracking-tight text-[#123b29]" aria-label="KSAC Office home">
          <Image src="/logos/ksac-clean.png" width={39} height={28} alt="" className="h-7 w-auto shrink-0 rounded-sm" />
          <span>KSAC Office</span>
        </Link>

        <div className="col-span-2 row-start-2 flex flex-wrap gap-1 md:col-span-1 md:col-start-2 md:row-start-1">
          <Link href="/landing" aria-current={isLanding ? "page" : undefined} className="office-tab">Event calendar</Link>
          {canAccessHub && <Link href="/dashboard" aria-current={isDashboard ? "page" : undefined} className="office-tab">Office Hub</Link>}
        </div>

        <details className="relative col-start-2 row-start-1 justify-self-end md:col-start-3">
          <summary className="office-button list-none [&::-webkit-details-marker]:hidden" aria-label="Account menu">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[10px] font-semibold">
              {(user.name || roleLabel).trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
            </span>
            <span className="hidden max-w-28 truncate sm:inline">{roleLabel}</span>
            <span aria-hidden="true" className="text-zinc-500">⌄</span>
          </summary>
          <div className="absolute right-0 top-full mt-2 w-60 max-w-[calc(100vw-2rem)] space-y-3 rounded-lg border border-zinc-200 bg-white p-3">
            <div className="space-y-0.5 [overflow-wrap:anywhere]">
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-zinc-600">{roleLabel}</p>
              {user.rollNo && <p className="font-mono text-xs tabular-nums text-zinc-500">{user.rollNo}</p>}
            </div>
            <button type="button" onClick={handleLogout} className="office-button w-full">Sign out</button>
          </div>
        </details>
      </nav>
    </header>
  );
}
