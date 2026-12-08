"use client";

import React, { useEffect, useRef, useState } from "react";
import OfficeDialog from "@/components/OfficeDialog";
import { IUser } from "@/types/user";
import { dispatchGateway, GATEWAY_OPCODES } from "@/lib/gatewayClient";
import {
  formatIndianCurrency,
  numberToIndianRupeeWords,
  resolveDepartmentAttachmentCatalog,
  getDefaultAttachmentIdsForDept,
  buildDepartmentMailHtmlWithNote,
  isProposalLockedFromEditing,
  isDocumentApprovedForPrint,
  canArchiveProposal,
} from "@/lib/eventProposalPresets";
import EventProposalDocument from "./EventProposalDocument";
import SignedSoftcopyViewer from "./SignedSoftcopyViewer";

export type DeanSection = "proposals" | "rough_requests" | "budget_table" | "society_files" | "directory";

interface DeanEventControllerProps {
  user?: IUser;
  section: DeanSection;
  onSectionChange: (section: DeanSection) => void;
  readOnlyPlanMode?: boolean;
  onEditProposal?: (proposal: any) => void;
}

const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const reviewDate = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function formatReviewDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : reviewDate.format(date);
}

function ReviewProgress({ proposal }: { proposal: { createdAt?: string; approvedAt?: string; status?: string; ficApproval?: { status?: string; approvedAt?: string }; deanApproval?: { approvedAt?: string } } }) {
  const facultyEndorsed = Boolean(proposal.ficApproval?.approvedAt) || proposal.ficApproval?.status === "APPROVED";
  const deanApproved = isDocumentApprovedForPrint(proposal.status);
  const submitted = proposal.status !== "DRAFT";
  const steps = [
    { title: submitted ? "Submitted" : "Draft", date: submitted ? formatReviewDate(proposal.createdAt) : null, complete: submitted },
    { title: facultyEndorsed ? "Faculty endorsed" : "Faculty review", date: formatReviewDate(proposal.ficApproval?.approvedAt), complete: facultyEndorsed },
    { title: deanApproved ? "Dean approved" : proposal.status === "REJECTED" ? "Rejected" : "Dean review", date: formatReviewDate(proposal.deanApproval?.approvedAt || proposal.approvedAt), complete: deanApproved },
  ];
  return (
    <section aria-label="Review progress">
      <h3 className="text-sm font-semibold">Review progress</h3>
      <ol className="mt-3 grid grid-cols-3 gap-2">
        {steps.map(({ title, date, complete }) => (
          <li key={title} className="min-w-0 border-t border-zinc-200 pt-2">
            <span className={"mb-1 block size-2 rounded-full " + (complete ? "bg-emerald-700" : "border border-zinc-400 bg-white")} aria-hidden="true" />
            <span className="block text-xs font-medium">{title}</span>
            {date && <span className="block font-mono text-[11px] tabular-nums text-zinc-600">{date}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function DeanEventController({
  user,
  section: subTab,
  onSectionChange,
  readOnlyPlanMode = false,
  onEditProposal,
}: DeanEventControllerProps) {
  const [roughRequests, setRoughRequests] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [totalSanctioned, setTotalSanctioned] = useState<number>(0);
  const [totalRevenue, setTotalRevenue] = useState<number>(0);
  const [societyFiles, setSocietyFiles] = useState<any[]>([]);
  const [roughRemarks, setRoughRemarks] = useState<string>("");
  const [fileTypeFilter, setFileTypeFilter] = useState<string>("ALL");
  const [fileSocietyFilter, setFileSocietyFilter] = useState<string>("ALL");
  const [previewVaultFile, setPreviewVaultFile] = useState<any | null>(null);
  const [proposals, setProposals] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Active Proposal Modal / Drawer state
  const queueOpener = useRef<HTMLElement | null>(null);
  const queueScroll = useRef(0);
  const detailHeading = useRef<HTMLHeadingElement | null>(null);
  const [decision, setDecision] = useState<"APPROVE" | "REJECT" | null>(null);
  const [activeProposal, setActiveProposal] = useState<any | null>(null);
  const [detailMode, setDetailMode] = useState<"overview" | "document" | "mails" | "signatories" | "softcopy">("overview");
  const [selectedMailIdx, setSelectedMailIdx] = useState<number>(0);
  const [deanNoteInput, setDeanNoteInput] = useState<string>("");
  const [sendingMail, setSendingMail] = useState(false);
  const [savingMailDraft, setSavingMailDraft] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);
  const [showSenderConfig, setShowSenderConfig] = useState(false);
  const [deanWing, setDeanWing] = useState<"TECHNICAL" | "NON_TECHNICAL" | "ALL">("ALL");
  const [mailerConfig, setMailerConfig] = useState<{
    configured: boolean;
    smtpUser: string;
    smtpPasswordMask: string;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    senderDisplayName: string;
    officialSenderEmail: string;
    replyToEmail: string;
  }>({
    configured: false,
    smtpUser: "",
    smtpPasswordMask: "",
    smtpHost: "",
    smtpPort: 587,
    smtpSecure: false,
    senderDisplayName: "",
    officialSenderEmail: "",
    replyToEmail: "",
  });
  const [smtpForm, setSmtpForm] = useState({
    smtpUser: "",
    smtpPassword: "",
    smtpHost: "",
    smtpPort: "587",
    smtpSecure: false,
    showAdvanced: false,
  });
  const [savingMailer, setSavingMailer] = useState(false);
  const [savingDefaultEmail, setSavingDefaultEmail] = useState(false);

  // Editable mail fields for the currently selected department tab
  const [editRecipient, setEditRecipient] = useState("");
  const [editCc, setEditCc] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editBodyText, setEditBodyText] = useState("");
  const [editCustomNote, setEditCustomNote] = useState("");
  const [editIncludedAttachments, setEditIncludedAttachments] = useState<string[]>([]);
  const [editCustomAttachments, setEditCustomAttachments] = useState<
    Array<{ filename: string; contentType: string; dataUrl: string }>
  >([]);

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

  const syncProposalEditorFields = (prop: any, mailIdx = 0) => {
    if (!prop) return;
    setDeanNoteInput(prop.deanNote || "");
    setEditSignatories(Array.isArray(prop.signatories) ? prop.signatories : []);
    const mails = prop.departmentMails || [];
    const mail = mails[mailIdx] || mails[0];
    if (mail) {
      setEditRecipient(mail.recipientEmail || "");
      setEditCc(Array.isArray(mail.ccEmails) ? mail.ccEmails.join(", ") : "");
      setEditSubject(mail.subject || "");
      setEditBodyText(mail.bodyText || "");
      setEditCustomNote(mail.customNote || "");
      setEditIncludedAttachments(
        Array.isArray(mail.includedAttachments)
          ? mail.includedAttachments
          : getDefaultAttachmentIdsForDept(prop, mail.categoryKey)
      );
      setEditCustomAttachments(Array.isArray(mail.customAttachments) ? mail.customAttachments : []);
      if (mail.replyToAddress) {
        setReplyToEmail(mail.replyToAddress);
      }
    }
  };

  const loadAllData = async () => {
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.FETCH_EVENT_PROPOSALS);
      if (res.ok && res.data) {
        if (Array.isArray(res.data.proposals)) {
          setProposals(res.data.proposals);
          if (activeProposal) {
            const updated = res.data.proposals.find((p: any) => p._id === activeProposal._id);
            if (updated) {
              setActiveProposal(updated);
              syncProposalEditorFields(updated, selectedMailIdx);
            }
          }
        }
        if (Array.isArray(res.data.departments)) {
          setDepartments(res.data.departments);
        }
        if (res.data.deanWing) {
          setDeanWing(res.data.deanWing);
        }
        if (res.data.mailerConfig) {
          const mc = res.data.mailerConfig;
          setMailerConfig(mc);
          setSmtpForm((prev) => ({
            ...prev,
            smtpUser: mc.smtpUser || "",
            smtpPassword: "",
            smtpHost: mc.smtpHost || "",
            smtpPort: String(mc.smtpPort || 587),
            smtpSecure: Boolean(mc.smtpSecure),
          }));
          if (mc.senderDisplayName) setSenderDisplayName(mc.senderDisplayName);
          if (mc.officialSenderEmail) setSenderOfficialEmail(mc.officialSenderEmail);
          else if (mc.smtpUser) setSenderOfficialEmail(mc.smtpUser);
          if (mc.replyToEmail) setReplyToEmail(mc.replyToEmail);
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

  const fetchAll = async () => {
    setLoading(true);
    await loadAllData();
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadAllData();
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    queueOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    queueScroll.current = window.scrollY;
    setActiveProposal(p);
    setDetailMode(mode);
    setSelectedMailIdx(0);
    syncProposalEditorFields(p, 0);
    requestAnimationFrame(() => {
      detailHeading.current?.focus();
    });
  };

  const returnToQueue = () => {
    setActiveProposal(null);
    requestAnimationFrame(() => {
      queueOpener.current?.focus({ preventScroll: true });
      window.scrollTo({ top: queueScroll.current, behavior: "instant" });
    });
  };

  const buildUpdatedMailPayload = (currentMail: any) =>
    currentMail
      ? {
          categoryKey: currentMail.categoryKey,
          recipientEmail: editRecipient,
          ccEmails: editCc
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          subject: editSubject,
          bodyText: editBodyText,
          customNote: editCustomNote,
          bodyHtml: buildDepartmentMailHtmlWithNote(currentMail.bodyHtml, editCustomNote),
          includedAttachments: editIncludedAttachments,
          customAttachments: editCustomAttachments,
          senderDisplayName,
          officialSenderEmail: senderOfficialEmail,
          replyToEmail,
        }
      : undefined;

  const handleSaveMailDraft = async () => {
    if (!activeProposal) return;
    const currentMail = (activeProposal.departmentMails || [])[selectedMailIdx];
    if (!currentMail) return;
    setSavingMailDraft(true);
    setToast(null);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.SEND_DEPARTMENT_EMAILS, {
        proposalId: activeProposal._id,
        categoryKey: currentMail.categoryKey,
        saveOnly: true,
        updatedMail: buildUpdatedMailPayload(currentMail),
      });
      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to save email edits." });
        return;
      }
      setToast({
        type: "success",
        text: `Saved edits & attachment preferences for ${currentMail.departmentName}.`,
      });
      if (res.data?.proposal) {
        setActiveProposal(res.data.proposal);
        syncProposalEditorFields(res.data.proposal, selectedMailIdx);
      }
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save email draft." });
    } finally {
      setSavingMailDraft(false);
    }
  };

  const handleAttachExtraFile = async (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setToast({ type: "error", text: "Extra attachment must be under 3 MB." });
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read file."));
      reader.readAsDataURL(file);
    });
    setEditCustomAttachments((prev) => [
      ...prev,
      {
        filename: file.name,
        contentType: file.type || "application/octet-stream",
        dataUrl,
      },
    ]);
  };

  const handleSaveDefaultEmailForDept = async (currentMail: any) => {
    if (!currentMail) return;
    const trimmed = editRecipient.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setToast({
        type: "error",
        text: `Enter a valid email address for ${currentMail.departmentName} before saving as default.`,
      });
      return;
    }
    setSavingDefaultEmail(true);
    setToast(null);
    try {
      const existingDept = departments.find(
        (d) => String(d.categoryKey || "").toUpperCase() === String(currentMail.categoryKey || "").toUpperCase()
      );
      const res = await dispatchGateway(GATEWAY_OPCODES.SAVE_DEPARTMENT_CONFIG, {
        mode: "UPSERT",
        applyToPendingProposals: true,
        department: {
          categoryKey: currentMail.categoryKey,
          name: existingDept?.name || currentMail.departmentName,
          primaryEmail: trimmed,
          ccEmails: editCc
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          contactPerson: existingDept?.contactPerson || "",
          defaultSubjectTemplate: existingDept?.defaultSubjectTemplate || "",
          defaultHeaderNote: existingDept?.defaultHeaderNote || "",
        },
      });
      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to save default email." });
        return;
      }
      if (Array.isArray(res.data?.departments)) {
        setDepartments(res.data.departments);
      }
      const synced = res.data?.syncedProposalsCount || 0;
      setToast({
        type: "success",
        text: `Saved ${trimmed} for all future ${currentMail.departmentName} mails${synced > 0 ? ` (auto-applied to ${synced} proposal(s))` : ""}.`,
      });
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save default email." });
    } finally {
      setSavingDefaultEmail(false);
    }
  };

  const handleSaveMailerSettings = async (clearMode = false) => {
    setSavingMailer(true);
    setToast(null);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.SAVE_MAILER_SETTINGS, {
        mode: clearMode ? "CLEAR" : "SAVE",
        smtpUser: smtpForm.smtpUser,
        smtpPassword: smtpForm.smtpPassword,
        smtpHost: smtpForm.smtpHost,
        smtpPort: Number(smtpForm.smtpPort) || 587,
        smtpSecure: smtpForm.smtpSecure,
        senderDisplayName,
        officialSenderEmail: senderOfficialEmail,
        replyToEmail,
        verifyConnection: !clearMode,
      });
      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to save mailer settings." });
        return;
      }
      if (res.data?.mailerConfig) {
        const mc = res.data.mailerConfig;
        setMailerConfig(mc);
        setSmtpForm({
          smtpUser: mc.smtpUser || "",
          smtpPassword: "",
          smtpHost: mc.smtpHost || "",
          smtpPort: String(mc.smtpPort || 587),
          smtpSecure: Boolean(mc.smtpSecure),
          showAdvanced: false,
        });
      }
      setToast({
        type: "success",
        text: clearMode
          ? "Erased saved SMTP & sender settings for this login."
          : "Verified Gmail SMTP authentication and saved automated mailer settings for your login!",
      });
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save mailer configuration." });
    } finally {
      setSavingMailer(false);
    }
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
        approveOnSend: !readOnlyPlanMode,
        senderDisplayName,
        officialSenderEmail: senderOfficialEmail,
        replyToEmail,
        updatedMail: buildUpdatedMailPayload(currentMail),
      });

      if (!res.ok) {
        setToast({ type: "error", text: res.message || "Failed to dispatch department emails." });
        return;
      }

      const sentCount = res.data?.sentCount || 0;
      const simulatedCount = res.data?.simulatedCount || 0;
      const dispatchErrors: string[] = Array.isArray(res.data?.errors) ? res.data.errors : [];

      if (dispatchErrors.length > 0 && sentCount === 0) {
        setToast({ type: "error", text: `Mail delivery failed: ${dispatchErrors[0]}` });
      } else if (dispatchErrors.length > 0) {
        setToast({
          type: "error",
          text: `Dispatched ${sentCount} mail(s), but ${dispatchErrors.length} failed: ${dispatchErrors[0]}`,
        });
      } else {
        const modeSuffix = simulatedCount > 0 ? " (simulated locally — SMTP credentials unset)" : "";
        setToast({
          type: "success",
          text:
            (sendAll
              ? `Dispatched ${sentCount} department email(s) and confirmed Official Print Format for ${activeProposal.society}!`
              : `Sent requirement email to ${currentMail?.departmentName || "Department"} (${editRecipient})!`) +
            modeSuffix,
        });
      }
      if (res.data?.proposal) {
        setActiveProposal(res.data.proposal);
        syncProposalEditorFields(res.data.proposal, selectedMailIdx);
      }
      await fetchAll();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to send mail." });
    } finally {
      setSendingMail(false);
    }
  };

  const handleProposalAction = async (
    action:
      | "APPROVE"
      | "REQUEST_REVISION"
      | "REJECT"
      | "VERIFY_SOFTCOPY"
      | "REGENERATE_MAILS"
      | "ARCHIVE_PROPOSAL"
      | "UNARCHIVE_PROPOSAL",
    customSignatories?: any[],
    proposalIdOverride?: string
  ) => {
    const targetId = proposalIdOverride || activeProposal?._id;
    if (!targetId) return;
    setProcessingAction(true);
    setToast(null);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.ACTION_EVENT_PROPOSAL, {
        proposalId: targetId,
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
        ARCHIVE_PROPOSAL: "Proposal archived out of the active queue.",
        UNARCHIVE_PROPOSAL: "Proposal restored to the active list.",
      };

      setToast({
        type: "success",
        text: actionLabels[action] || "Updated successfully.",
      });

      if (res.data?.proposal && activeProposal && activeProposal._id === targetId) {
        if (action === "ARCHIVE_PROPOSAL") {
          setActiveProposal(null);
        } else {
          setActiveProposal(res.data.proposal);
          syncProposalEditorFields(res.data.proposal, selectedMailIdx);
        }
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
        applyToPendingProposals: true,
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
      const synced = res.data?.syncedProposalsCount || 0;
      setToast({
        type: "success",
        text: `Saved "${deptForm.name}" (${deptForm.categoryKey}) to your login directory${synced > 0 ? ` and applied to ${synced} proposal(s)` : ""}!`,
      });
      await fetchAll();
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
      case "PENDING_DEAN":
      case "SUBMITTED":
        return "office-status-attention";
      case "APPROVED":
      case "COMPLETED":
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
        return "Pending faculty";
      case "PENDING_DEAN":
        return "Pending Dean";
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

  const activeProposals = proposals.filter((p) => !p.isArchived);
  const archivedProposals = proposals.filter((p) => Boolean(p.isArchived));

  // Filtered Proposals list
  const filteredProposals = proposals.filter((p) => {
    const matchesStatus =
      statusFilter === "ARCHIVED"
        ? Boolean(p.isArchived)
        : !p.isArchived &&
          (statusFilter === "ALL"
            ? true
            : statusFilter === "PENDING_REVIEW"
            ? ["PENDING_DEAN", "PENDING_FIC", "SUBMITTED"].includes(p.status)
            : statusFilter === "REVISION"
            ? ["REVISION_REQUESTED", "REVISION_REQUESTED_FIC", "REVISION_REQUESTED_DEAN"].includes(p.status)
            : p.status === statusFilter);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesStatus;
    const matchesSearch =
      (p.eventName || "").toLowerCase().includes(q) ||
      (p.society || "").toLowerCase().includes(q) ||
      (p.studentName || "").toLowerCase().includes(q) ||
      (p.venueCampus || "").toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  // KPI Counts (active non-archived queue)
  const pendingDeanCount = activeProposals.filter((p) => p.status === "PENDING_DEAN" || p.status === "SUBMITTED").length;
  const pendingFicCount = activeProposals.filter((p) => p.status === "PENDING_FIC").length;
  const pendingCount = pendingDeanCount + pendingFicCount;
  const approvedCount = activeProposals.filter((p) => p.status === "APPROVED").length;
  const softcopyCount = activeProposals.filter((p) => p.status === "SIGNED_SOFTCOPY_SUBMITTED").length;
  const completedCount = activeProposals.filter((p) => p.status === "COMPLETED").length;
  const archivedCount = archivedProposals.length;
  const revisionCount = activeProposals.filter((p) =>
    ["REVISION_REQUESTED", "REVISION_REQUESTED_FIC", "REVISION_REQUESTED_DEAN"].includes(p.status)
  ).length;

  const queuePreview = filteredProposals.find((proposal) => ["PENDING_DEAN", "SUBMITTED"].includes(proposal.status)) ?? filteredProposals[0];

  return (
    <div className="space-y-4">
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

      {subTab === "proposals" && (
        <div className="grid min-w-0 items-start rounded-xl border border-zinc-200 bg-white lg:grid-cols-[minmax(14rem,0.8fr)_minmax(0,2fr)]">
          <section className={(activeProposal ? "hidden lg:block " : "") + "min-w-0 rounded-xl bg-[#f7f8f4] p-3 sm:p-4 lg:rounded-r-none lg:border-r lg:border-zinc-200"} aria-label="Review queue">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">Review queue</h2>
              <span className="font-mono text-xs tabular-nums text-zinc-600">{pendingCount} awaiting review</span>
            </div>
            {deanWing !== "ALL" && <p className="mt-1 text-xs text-zinc-600">{deanWing === "TECHNICAL" ? "Technical societies" : "Non-technical societies"}</p>}
            <div className="my-3 grid gap-2">
              <select aria-label="Filter proposals by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setActiveProposal(null); }} className="office-field min-h-9 py-1 text-sm">
                {[
                  ["ALL", "All active", activeProposals.length],
                  ["PENDING_REVIEW", "Awaiting review", pendingCount],
                  ["PENDING_DEAN", "Pending Dean", pendingDeanCount],
                  ["PENDING_FIC", "Pending faculty", pendingFicCount],
                  ["REVISION", "Revision requested", revisionCount],
                  ["APPROVED", "Approved", approvedCount],
                  ["SIGNED_SOFTCOPY_SUBMITTED", "Signed copy uploaded", softcopyCount],
                  ["COMPLETED", "Completed", completedCount],
                  ["ARCHIVED", "Archived", archivedCount],
                ].map(([value, label, count]) => <option key={value} value={value}>{label} ({count})</option>)}
              </select>
              <input type="search" aria-label="Search proposals" placeholder="Search proposals" value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); setActiveProposal(null); }} className="office-field min-h-9 py-1 text-sm" />
            </div>
            {loading && filteredProposals.length === 0 ? (
              <p className="py-4 text-sm text-zinc-600" role="status">Loading proposals…</p>
            ) : filteredProposals.length === 0 ? (
              <p className="py-4 text-sm text-zinc-600">No proposals match these filters.</p>
            ) : (
              <ul className="divide-y divide-zinc-200">
                {filteredProposals.map((proposal) => {
                  const selected = (activeProposal || queuePreview)?._id === proposal._id;
                  const eventDate = typeof proposal.startDate === "string" ? /^([0-9]{4})-([0-9]{2})-([0-9]{2})/.exec(proposal.startDate) : null;
                  return (
                    <li key={proposal._id}>
                      <button type="button" aria-current={selected ? "true" : undefined} onClick={() => handleOpenProposal(proposal)} className={"grid w-full min-w-0 cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-2 rounded-md border p-2.5 text-left " + (selected ? "border-[#dce5d4] border-l-[#89af4b] bg-white" : "border-transparent hover:bg-white")}>
                        <span className="border-r border-zinc-200 pr-2 text-center font-mono text-[10px] leading-tight tabular-nums text-[#123b29]">
                          <span className="block text-lg font-semibold">{eventDate?.[3] ?? "—"}</span>
                          {eventDate ? monthLabel.format(new Date(Date.UTC(2000, Number(eventDate[2]) - 1, 1))) : ""}
                        </span>
                        <span className="min-w-0 space-y-1">
                          <strong className="block text-sm font-semibold leading-tight tracking-tight">{proposal.eventName || "Untitled proposal"}</strong>
                          <span className="block text-xs text-zinc-600">{proposal.society}</span>
                          <span className={"inline-flex rounded-sm border px-1.5 py-0.5 text-[11px] " + getStatusBadge(proposal.status)}>{getStatusLabel(proposal.status)}</span>
                        </span>
                        <span aria-hidden="true" className="text-sm text-zinc-500">›</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {!activeProposal && (
            <div className="hidden min-w-0 p-6 lg:block">
              {queuePreview ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs tabular-nums text-zinc-600">{queuePreview.approvalTrack === "EXPEDITED" ? "Expedited review" : "Standard review"}</span>
                    <span className={"rounded-sm border px-2 py-0.5 text-xs " + getStatusBadge(queuePreview.status)}>{getStatusLabel(queuePreview.status)}</span>
                  </div>
                  <h2 className="mt-2 text-3xl font-semibold tracking-tight">{queuePreview.eventName}</h2>
                  <p className="mt-1 text-sm text-zinc-600">{queuePreview.society}</p>
                  <dl className="my-4 grid grid-cols-3 gap-3 border-y border-zinc-200 py-3">
                    <div><dt className="text-xs text-zinc-600">Event date</dt><dd className="mt-1 font-mono text-sm tabular-nums">{queuePreview.dateDisplay || queuePreview.startDate || "Pending"}</dd></div>
                    <div><dt className="text-xs text-zinc-600">Venue</dt><dd className="mt-1 text-sm">{queuePreview.venueCampus || "Pending"}</dd></div>
                    <div><dt className="text-xs text-zinc-600">Proposed budget</dt><dd className="mt-1 font-mono text-sm tabular-nums">₹{formatIndianCurrency(queuePreview.budgetTotal || 0)}</dd></div>
                  </dl>
                  <ReviewProgress proposal={queuePreview} />
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-200 pt-3">
                    <button type="button" onClick={() => handleOpenProposal(queuePreview)} className="office-button office-button-primary">{readOnlyPlanMode ? "Open proposal" : "Open review"} →</button>
                    <button type="button" onClick={() => handleOpenProposal(queuePreview, "document")} className="office-button">Notesheet</button>
                  </div>
                </>
              ) : <p className="text-sm text-zinc-600">Select a proposal to view its details.</p>}
            </div>
          )}

      {activeProposal && (
        <div className="min-w-0 space-y-4 p-3 sm:p-4 @container">
          {/* Top Bar Navigation */}
          <div className="flex flex-col flex-wrap justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={returnToQueue}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                &larr; Queue
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 ref={detailHeading} tabIndex={-1} className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
                    {activeProposal.eventName}
                  </h2>
                  <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white">
                    {activeProposal.society}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium shrink-0 ${getStatusBadge(activeProposal.status)}`}>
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
              <div className="rounded-xl border border-zinc-200 p-4"><ReviewProgress proposal={activeProposal} /></div>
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
                ) : isProposalLockedFromEditing(activeProposal) ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                          Final Stage &bull; Read-Only
                        </h4>
                        <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2 py-0.5 text-[10px] font-medium text-zinc-700">
                          Editing Locked
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">
                        {activeProposal.isArchived
                          ? `Archived${activeProposal.archivedByName ? ` by ${activeProposal.archivedByName}` : ""}. Plan edits and status changes are permanently locked.`
                          : "This proposal has reached its final completed stage and cannot be edited again. Archive it to keep your active queue uncluttered."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canArchiveProposal(activeProposal) && (
                        <button
                          type="button"
                          disabled={processingAction}
                          onClick={() => handleProposalAction("ARCHIVE_PROPOSAL")}
                          className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Archive Proposal
                        </button>
                      )}
                      {activeProposal.isArchived && (
                        <button
                          type="button"
                          disabled={processingAction}
                          onClick={() => handleProposalAction("UNARCHIVE_PROPOSAL")}
                          className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Restore to Active Queue
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-col gap-4">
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
                          id="dean-remarks" aria-label="Decision remarks" placeholder="Add remarks for the society lead and faculty reviewer…"
                          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                        onClick={() => {
                          if (!deanNoteInput.trim()) {
                            setToast({ type: "error", text: "Enter the changes the society lead needs to make." });
                            document.getElementById("dean-remarks")?.focus();
                            return;
                          }
                          void handleProposalAction("REQUEST_REVISION");
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Request revision
                      </button>
                      {["PENDING_FIC", "PENDING_DEAN", "SUBMITTED"].includes(activeProposal.status) && (
                        <button type="button" className="office-button" disabled={processingAction} onClick={() => setDecision("REJECT")}>
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          processingAction ||
                          (activeProposal.status === "PENDING_FIC" && activeProposal.approvalTrack !== "EXPEDITED")
                        }
                        onClick={() => setDecision("APPROVE")}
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
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Section 1 &bull; Executive Overview
                        </span>
                        <h4 className="text-base font-semibold tracking-tight text-zinc-900 mt-0.5 break-words">
                          {activeProposal.eventName}
                        </h4>
                      </div>
                      <span className="rounded-md bg-zinc-100 border border-zinc-200/80 px-2.5 py-1 text-xs font-mono tabular-nums font-medium text-zinc-700 whitespace-nowrap shrink-0">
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
                          <div key={i} className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-zinc-100 last:border-0">
                            <span className="text-zinc-600 truncate min-w-0">{b.particulars}</span>
                            <span className="font-mono tabular-nums font-medium text-zinc-900 shrink-0">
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
                        {readOnlyPlanMode ? "View" : "Edit"} &rarr;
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
                    onClick={() => {
                      setSelectedMailIdx(idx);
                      syncProposalEditorFields(activeProposal, idx);
                    }}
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
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={savingMailDraft || sendingMail}
                          onClick={handleSaveMailDraft}
                          className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {savingMailDraft ? "Saving..." : "Save Draft Changes"}
                        </button>
                        <button
                          type="button"
                          disabled={sendingMail || savingMailDraft}
                          onClick={() => handleSendDepartmentMail(false)}
                          className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {sendingMail
                            ? "Sending..."
                            : `Send Mail to ${activeProposal.departmentMails[selectedMailIdx].categoryKey} Dept`}
                        </button>
                      </div>
                    </div>

                    {/* Collapsible Institutional Authority & Sender Identity Card */}
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                          <span className="text-xs font-medium text-zinc-900 truncate">
                            From: &ldquo;{senderDisplayName}&rdquo; &lt;{senderOfficialEmail}&gt; &bull; Reply-To: {replyToEmail}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowSenderConfig(!showSenderConfig)}
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline cursor-pointer shrink-0"
                        >
                          {showSenderConfig ? "Hide Config" : "Configure Authority & Reply-To"}
                        </button>
                      </div>
                      {activeProposal.departmentMails[selectedMailIdx].status === "SENT" && (
                        <div className="text-[11px] text-zinc-500 font-mono">
                          Last sent to {activeProposal.departmentMails[selectedMailIdx].recipientEmail}
                          {Array.isArray(activeProposal.departmentMails[selectedMailIdx].sentAttachments) &&
                            activeProposal.departmentMails[selectedMailIdx].sentAttachments.length > 0 && (
                              <> &bull; Sent attachments: {activeProposal.departmentMails[selectedMailIdx].sentAttachments.join(", ")}</>
                            )}
                        </div>
                      )}

                      {!mailerConfig.configured && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                          <span>
                            Automated SMTP credentials are not saved for this login yet. Configure your Gmail &amp; App Password once to dispatch live mails.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProposal(null);
                              onSectionChange("directory");
                            }}
                            className="font-medium underline hover:text-zinc-900 cursor-pointer shrink-0"
                          >
                            Setup Mailer &rarr;
                          </button>
                        </div>
                      )}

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
                            <input
                              type="email"
                              value={senderOfficialEmail}
                              onChange={(e) => setSenderOfficialEmail(e.target.value)}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                              placeholder="e.g. your.email@gmail.com or ksac.office@kiit.ac.in"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                              Dean Reply-To Address
                            </label>
                            <input
                              type="email"
                              value={replyToEmail}
                              onChange={(e) => setReplyToEmail(e.target.value)}
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                              placeholder="e.g. deannontech@kiit.ac.in"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            To (Department Email)
                          </label>
                          <span
                            className={`text-[10px] font-medium ${
                              editRecipient &&
                              departments.some(
                                (d) =>
                                  d.categoryKey === activeProposal.departmentMails[selectedMailIdx].categoryKey &&
                                  d.primaryEmail === editRecipient
                              )
                                ? "text-emerald-700"
                                : "text-zinc-400"
                            }`}
                          >
                            {editRecipient &&
                            departments.some(
                              (d) =>
                                d.categoryKey === activeProposal.departmentMails[selectedMailIdx].categoryKey &&
                                d.primaryEmail === editRecipient
                            )
                              ? "Saved in Your Directory"
                              : editRecipient
                              ? "Unsaved / Custom"
                              : "Required — Save once"}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <select
                            aria-label="Department Recipient Selector"
                            value={
                              departments.some(
                                (d) => d.primaryEmail && d.primaryEmail === editRecipient
                              )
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
                            <option value="CUSTOM">Type / Use Custom Recipient Below</option>
                            {departments.filter((d: any) => d.primaryEmail).length > 0 && (
                              <optgroup label="Your Saved Department Emails">
                                {departments
                                  .filter((d: any) => d.primaryEmail)
                                  .map((d: any) => (
                                    <option key={d.categoryKey} value={d.primaryEmail}>
                                      {d.name} ({d.primaryEmail})
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </select>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="email"
                              value={editRecipient}
                              onChange={(e) => setEditRecipient(e.target.value)}
                              placeholder={`Enter ${activeProposal.departmentMails[selectedMailIdx].categoryKey.toLowerCase()} recipient email (saved per login)...`}
                              className="flex-1 min-w-[200px] rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingDefaultEmail || !editRecipient.trim()}
                              onClick={() =>
                                handleSaveDefaultEmailForDept(
                                  activeProposal.departmentMails[selectedMailIdx]
                                )
                              }
                              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                              title="Save this email address for all future mails to this department under your login"
                            >
                              {savingDefaultEmail
                                ? "Saving..."
                                : `Save Default for ${activeProposal.departmentMails[selectedMailIdx].categoryKey}`}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">CC Emails (comma-separated)</label>
                        <input
                          type="text"
                          value={editCc}
                          onChange={(e) => setEditCc(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                          placeholder="Optional CC emails, comma-separated"
                        />
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Replies route directly to {replyToEmail || "your Dean inbox"}.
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
                        Dean Directive / Custom Note (Included in HTML &amp; Delivery)
                      </label>
                      <textarea
                        rows={2}
                        value={editCustomNote}
                        onChange={(e) => setEditCustomNote(e.target.value)}
                        placeholder="Optional specific instructions for this department (updates the HTML email below live)..."
                        className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 focus:bg-white p-3 text-xs text-zinc-800 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                      />
                    </div>

                    {/* Attachments for this Department */}
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Attachments for {activeProposal.departmentMails[selectedMailIdx].categoryKey} Department
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            Matched files from the proposal are pre-selected automatically; toggle or add files before sending.
                          </p>
                        </div>
                        <label className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 transition-colors">
                          + Attach Extra File
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleAttachExtraFile(file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {resolveDepartmentAttachmentCatalog(
                          activeProposal,
                          activeProposal.departmentMails[selectedMailIdx].categoryKey
                        ).map((att) => {
                          const checked = editIncludedAttachments.includes(att.id);
                          return (
                            <label
                              key={att.id}
                              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? "border-zinc-900 bg-white text-zinc-900 font-medium"
                                  : "border-zinc-200 bg-zinc-100/70 text-zinc-500"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEditIncludedAttachments((prev) =>
                                      prev.includes(att.id) ? prev : [...prev, att.id]
                                    );
                                  } else {
                                    setEditIncludedAttachments((prev) => prev.filter((id) => id !== att.id));
                                  }
                                }}
                                className="rounded border-zinc-300"
                              />
                              <span className="truncate max-w-[230px]" title={att.filename}>
                                {att.label} ({att.filename})
                              </span>
                            </label>
                          );
                        })}

                        {editCustomAttachments.map((custom, cIdx) => (
                          <span
                            key={`${custom.filename}-${cIdx}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900"
                          >
                            <span>Extra: {custom.filename}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditCustomAttachments((prev) => prev.filter((_, i) => i !== cIdx))
                              }
                              className="text-red-600 hover:text-red-700 cursor-pointer"
                              title="Remove extra attachment"
                            >
                              &times;
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Formatted Requirement Table Preview (Delivered HTML to Department)
                      </label>
                      <div
                        className="max-h-80 overflow-y-auto rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 text-zinc-900"
                        dangerouslySetInnerHTML={{
                          __html: buildDepartmentMailHtmlWithNote(
                            activeProposal.departmentMails[selectedMailIdx].bodyHtml,
                            editCustomNote
                          ),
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
                {!readOnlyPlanMode && !isProposalLockedFromEditing(activeProposal) && (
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
                    onClick={() => setDecision("APPROVE")}
                    className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Save Signatories
                  </button>
                </div>
                )}
              </div>

              {editSignatories.length === 0 ? (
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 py-10 text-center text-xs text-zinc-500">
                  No custom signatory blocks configured for this proposal.
                  {readOnlyPlanMode && (
                    <span className="block text-[11px] text-zinc-400 mt-1">
                      Signatory edits are reserved for Dean KSAC.
                    </span>
                  )}
                </div>
              ) : (
                editSignatories.map((sig, idx) => (
                  <div key={idx} className="grid gap-3 sm:grid-cols-4">
                    <input
                      type="text"
                      disabled={readOnlyPlanMode || isProposalLockedFromEditing(activeProposal)}
                      value={sig.name || ""}
                      onChange={(e) => {
                        const next = [...editSignatories];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setEditSignatories(next);
                      }}
                      placeholder="Optional Name"
                      className="min-w-0 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={readOnlyPlanMode || isProposalLockedFromEditing(activeProposal)}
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
                      className="min-w-0 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none sm:col-span-2 disabled:opacity-60"
                    />
                    <div className="flex items-center gap-2 min-w-0">
                      <select
                        aria-label="Signatory Placement"
                        disabled={readOnlyPlanMode || isProposalLockedFromEditing(activeProposal)}
                        value={sig.location || "FOOTER"}
                        onChange={(e) => {
                          const next = [...editSignatories];
                          next[idx] = { ...next[idx], location: e.target.value };
                          setEditSignatories(next);
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50/50 px-2.5 py-2 text-xs text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none disabled:opacity-60"
                      >
                        <option value="FOOTER">Proposal Footer</option>
                        <option value="NOTESHEET">Page 1 Notesheet</option>
                        <option value="BOTH">Both Pages</option>
                      </select>
                      {!readOnlyPlanMode && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditSignatories(editSignatories.filter((_, i) => i !== idx))
                          }
                          className="px-2 py-1 text-xs font-medium text-red-600 hover:text-red-700 transition-colors cursor-pointer shrink-0"
                          title="Remove signatory"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ==================== DETAIL MODE 5: SIGNED SOFTCOPY ARCHIVE ==================== */}
          {detailMode === "softcopy" && activeProposal.signedSoftcopy?.dataUrl && (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)]">
              <SignedSoftcopyViewer
                dataUrl={activeProposal.signedSoftcopy.dataUrl}
                fileName={activeProposal.signedSoftcopy.fileName || "Signed_Approval.pdf"}
                mimeType={activeProposal.signedSoftcopy.mimeType}
                title={`Uploaded Signed Hardcopy Scan: ${activeProposal.signedSoftcopy.fileName}`}
                subtitle={`Uploaded by ${activeProposal.signedSoftcopy.uploadedByName || activeProposal.studentName}${activeProposal.signedSoftcopy.verifiedByDean ? " • Verified by Dean KSAC" : ""}`}
                actionSlot={
                  !readOnlyPlanMode && !activeProposal.signedSoftcopy.verifiedByDean ? (
                    <button
                      type="button"
                      disabled={processingAction}
                      onClick={() => handleProposalAction("VERIFY_SOFTCOPY")}
                      className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      Verify Signed Softcopy &amp; Complete
                    </button>
                  ) : null
                }
              />
            </div>
          )}
        </div>
      )}

        </div>
      )}

      {decision && activeProposal && (
        <OfficeDialog labelledBy="dean-decision-title" onDismiss={() => setDecision(null)}>
          <h2 id="dean-decision-title" className="text-xl font-semibold tracking-tight">{decision === "APPROVE" ? "Approve proposal?" : "Reject proposal?"}</h2>
          <p className="mt-2 text-sm text-zinc-600">{activeProposal.eventName}</p>
          <p className="mt-1 text-sm text-zinc-600">{decision === "APPROVE" ? "Approval unlocks official notesheet printing for the society." : "The society lead will see the decision and your remarks."}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="office-button" onClick={() => setDecision(null)}>Cancel</button>
            <button type="button" className="office-button office-button-primary" disabled={processingAction} onClick={() => { setDecision(null); void handleProposalAction(decision); }}>{decision === "APPROVE" ? "Approve" : "Reject"}</button>
          </div>
        </OfficeDialog>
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
              <span className="mt-1 block text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                {budgets.length} {budgets.length === 1 ? "Event" : "Events"}
              </span>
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

                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPreviewVaultFile(file)}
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

          {previewVaultFile && previewVaultFile.dataUrl && (
            <div className="fixed inset-0 z-[70] bg-zinc-950/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-lg border border-zinc-200/80">
                <SignedSoftcopyViewer
                  dataUrl={previewVaultFile.dataUrl}
                  fileName={previewVaultFile.fileName}
                  mimeType={previewVaultFile.mimeType}
                  title={`${previewVaultFile.fileType}: ${previewVaultFile.fileName}`}
                  subtitle={`${previewVaultFile.society}${previewVaultFile.eventName ? ` • ${previewVaultFile.eventName}` : ""}`}
                  heightClass="h-[580px]"
                  onClose={() => setPreviewVaultFile(null)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 2: DEPARTMENT DIRECTORY & PER-LOGIN MAILER ==================== */}
      {subTab === "directory" && (
        <div className="space-y-6">
          {/* Per-Login Automated Mailer Credentials Card */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_0_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    My Automated Mailer Setup (Per-Login Credentials)
                  </h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border ${
                      mailerConfig.configured
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                        : "bg-zinc-100 text-zinc-600 border-zinc-200/80"
                    }`}
                  >
                    {mailerConfig.configured ? "Connected" : "Not Configured"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  Saved strictly for your current login. Other logins start blank with placeholders and cannot access your saved App Password or department emails.
                </p>
              </div>
              {mailerConfig.configured && (
                <button
                  type="button"
                  disabled={savingMailer}
                  onClick={() => handleSaveMailerSettings(true)}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Erase My Mailer Settings
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Gmail / Sender Email *
                </label>
                <input
                  type="email"
                  value={smtpForm.smtpUser}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtpUser: e.target.value })}
                  placeholder="e.g. your.dean.mail@gmail.com"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  16-Char Google App Password *
                </label>
                <input
                  type="password"
                  value={smtpForm.smtpPassword}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtpPassword: e.target.value })}
                  placeholder={
                    mailerConfig.configured
                      ? `Saved (${mailerConfig.smtpPasswordMask}) — leave blank to keep`
                      : "Enter 16-char Google App Password"
                  }
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Sender Display Name
                </label>
                <input
                  type="text"
                  value={senderDisplayName}
                  onChange={(e) => setSenderDisplayName(e.target.value)}
                  placeholder="Office of the Dean, KSAC"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Reply-To Inbox
                </label>
                <input
                  type="email"
                  value={replyToEmail}
                  onChange={(e) => setReplyToEmail(e.target.value)}
                  placeholder="e.g. deantech@kiit.ac.in"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 focus:bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-zinc-500">
                Google App Password steps: Google Account &rarr; Security &rarr; Enable 2-Step Verification &rarr; App passwords &rarr; generate 16-char code.
              </p>
              <button
                type="button"
                disabled={savingMailer}
                onClick={() => handleSaveMailerSettings(false)}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                {savingMailer ? "Verifying & Saving..." : "Verify & Save My Mailer"}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Directory List */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Your Login&apos;s Saved Department Emails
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
                        text: "Reset your saved department addresses to blank placeholders.",
                      });
                    }
                  }}
                  className="text-xs font-medium text-zinc-700 underline hover:text-zinc-900 cursor-pointer"
                >
                  Clear All to Placeholders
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
                      <p className={`text-xs font-medium mt-0.5 ${d.primaryEmail ? "text-zinc-700" : "text-zinc-400 italic"}`}>
                        To: {d.primaryEmail || `Not configured — click Edit to set ${d.categoryKey} email`}
                      </p>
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
        </div>
      )}
    </div>
  );
}
