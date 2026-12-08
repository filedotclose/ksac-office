"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IUser } from "@/types/user";
import Navbar from "@/components/Navbar";
import OfficeMasthead from "@/components/OfficeMasthead";
import HubNavigation, { type HubGroup } from "@/components/dashboard/HubNavigation";
import StudentEventProposals, { type ProposalView } from "@/components/dashboard/StudentEventProposals";
import DeanEventController, { type DeanSection } from "@/components/dashboard/DeanEventController";
import FICViewController, { type FacultySection } from "@/components/dashboard/FICViewController";
import SuperadminUserManager from "@/components/dashboard/SuperadminUserManager";
import {
  getUserDesignation,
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
  const [deanSection, setDeanSection] = useState<DeanSection>("proposals");
  const [facultySection, setFacultySection] = useState<FacultySection>("proposals");
  const [proposalView, setProposalView] = useState<ProposalView>("list");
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

  type HubIcon = HubGroup["items"][number]["icon"];
  const deanItem = (section: DeanSection, label: string, icon: HubIcon) => ({
    id: "dean-" + section,
    label,
    icon,
    onSelect: () => { setDeanSection(section); setActiveView("controller"); },
  });
  const facultyItem = (section: FacultySection, label: string, icon: HubIcon) => ({
    id: "faculty-" + section,
    label,
    icon,
    onSelect: () => { setFacultySection(section); setActiveView("fic"); },
  });
  const proposalItem = (view: "list" | "rough", label: string, icon: HubIcon) => ({
    id: "proposal-" + view,
    label,
    icon,
    onSelect: () => { setProposalView(view); setActiveView("builder"); },
  });

  const groups: HubGroup[] = [];
  if (isDeanOrSuper || isKsacAdmin) {
    groups.push(
      { label: "Event operations", items: [deanItem("proposals", "Review queue", "review"), deanItem("rough_requests", "Rough requests", "request")] },
      { label: "Office records", items: [
        deanItem("budget_table", "Budget ledger", "budget"),
        deanItem("society_files", "Society files", "files"),
        deanItem("directory", "Department directory", "directory"),
      ] },
    );
  }
  if (isFic) {
    groups.push(
      { label: "Faculty workspace", items: [facultyItem("proposals", "Faculty review", "review"), facultyItem("rough_requests", "Rough requests", "request")] },
      { label: "Society records", items: [facultyItem("budgets", "Budget ledger", "budget"), facultyItem("files", "Society files", "files")] },
    );
  }
  if (isDeanOrSuper) {
    const tools = [proposalItem("list", "Proposal builder", "write")];
    if (isSuperAdmin) {
      tools.push(facultyItem("proposals", "Faculty review", "review"));
      tools.push({ id: "users", label: "Users and assignments", icon: "users", onSelect: () => setActiveView("users") });
    }
    groups.push({ label: "Workspace tools", items: tools });
    if (isSuperAdmin && activeView === "fic") {
      groups.push({ label: "Faculty records", items: [
        facultyItem("rough_requests", "Faculty rough requests", "request"),
        facultyItem("budgets", "Faculty budgets", "budget"),
        facultyItem("files", "Faculty files", "files"),
      ] });
    }
    if (activeView === "builder") {
      groups.push({ label: "Proposal builder", items: [proposalItem("rough", "Draft from a rough request", "request")] });
    }
  }
  if (!isDeanOrSuper && !isKsacAdmin && !isFic) {
    groups.push({ label: "Society workspace", items: [
      proposalItem("list", "My proposals", "write"),
      proposalItem("rough", "Rough requests", "request"),
    ] });
  }

  const activeSection =
    activeView === "controller" ? "dean-" + deanSection
    : activeView === "fic" ? "faculty-" + facultySection
    : activeView === "users" ? "users"
    : proposalView === "rough" ? "proposal-rough"
    : "proposal-list";
  const roleLabel = getUserDesignation(user);
  const societyLabel = isFic ? user.assignedSocieties?.[0] || user.society : !isDeanOrSuper && !isKsacAdmin ? user.society || authorizedSocieties[0]?.society : null;
  const workspaceLabel = societyLabel && societyLabel.toLowerCase() !== "general student body" ? societyLabel : "Office of the Dean, Student Affairs";

  return (
    <div className="office-workflow flex min-h-screen flex-col">
      <Navbar user={user} onLogout={() => router.replace("/login")} />

      <main className="office-shell flex-1 space-y-4 py-4 sm:space-y-5 sm:py-7">
        <OfficeMasthead className="office-dashboard-masthead office-hub-masthead rounded-xl" label={roleLabel} title="Office Hub">
          <p>{workspaceLabel}</p>
        </OfficeMasthead>
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,12.5rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <HubNavigation active={activeSection} groups={groups} />
          <div className="min-w-0">
            {activeView === "fic" && (isFic || isSuperAdmin) ? (
              <FICViewController user={user} section={facultySection} />
            ) : activeView === "users" && isSuperAdmin ? (
              <SuperadminUserManager />
            ) : activeView === "controller" && (isDeanOrSuper || isKsacAdmin) ? (
              <DeanEventController
                user={user}
                section={deanSection}
                onSectionChange={setDeanSection}
                readOnlyPlanMode={isKsacAdmin}
                onEditProposal={isDeanOrSuper ? (proposal) => {
                  setExternalEditProposal(proposal);
                  setProposalView("builder");
                  setActiveView("builder");
                } : undefined}
              />
            ) : (
              <StudentEventProposals
                user={user}
                view={proposalView}
                onViewChange={setProposalView}
                authorizedSocieties={authorizedSocieties}
                initialProposalToEdit={externalEditProposal}
                onClearExternalEdit={() => setExternalEditProposal(null)}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
