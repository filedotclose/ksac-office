"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IUser } from "@/types/user";
import Navbar from "@/components/Navbar";
import StudentEventProposals from "@/components/dashboard/StudentEventProposals";
import DeanEventController from "@/components/dashboard/DeanEventController";
import FICViewController from "@/components/dashboard/FICViewController";
import SuperadminUserManager from "@/components/dashboard/SuperadminUserManager";
import {
  isAuthorizedForEventProposal,
  isDeanOrSuperAdmin,
  isFicRole,
  isKsacAdminRole,
  isSuperAdminRole,
} from "@/lib/eventProposalPresets";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<IUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<"controller" | "fic" | "builder" | "users">("controller");
  const [externalEditProposal, setExternalEditProposal] = useState<any | null>(null);

  useEffect(() => {
    async function loadUser() {
      try {
        let res = await fetch("/api/auth/me");
        if (res.status === 401) {
          const refreshRes = await fetch("/api/auth/refresh", { method: "POST" }).catch(() => null);
          if (refreshRes && refreshRes.ok) {
            res = await fetch("/api/auth/me");
          }
        }
        if (!res.ok) {
          router.replace("/login?redirect=/dashboard");
          return;
        }
        const data = await res.json();
        if (!isAuthorizedForEventProposal(data.user)) {
          router.replace("/landing");
          return;
        }
        setUser(data.user);
        if (isDeanOrSuperAdmin(data.user) || isKsacAdminRole(data.user)) {
          setActiveView("controller");
        } else if (isFicRole(data.user)) {
          setActiveView("fic");
        } else {
          setActiveView("builder");
        }
      } catch (err) {
        console.error("Auth check failed:", err);
        router.replace("/login?redirect=/dashboard");
      } finally {
        setLoading(false);
      }
    }
    loadUser();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 text-zinc-600 space-y-3">
        <div className="w-7 h-7 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
        <p className="text-[11px] font-medium tracking-wider uppercase text-zinc-500">
          Verifying credentials...
        </p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const isSuperAdmin = isSuperAdminRole(user);
  const isDeanOrSuper = isDeanOrSuperAdmin(user);
  const isKsacAdmin = isKsacAdminRole(user);
  const isFic = isFicRole(user);
  const isLead = isAuthorizedForEventProposal(user);

  if (!isLead) {
    return null;
  }

  const defaultLeadPos =
    user.role === "vice_president" || user.position?.toLowerCase().includes("vice")
      ? "Vice-President"
      : "President";

  const authorizedSocieties =
    Array.isArray(user.societyPositions) && user.societyPositions.length > 0
      ? user.societyPositions
      : user.society && user.society.toLowerCase() !== "general student body"
      ? [{ society: user.society, position: user.position || (isLead ? defaultLeadPos : "Student") }]
      : isLead
      ? [{ society: "KSAC", position: defaultLeadPos }]
      : [{ society: "General Student Body", position: "Student" }];

  return (
    <div className="relative min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <Navbar user={user} onLogout={() => router.replace("/login")} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-12 sm:pb-16 space-y-6 animate-entrance">
        {/* Role Switcher for Dean & Superadmin */}
        {isDeanOrSuper && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-xs">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 border border-zinc-200/80 text-xs w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveView("controller")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeView === "controller"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Dean Controller &amp; Mailer
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveView("fic")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeView === "fic"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  FIC Review Console
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveView("builder")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeView === "builder"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Proposal Builder &amp; Edit Mode
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveView("users")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeView === "users"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  User &amp; FIC Management
                </button>
              )}
            </div>
            <span className="text-[11px] font-medium text-zinc-500 px-2 hidden lg:inline uppercase tracking-wider shrink-0">
              {isSuperAdmin
                ? "Superadmin • Full System Governance"
                : "Dean KSAC • Executive Approval & Oversight"}
            </span>
          </div>
        )}

        {/* View switching based on strict 6-role RBAC */}
        {isFic ? (
          <FICViewController user={user} />
        ) : isKsacAdmin ? (
          <DeanEventController user={user} readOnlyPlanMode={true} />
        ) : isSuperAdmin && activeView === "users" ? (
          <SuperadminUserManager />
        ) : isSuperAdmin && activeView === "fic" ? (
          <FICViewController user={user} />
        ) : isDeanOrSuper && activeView === "controller" ? (
          <DeanEventController
            user={user}
            readOnlyPlanMode={false}
            onEditProposal={(proposal) => {
              setExternalEditProposal(proposal);
              setActiveView("builder");
            }}
          />
        ) : (
          <StudentEventProposals
            user={user}
            authorizedSocieties={authorizedSocieties}
            initialProposalToEdit={externalEditProposal}
            onClearExternalEdit={() => setExternalEditProposal(null)}
          />
        )}
      </main>
    </div>
  );
}
