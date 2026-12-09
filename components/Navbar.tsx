"use client";

import React, { useEffect, useId, useRef, useState } from "react";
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
  const [accountOpen, setAccountOpen] = useState(false);
  const accountPanelId = useId();
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountPanel = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!accountOpen) return;

    const closeFromOutside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !accountTrigger.current?.contains(target) && !accountPanel.current?.contains(target)) {
        setAccountOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setAccountOpen(false);
        accountTrigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeFromOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountOpen]);

  const closeAccount = () => setAccountOpen(false);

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
      <nav aria-label="Primary navigation" className="office-shell relative grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Link href="/landing" onClick={closeAccount} className="col-start-1 row-start-1 flex w-fit items-center gap-2 text-lg font-semibold tracking-tight text-[#123b29]" aria-label="KSAC Office home">
          <Image src="/logos/ksac-clean.png" width={39} height={28} alt="" className="h-7 w-auto shrink-0 rounded-sm" />
          <span>KSAC Office</span>
        </Link>

        <div className="col-span-2 row-start-2 flex flex-wrap gap-1 md:col-span-1 md:col-start-2 md:row-start-1">
          <Link href="/landing" onClick={closeAccount} aria-current={isLanding ? "page" : undefined} className="office-tab">Event calendar</Link>
          {canAccessHub && <Link href="/dashboard" onClick={closeAccount} aria-current={isDashboard ? "page" : undefined} className="office-tab">Office Hub</Link>}
        </div>

        <button
          ref={accountTrigger}
          type="button"
          className="group office-button col-start-2 row-start-1 min-w-0 justify-self-end gap-2 px-2.5 py-1.5 md:col-start-3"
          aria-label="Account menu"
          aria-expanded={accountOpen}
          aria-controls={accountPanelId}
          onClick={() => setAccountOpen((open) => !open)}
        >
          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-zinc-100 text-[10px] font-semibold">
            {(user.name || roleLabel).trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
          </span>
          <span className="hidden max-w-36 truncate md:inline">{roleLabel}</span>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5 shrink-0 text-zinc-600 group-aria-expanded:rotate-180" aria-hidden="true">
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div ref={accountPanel} id={accountPanelId} hidden={!accountOpen} className="office-account-panel z-10 rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="space-y-1 border-b border-zinc-200 px-4 py-3.5 [overflow-wrap:anywhere]">
            <p className="text-sm leading-snug font-semibold">{user.name}</p>
            <p className="text-xs leading-snug text-zinc-600">{roleLabel}</p>
            {user.rollNo && <p className="font-mono text-xs tabular-nums text-zinc-600">{user.rollNo}</p>}
          </div>
          <div className="p-2.5">
            <button type="button" onClick={handleLogout} className="office-button min-h-11 w-full justify-start gap-2.5 border-transparent px-3 text-left whitespace-nowrap hover:bg-zinc-100">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden="true">
                <path d="M9 4H4v12h5m-1-6h9m-3-3 3 3-3 3" />
              </svg>
              Sign out
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}
