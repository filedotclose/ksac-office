"use client";

import React, { useEffect, useState, useCallback } from "react";
import OfficeDialog from "@/components/OfficeDialog";
import OfficeToast from "@/components/OfficeToast";
import { dispatchGateway, GATEWAY_OPCODES } from "@/lib/gatewayClient";
import { getUserDesignation } from "@/lib/eventProposalPresets";

export default function SuperadminUserManager() {
  const [users, setUsers] = useState<any[]>([]);
  const [societies, setSocieties] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ _id: string; email: string } | null>(null);

  const PAGE_SIZE = 50;
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Create User Form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("password123");
  const [role, setRole] = useState<"fic" | "student" | "ksac_admin" | "dean" | "superadmin">("fic");
  const [deanWing, setDeanWing] = useState<"TECHNICAL" | "NON_TECHNICAL" | "ALL">("ALL");
  const [department, setDepartment] = useState("");
  const [assignedSociety, setAssignedSociety] = useState("");
  const [isSocietyLead, setIsSocietyLead] = useState(false);
  const [leadSociety, setLeadSociety] = useState("");
  const [leadPosition, setLeadPosition] = useState<"President" | "Vice-President">("President");
  const [submitting, setSubmitting] = useState(false);

  // Inline FIC reassignment modal state
  const [editingFic, setEditingFic] = useState<any | null>(null);
  const [editFicSociety, setEditFicSociety] = useState<string>("");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
  };

  const fetchDirectoryData = useCallback(async () => {
    try {
      const res = await dispatchGateway<{ users: any[]; societies: string[] }>(
        GATEWAY_OPCODES.FETCH_ADMIN_DASHBOARD
      );
      if (res.ok && res.data) {
        const list = res.data.users || [];
        const socList = res.data.societies || [];
        setUsers(list);
        setSocieties(socList);
        if (!assignedSociety && socList.length > 0) setAssignedSociety(socList[0]);
        if (!leadSociety && socList.length > 0) setLeadSociety(socList[0]);
      } else {
        showToast("error", res.message || "Failed to load user directory.");
      }
    } catch {
      showToast("error", "Network error loading user directory.");
    } finally {
      setLoading(false);
    }
  }, [assignedSociety, leadSociety]);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    await fetchDirectoryData();
  }, [fetchDirectoryData]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await fetchDirectoryData();
    })();
    return () => {
      active = false;
    };
  }, [fetchDirectoryData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: any = {
        name,
        email,
        password,
        role,
        department,
      };
      if (role === "fic") {
        payload.assignedSociety = assignedSociety;
      } else if (role === "dean") {
        payload.deanWing = deanWing;
      } else if (role === "student" && isSocietyLead) {
        payload.isSocietyLead = true;
        payload.society = leadSociety;
        payload.position = leadPosition;
      }

      const res = await dispatchGateway(GATEWAY_OPCODES.ADMIN_CREATE_USER, payload);
      if (!res.ok) {
        showToast("error", res.message || "Failed to create user.");
        return;
      }

      showToast("success", `Account created for ${email.toLowerCase()}.`);
      setName("");
      setEmail("");
      setDepartment("");
      setIsSocietyLead(false);
      await loadDirectory();
    } catch {
      showToast("error", "Failed to create user.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateFicSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFic?._id) return;
    setSubmitting(true);
    try {
      const res = await dispatchGateway(GATEWAY_OPCODES.ADMIN_UPDATE_USER, {
        userId: editingFic._id,
        role: "fic",
        assignedSociety: editFicSociety,
      });
      if (!res.ok) {
        showToast("error", res.message || "Failed to update FIC assignment.");
        return;
      }
      showToast("success", `${editingFic.name} reassigned to ${editFicSociety}.`);
      setEditingFic(null);
      await loadDirectory();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (u: { _id: string; email: string }) => {
    setDeleteTarget(null);
    const res = await dispatchGateway(GATEWAY_OPCODES.ADMIN_DELETE_USER, { userId: u._id });
    if (!res.ok) {
      showToast("error", res.message || "Unable to delete user.");
      return;
    }
    showToast("success", `Removed account ${u.email}.`);
    await loadDirectory();
  };

  // Compute FIC counts per society
  const ficCountBySociety: Record<string, number> = {};
  for (const u of users) {
    if (u.role === "fic" && Array.isArray(u.assignedSocieties)) {
      const soc = u.assignedSocieties[0];
      if (soc) {
        ficCountBySociety[soc] = (ficCountBySociety[soc] || 0) + 1;
      }
    }
  }

  const filteredUsers = users.filter((u) => {
    const matchesRole =
      roleFilter === "ALL"
        ? true
        : roleFilter === "LEAD"
        ? u.role === "student" && Boolean(u.isSocietyLead)
        : roleFilter === "ATTENDEE"
        ? u.role === "student" && !u.isSocietyLead
        : u.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesRole;
    return (
      matchesRole &&
      ((u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.society || "").toLowerCase().includes(q) ||
        (Array.isArray(u.assignedSocieties) && u.assignedSocieties.join(", ").toLowerCase().includes(q)))
    );
  });

  return (
    <div className="space-y-6">
      <OfficeToast toast={toast} onDismiss={() => setToast(null)} />

      {deleteTarget && (
        <OfficeDialog labelledBy="delete-account-title" onDismiss={() => setDeleteTarget(null)}>
          <h2 id="delete-account-title" className="text-xl font-semibold tracking-tight">Delete account?</h2>
          <p className="mt-2 text-sm text-zinc-600 [overflow-wrap:anywhere]">{deleteTarget.email}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="office-button" onClick={() => setDeleteTarget(null)}>Cancel</button>
            <button type="button" className="office-button office-button-primary" onClick={() => void handleDeleteUser(deleteTarget)}>Delete account</button>
          </div>
        </OfficeDialog>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-zinc-100 border border-zinc-200/80 text-zinc-700 text-[11px] font-medium uppercase tracking-wider">
            Superadmin RBAC Directory
          </span>
          <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900 tracking-tight mt-2">
            User &amp; FIC Society Assignment Console
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1 max-w-2xl">
            Provision institutional <code className="font-mono text-zinc-700">@kiit.ac.in</code> accounts and map Faculty In-Charge (FIC) mentors. Each FIC is strictly bound to one society, while each society may have multiple FICs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl px-4 py-2.5 text-center">
            <span className="block text-xl font-semibold font-mono tabular-nums text-zinc-900">
              {users.filter((u) => u.role === "fic").length}
            </span>
            <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">Active FICs</span>
          </div>
          <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl px-4 py-2.5 text-center">
            <span className="block text-xl font-semibold font-mono tabular-nums text-zinc-900">
              {users.length}
            </span>
            <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">Total Users</span>
          </div>
        </div>
      </div>

      {/* Create User Form */}
      <form onSubmit={handleCreateUser} className="bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h3 className="text-sm font-semibold text-zinc-900">Create Institutional Account / Assign FIC</h3>
          <span className="text-[11px] text-zinc-500 font-mono">@kiit.ac.in required</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">Full Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Prof. Ajit Kumar Payas"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">KIIT Email *</label>
            <input
              type="email"
              required
              placeholder="ajitkumarpayastfcs@kiit.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">Role *</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as any)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
            >
              <option value="fic">Faculty In-Charge (FIC — 1 Society Max)</option>
              <option value="student">Student (Normal / Society Lead)</option>
              <option value="ksac_admin">KSAC Admin</option>
              <option value="dean">Dean KSAC</option>
              <option value="superadmin">Superadmin</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">Initial Password *</label>
            <input
              type="text"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 font-mono focus:bg-white focus:outline-none focus:border-zinc-900"
            />
          </div>
        </div>

        {role === "fic" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">
                Assigned Society (1 Society Max per FIC) *
              </label>
              <select
                value={assignedSociety}
                onChange={(e) => setAssignedSociety(e.target.value)}
                required
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
              >
                {societies.map((s) => (
                  <option key={s} value={s}>
                    {s} ({ficCountBySociety[s] || 0} FICs currently)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">
                School / Department (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. School of Computer Engineering"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>
        )}

        {role === "dean" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">
                Dean Society Wing *
              </label>
              <select
                value={deanWing}
                onChange={(e) => setDeanWing(e.target.value as any)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
              >
                <option value="TECHNICAL">Technical Societies Wing</option>
                <option value="NON_TECHNICAL">Non-Technical Societies Wing</option>
                <option value="ALL">All KSAC Societies</option>
              </select>
            </div>
          </div>
        )}

        {role === "student" && (
          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-zinc-800">
              <input
                type="checkbox"
                checked={isSocietyLead}
                onChange={(e) => setIsSocietyLead(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Designate as Society President / Vice-President
            </label>
            {isSocietyLead && (
              <>
                <select
                  value={leadSociety}
                  onChange={(e) => setLeadSociety(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-zinc-900"
                >
                  {societies.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={leadPosition}
                  onChange={(e) => setLeadPosition(e.target.value as any)}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-zinc-900"
                >
                  <option value="President">President</option>
                  <option value="Vice-President">Vice-President</option>
                </select>
              </>
            )}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Creating..." : "+ Create Account"}
          </button>
        </div>
      </form>

      {/* Directory Filter & Table */}
      {(() => {
        const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
        const safePage = Math.min(currentPage, totalPages);
        const startIdx = (safePage - 1) * PAGE_SIZE;
        const paginatedUsers = filteredUsers.slice(startIdx, startIdx + PAGE_SIZE);

        return (
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200/70 text-xs">
                {[
                  { id: "ALL", label: `All (${users.length})` },
                  { id: "fic", label: `FICs (${users.filter((u) => u.role === "fic").length})` },
                  { id: "LEAD", label: `Presidents & VPs (${users.filter((u) => u.role === "student" && u.isSocietyLead).length})` },
                  { id: "ATTENDEE", label: `Normal Students (${users.filter((u) => u.role === "student" && !u.isSocietyLead).length})` },
                  { id: "ksac_admin", label: "KSAC Admin" },
                  { id: "dean", label: "Dean" },
                  { id: "superadmin", label: "Superadmin" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setRoleFilter(tab.id);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      roleFilter === tab.id
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search name, email, or society..."
                className="w-full lg:w-64 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
              />
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-zinc-500">Loading directory...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500">
                No matching accounts found for the current filter.
              </div>
            ) : (
              <>
                {/* Mobile & Tablet Responsive Cards (< lg) */}
                <div className="lg:hidden space-y-2.5">
                  {paginatedUsers.map((u) => (
                    <div
                      key={u._id}
                      className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 truncate">{u.name}</div>
                          <div className="text-[11px] font-mono text-zinc-500 truncate">{u.email}</div>
                        </div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/80 shrink-0">
                          {getUserDesignation(u)}
                        </span>
                      </div>

                      <div className="text-xs text-zinc-600">
                        <span className="text-zinc-400">Society: </span>
                        {u.role === "fic"
                          ? u.assignedSocieties?.[0] || "Unassigned"
                          : u.isSocietyLead
                          ? `${u.society} (${u.position})`
                          : "—"}
                      </div>

                      {(u.role === "fic" || u.role !== "superadmin") && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-200/60">
                          {u.role === "fic" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFic(u);
                                setEditFicSociety(u.assignedSocieties?.[0] || societies[0] || "");
                              }}
                              className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-medium cursor-pointer"
                            >
                              Reassign Society
                            </button>
                          )}
                          {u.role !== "superadmin" && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Directory Table (>= lg) */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 font-medium">
                        <th className="p-3">Name</th>
                        <th className="p-3">College Email</th>
                        <th className="p-3">Role</th>
                        <th className="p-3">Assigned Society (FIC / Lead)</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {paginatedUsers.map((u) => (
                        <tr key={u._id} className="hover:bg-zinc-50/60">
                          <td className="p-3 font-medium text-zinc-900">{u.name}</td>
                          <td className="p-3 font-mono text-zinc-600">{u.email}</td>
                          <td className="p-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap bg-zinc-100 text-zinc-700 border border-zinc-200/80">
                              {getUserDesignation(u)}
                            </span>
                          </td>
                          <td className="p-3 text-zinc-700">
                            {u.role === "fic"
                              ? u.assignedSocieties?.[0] || "Unassigned"
                              : u.isSocietyLead
                              ? `${u.society} (${u.position})`
                              : "—"}
                          </td>
                          <td className="p-3 text-right space-x-2 whitespace-nowrap">
                            {u.role === "fic" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFic(u);
                                  setEditFicSociety(u.assignedSocieties?.[0] || societies[0] || "");
                                }}
                                className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 font-medium cursor-pointer"
                              >
                                Reassign Society
                              </button>
                            )}
                            {u.role !== "superadmin" && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-medium cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100 text-xs text-zinc-500">
                  <span className="font-mono tabular-nums">
                    Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filteredUsers.length)} of {filteredUsers.length} users
                  </span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 font-medium hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Previous
                      </button>
                      <span className="font-mono tabular-nums text-zinc-700 font-medium">
                        Page {safePage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 font-medium hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* Reassign FIC Modal */}
      {editingFic && (
        <div className="fixed inset-0 z-[70] bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateFicSociety}
            className="bg-white rounded-2xl border border-zinc-200/80 max-w-md w-full p-6 space-y-4 shadow-lg"
          >
            <div>
              <h3 className="text-base font-semibold text-zinc-900">Reassign Faculty In-Charge</h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                {editingFic.name} ({editingFic.email}) — strictly 1 society max per FIC.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 uppercase tracking-wider mb-1">
                Target Society
              </label>
              <select
                value={editFicSociety}
                onChange={(e) => setEditFicSociety(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-900"
              >
                {societies.map((s) => (
                  <option key={s} value={s}>
                    {s} ({ficCountBySociety[s] || 0} FICs currently)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingFic(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
              >
                Save Assignment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
