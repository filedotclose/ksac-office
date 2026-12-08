"use client";

import React, { useState, useEffect, useRef } from "react";
import OfficeDialog from "@/components/OfficeDialog";
import { IUser } from "@/types/user";
import { dispatchGateway, GATEWAY_OPCODES } from "@/lib/gatewayClient";
import {
  formatIndianCurrency,
  isDocumentApprovedForPrint,
  numberToIndianRupeeWords,
} from "@/lib/eventProposalPresets";
import EventProposalDocument from "./EventProposalDocument";
import SignedSoftcopyViewer from "./SignedSoftcopyViewer";

export type FacultySection = "proposals" | "rough_requests" | "budgets" | "files";

interface FICViewControllerProps {
  user: IUser;
  section: FacultySection;
}

export default function FICViewController({ user, section: activeTab }: FICViewControllerProps) {
  const returnControl = useRef<HTMLElement | null>(null);
  const returnScroll = useRef(0);
  const proposalTitle = useRef<HTMLHeadingElement | null>(null);
  const [decision, setDecision] = useState<"APPROVE" | "REJECT" | null>(null);
  const [proposals, setProposals] = useState<any[]>([]);
  const [roughRequests, setRoughRequests] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [societyFiles, setSocietyFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Proposal modal & action state
  const [selectedProposal, setSelectedProposal] = useState<any | null>(null);
  const [ficRemarks, setFicRemarks] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [previewDocument, setPreviewDocument] = useState<boolean>(false);
  const [previewFile, setPreviewFile] = useState<any | null>(null);
  const [showMinorEdits, setShowMinorEdits] = useState<boolean>(false);
  const [minorEdits, setMinorEdits] = useState<{
    eventName: string;
    tagline: string;
    venueCampus: string;
    dateDisplay: string;
    background: string;
    summary: string;
    budgetItems: any[];
  } | null>(null);

  // Rough request action state
  const [roughRemarks, setRoughRemarks] = useState<string>("");
  const [activeRoughId, setActiveRoughId] = useState<string | null>(null);

  // Filter state
  const [selectedSocietyFilter, setSelectedSocietyFilter] = useState<string>("ALL");
  const [fileTypeFilter, setFileTypeFilter] = useState<string>("ALL");
  const [showArchivedProposals, setShowArchivedProposals] = useState<boolean>(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchAllFicData = async () => {
    try {
      // 1. Fetch Proposals
      const propRes = await dispatchGateway<{ proposals: any[] }>(GATEWAY_OPCODES.FETCH_EVENT_PROPOSALS);
      if (propRes.ok && propRes.data) {
        setProposals(propRes.data.proposals || []);
      }

      // 2. Fetch Rough Requests
      const roughRes = await dispatchGateway<{ requests: any[] }>(GATEWAY_OPCODES.FETCH_ROUGH_REQUESTS);
      if (roughRes.ok && roughRes.data) {
        setRoughRequests(roughRes.data.requests || []);
      }

      // 3. Fetch Budgets
      const budRes = await dispatchGateway<{ budgets: any[] }>(GATEWAY_OPCODES.FETCH_EVENT_BUDGETS);
      if (budRes.ok && budRes.data) {
        setBudgets(budRes.data.budgets || []);
      }

      // 4. Fetch Society Files
      const fileRes = await dispatchGateway<{ files: any[] }>(GATEWAY_OPCODES.FETCH_SOCIETY_FILES);
      if (fileRes.ok && fileRes.data) {
        setSocietyFiles(fileRes.data.files || []);
      }
    } catch (err: any) {
      showToast("error", err.message || "Failed to load FIC records.");
    } finally {
      setLoading(false);
    }
  };

  async function loadData() {
    setLoading(true);
    await fetchAllFicData();
  }

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await fetchAllFicData();
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openProposal = (prop: any) => {
    returnControl.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    returnScroll.current = window.scrollY;
    setSelectedProposal(prop);
    setPreviewDocument(false);
    setShowMinorEdits(false);
    setFicRemarks(prop.ficApproval?.remarks || "");
    setMinorEdits({
      eventName: prop.eventName || "",
      tagline: prop.tagline || "",
      venueCampus: prop.venueCampus || "",
      dateDisplay: prop.dateDisplay || "",
      background: prop.background || "",
      summary: prop.summary || "",
      budgetItems: Array.isArray(prop.budgetItems)
        ? prop.budgetItems.map((b: any) => ({ ...b }))
        : [],
    });
    requestAnimationFrame(() => proposalTitle.current?.focus());
  };

  const closeProposal = () => {
    setSelectedProposal(null);
    requestAnimationFrame(() => {
      returnControl.current?.focus({ preventScroll: true });
      window.scrollTo({ top: returnScroll.current, behavior: "instant" });
    });
  };

  // Handle FIC stage action & minor corrections on proposals (Student -> FIC -> Dean)
  const handleFicProposalAction = async (
    action: "APPROVE" | "REQUEST_REVISION" | "REJECT" | "SAVE_MINOR_EDITS"
  ) => {
    if (!selectedProposal?._id) return;
    if (action === "REQUEST_REVISION" && !ficRemarks.trim()) {
      showToast("error", "Enter the changes the society lead needs to make.");
      document.getElementById("fic-remarks")?.focus();
      return;
    }
    setActionLoading(true);

    try {
      const payload: any = {
        proposalId: selectedProposal._id,
        action,
        remarks: ficRemarks,
      };
      if (
        showMinorEdits &&
        minorEdits &&
        (action === "APPROVE" || action === "SAVE_MINOR_EDITS")
      ) {
        payload.minorEdits = minorEdits;
      }

      const res = await dispatchGateway<{ proposal: any }>(
        GATEWAY_OPCODES.FIC_ACTION_PROPOSAL,
        payload
      );

      if (res.ok) {
        showToast(
          "success",
          action === "SAVE_MINOR_EDITS"
            ? "Minor corrections saved cleanly."
            : action === "APPROVE"
            ? "Proposal endorsed and forwarded to Dean KSAC for final sanction."
            : action === "REQUEST_REVISION"
            ? "Revision requested and returned to Student Lead."
            : "Proposal rejected."
        );
        if (action === "SAVE_MINOR_EDITS" && res.data?.proposal) {
          setSelectedProposal(res.data.proposal);
          setShowMinorEdits(false);
        } else {
          closeProposal();
          setFicRemarks("");
        }
        loadData();
      } else {
        showToast("error", res.message || "Action failed.");
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Rough Request action (approve / disapprove / waiting)
  const handleRoughRequestAction = async (requestId: string, action: "APPROVE" | "DISAPPROVE" | "WAITING") => {
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.ACTION_ROUGH_REQUEST, {
        requestId,
        action,
        reviewRemarks: roughRemarks,
      });

      if (res.ok) {
        const statusLabel = action === "APPROVE" ? "APPROVED" : action === "DISAPPROVE" ? "DISAPPROVED" : "WAITING";
        showToast("success", `Rough request marked as ${statusLabel}.`);
        setActiveRoughId(null);
        setRoughRemarks("");
        loadData();
      } else {
        showToast("error", res.message || "Failed to update rough request.");
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error.");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "PENDING_FIC":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
            Awaiting FIC Review
          </span>
        );
      case "REVISION_REQUESTED_FIC":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/80">
            Revision Requested (FIC)
          </span>
        );
      case "PENDING_DEAN":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 text-zinc-800 border border-zinc-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-700" />
            FIC Endorsed &bull; Pending Dean
          </span>
        );
      case "REVISION_REQUESTED_DEAN":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/80">
            Dean Requested Revision
          </span>
        );
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            Approved by Dean KSAC
          </span>
        );
      case "REJECTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-red-50 text-red-700 border border-red-200/80">
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/80">
            {status}
          </span>
        );
    }
  };

  const activeFicProposals = proposals.filter((p) => !p.isArchived);
  const archivedFicProposals = proposals.filter((p) => Boolean(p.isArchived));
  const displayedFicProposals = showArchivedProposals ? archivedFicProposals : activeFicProposals;
  const pendingFicCount = activeFicProposals.filter((p) => p.status === "PENDING_FIC").length;
  const featuredProposal = displayedFicProposals.find((proposal) => ["PENDING_FIC", "SUBMITTED"].includes(proposal.status)) ?? displayedFicProposals[0];

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-24 right-4 z-[75] px-4 py-3 rounded-xl border text-xs font-medium shadow-md transition-all ${
            toast.type === "success"
              ? "bg-white text-zinc-900 border-emerald-200"
              : "bg-white text-red-700 border-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${toast.type === "success" ? "bg-emerald-600" : "bg-red-600"}`} />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {activeTab === "proposals" && (
        <div className="grid min-w-0 items-start rounded-xl border border-zinc-200 bg-white lg:grid-cols-[minmax(14rem,0.8fr)_minmax(0,2fr)]">
          <section className={(selectedProposal ? "hidden lg:block " : "") + "min-w-0 bg-[#f7f8f4] p-3 sm:p-4 lg:border-r lg:border-zinc-200"} aria-label="Faculty review queue">
            <header className="space-y-2 border-b border-zinc-200 pb-3">
              <div><h2 className="text-lg font-semibold tracking-tight">Review queue</h2><p className="text-sm text-zinc-600">{user.assignedSocieties?.[0] || user.society}</p></div>
              <span className="font-mono text-xs tabular-nums text-zinc-600">{pendingFicCount} awaiting review</span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 border border-zinc-200/70 text-xs">
                <button
                  type="button"
                  onClick={() => setShowArchivedProposals(false)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    !showArchivedProposals ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  Active ({activeFicProposals.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowArchivedProposals(true)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    showArchivedProposals ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  Archived ({archivedFicProposals.length})
                </button>
              </div>
              <button
                onClick={loadData}
                className="office-button"
              >
                Refresh
              </button>
            </div>
          </header>
            {loading && displayedFicProposals.length === 0 ? (
              <p className="py-4 text-sm text-zinc-600" role="status">Loading proposals…</p>
            ) : displayedFicProposals.length === 0 ? (
              <p className="py-4 text-sm text-zinc-600">{showArchivedProposals ? "No archived proposals." : "No active proposals."}</p>
            ) : (
              <ul className="divide-y divide-zinc-200">
                {displayedFicProposals.map((proposal) => (
                  <li key={proposal._id}>
                    <button type="button" onClick={() => openProposal(proposal)} aria-current={selectedProposal?._id === proposal._id ? "true" : undefined} className={"block w-full cursor-pointer rounded-md border p-2.5 text-left " + (selectedProposal?._id === proposal._id ? "border-[#dce5d4] border-l-[#89af4b] bg-white" : "border-transparent hover:bg-white")}>
                      <span className="block font-semibold tracking-tight">{proposal.eventName}</span>
                      <span className="mb-1 block font-mono text-xs tabular-nums text-zinc-600">{proposal.dateDisplay || proposal.startDate}</span>
                      {getStatusBadge(proposal.status)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {selectedProposal ? (
            <section className="min-w-0 space-y-4 p-3 sm:p-5" aria-label="Proposal review">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-100">
              <div className="min-w-0">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Faculty In-Charge Evaluation
                </span>
                <h2 ref={proposalTitle} tabIndex={-1} className="mt-0.5 text-2xl font-semibold tracking-tight">{selectedProposal.eventName}</h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Society: <strong className="font-medium text-zinc-800">{selectedProposal.society}</strong> &bull; Lead: {selectedProposal.studentName} ({selectedProposal.position})
                </p>
              </div>
              <button
                onClick={closeProposal}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 transition-colors cursor-pointer shrink-0"
              >
                ← Queue
              </button>
            </div>

            {/* Document Preview & Minor Corrections Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPreviewDocument((prev) => !prev);
                  setShowMinorEdits(false);
                }}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
              >
                {previewDocument ? "Hide Document Preview" : "View Official A4 Document Preview"}
              </button>

              {selectedProposal.signedSoftcopy?.dataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewFile({
                      ...selectedProposal.signedSoftcopy,
                      fileType: "SIGNED_COPY",
                      society: selectedProposal.society,
                      eventName: selectedProposal.eventName,
                    })
                  }
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
                >
                  View Signed Hardcopy Scan
                </button>
              )}

              {(selectedProposal.status === "PENDING_FIC" || selectedProposal.status === "SUBMITTED") && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMinorEdits((prev) => !prev);
                    setPreviewDocument(false);
                  }}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    showMinorEdits
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800"
                  }`}
                >
                  {showMinorEdits ? "Close Minor Edits" : "Make Minor Corrections (Typos / Budget)"}
                </button>
              )}

              {!isDocumentApprovedForPrint(selectedProposal.status) && (
                <span className="text-[11px] font-medium text-zinc-500 ml-auto">
                  Download / Print unlocks upon Dean KSAC approval
                </span>
              )}
            </div>

            {previewDocument ? (
              <div className="border border-zinc-200 rounded-xl p-4 bg-zinc-50">
                <EventProposalDocument
                  proposal={selectedProposal}
                  canPrint={isDocumentApprovedForPrint(selectedProposal.status)}
                />
              </div>
            ) : showMinorEdits && minorEdits ? (
              <div className="border border-zinc-200 rounded-xl p-5 bg-zinc-50/70 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
                  <span className="font-semibold text-zinc-900">
                    FIC Minor Corrections (Spelling, Details &amp; Budget)
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-600">
                    Recalculated Total: Rs.{" "}
                    {formatIndianCurrency(
                      minorEdits.budgetItems.reduce((s, b) => s + (Number(b.totalCost) || 0), 0)
                    )}
                    /-
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Event Name</label>
                    <input
                      type="text"
                      value={minorEdits.eventName}
                      onChange={(e) => setMinorEdits({ ...minorEdits, eventName: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Tagline</label>
                    <input
                      type="text"
                      value={minorEdits.tagline}
                      onChange={(e) => setMinorEdits({ ...minorEdits, tagline: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Venue / Campus</label>
                    <input
                      type="text"
                      value={minorEdits.venueCampus}
                      onChange={(e) => setMinorEdits({ ...minorEdits, venueCampus: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Dates Display</label>
                    <input
                      type="text"
                      value={minorEdits.dateDisplay}
                      onChange={(e) => setMinorEdits({ ...minorEdits, dateDisplay: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">Background Narrative</label>
                  <textarea
                    rows={3}
                    value={minorEdits.background}
                    onChange={(e) => setMinorEdits({ ...minorEdits, background: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-600">Budget Line Items</label>
                    <span className="text-[11px] text-zinc-500">
                      {numberToIndianRupeeWords(
                        minorEdits.budgetItems.reduce((s, b) => s + (Number(b.totalCost) || 0), 0)
                      )}
                    </span>
                  </div>
                  {minorEdits.budgetItems.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={item.particulars}
                        onChange={(e) => {
                          const next = [...minorEdits.budgetItems];
                          next[idx] = { ...next[idx], particulars: e.target.value };
                          setMinorEdits({ ...minorEdits, budgetItems: next });
                        }}
                        className="col-span-6 rounded-lg border border-zinc-200 bg-white p-2 text-zinc-900"
                        placeholder="Particulars"
                      />
                      <input
                        type="text"
                        value={item.quantity}
                        onChange={(e) => {
                          const next = [...minorEdits.budgetItems];
                          next[idx] = { ...next[idx], quantity: e.target.value };
                          setMinorEdits({ ...minorEdits, budgetItems: next });
                        }}
                        className="col-span-2 rounded-lg border border-zinc-200 bg-white p-2 text-zinc-900"
                        placeholder="Qty"
                      />
                      <input
                        type="number"
                        value={item.totalCost}
                        onChange={(e) => {
                          const next = [...minorEdits.budgetItems];
                          next[idx] = { ...next[idx], totalCost: Number(e.target.value) || 0 };
                          setMinorEdits({ ...minorEdits, budgetItems: next });
                        }}
                        className="col-span-4 rounded-lg border border-zinc-200 bg-white p-2 font-mono tabular-nums text-zinc-900"
                        placeholder="Total (INR)"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleFicProposalAction("SAVE_MINOR_EDITS")}
                    className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs transition-colors cursor-pointer"
                  >
                    Save Corrections
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1">
                    <span className="block text-[11px] text-zinc-400 font-medium uppercase tracking-wider">Dates &amp; Mode</span>
                    <div className="font-medium font-mono tabular-nums text-zinc-900">{selectedProposal.dateDisplay || selectedProposal.startDate} ({selectedProposal.eventMode})</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1">
                    <span className="block text-[11px] text-zinc-400 font-medium uppercase tracking-wider">Sanctioned Budget</span>
                    <div className="text-zinc-900 font-mono tabular-nums font-semibold text-sm">Rs. {formatIndianCurrency(selectedProposal.budgetTotal || 0)}/-</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-1">
                    <span className="block text-[11px] text-zinc-400 font-medium uppercase tracking-wider">Current Status</span>
                    <div>{getStatusBadge(selectedProposal.status)}</div>
                  </div>
                </div>

                {/* Security Requisition overview */}
                {Array.isArray(selectedProposal.securityRequirements) && selectedProposal.securityRequirements.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
                    <strong className="font-medium text-zinc-900 block mb-1.5">Campus Security Requisition ({selectedProposal.securityRequirements.length} items)</strong>
                    <ul className="list-disc pl-4 space-y-1 text-zinc-600">
                      {selectedProposal.securityRequirements.map((s: any, idx: number) => (
                        <li key={idx}>
                          {s.securityType} &mdash; <span className="font-mono tabular-nums">{s.quantity}</span> personnel at {s.campus} ({s.timings})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Felicitation Requisition overview */}
                {Array.isArray(selectedProposal.felicitationRequirements) && selectedProposal.felicitationRequirements.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
                    <strong className="font-medium text-zinc-900 block mb-1.5">Dignitary Felicitation Materials ({selectedProposal.felicitationRequirements.length} items)</strong>
                    <ul className="list-disc pl-4 space-y-1 text-zinc-600">
                      {selectedProposal.felicitationRequirements.map((f: any, idx: number) => (
                        <li key={idx}>
                          {f.item} (Qty: <span className="font-mono tabular-nums">{f.quantity}</span>) for {f.recipientDignitary}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Sponsors & MoU overview */}
                {Array.isArray(selectedProposal.sponsors) && selectedProposal.sponsors.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
                    <strong className="font-medium text-zinc-900 block mb-1.5">Sponsors &amp; MoU Attachments ({selectedProposal.sponsors.length} sponsors)</strong>
                    <ul className="list-disc pl-4 space-y-1 text-zinc-600">
                      {selectedProposal.sponsors.map((sp: any, idx: number) => (
                        <li key={idx}>
                          {sp.name} ({sp.tier}) &mdash; <span className="font-mono tabular-nums">Rs. {formatIndianCurrency(sp.contributionAmount || 0)}/-</span> {sp.mouFileName ? `[MoU: ${sp.mouFileName}]` : "[No MoU]"}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* FIC Action & Remarks or Read-Only Post-FIC Updates */}
            {selectedProposal.status === "PENDING_FIC" || selectedProposal.status === "SUBMITTED" ? (
              <div className="space-y-3 pt-4 border-t border-zinc-100">
                <label htmlFor="fic-remarks" className="block text-sm font-medium">
                  Faculty In-Charge Evaluation Remarks (Endorsement Note / Feedback)
                </label>
                <textarea id="fic-remarks"
                  value={ficRemarks}
                  onChange={(e) => setFicRemarks(e.target.value)}
                  placeholder="e.g. Recommended and endorsed for Dean KSAC approval. Budget and security requirements are verified."
                  className="w-full text-xs p-3 rounded-xl border border-zinc-200 bg-zinc-50/50 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-900 focus:border-zinc-900 focus:bg-white transition-all"
                  rows={3}
                />

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setDecision("REJECT")}
                    className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 text-red-600 font-medium text-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Reject Proposal
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleFicProposalAction("REQUEST_REVISION")}
                    className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 font-medium text-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Request Revisions
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setDecision("APPROVE")}
                    className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Approve &amp; Forward to Dean KSAC
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs space-y-1.5">
                <div className="font-semibold text-zinc-900">
                  Stage Update ({selectedProposal.status?.replace(/_/g, " ")})
                </div>
                {selectedProposal.deanNote && (
                  <p className="text-zinc-700">
                    <strong>Dean Remarks:</strong> {selectedProposal.deanNote}
                  </p>
                )}
                {selectedProposal.lastModifiedBy?.name && (
                  <p className="text-zinc-500">
                    Last modified by {selectedProposal.lastModifiedBy.name} ({selectedProposal.lastModifiedBy.role})
                  </p>
                )}
                <p className="text-zinc-500">
                  {isDocumentApprovedForPrint(selectedProposal.status)
                    ? "Plan is officially sanctioned. You can print or download the A4 document from the Document Preview above."
                    : "Plan has progressed beyond FIC review. Further modifications are restricted to Dean KSAC."}
                </p>
              </div>
            )}
            </section>
          ) : featuredProposal ? (
            <section className="hidden min-w-0 p-5 lg:block" aria-label="Featured faculty proposal">
              {getStatusBadge(featuredProposal.status)}
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">{featuredProposal.eventName}</h2>
              <p className="mt-1 text-sm text-zinc-600">{featuredProposal.society}</p>
              <dl className="my-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))] gap-3 border-y border-zinc-200 py-3">
                <div><dt className="text-xs text-zinc-600">Event date</dt><dd className="mt-1 font-mono text-sm tabular-nums">{featuredProposal.dateDisplay || featuredProposal.startDate || "Pending"}</dd></div>
                <div><dt className="text-xs text-zinc-600">Venue</dt><dd className="mt-1 text-sm">{featuredProposal.venueCampus || "Pending"}</dd></div>
                <div><dt className="text-xs text-zinc-600">Proposed budget</dt><dd className="mt-1 font-mono text-sm tabular-nums">₹{formatIndianCurrency(featuredProposal.budgetTotal || 0)}</dd></div>
              </dl>
              <button type="button" className="office-button office-button-primary" onClick={() => openProposal(featuredProposal)}>Open proposal <span aria-hidden="true">→</span></button>
            </section>
          ) : (
            <p className="hidden p-6 text-sm text-zinc-600 lg:block">Proposals will appear here when available.</p>
          )}
        </div>
      )}
      {decision && selectedProposal && (
        <OfficeDialog labelledBy="faculty-decision-title" onDismiss={() => setDecision(null)}>
          <h2 id="faculty-decision-title" className="text-xl font-semibold tracking-tight">{decision === "APPROVE" ? "Endorse and forward?" : "Reject proposal?"}</h2>
          <p className="mt-2 text-sm text-zinc-600">{selectedProposal.eventName}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="office-button" onClick={() => setDecision(null)}>Cancel</button>
            <button type="button" className="office-button office-button-primary" disabled={actionLoading} onClick={() => { setDecision(null); void handleFicProposalAction(decision); }}>{decision === "APPROVE" ? "Forward to Dean" : "Reject"}</button>
          </div>
        </OfficeDialog>
      )}

      {/* TAB 2: ROUGH EVENT REQUESTS */}
      {activeTab === "rough_requests" && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">Pre-Proposal Rough Requests</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Fast concept approvals: review event name, tentative dates, and rough budgets.</p>
            </div>
            <button
              onClick={loadData}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              Refresh
            </button>
          </div>

          {roughRequests.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No rough requests submitted yet.</div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <label htmlFor="fic-rough-remarks" className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 shrink-0">
                  Review Remarks (Optional)
                </label>
                <input
                  id="fic-rough-remarks"
                  type="text"
                  value={roughRemarks}
                  onChange={(e) => setRoughRemarks(e.target.value)}
                  placeholder="Optional guidance before clicking Approve / Disapprove / Waiting..."
                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              {/* Mobile & Tablet Cards (< lg) */}
              <div className="lg:hidden space-y-2.5">
                {roughRequests.map((req) => (
                  <div key={req._id} className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900">{req.eventName}</div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          {req.society} &bull; <span className="font-mono tabular-nums">{req.eventDate}</span> &bull;{" "}
                          <span className="font-mono tabular-nums font-medium text-zinc-800">
                            Rs. {formatIndianCurrency(req.estimatedBudget || 0)}/-
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          Submitted by {req.studentName} ({req.position || "Lead"})
                        </div>
                        {req.reviewRemarks && (
                          <div className="text-[11px] text-zinc-600 mt-1 italic">Remarks: {req.reviewRemarks}</div>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md font-medium text-[11px] border shrink-0 ${
                          req.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                            : req.status === "DISAPPROVED"
                            ? "bg-red-50 text-red-700 border-red-200/80"
                            : "bg-zinc-100 text-zinc-700 border-zinc-200/80"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/60">
                      <button
                        type="button"
                        onClick={() => handleRoughRequestAction(req._id, "APPROVE")}
                        className="px-2.5 py-1 rounded-md bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoughRequestAction(req._id, "DISAPPROVE")}
                        className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-red-600 text-xs font-medium hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        Disapprove
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoughRequestAction(req._id, "WAITING")}
                        className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-zinc-700 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
                      >
                        Waiting
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= lg) */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                      <th className="p-3">Event Name</th>
                      <th className="p-3">Society</th>
                      <th className="p-3">Tentative Date</th>
                      <th className="p-3">Rough Budget</th>
                      <th className="p-3">Submitted By</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">FIC Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {roughRequests.map((req) => (
                      <tr key={req._id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="p-3">
                          <div className="font-medium text-zinc-900">{req.eventName}</div>
                          {req.reviewRemarks && (
                            <div className="text-[11px] text-zinc-500 mt-0.5">Remarks: {req.reviewRemarks}</div>
                          )}
                        </td>
                        <td className="p-3 text-zinc-600">{req.society}</td>
                        <td className="p-3 font-mono tabular-nums text-zinc-600">{req.eventDate}</td>
                        <td className="p-3 font-mono tabular-nums font-medium text-zinc-900">Rs. {formatIndianCurrency(req.estimatedBudget || 0)}/-</td>
                        <td className="p-3 text-zinc-600">{req.studentName} ({req.position || "Lead"})</td>
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-medium text-[11px] border whitespace-nowrap ${
                              req.status === "APPROVED"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                                : req.status === "DISAPPROVED"
                                ? "bg-red-50 text-red-700 border-red-200/80"
                                : "bg-zinc-100 text-zinc-700 border-zinc-200/80"
                            }`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRoughRequestAction(req._id, "APPROVE")}
                              className="px-2.5 py-1 rounded-md bg-zinc-900 text-white font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
                              title="Approve rough request"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRoughRequestAction(req._id, "DISAPPROVE")}
                              className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-red-600 font-medium hover:bg-red-50 transition-colors cursor-pointer"
                              title="Disapprove rough request"
                            >
                              Disapprove
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRoughRequestAction(req._id, "WAITING")}
                              className="px-2.5 py-1 rounded-md border border-zinc-200 bg-white text-zinc-700 font-medium hover:bg-zinc-50 transition-colors cursor-pointer"
                              title="Set to waiting"
                            >
                              Waiting
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BACKEND BUDGET RECORDS */}
      {activeTab === "budgets" && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">Event Budgets Ledger</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Dedicated backend index of event names, sanctioned budgets, and revenue projections.</p>
            </div>
            <button
              onClick={loadData}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              Refresh
            </button>
          </div>

          {budgets.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No budget records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                    <th className="p-3">Event Name</th>
                    <th className="p-3">Society</th>
                    <th className="p-3">Budget Total</th>
                    <th className="p-3">Budget in Words</th>
                    <th className="p-3">Revenue Projection</th>
                    <th className="p-3">Items Count</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {budgets.map((b) => (
                    <tr key={b._id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="p-3 font-medium text-zinc-900">{b.eventName}</td>
                      <td className="p-3 text-zinc-600">{b.society}</td>
                      <td className="p-3 font-mono tabular-nums font-medium text-zinc-900">Rs. {formatIndianCurrency(b.budgetTotal || 0)}/-</td>
                      <td className="p-3 text-[11px] text-zinc-500 max-w-xs truncate">{b.budgetInWords}</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-600">Rs. {formatIndianCurrency(b.revenueTotal || 0)}/-</td>
                      <td className="p-3 font-mono tabular-nums text-zinc-600">{b.itemsCount || 0}</td>
                      <td className="p-3">{getStatusBadge(b.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SOCIETY FILE VAULT */}
      {activeTab === "files" && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-zinc-100">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">Society File Repository</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Centralized storage for Banners, Posters, Sponsor MoUs, Society Logos, and Signed Copies.</p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={fileTypeFilter}
                onChange={(e) => setFileTypeFilter(e.target.value)}
                className="text-xs bg-white border border-zinc-200 rounded-lg px-3 py-1.5 font-medium text-zinc-700 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              >
                <option value="ALL">All Categories</option>
                <option value="BANNER">Banners (12x8, 8x4)</option>
                <option value="POSTER">Posters (A3, A4, Digital)</option>
                <option value="MOU">Sponsor MoUs</option>
                <option value="SOCIETY_LOGO">Society Logos</option>
                <option value="SIGNED_COPY">Signed Copies</option>
              </select>

              <button
                onClick={loadData}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer"
              >
                Refresh
              </button>
            </div>
          </div>

          {societyFiles.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 font-medium text-xs">No files uploaded yet.</div>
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
                        Document / PDF File
                      </div>
                    )}

                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="text-zinc-900 hover:underline font-medium cursor-pointer"
                        >
                          View File
                        </button>
                        <a
                          href={file.dataUrl}
                          download={file.fileName}
                          className="text-zinc-600 hover:text-zinc-900 hover:underline font-medium"
                        >
                          Download
                        </a>
                      </div>
                      <span className="text-zinc-400 text-[11px] truncate">{file.uploadedByName}</span>
                    </div>
                  </div>
                ))}
            </div>
          )}


        </div>
      )}

          {previewFile && previewFile.dataUrl && (
            <OfficeDialog labelledBy="faculty-file-title" onDismiss={() => setPreviewFile(null)}>
                <h2 id="faculty-file-title" className="sr-only">Signed file preview</h2>
                <SignedSoftcopyViewer
                  dataUrl={previewFile.dataUrl}
                  fileName={previewFile.fileName}
                  mimeType={previewFile.mimeType}
                  title={`${previewFile.fileType}: ${previewFile.fileName}`}
                  subtitle={`${previewFile.society}${previewFile.eventName ? ` • ${previewFile.eventName}` : ""}`}
                  heightClass="h-[580px]"
                  onClose={() => setPreviewFile(null)}
                />
              </OfficeDialog>
          )}
    </div>
  );
}
