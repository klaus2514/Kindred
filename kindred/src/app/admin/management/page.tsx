
"use client";

import { useCallback, useEffect, useState } from "react";
import { adminRequest, formatDate, getInitials } from "../components/admin-api";

type AdminRole =
  | "super_admin"
  | "admin"
  | "moderator"
  | "analyst"
  | "support";

type ManagedAdmin = {
  _id: string;
  id?: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  isSystemAdmin?: boolean;
  createdAt?: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type AdminListResponse = {
  success: boolean;
  admins: ManagedAdmin[];
  pagination: Pagination;
  message?: string;
};

type ActionMode = "activate" | "deactivate";

const roles: Exclude<AdminRole, "super_admin">[] = [
  "admin",
  "moderator",
  "analyst",
  "support",
];

const roleLabels: Record<AdminRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
  analyst: "Analyst",
  support: "Support",
};

const roleDescriptions: Record<Exclude<AdminRole, "super_admin">, string> = {
  admin: "Access to general administration and operational management.",
  moderator: "Manage reports and moderate user posts.",
  analyst: "View dashboards and moderation analytics.",
  support: "Access member management and support workflows.",
};

function roleBadge(role: AdminRole) {
  const styles: Record<AdminRole, string> = {
    super_admin: "border-fuchsia-400/20 bg-fuchsia-400/10 text-fuchsia-200",
    admin: "border-purple-400/20 bg-purple-400/10 text-purple-200",
    moderator: "border-sky-400/20 bg-sky-400/10 text-sky-200",
    analyst: "border-amber-400/20 bg-amber-400/10 text-amber-200",
    support: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200",
  };

  return styles[role] || styles.support;
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
        active
          ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
          : "border-rose-400/20 bg-rose-400/10 text-rose-200"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-emerald-400" : "bg-rose-400"
        }`}
      />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#17151d] p-5 sm:p-6">
      <div className="mb-5">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {description && (
          <p className="mt-1 text-sm text-white/40">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

function Modal({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-lg rounded-2xl border border-white/10 bg-[#1b1822] p-5 shadow-2xl sm:p-6">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            <p className="mt-1 text-sm text-white/45">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xl text-white/40 hover:bg-white/10 hover:text-white"
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<ManagedAdmin[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] =
    useState<Exclude<AdminRole, "super_admin">>("moderator");

  const [editingRole, setEditingRole] = useState<Record<string, AdminRole>>({});
  const [actionAdmin, setActionAdmin] = useState<ManagedAdmin | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>("deactivate");
  const [actionReason, setActionReason] = useState("");

  const loadAdmins = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("isActive", statusFilter);

      const response = (await adminRequest(
        `/api/admin/management?${params.toString()}`
      )) as AdminListResponse;

      if (!response?.success) {
        throw new Error(response?.message || "Unable to load administrators");
      }

      setAdmins(response.admins || []);
      setPagination(
        response.pagination || {
          page,
          limit: 20,
          total: 0,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading administrators"
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadAdmins();
    }, search ? 350 : 0);

    return () => window.clearTimeout(timeout);
  }, [loadAdmins, search]);

  const activeCount = admins.filter((admin) => admin.isActive).length;
  const inactiveCount = admins.filter((admin) => !admin.isActive).length;

  const closeCreateModal = () => {
    if (submitting) return;
    setShowCreateModal(false);
    setCreateName("");
    setCreateEmail("");
    setCreateRole("moderator");
  };

  const createAdmin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const response = (await adminRequest("/api/admin/management", {
        method: "POST",
        body: JSON.stringify({
          name: createName.trim(),
          email: createEmail.trim().toLowerCase(),
          role: createRole,
        }),
      })) as {
        success: boolean;
        message?: string;
      };

      if (!response?.success) {
        throw new Error(response?.message || "Unable to create administrator");
      }

      setSuccess(response.message || "Administrator created successfully.");
      closeCreateModal();
      setPage(1);
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create administrator"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const updateRole = async (admin: ManagedAdmin) => {
    const adminId = admin._id;
const selectedRole = editingRole[adminId] ?? admin.role;

    if (!adminId || !selectedRole || selectedRole === admin.role) return;

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const response = (await adminRequest(
        `/api/admin/management/${adminId}/role`,
        {
          method: "PATCH",
          body: JSON.stringify({ role: selectedRole }),
        }
      )) as {
        success: boolean;
        message?: string;
      };

      if (!response?.success) {
        throw new Error(response?.message || "Unable to update administrator role");
      }

      setSuccess(response.message || "Administrator role updated.");
      setEditingRole((current) => {
        const updated = { ...current };
        delete updated[adminId];
        return updated;
      });

      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update administrator role"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openStatusModal = (admin: ManagedAdmin) => {
    setActionAdmin(admin);
    setActionMode(admin.isActive ? "deactivate" : "activate");
    setActionReason("");
    setError("");
  };

  const updateStatus = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!actionAdmin) return;

    const adminId = actionAdmin._id || actionAdmin.id;
    if (!adminId) {
      setError("Unable to identify this administrator.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const isActive = actionMode === "activate";

      const response = (await adminRequest(
        `/api/admin/management/${adminId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive,
            reason: actionReason.trim(),
          }),
        }
      )) as {
        success: boolean;
        message?: string;
      };

      if (!response?.success) {
        throw new Error(response?.message || "Unable to update administrator status");
      }

      setSuccess(response.message || "Administrator status updated.");
      setActionAdmin(null);
      setActionReason("");
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update administrator status"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full space-y-6 text-white">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-[#e9a5c8]">SUPER ADMINISTRATION</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Admin management
          </h1>
          <p className="mt-2 text-sm text-white/45">
            Create staff accounts, manage permissions and control access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#e9a5c8] px-5 py-3 text-sm font-semibold text-[#21131c] transition hover:bg-[#f2b9d6]"
        >
          <span className="text-lg leading-none">+</span>
          Add administrator
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-4">
          <p className="text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-200 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] p-4">
          <p className="text-sm text-emerald-200">{success}</p>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="text-emerald-200 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
          <p className="text-sm text-white/45">Total administrators</p>
          <p className="mt-3 text-3xl font-semibold">
            {pagination.total.toLocaleString("en-IN")}
          </p>
          <p className="mt-2 text-xs text-white/35">Matching current filters</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
          <p className="text-sm text-white/45">Active on this page</p>
          <p className="mt-3 text-3xl font-semibold text-emerald-300">
            {activeCount}
          </p>
          <p className="mt-2 text-xs text-white/35">Currently enabled accounts</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
          <p className="text-sm text-white/45">Inactive on this page</p>
          <p className="mt-3 text-3xl font-semibold text-rose-300">
            {inactiveCount}
          </p>
          <p className="mt-2 text-xs text-white/35">Disabled accounts</p>
        </div>
      </div>

      <SectionCard
        title="Administrator directory"
        description="Search staff accounts and manage their access."
      >
        <div className="mb-5 grid gap-3 md:grid-cols-3">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search name or email..."
            className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#e9a5c8]/50"
          />

          <select
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
          >
            <option value="">All roles</option>
            <option value="super_admin">Super Admin</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
          >
            <option value="">All account statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-white/40">
                <th className="pb-4 font-medium">Administrator</th>
                <th className="pb-4 font-medium">Role</th>
                <th className="pb-4 font-medium">Status</th>
                <th className="pb-4 font-medium">Joined</th>
                <th className="pb-4 text-right font-medium">Manage</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-white/40">
                    Loading administrators...
                  </td>
                </tr>
              ) : admins.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-white/40">
                    No administrator accounts found.
                  </td>
                </tr>
              ) : (
                admins.map((admin) => {
                  const adminId = admin._id || admin.id || admin.email;
const protectedAccount =
  admin.isSystemAdmin === true ||
  admin.role === "super_admin";

const selectedRole = editingRole[adminId] ?? admin.role;

                  return (
                    <tr
                      key={adminId}
                      className="border-b border-white/[0.06] last:border-0"
                    >
                      <td className="py-4 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e9a5c8] to-[#a46bba] text-xs font-semibold text-[#21131c]">
                            {getInitials(admin.name || admin.email)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">
                              {admin.name}
                              {protectedAccount && (
                                <span className="ml-2 text-[10px] text-fuchsia-300">
                                  SYSTEM
                                </span>
                              )}
                            </p>
                            <p className="mt-1 truncate text-xs text-white/40">
                              {admin.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 pr-4">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${roleBadge(
                            admin.role
                          )}`}
                        >
                          {roleLabels[admin.role] || admin.role}
                        </span>
                      </td>

                      <td className="py-4 pr-4">
                        <StatusBadge active={admin.isActive} />
                      </td>

                      <td className="py-4 pr-4 text-xs text-white/45">
                        {admin.createdAt ? formatDate(admin.createdAt) : "—"}
                      </td>

                      <td className="py-4 text-right">
                        {protectedAccount ? (
                          <span className="text-xs text-white/30">
                            Protected account
                          </span>
                        ) : (
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex items-center gap-2">
                              <select
                                value={selectedRole}
                                onChange={(event) =>
                                  setEditingRole((current) => ({
                                    ...current,
                                    [adminId]: event.target.value as AdminRole,
                                  }))
                                }
                                className="max-w-[140px] rounded-lg border border-white/10 bg-[#100e15] px-2 py-2 text-xs text-white outline-none focus:border-[#e9a5c8]/50"
                                aria-label={`Role for ${admin.name}`}
                              >
                                {roles.map((role) => (
                                  <option key={role} value={role}>
                                    {roleLabels[role]}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={
                                  submitting ||
                                  selectedRole === admin.role
                                }
                                onClick={() => void updateRole(admin)}
                                className="rounded-lg border border-[#e9a5c8]/20 bg-[#e9a5c8]/10 px-3 py-2 text-xs font-medium text-[#f0b8d5] transition hover:bg-[#e9a5c8]/20 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                Save
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => openStatusModal(admin)}
                              disabled={submitting}
                              className={`text-xs font-medium transition disabled:opacity-40 ${
                                admin.isActive
                                  ? "text-rose-300 hover:text-rose-200"
                                  : "text-emerald-300 hover:text-emerald-200"
                              }`}
                            >
                              {admin.isActive
                                ? "Deactivate account"
                                : "Activate account"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center">
          <p className="text-xs text-white/40">
            Showing {admins.length} of {pagination.total} administrators
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Previous
            </button>

            <span className="px-2 text-xs tabular-nums text-white/45">
              Page {pagination.page} of {Math.max(1, pagination.totalPages)}
            </span>

            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() =>
                setPage((current) =>
                  Math.min(pagination.totalPages, current + 1)
                )
              }
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </div>
      </SectionCard>

      {showCreateModal && (
        <Modal
          title="Add administrator"
          description="Create a staff account. The administrator will sign in using Google OAuth."
          onClose={closeCreateModal}
        >
          <form onSubmit={createAdmin} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm text-white/65">
                Full name
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={createName}
                onChange={(event) => setCreateName(event.target.value)}
                placeholder="Enter administrator name"
                className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#e9a5c8]/50"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-white/65">
                Email address
              </label>
              <input
                required
                type="email"
                maxLength={254}
                value={createEmail}
                onChange={(event) => setCreateEmail(event.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#e9a5c8]/50"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-white/65">
                Administrator role
              </label>
              <select
                value={createRole}
                onChange={(event) =>
                  setCreateRole(
                    event.target.value as Exclude<AdminRole, "super_admin">
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {roleLabels[role]}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-white/35">
                {roleDescriptions[createRole]}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
              <p className="text-xs leading-5 text-white/45">
                Super Admin accounts cannot be created here. The system
                Super Admin is managed through environment credentials.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={submitting}
                className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/65 hover:bg-white/[0.05] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#e9a5c8] px-5 py-3 text-sm font-semibold text-[#21131c] hover:bg-[#f2b9d6] disabled:opacity-50"
              >
                {submitting ? "Creating..." : "Create administrator"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {actionAdmin && (
        <Modal
          title={
            actionMode === "deactivate"
              ? "Deactivate administrator"
              : "Activate administrator"
          }
          description={`You are about to ${
            actionMode === "deactivate" ? "disable" : "restore access for"
          } ${actionAdmin.name}.`}
          onClose={() => {
            if (!submitting) setActionAdmin(null);
          }}
        >
          <form onSubmit={updateStatus} className="space-y-4">
            <div
              className={`rounded-xl border p-3 text-sm ${
                actionMode === "deactivate"
                  ? "border-rose-400/20 bg-rose-400/[0.07] text-rose-200"
                  : "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200"
              }`}
            >
              {actionMode === "deactivate"
                ? "This administrator will lose access to the admin dashboard."
                : "This administrator will regain access to the admin dashboard."}
            </div>

            <div>
              <label className="mb-2 block text-sm text-white/65">
                Reason for this change
              </label>
              <textarea
                required
                minLength={5}
                maxLength={500}
                rows={4}
                value={actionReason}
                onChange={(event) => setActionReason(event.target.value)}
                placeholder="Enter a reason (5–500 characters)"
                className="w-full resize-none rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#e9a5c8]/50"
              />
              <p className="mt-1 text-right text-xs text-white/30">
                {actionReason.length}/500
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActionAdmin(null)}
                disabled={submitting}
                className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/65 hover:bg-white/[0.05] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || actionReason.trim().length < 5}
                className={`rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50 ${
                  actionMode === "deactivate"
                    ? "bg-rose-400 text-[#230e14] hover:bg-rose-300"
                    : "bg-emerald-400 text-[#0c2117] hover:bg-emerald-300"
                }`}
              >
                {submitting
                  ? "Saving..."
                  : actionMode === "deactivate"
                    ? "Deactivate account"
                    : "Activate account"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
