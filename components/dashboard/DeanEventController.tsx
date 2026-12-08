"use client";

import React, { useEffect, useState } from "react";
import { dispatchGateway, GATEWAY_OPCODES } from "@/lib/gatewayClient";
import { formatIndianCurrency, numberToIndianRupeeWords } from "@/lib/eventProposalPresets";
import EventProposalDocument from "./EventProposalDocument";

interface DeanEventControllerProps {
  readOnlyPlanMode?: boolean;
  onEditProposal?: (proposal: any) => void;
}

export default function DeanEventController({
  readOnlyPlanMode = false,
  onEditProposal,
}: DeanEventControllerProps) {
  const [subTab, setSubTab] = useState<"proposals" | "rough_requests" | "budget_table" | "society_files" | "directory">("proposals");
  const [roughRequests, setRoughRequests] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [totalSanctioned, setTotalSanctioned] = useState<number>(0);
  const [totalRevenue, setTotalRevenue] = useState<number>(0);
  const [societyFiles, setSocietyFiles] = useState<any[]>([]);
  const [roughRemarks, setRoughRemarks] = useState<string>("");
  const [fileTypeFilter, setFileTypeFilter] = useState<string>("ALL");
  const [fileSocietyFilter, setFileSocietyFilter] = useState<string>("ALL");
  const [proposals, setProposals] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Active Proposal Modal / Drawer state
  const [activeProposal, setActiveProposal] = useState<any | null>(null);
  const [detailMode, setDetailMode] = useState<"overview" | "document" | "mails" | "signatories" | "softcopy">("overview");
  const [selectedMailIdx, setSelectedMailIdx] = useState<number>(0);
  const [deanNoteInput, setDeanNoteInput] = useState<string>("");
  const [sendingMail, setSendingMail] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);
  const [showSenderConfig, setShowSenderConfig] = useState(false);

  // Editable mail fields for the currently selected department tab
  const [editRecipient, setEditRecipient] = useState("");
  const [editCc, setEditCc] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editBodyText, setEditBodyText] = useState("");

  // Institutional Dean KSAC Sender & Reply-To configuration
  const [senderDisplayName, setSenderDisplayName] = useState("Office of the Dean, KSAC");
  const [senderOfficialEmail, setSenderOfficialEmail] = useState("ksac.office@kiit.ac.in");
  const [replyToEmail, setReplyToEmail] = useState("deanksac@kiit.ac.in");

  // Signatories editor inside Dean view
  const [editSignatories, setEditSignatories] = useState<any[]>([]);

  // Custom Department Directory Form State
  const [deptForm, setDeptForm] = useState({
    categoryKey: "VENUE",
    name: "",
    primaryEmail: "",
    ccEmails: "",
    contactPerson: "",
    defaultSubjectTemplate:
      "KSAC Event Requirement [{category}] — {eventName} ({society}) on {dateDisplay}",
    defaultHeaderNote:
      "Kindly arrange the following approved requirements for the upcoming KSAC society event:",
  });
  const [savingDept, setSavingDept] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.FETCH_EVENT_PROPOSALS);
      if (res.ok && res.data) {
        if (Array.isArray(res.data.proposals)) {
          setProposals(res.data.proposals);
          if (activeProposal) {
            const updated = res.data.proposals.find((p: any) => p._id === activeProposal._id);
            if (updated) setActiveProposal(updated);
          }
        }
        if (Array.isArray(res.data.departments)) {
          setDepartments(res.data.departments);
        }
      }

      // Fetch Rough Requests
      const roughRes = await dispatchGateway<{ requests: any[] }>(GATEWAY_OPCODES.FETCH_ROUGH_REQUESTS);
      if (roughRes.ok && roughRes.data?.requests) {
        setRoughRequests(roughRes.data.requests);
      }

      // Fetch Budgets Table
      const budRes = await dispatchGateway<{ budgets: any[]; totalSanctionedBudget: number; totalProjectedRevenue: number }>(GATEWAY_OPCODES.FETCH_EVENT_BUDGETS);
      if (budRes.ok && budRes.data) {
        setBudgets(budRes.data.budgets || []);
        setTotalSanctioned(budRes.data.totalSanctionedBudget || 0);
        setTotalRevenue(budRes.data.totalProjectedRevenue || 0);
      }

      // Fetch Society Files
      const fileRes = await dispatchGateway<{ files: any[] }>(GATEWAY_OPCODES.FETCH_SOCIETY_FILES);
      if (fileRes.ok && fileRes.data?.files) {
        setSocietyFiles(fileRes.data.files);
      }
    } catch (err) {
      console.error("Failed to fetch Dean event proposals:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // Sync editable mail fields when switching proposal or department mail tab
  useEffect(() => {
    if (!activeProposal) return;
    setDeanNoteInput(activeProposal.deanNote || "");
    setEditSignatories(Array.isArray(activeProposal.signatories) ? activeProposal.signatories : []);
    const mails = activeProposal.departmentMails || [];
    const mail = mails[selectedMailIdx] || mails[0];
    if (mail) {
      setEditRecipient(mail.recipientEmail || "");
      setEditCc(Array.isArray(mail.ccEmails) ? mail.ccEmails.join(", ") : "");
      setEditSubject(mail.subject || "");
      setEditBodyText(mail.bodyText || "");
      if (mail.replyToAddress) {
        setReplyToEmail(mail.replyToAddress);
      }
    }
  }, [activeProposal, selectedMailIdx]);

  const handleRoughRequestAction = async (requestId: string, action: "APPROVE" | "DISAPPROVE" | "WAITING") => {
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.ACTION_ROUGH_REQUEST, {
        requestId,
        action,
        reviewRemarks: roughRemarks,
      });
      if (res.ok) {
        setToast({ type: "success", text: `Rough request marked as ${action}.` });
        setRoughRemarks("");
        fetchAll();
      } else {
        setToast({ type: "error", text: res.message || "Failed to update rough request." });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err.message || "Action failed." });
    }
  };

  const handleOpenProposal = (p: any, mode: "overview" | "document" | "mails" | "signatories" | "softcopy" = "overview") => {
    setActiveProposal(p);
    setDetailMode(mode);
    setSelectedMailIdx(0);
  };

  const handleSendDepartmentMail = async (sendAll: boolean) => {
    if (!activeProposal) return;
    setSendingMail(true);
    setToast(null);
    try {
      const mails = activeProposal.departmentMails || [];
      const currentMail = mails[selectedMailIdx];

      const res = await dispatchGateway(GATEWAY_OPCODES.SEND_DEPARTMENT_EMAILS, {
        proposalId: activeProposal._id,
        categoryKey: sendAll ? "ALL" : currentMail?.categoryKey,
        approveOnSend: true,
        senderDisplayName,
        officialSenderEmail: senderOfficialEmail,
        replyToEmail,
        updatedMail: currentMail
          ? {
              categoryKey: currentMail.categoryKey,
              recipientEmail: editRecipient,
              ccEmails: editCc
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
              subject: editSubject,
              bodyText: editBodyText,
              bodyHtml: currentMail.bodyHtml,
              senderDisplayName,
              officialSenderEmail: senderOfficialEmail,
              replyToEmail,
            }
          : undefined,
      });

      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to dispatch department emails." });
        return;
      }

      const sentCount = res.data?.sentCount || 0;
      setToast({
        type: "success",
        text: sendAll
          ? `Dispatched ${sentCount} department email(s) and confirmed Official Print Format for ${activeProposal.society}!`
          : `Sent requirement email to ${currentMail?.departmentName || "Department"} (${editRecipient})!`,
      });
      if (res.data?.proposal) {
        setActiveProposal(res.data.proposal);
      }
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to send mail." });
    } finally {
      setSendingMail(false);
    }
  };

  const handleProposalAction = async (
    action: "APPROVE" | "REQUEST_REVISION" | "REJECT" | "VERIFY_SOFTCOPY" | "REGENERATE_MAILS",
    customSignatories?: any[]
  ) => {
    if (!activeProposal) return;
    setProcessingAction(true);
    setToast(null);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.ACTION_EVENT_PROPOSAL, {
        proposalId: activeProposal._id,
        action,
        deanNote: deanNoteInput,
        signatories: customSignatories || editSignatories,
      });

      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Controller action failed." });
        return;
      }

      const actionLabels: Record<string, string> = {
        APPROVE: "Proposal approved & Official Formal Printout unlocked for the society!",
        REQUEST_REVISION: "Revision requested. Student leaders will see your remarks.",
        REJECT: "Proposal rejected.",
        VERIFY_SOFTCOPY: "Signed softcopy verified and archived! Event marked COMPLETED.",
        REGENERATE_MAILS: "Department email templates refreshed from current Department Directory.",
      };

      setToast({
        type: "success",
        text: actionLabels[action] || "Updated successfully.",
      });

      if (res.data?.proposal) {
        setActiveProposal(res.data.proposal);
      }
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Action failed." });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDept(true);
    setToast(null);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.SAVE_DEPARTMENT_CONFIG, {
        mode: "UPSERT",
        department: {
          ...deptForm,
          ccEmails: deptForm.ccEmails
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to save department." });
        return;
      }
      if (Array.isArray(res.data?.departments)) {
        setDepartments(res.data.departments);
      }
      setToast({
        type: "success",
        text: `Saved "${deptForm.name}" (${deptForm.categoryKey}) in Department Directory!`,
      });
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save department." });
    } finally {
      setSavingDept(false);
    }
  };

  const handleDeleteDepartment = async (categoryKey: string) => {
    const res = await dispatchGateway(GATEWAY_OPCODES.SAVE_DEPARTMENT_CONFIG, {
      mode: "DELETE",
      department: { categoryKey },
    });
    if (res.ok && Array.isArray(res.data?.departments)) {
      setDepartments(res.data.departments);
      setToast({ type: "success", text: `Removed ${categoryKey} from Department Directory.` });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return "bg-emerald-50 text-emerald-800 border-emerald-200/80";
      case "REJECTED":
        return "bg-red-50 text-red-700 border-red-200/80";
      default:
        return "bg-zinc-100 text-zinc-700 border-zinc-200/80";
    }
  };

  const getStatusDot = (status: string) => {
    switch (status) {
      case "APPROVED":
        return "bg-emerald-600";
      case "REJECTED":
        return "bg-red-600";
      case "SUBMITTED":
        return "bg-zinc-700";
      default:
        return "bg-zinc-400";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "PENDING_FIC":
        return "Awaiting FIC Review";
      case "PENDING_DEAN":
        return "FIC Endorsed • Pending Dean";
      case "REVISION_REQUESTED_FIC":
        return "FIC Requested Revision";
      case "REVISION_REQUESTED_DEAN":
        return "Dean Requested Revision";
      case "SUBMITTED":
        return "Pending Review";
      case "APPROVED":
        return "Approved";
      case "SIGNED_SOFTCOPY_SUBMITTED":
        return "Softcopy Uploaded";
      case "COMPLETED":
        return "Completed";
      case "REVISION_REQUESTED":
        return "Revision Requested";
      case "REJECTED":
        return "Rejected";
      default:
        return status.replace(/_/g, " ");
    }
  };

  // Filtered Proposals list
  const filteredProposals = proposals.filter((p) => {
    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "PENDING_REVIEW"
        ? ["PENDING_DEAN", "PENDING_FIC", "SUBMITTED"].includes(p.status)
        : statusFilter === "REVISION"
        ? ["REVISION_REQUESTED", "REVISION_REQUESTED_FIC", "REVISION_REQUESTED_DEAN"].includes(p.status)
        : p.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesStatus;
    const matchesSearch =
      (p.eventName || "").toLowerCase().includes(q) ||
      (p.society || "").toLowerCase().includes(q) ||
      (p.studentName || "").toLowerCase().includes(q) ||
      (p.venueCampus || "").toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  // KPI Counts
  const pendingDeanCount = proposals.filter((p) => p.status === "PENDING_DEAN" || p.status === "SUBMITTED").length;
  const pendingFicCount = proposals.filter((p) => p.status === "PENDING_FIC").length;
  const pendingCount = pendingDeanCount + pendingFicCount;
  const approvedCount = proposals.filter((p) => p.status === "APPROVED").length;
  const softcopyCount = proposals.filter((p) => p.status === "SIGNED_SOFTCOPY_SUBMITTED").length;
  const completedCount = proposals.filter((p) => p.status === "COMPLETED").length;
  const revisionCount = proposals.filter((p) =>
    ["REVISION_REQUESTED", "REVISION_REQUESTED_FIC", "REVISION_REQUESTED_DEAN"].includes(p.status)
  ).length;

  return (
    <div className="space-y-6">
      {/* ==================== 1. MINIMALIST EXECUTIVE CONTROLLER HEADER ==================== */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 sm:p-8 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200/80 bg-zinc-100 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              {readOnlyPlanMode ? "KSAC Admin Operations Center" : "Dean KSAC Authority Center"}
            </div>
            <h2 className="mt-2.5 text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight">
              {readOnlyPlanMode
                ? "KSAC Administration & Department Dispatch"
                : "Event Approvals & Department Dispatch"}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 max-w-2xl leading-relaxed">
              {readOnlyPlanMode
                ? "Monitor all society event proposals, dispatch official department requirement emails, manage the department directory, and inspect financial ledgers. Plan modifications and final approvals are reserved for Dean KSAC."
                : "Review society event proposals, approve formal notesheets to unlock physical signatures, dispatch requirement emails to university departments, and archive verified softcopies."}
            </p>
          </div>
        </div>

        {/* Minimalist Segmented Sub-Navigation */}
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 border border-zinc-200/70">
          <button
            type="button"
            onClick={() => {
              setActiveProposal(null);
              setSubTab("proposals");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "proposals"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Event Proposals</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">({proposals.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveProposal(null);
              setSubTab("rough_requests");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "rough_requests"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Rough Requests</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">({roughRequests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveProposal(null);
              setSubTab("budget_table");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "budget_table"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Budget Ledger</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">({budgets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveProposal(null);
              setSubTab("society_files");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "society_files"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Society Files</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">({societyFiles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveProposal(null);
              setSubTab("directory");
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === "directory"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Department Directory</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">({departments.length})</span>
          </button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div
          role="alert"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium shadow-xs transition-all ${
            toast.type === "success"
              ? "border-emerald-200 bg-white text-zinc-900"
              : "border-red-200 bg-white text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${toast.type === "success" ? "bg-emerald-600" : "bg-red-600"}`} />
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-4 text-zinc-400 hover:text-zinc-700 font-medium cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================== SUB-TAB 1: PROPOSALS CONTROLLER ==================== */}
      {subTab === "proposals" && !activeProposal && (
        <div className="space-y-5">
          {/* Executive KPI Stats Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                statusFilter === "ALL"
                  ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                  : "border-zinc-200/80 bg-white hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Total Proposals
                </span>
              </div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900">{proposals.length}</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Across all societies</div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("PENDING_REVIEW")}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                statusFilter === "PENDING_REVIEW"
                  ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                  : "border-zinc-200/80 bg-white hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Awaiting Review
                </span>
                {pendingDeanCount > 0 && (
                  <span className="rounded-md bg-zinc-100 border border-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                    {pendingDeanCount} Dean
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900">{pendingCount}</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">{pendingFicCount} at FIC &bull; {pendingDeanCount} at Dean</div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("APPROVED")}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                statusFilter === "APPROVED"
                  ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                  : "border-zinc-200/80 bg-white hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Approved &amp; Ready
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
              </div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900">{approvedCount}</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Print unlocked</div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("SIGNED_SOFTCOPY_SUBMITTED")}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                statusFilter === "SIGNED_SOFTCOPY_SUBMITTED"
                  ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                  : "border-zinc-200/80 bg-white hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Softcopies
                </span>
              </div>
              <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900">{softcopyCount + completedCount}</div>
              <div className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">{completedCount} archived</div>
            </button>
          </div>

          {/* Filter Bar & Search Input */}
          <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200/70">
              {[
                { id: "ALL", label: `All (${proposals.length})` },
                { id: "PENDING_DEAN", label: `Pending Dean (${pendingDeanCount})` },
                { id: "PENDING_FIC", label: `At FIC (${pendingFicCount})` },
                { id: "APPROVED", label: `Approved (${approvedCount})` },
                { id: "SIGNED_SOFTCOPY_SUBMITTED", label: `Softcopy (${softcopyCount})` },
                { id: "COMPLETED", label: `Completed (${completedCount})` },
                { id: "REVISION", label: `Revision (${revisionCount})` },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === st.id
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event, society, or student..."
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Proposals List Cards */}
          {loading ? (
            <div className="grid gap-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-32 animate-pulse rounded-2xl border border-zinc-200/80 bg-white p-5"
                />
              ))}
            </div>
          ) : filteredProposals.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-12 text-center shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
              <h3 className="text-sm font-semibold text-zinc-900">No proposals match your selection</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Try switching the status filter or clearing your search term.
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5">
              {filteredProposals.map((p) => {
                const mails = p.departmentMails || [];
                const sentCount = mails.filter((m: any) => m.status === "SENT").length;
                const isPendingAction =
                  p.status === "PENDING_DEAN" ||
                  p.status === "SUBMITTED" ||
                  (p.status === "PENDING_FIC" && p.approvalTrack === "EXPEDITED");

                return (
                  <div
                    key={p._id}
                    className={`rounded-2xl border bg-white p-5 transition-colors hover:border-zinc-300 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] ${
                      isPendingAction
                        ? "border-zinc-400"
                        : "border-zinc-200/80"
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${getStatusBadge(
                              p.status
                            )}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(p.status)}`} />
                            {getStatusLabel(p.status)}
                          </span>
                          <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white">
                            {p.society}
                          </span>
                          <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                            {p.eventMode || "OFFLINE"}
                          </span>
                          {p.approvalTrack === "EXPEDITED" && (
                            <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white">
                              Expedited Executive Clearance
                            </span>
                          )}
                          <span className="text-xs text-zinc-500">
                            <span className="font-mono tabular-nums text-zinc-700 font-medium">{p.dateDisplay || p.startDate}</span> &bull; {p.venueCampus}
                          </span>
                        </div>

                        <h3 className="text-base sm:text-lg font-semibold text-zinc-900 tracking-tight">
                          {p.eventName}
                          {p.tagline && (
                            <span className="ml-2 text-xs font-normal text-zinc-500">
                              &mdash; {p.tagline}
                            </span>
                          )}
                        </h3>

                        <p className="line-clamp-2 text-xs text-zinc-500 leading-relaxed">
                          {p.background}
                        </p>

                        <div className="text-xs text-zinc-500 pt-0.5">
                          Lead: <span className="font-medium text-zinc-800">{p.studentName}</span> ({p.position} &bull; <span className="font-mono tabular-nums">{p.studentRollNo}</span>)
                        </div>
                      </div>

                      {/* Right Quick Summary Column */}
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5 text-right sm:min-w-[190px] shrink-0">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          Proposed Budget
                        </div>
                        <div className="text-lg font-semibold font-mono tabular-nums text-zinc-900 mt-0.5">
                          Rs. {formatIndianCurrency(p.budgetTotal || 0)}/-
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-500 font-mono tabular-nums">
                          Mails: <span className="text-zinc-900 font-medium">{sentCount}</span>/{mails.length} sent
                        </div>
                      </div>
                    </div>

                    {p.deanNote && (
                      <div className="mt-3 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-700">
                        <span className="font-medium text-zinc-900">Dean Remarks:</span> {p.deanNote}
                      </div>
                    )}

                    {/* Action Hub */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenProposal(p, "overview")}
                          className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          {isPendingAction ? "Review & Take Action" : "Overview & Review"}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenProposal(p, "mails")}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                        >
                          Department Mails ({mails.length})
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenProposal(p, "document")}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                        >
                          Notesheet (A4)
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenProposal(p, "signatories")}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                        >
                          Signatories
                        </button>
                      </div>

                      {p.signedSoftcopy?.dataUrl && (
                        <button
                          type="button"
                          onClick={() => handleOpenProposal(p, "softcopy")}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            p.signedSoftcopy.verifiedByDean
                              ? "border-emerald-200/80 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70"
                              : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                          }`}
                        >
                          <span>Signed Softcopy</span>
                          <span className="text-[11px]">
                            {p.signedSoftcopy.verifiedByDean ? "(Verified)" : "(Pending)"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== ACTIVE PROPOSAL WORKSPACE ==================== */}
      {subTab === "proposals" && activeProposal && (
        <div className="space-y-5">
          {/* Top Bar Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveProposal(null)}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
              >
                &larr; Queue
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900">
                    {activeProposal.eventName}
                  </h3>
                  <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white">
                    {activeProposal.society}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${getStatusBadge(activeProposal.status)}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(activeProposal.status)}`} />
                    {getStatusLabel(activeProposal.status)}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Budget: <strong className="font-mono tabular-nums font-medium text-zinc-900">Rs. {formatIndianCurrency(activeProposal.budgetTotal || 0)}/-</strong> &bull; Date: <strong className="font-mono tabular-nums font-medium text-zinc-700">{activeProposal.dateDisplay || activeProposal.startDate}</strong> &bull; Campus: <strong className="font-medium text-zinc-700">{activeProposal.venueCampus}</strong>
                </p>
              </div>
            </div>

            {/* Mode Tabs */}
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 border border-zinc-200/70">
              <button
                type="button"
                onClick={() => setDetailMode("overview")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  detailMode === "overview"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Overview
              </button>

              <button
                type="button"
                onClick={() => setDetailMode("document")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  detailMode === "document"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Notesheet (A4)
              </button>

              <button
                type="button"
                onClick={() => setDetailMode("mails")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  detailMode === "mails"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Dept Mails ({(activeProposal.departmentMails || []).length})
              </button>

              <button
                type="button"
                onClick={() => setDetailMode("signatories")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  detailMode === "signatories"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Signatories
              </button>

              {activeProposal.signedSoftcopy?.dataUrl && (
                <button
                  type="button"
                  onClick={() => setDetailMode("softcopy")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    detailMode === "softcopy"
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  Signed Softcopy
                </button>
              )}
            </div>
          </div>

          {/* ==================== DETAIL MODE 1: PROPOSAL OVERVIEW & REVIEW ==================== */}
          {detailMode === "overview" && (
            <div className="space-y-5">
              {/* Dean Decision & Action Hub */}
              <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-3">
                {activeProposal.ficApproval?.ficName && (
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 px-3.5 py-2 text-xs text-zinc-700">
                    <span className="font-medium text-zinc-900">
                      FIC Endorsement ({activeProposal.ficApproval.ficName}):
                    </span>{" "}
                    {activeProposal.ficApproval.remarks || activeProposal.ficApproval.status}
                  </div>
                )}

                {activeProposal.approvalTrack === "EXPEDITED" && (
                  <div className="rounded-xl bg-zinc-900 text-white px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      Expedited Executive Clearance Track — Eligible for rapid Dean approval prior to FIC sign-off.
                    </span>
                    {activeProposal.expeditedReason && (
                      <span className="text-zinc-300 text-[11px]">Reason: {activeProposal.expeditedReason}</span>
                    )}
                  </div>
                )}

                {readOnlyPlanMode ? (
                  <div className="text-xs text-zinc-600">
                    <strong className="text-zinc-900 font-medium">KSAC Admin Inspection Mode:</strong> You can inspect plan updates, view the A4 notesheet, and dispatch department emails. Final plan approval and plan modifications are reserved for Dean KSAC.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                          Dean KSAC Decision &amp; Action Hub
                        </h4>
                        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium ${getStatusBadge(activeProposal.status)}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(activeProposal.status)}`} />
                          {getStatusLabel(activeProposal.status)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {activeProposal.status === "PENDING_FIC" && activeProposal.approvalTrack !== "EXPEDITED"
                          ? "Standard Review Track: Awaiting Faculty In-Charge endorsement before Dean KSAC final approval."
                          : "Enter official approval remarks, edit the plan directly, or grant Dean sanction."}
                      </p>
                      <div className="mt-2.5">
                        <input
                          type="text"
                          value={deanNoteInput}
                          onChange={(e) => setDeanNoteInput(e.target.value)}
                          placeholder="Add remarks for President/VP & FIC..."
                          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:self-end">
                      {onEditProposal && (
                        <button
                          type="button"
                          onClick={() => onEditProposal(activeProposal)}
                          className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer"
                        >
                          Edit Full Plan
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={processingAction}
                        onClick={() => handleProposalAction("REGENERATE_MAILS")}
                        className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                        title="Sync department email templates from directory"
                      >
                        Sync Dept Mails
                      </button>
                      <button
                        type="button"
                        disabled={processingAction}
                        onClick={() => handleProposalAction("REQUEST_REVISION")}
                        className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        type="button"
                        disabled={
                          processingAction ||
                          (activeProposal.status === "PENDING_FIC" && activeProposal.approvalTrack !== "EXPEDITED")
                        }
                        onClick={() => handleProposalAction("APPROVE")}
                        className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        {activeProposal.status === "PENDING_FIC" && activeProposal.approvalTrack === "EXPEDITED"
                          ? "Grant Expedited Executive Approval"
                          : activeProposal.status === "PENDING_FIC"
                          ? "Awaiting FIC Approval"
                          : "Approve & Unlock Print"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Event Executive Briefing Grid */}
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Left 8 Columns: Narrative, Schedule, Requirements */}
                <div className="space-y-5 lg:col-span-8">
                  {/* Event Overview Card */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-3">
                    <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Section 1 &bull; Executive Overview
                        </span>
                        <h4 className="text-base font-semibold tracking-tight text-zinc-900 mt-0.5">
                          {activeProposal.eventName}
                        </h4>
                      </div>
                      <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2.5 py-1 text-xs font-mono tabular-nums font-medium text-zinc-700">
                        OC Size: {activeProposal.ocHeadcount || 30}
                      </span>
                    </div>

                    <div>
                      <h5 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Event Narrative &amp; Background</h5>
                      <p className="mt-1.5 text-xs text-zinc-600 leading-relaxed whitespace-pre-wrap bg-zinc-50/70 rounded-xl p-3.5 border border-zinc-200/60">
                        {activeProposal.background || "No background narrative provided."}
                      </p>
                    </div>

                    {Array.isArray(activeProposal.objectives) && activeProposal.objectives.length > 0 && (
                      <div>
                        <h5 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Core Objectives</h5>
                        <ul className="mt-1.5 space-y-1">
                          {activeProposal.objectives.map((obj: string, i: number) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-zinc-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                              <span>{obj}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Schedule & Format Card */}
                  {Array.isArray(activeProposal.subEvents) && activeProposal.subEvents.length > 0 && (
                    <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-3">
                      <div className="border-b border-zinc-100 pb-2.5">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Section 2 &bull; Event Format &amp; Schedule
                        </span>
                        <h4 className="text-sm font-semibold tracking-tight text-zinc-900 mt-0.5">
                          Planned Rounds &amp; Sub-Events (<span className="font-mono tabular-nums">{activeProposal.subEvents.length}</span>)
                        </h4>
                      </div>
                      <div className="space-y-2">
                        {activeProposal.subEvents.map((se: any, i: number) => (
                          <div key={i} className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium text-zinc-900">{se.name}</span>
                              <span className="rounded-md bg-zinc-100 border border-zinc-200/80 text-zinc-700 px-2 py-0.5 text-[11px] font-mono tabular-nums font-medium">
                                {se.dayLabel || `Day ${i + 1}`} &bull; {se.timings}
                              </span>
                            </div>
                            {se.description && (
                              <p className="mt-1 text-xs text-zinc-500">{se.description}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Resource Demands Matrix */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-4">
                    <div className="border-b border-zinc-100 pb-2.5 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Section 3 &bull; Departmental Resource Demands
                        </span>
                        <h4 className="text-sm font-semibold tracking-tight text-zinc-900 mt-0.5">
                          Extracted University Department Requirements
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailMode("mails")}
                        className="text-xs font-medium text-zinc-900 hover:underline cursor-pointer"
                      >
                        Open Dept Mailer &rarr;
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {/* Venue Requirements */}
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-medium text-zinc-900">
                            Estate &amp; Venues
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {(activeProposal.venueRequirements || []).length} items
                          </span>
                        </div>
                        {(activeProposal.venueRequirements || []).length > 0 ? (
                          <div className="space-y-1">
                            {activeProposal.venueRequirements.slice(0, 3).map((v: any, i: number) => (
                              <div key={i} className="text-[11px] text-zinc-600 flex justify-between">
                                <span>{v.venueType} ({v.campus})</span>
                                <span className="font-mono tabular-nums font-medium text-zinc-700">{v.timings}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-zinc-400">No specific venue rows requested.</div>
                        )}
                      </div>

                      {/* Technical Requirements */}
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-medium text-zinc-900">
                            Technical &amp; AV
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {(activeProposal.technicalRequirements || []).length} items
                          </span>
                        </div>
                        {(activeProposal.technicalRequirements || []).length > 0 ? (
                          <div className="space-y-1">
                            {activeProposal.technicalRequirements.slice(0, 3).map((t: any, i: number) => (
                              <div key={i} className="text-[11px] text-zinc-600 flex justify-between">
                                <span>{t.item}</span>
                                <span className="font-mono tabular-nums font-medium text-zinc-700">Qty: {t.quantity}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-zinc-400">No technical equipment requested.</div>
                        )}
                      </div>

                      {/* Food Requirements */}
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-medium text-zinc-900">
                            Hospitality &amp; Catering
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {(activeProposal.foodRequirements || []).length} items
                          </span>
                        </div>
                        {(activeProposal.foodRequirements || []).length > 0 ? (
                          <div className="space-y-1">
                            {activeProposal.foodRequirements.slice(0, 3).map((f: any, i: number) => (
                              <div key={i} className="text-[11px] text-zinc-600 flex justify-between">
                                <span>{f.item}</span>
                                <span className="font-mono tabular-nums font-medium text-zinc-700">Qty: {f.quantity}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-zinc-400">No catering/food rows requested.</div>
                        )}
                      </div>

                      {/* Marketing Requirements */}
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-medium text-zinc-900">
                            Publicity &amp; PR
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {(activeProposal.marketingRequirements || []).length} items
                          </span>
                        </div>
                        {(activeProposal.marketingRequirements || []).length > 0 ? (
                          <div className="space-y-1">
                            {activeProposal.marketingRequirements.slice(0, 3).map((m: any, i: number) => (
                              <div key={i} className="text-[11px] text-zinc-600 flex justify-between">
                                <span>{m.item}</span>
                                <span className="font-medium text-zinc-700">{m.campus}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-zinc-400">No marketing desks/standees requested.</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 4 Columns: Budget Breakdown & Signatories */}
                <div className="space-y-5 lg:col-span-4">
                  {/* Budget Card */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-3">
                    <div className="border-b border-zinc-100 pb-2.5">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Section 4 &bull; Financial Summary
                      </span>
                      <h4 className="text-sm font-semibold tracking-tight text-zinc-900 mt-0.5">Budget Breakdown</h4>
                    </div>

                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5 text-center">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Total Proposed Expenditure
                      </div>
                      <div className="text-xl font-semibold font-mono tabular-nums text-zinc-900 mt-0.5">
                        Rs. {formatIndianCurrency(activeProposal.budgetTotal || 0)}/-
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1 leading-tight">
                        {activeProposal.budgetInWords || numberToIndianRupeeWords(activeProposal.budgetTotal || 0)}
                      </div>
                    </div>

                    {Array.isArray(activeProposal.budgetItems) && activeProposal.budgetItems.length > 0 && (
                      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                        {activeProposal.budgetItems.map((b: any, i: number) => (
                          <div key={i} className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-100 last:border-0">
                            <span className="text-zinc-600 truncate max-w-[150px]">{b.particulars}</span>
                            <span className="font-mono tabular-nums font-medium text-zinc-900">
                              Rs. {formatIndianCurrency(b.totalCost || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Signatories Summary Card */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-3">
                    <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Section 5 &bull; Signatories
                        </span>
                        <h4 className="text-sm font-semibold tracking-tight text-zinc-900 mt-0.5">Configured Signatories</h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailMode("signatories")}
                        className="text-xs font-medium text-zinc-900 hover:underline cursor-pointer"
                      >
                        Edit &rarr;
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {(activeProposal.signatories || []).map((s: any, i: number) => (
                        <div key={i} className="rounded-lg bg-zinc-50 p-2.5 text-xs border border-zinc-200/60">
                          <div className="font-medium text-zinc-900">{s.roleTitle || s.designation}</div>
                          {s.name && <div className="text-[11px] text-zinc-500">{s.name}</div>}
                          <div className="text-[11px] text-zinc-500 mt-0.5">
                            Placement: <span className="font-medium text-zinc-700">{s.location || "FOOTER"}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Action Shortcuts */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setDetailMode("document")}
                      className="w-full rounded-xl bg-zinc-900 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      View &amp; Print Notesheet (A4)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailMode("mails")}
                      className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      Review Department Emails
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== DETAIL MODE 2: FORMAL DOCUMENT PREVIEW ==================== */}
          {detailMode === "document" && (
            <EventProposalDocument proposal={activeProposal} canPrint={true} />
          )}

          {/* ==================== DETAIL MODE 3: DEPARTMENT MAILS DISPATCH ==================== */}
          {detailMode === "mails" && (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Sidebar: Extracted Departments */}
              <div className="space-y-3 lg:col-span-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Extracted Department Mails
                  </h4>
                  <button
                    type="button"
                    disabled={sendingMail}
                    onClick={() => handleSendDepartmentMail(!readOnlyPlanMode)}
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Send All Dept Mails
                  </button>
                </div>

                {(activeProposal.departmentMails || []).map((m: any, idx: number) => (
                  <button
                    key={m.categoryKey}
                    type="button"
                    onClick={() => setSelectedMailIdx(idx)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      selectedMailIdx === idx
                        ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                        : "border-zinc-200/80 bg-white hover:border-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-700">
                        {m.categoryKey}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                          m.status === "SENT"
                            ? "border-emerald-200/80 bg-emerald-50 text-emerald-800"
                            : m.status === "FAILED"
                            ? "border-red-200/80 bg-red-50 text-red-700"
                            : "border-zinc-200/80 bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-zinc-900">{m.departmentName}</div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                      To: {m.recipientEmail}
                    </div>
                  </button>
                ))}
              </div>

              {/* Right Pane: Mail Editor & HTML Table Preview */}
              <div className="space-y-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] lg:col-span-8">
                {activeProposal.departmentMails?.[selectedMailIdx] ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                      <div>
                        <h4 className="text-sm font-semibold tracking-tight text-zinc-900">
                          {activeProposal.departmentMails[selectedMailIdx].departmentName}
                        </h4>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Review recipient details, customized requirements, and send official notification.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={sendingMail}
                        onClick={() => handleSendDepartmentMail(false)}
                        className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {sendingMail
                          ? "Sending..."
                          : `Send Mail to ${activeProposal.departmentMails[selectedMailIdx].categoryKey} Dept`}
                      </button>
                    </div>

                    {/* Collapsible Institutional Authority & Sender Identity Card */}
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          <span className="text-xs font-medium text-zinc-900">
                            Dispatched via Office of the Dean, KSAC Authority
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowSenderConfig(!showSenderConfig)}
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline cursor-pointer"
                        >
                          {showSenderConfig ? "Hide Config" : "Configure Authority & Reply-To"}
                        </button>
                      </div>

                      {showSenderConfig && (
                        <div className="mt-3 grid gap-3 sm:grid-cols-3 pt-3 border-t border-zinc-200/80">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                              Sender Display Name
                            </label>
                            <input
                              type="text"
                              value={senderDisplayName}
                              onChange={(e) => setSenderDisplayName(e.target.value)}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                              placeholder="Office of the Dean, KSAC"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                              Official Sender Email
                            </label>
                            <select
                              value={senderOfficialEmail}
                              onChange={(e) => setSenderOfficialEmail(e.target.value)}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                            >
                              <option value="ksac.office@kiit.ac.in">ksac.office@kiit.ac.in (Central KSAC)</option>
                              <option value="deanksac@kiit.ac.in">deanksac@kiit.ac.in (Dean KSAC Authority)</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                              Dean Reply-To Address
                            </label>
                            <select
                              value={replyToEmail}
                              onChange={(e) => setReplyToEmail(e.target.value)}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                            >
                              <option value="deanksac@kiit.ac.in">deanksac@kiit.ac.in (Dean KSAC Inbox)</option>
                              <option value="ksac.office@kiit.ac.in">ksac.office@kiit.ac.in (KSAC Office Inbox)</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            To (Department Email)
                          </label>
                          <span className="text-[10px] font-medium text-zinc-400">
                            Prefilled
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <select
                            aria-label="Department Recipient Selector"
                            value={
                              departments.some((d) => d.primaryEmail === editRecipient) ||
                              editRecipient === activeProposal.departmentMails[selectedMailIdx].recipientEmail
                                ? editRecipient
                                : "CUSTOM"
                            }
                            onChange={(e) => {
                              if (e.target.value !== "CUSTOM") {
                                setEditRecipient(e.target.value);
                                const matched = departments.find((d) => d.primaryEmail === e.target.value);
                                if (matched && Array.isArray(matched.ccEmails) && matched.ccEmails.length > 0) {
                                  setEditCc(matched.ccEmails.join(", "));
                                }
                              }
                            }}
                            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                          >
                            <option value={activeProposal.departmentMails[selectedMailIdx].recipientEmail}>
                              Suggested: {activeProposal.departmentMails[selectedMailIdx].departmentName} ({activeProposal.departmentMails[selectedMailIdx].recipientEmail})
                            </option>
                            {departments.length > 0 && (
                              <optgroup label="University Department Directory">
                                {departments.map((d: any) => (
                                  <option key={d.categoryKey} value={d.primaryEmail}>
                                    {d.name} ({d.primaryEmail})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Other University Service Desks">
                              <option value="venue@kiit.ac.in">Central Venue &amp; Auditorium (venue@kiit.ac.in)</option>
                              <option value="audiovisual@kiit.ac.in">Sound &amp; Technical AV (audiovisual@kiit.ac.in)</option>
                              <option value="hospitality@kiit.ac.in">Hospitality &amp; Catering (hospitality@kiit.ac.in)</option>
                              <option value="publicity@kiit.ac.in">Public Relations &amp; Standees (publicity@kiit.ac.in)</option>
                              <option value="accounts@kiit.ac.in">Finance &amp; Accounts (accounts@kiit.ac.in)</option>
                              <option value="ksac.office@kiit.ac.in">KSAC Central Office (ksac.office@kiit.ac.in)</option>
                              <option value="transport@kiit.ac.in">Transport &amp; Vehicles (transport@kiit.ac.in)</option>
                              <option value="security@kiit.ac.in">Campus Security (security@kiit.ac.in)</option>
                            </optgroup>
                            <option value="CUSTOM">Custom Address (type below)</option>
                          </select>

                          <input
                            type="email"
                            value={editRecipient}
                            onChange={(e) => setEditRecipient(e.target.value)}
                            placeholder="Recipient email address..."
                            className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">CC Emails (comma-separated)</label>
                        <input
                          type="text"
                          value={editCc}
                          onChange={(e) => setEditCc(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                          placeholder="ksac.office@kiit.ac.in, hod@kiit.ac.in"
                        />
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Replies route directly to Dean KSAC ({replyToEmail}).
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Email Subject</label>
                      <input
                        type="text"
                        value={editSubject}
                        onChange={(e) => setEditSubject(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Formatted Requirement Table Preview (Delivered to Department)
                      </label>
                      <div
                        className="max-h-80 overflow-y-auto rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 text-zinc-900"
                        dangerouslySetInnerHTML={{
                          __html: activeProposal.departmentMails[selectedMailIdx].bodyHtml,
                        }}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Editable Plain-Text Body
                      </label>
                      <textarea
                        rows={6}
                        value={editBodyText}
                        onChange={(e) => setEditBodyText(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 focus:bg-white p-3 font-mono text-xs text-zinc-800 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                      />
                    </div>
                  </>
                ) : (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    No department requirement rows found in this proposal.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== DETAIL MODE 4: SIGNATORIES CUSTOMIZATION ==================== */}
          {detailMode === "signatories" && (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 space-y-4 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                <div>
                  <h4 className="text-sm font-semibold tracking-tight text-zinc-900">
                    Customize Signatory Blocks on Formal Printout
                  </h4>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Add or remove signatory placeholders for Page 1 (Notesheet) and the Proposal Footer.
                  </p>
                </div>
                {!readOnlyPlanMode && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditSignatories([
                        ...editSignatories,
                        {
                          roleTitle: "Associate Dean, KSAC",
                          name: "",
                          designation: "Associate Dean, KSAC",
                          location: "FOOTER",
                        },
                      ])
                    }
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                  >
                    + Add Signatory
                  </button>
                  <button
                    type="button"
                    disabled={processingAction}
                    onClick={() => handleProposalAction("APPROVE", editSignatories)}
                    className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Save Signatories
                  </button>
                </div>
                )}
              </div>

              {editSignatories.map((sig, idx) => (
                <div key={idx} className="grid gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    value={sig.name || ""}
                    onChange={(e) => {
                      const next = [...editSignatories];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setEditSignatories(next);
                    }}
                    placeholder="Optional Name"
                    className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={sig.designation || sig.roleTitle || ""}
                    onChange={(e) => {
                      const next = [...editSignatories];
                      next[idx] = {
                        ...next[idx],
                        designation: e.target.value,
                        roleTitle: e.target.value,
                      };
                      setEditSignatories(next);
                    }}
                    placeholder="Designation"
                    className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none sm:col-span-2"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Signatory Placement"
                      value={sig.location || "FOOTER"}
                      onChange={(e) => {
                        const next = [...editSignatories];
                        next[idx] = { ...next[idx], location: e.target.value };
                        setEditSignatories(next);
                      }}
                      className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/50 px-2.5 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                    >
                      <option value="FOOTER">Proposal Footer</option>
                      <option value="NOTESHEET">Page 1 Notesheet</option>
                      <option value="BOTH">Both Pages</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setEditSignatories(editSignatories.filter((_, i) => i !== idx))
                      }
                      className="px-2 py-1 text-xs font-medium text-red-600 hover:text-red-700 transition-colors cursor-pointer"
                      title="Remove signatory"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ==================== DETAIL MODE 5: SIGNED SOFTCOPY ARCHIVE ==================== */}
          {detailMode === "softcopy" && activeProposal.signedSoftcopy?.dataUrl && (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 space-y-4 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold tracking-tight text-zinc-900">
                    Uploaded Signed Hardcopy Scan: {activeProposal.signedSoftcopy.fileName}
                  </h4>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Uploaded by {activeProposal.signedSoftcopy.uploadedByName || activeProposal.studentName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={activeProposal.signedSoftcopy.dataUrl}
                    download={activeProposal.signedSoftcopy.fileName || "Signed_Approval.pdf"}
                    className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
                  >
                    Download Signed Copy
                  </a>
                  {!readOnlyPlanMode && !activeProposal.signedSoftcopy.verifiedByDean && (
                    <button
                      type="button"
                      disabled={processingAction}
                      onClick={() => handleProposalAction("VERIFY_SOFTCOPY")}
                      className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      Verify Signed Softcopy &amp; Complete
                    </button>
                  )}
                </div>
              </div>

              {activeProposal.signedSoftcopy.mimeType === "application/pdf" ? (
                <iframe
                  title="Signed Softcopy PDF"
                  src={activeProposal.signedSoftcopy.dataUrl}
                  className="h-[650px] w-full rounded-xl border border-zinc-200 bg-zinc-50"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeProposal.signedSoftcopy.dataUrl}
                  alt="Signed Hardcopy Scan"
                  className="mx-auto max-h-[700px] rounded-xl border border-zinc-200"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB: ROUGH PRE-REQUESTS ==================== */}
      {subTab === "rough_requests" && (
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-zinc-900">Pre-Proposal Rough Requests Queue</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Rapid review of concept, date, and estimated budget before official notesheet compilation.</p>
            </div>
            <button
              type="button"
              onClick={fetchAll}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
            >
              Refresh
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Dean Review Remarks (Applied on action)</label>
            <input
              type="text"
              value={roughRemarks}
              onChange={(e) => setRoughRemarks(e.target.value)}
              placeholder="e.g. Approved. Dates verified with central auditorium schedule."
              className="w-full text-xs p-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
            />
          </div>

          {roughRequests.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No rough requests submitted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                    <th className="p-3">Event Name</th>
                    <th className="p-3">Society</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Rough Budget</th>
                    <th className="p-3">Lead Coordinator</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Dean Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {roughRequests.map((r) => (
                    <tr key={r._id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="p-3 font-medium text-zinc-900">{r.eventName}</td>
                      <td className="p-3 text-zinc-600">{r.society}</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-600">{r.eventDate}</td>
                      <td className="p-3 font-mono tabular-nums font-medium text-zinc-900">Rs. {formatIndianCurrency(r.estimatedBudget || 0)}/-</td>
                      <td className="p-3 text-zinc-600">{r.studentName} ({r.position || "Lead"})</td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-medium text-[11px] border ${
                            r.status === "APPROVED"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                              : r.status === "DISAPPROVED"
                              ? "bg-red-50 text-red-700 border-red-200/80"
                              : "bg-zinc-100 text-zinc-700 border-zinc-200/80"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {readOnlyPlanMode ? (
                          <span className="text-[11px] text-zinc-400">Read-only</span>
                        ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRoughRequestAction(r._id, "APPROVE")}
                            className="px-2.5 py-1 rounded-md bg-zinc-900 text-white font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoughRequestAction(r._id, "DISAPPROVE")}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-red-600 font-medium hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            Disapprove
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoughRequestAction(r._id, "WAITING")}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-zinc-700 font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
                          >
                            Waiting
                          </button>
                        </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB: BUDGET TABLE LEDGER ==================== */}
      {subTab === "budget_table" && (
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-zinc-900">Event Budgets Ledger &amp; Allocation</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Institutional tracking of sanctioned event budgets, revenue models, and expenditure breakdowns.</p>
            </div>
            <button
              type="button"
              onClick={fetchAll}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
            >
              Refresh Ledger
            </button>
          </div>

          {/* Metric Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-4">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Total Sanctioned Budget</span>
              <span className="mt-1 block text-2xl font-semibold font-mono tabular-nums text-zinc-900">Rs. {formatIndianCurrency(totalSanctioned)}/-</span>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-4">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Total Projected Revenue</span>
              <span className="mt-1 block text-2xl font-semibold font-mono tabular-nums text-zinc-900">Rs. {formatIndianCurrency(totalRevenue)}/-</span>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-4">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">Tracked Budget Records</span>
              <span className="mt-1 block text-2xl font-semibold font-mono tabular-nums text-zinc-900">{budgets.length} Events</span>
            </div>
          </div>

          {budgets.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No event budgets recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                    <th className="p-3">Event Name</th>
                    <th className="p-3">Society</th>
                    <th className="p-3">Academic Year</th>
                    <th className="p-3">Budget Total</th>
                    <th className="p-3">Budget in Words</th>
                    <th className="p-3">Revenue Total</th>
                    <th className="p-3">Items Count</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {budgets.map((b) => (
                    <tr key={b._id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="p-3 font-medium text-zinc-900">{b.eventName}</td>
                      <td className="p-3 text-zinc-600">{b.society}</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-500">{b.academicYear || "2025-2026"}</td>
                      <td className="p-3 font-mono tabular-nums font-medium text-zinc-900">Rs. {formatIndianCurrency(b.budgetTotal || 0)}/-</td>
                      <td className="p-3 text-[11px] text-zinc-500 max-w-xs truncate">{b.budgetInWords}</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-600">Rs. {formatIndianCurrency(b.revenueTotal || 0)}/-</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-600">{b.itemsCount || 0}</td>
                      <td className="p-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-medium text-[11px] ${getStatusBadge(b.status)}`}>
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB: SOCIETY FILE VAULT ==================== */}
      {subTab === "society_files" && (
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-zinc-900">Society-Wise Administrative File Storage</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Access stage backdrops (12x8 ft), posters, signed MoUs, and society logos cataloged by society.</p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={fileTypeFilter}
                onChange={(e) => setFileTypeFilter(e.target.value)}
                className="text-xs bg-white border border-zinc-200 rounded-lg px-3 py-1.5 font-medium text-zinc-700 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              >
                <option value="ALL">All File Types</option>
                <option value="BANNER">Banners (Stage 12x8, Gate 8x4)</option>
                <option value="POSTER">Posters (A3, A4, Digital)</option>
                <option value="MOU">Sponsor MoUs</option>
                <option value="SOCIETY_LOGO">Society Logos</option>
                <option value="SIGNED_COPY">Signed Copies</option>
              </select>

              <button
                type="button"
                onClick={fetchAll}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
              >
                Refresh
              </button>
            </div>
          </div>

          {societyFiles.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No files uploaded across societies yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {societyFiles
                .filter((f) => fileTypeFilter === "ALL" || f.fileType === fileTypeFilter)
                .map((file) => (
                  <div
                    key={file._id}
                    className="border border-zinc-200/80 rounded-xl p-4 bg-zinc-50/40 hover:bg-white hover:border-zinc-300 transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200/80 text-zinc-700 text-[10px] font-medium uppercase tracking-wider">
                        {file.fileType}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {file.fileDimensions || file.mimeType}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-semibold text-sm text-zinc-900 truncate">{file.fileName}</h4>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        <span className="text-zinc-400">Society:</span> <span className="font-medium text-zinc-700">{file.society}</span> &bull; {file.eventName || "General Asset"}
                      </p>
                    </div>

                    {file.dataUrl && file.dataUrl.startsWith("data:image") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={file.dataUrl}
                        alt={file.fileName}
                        className="w-full h-32 object-contain bg-white rounded-lg border border-zinc-200/80"
                      />
                    ) : (
                      <div className="w-full h-24 flex items-center justify-center bg-white rounded-lg border border-zinc-200/80 text-zinc-400 text-xs font-medium">
                        Attached PDF / Document
                      </div>
                    )}

                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs">
                      <a
                        href={file.dataUrl}
                        download={file.fileName}
                        className="text-zinc-900 hover:underline font-medium"
                      >
                        Download Asset
                      </a>
                      <span className="text-zinc-400 text-[11px]">{file.uploadedByName}</span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 2: DEPARTMENT DIRECTORY MANAGER ==================== */}
      {subTab === "directory" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Directory List */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Configured KIIT Departments &amp; Requirement Mappings
              </h3>
              <button
                type="button"
                onClick={async () => {
                  const res = await dispatchGateway(GATEWAY_OPCODES.SAVE_DEPARTMENT_CONFIG, {
                    mode: "RESET_DEFAULTS",
                  });
                  if (res.ok && res.data?.departments) {
                    setDepartments(res.data.departments);
                    setToast({
                      type: "success",
                      text: "Reset Department Directory to standard KIIT defaults.",
                    });
                  }
                }}
                className="text-xs font-medium text-zinc-700 underline hover:text-zinc-900 cursor-pointer"
              >
                Reset to Defaults
              </button>
            </div>

            {departments.map((d) => (
              <div
                key={d.categoryKey}
                className="rounded-xl border border-zinc-200/80 bg-white p-4 transition-colors hover:border-zinc-300 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-700">
                      Key: {d.categoryKey}
                    </span>
                    <h4 className="mt-1.5 text-sm font-semibold text-zinc-900">{d.name}</h4>
                    <p className="text-xs font-medium text-zinc-700 mt-0.5">To: {d.primaryEmail}</p>
                    {Array.isArray(d.ccEmails) && d.ccEmails.length > 0 && (
                      <p className="text-[11px] text-zinc-500">CC: {d.ccEmails.join(", ")}</p>
                    )}
                    {d.contactPerson && (
                      <p className="text-[11px] text-zinc-500">Attention: {d.contactPerson}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDeptForm({
                          categoryKey: d.categoryKey,
                          name: d.name,
                          primaryEmail: d.primaryEmail,
                          ccEmails: Array.isArray(d.ccEmails) ? d.ccEmails.join(", ") : "",
                          contactPerson: d.contactPerson || "",
                          defaultSubjectTemplate: d.defaultSubjectTemplate || "",
                          defaultHeaderNote: d.defaultHeaderNote || "",
                        })
                      }
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDepartment(d.categoryKey)}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add / Edit Department Form */}
          <form
            onSubmit={handleSaveDepartment}
            className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] lg:col-span-5 h-fit"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 pb-2 border-b border-zinc-100">
              Add / Update Department Mapping
            </h3>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Requirement Category Key (e.g. VENUE, TECHNICAL, FOOD, MARKETING, FINANCE)
              </label>
              <input
                type="text"
                required
                value={deptForm.categoryKey}
                onChange={(e) =>
                  setDeptForm({ ...deptForm, categoryKey: e.target.value.toUpperCase() })
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">Department Name *</label>
              <input
                type="text"
                required
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                placeholder="e.g. Estate & Campus Venue Department"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Primary Department Email *
              </label>
              <input
                type="email"
                required
                value={deptForm.primaryEmail}
                onChange={(e) => setDeptForm({ ...deptForm, primaryEmail: e.target.value })}
                placeholder="e.g. estate.venues@kiit.ac.in"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                CC Emails (comma-separated)
              </label>
              <input
                type="text"
                value={deptForm.ccEmails}
                onChange={(e) => setDeptForm({ ...deptForm, ccEmails: e.target.value })}
                placeholder="ksac.office@kiit.ac.in, registrar@kiit.ac.in"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Recipient Title / Contact Person
              </label>
              <input
                type="text"
                value={deptForm.contactPerson}
                onChange={(e) => setDeptForm({ ...deptForm, contactPerson: e.target.value })}
                placeholder="e.g. Deputy Director (Estate)"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Default Email Subject Template
              </label>
              <input
                type="text"
                value={deptForm.defaultSubjectTemplate}
                onChange={(e) =>
                  setDeptForm({ ...deptForm, defaultSubjectTemplate: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Default Opening Paragraph
              </label>
              <textarea
                rows={2}
                value={deptForm.defaultHeaderNote}
                onChange={(e) => setDeptForm({ ...deptForm, defaultHeaderNote: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white p-2.5 text-xs text-zinc-900 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={savingDept}
              className="w-full rounded-lg bg-zinc-900 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingDept ? "Saving..." : "Save Department Configuration"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
