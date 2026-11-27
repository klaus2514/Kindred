
"use client";

import { useCallback, useEffect, useState } from "react";
import { adminRequest, formatDate, getInitials } from "../components/admin-api";

type TargetType =
  | "user"
  | "post"
  | "report"
  | "admin"
  | "settings"
  | "analytics";

type AuditAdmin = {
  _id: string;
  name?: string;
  email?: string;
  role?: string;
} | null;

type AuditLog = {
  _id: string;
  adminId: AuditAdmin;
  action: string;
  targetType: TargetType;
  targetId: string;
  details?: Record<string, unknown>;
  createdAt: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
};

type AuditLogsResponse = {
  success: boolean;
  logs: AuditLog[];
  pagination: Pagination;
  message?: string;
};

const targetTypes: TargetType[] = [
  "user",
  "post",
  "report",
  "admin",
  "settings",
  "analytics",
];

function formatLabel(value: string) {
  return value
    .replace(/[._-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDateTime(value: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function roleColor(role?: string) {
  switch (role) {
    case "super_admin":
      return "border-fuchsia-400/20 bg-fuchsia-400/10 text-fuchsia-200";
    case "admin":
      return "border-purple-400/20 bg-purple-400/10 text-purple-200";
    case "moderator":
      return "border-sky-400/20 bg-sky-400/10 text-sky-200";
    case "analyst":
      return "border-amber-400/20 bg-amber-400/10 text-amber-200";
    case "support":
      return "border-emerald-400/20 bg-emerald-400/10 text-emerald-200";
    default:
      return "border-white/10 bg-white/[0.05] text-white/60";
  }
}

function targetColor(type: string) {
  const styles: Record<string, string> = {
    user: "bg-sky-400/10 text-sky-200",
    post: "bg-purple-400/10 text-purple-200",
    report: "bg-amber-400/10 text-amber-200",
    admin: "bg-fuchsia-400/10 text-fuchsia-200",
    settings: "bg-emerald-400/10 text-emerald-200",
    analytics: "bg-cyan-400/10 text-cyan-200",
  };

  return styles[type] || "bg-white/[0.05] text-white/60";
}

function displayValue(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "—";

  if (typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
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

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
  });

  const [adminId, setAdminId] = useState("");
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [targetId, setTargetId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [page, setPage] = useState(1);
  const [expandedLog, setExpandedLog] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (adminId.trim()) params.set("adminId", adminId.trim());
      if (action.trim()) params.set("action", action.trim());
      if (targetType) params.set("targetType", targetType);
      if (targetId.trim()) params.set("targetId", targetId.trim());
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const response = (await adminRequest(
        `/api/admin/audit-logs?${params.toString()}`
      )) as AuditLogsResponse;

      if (!response?.success) {
        throw new Error(response?.message || "Unable to load audit logs");
      }

      setLogs(response.logs || []);
      setPagination(
        response.pagination || {
          page,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
        }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading audit logs"
      );
    } finally {
      setLoading(false);
    }
  }, [page, adminId, action, targetType, targetId, startDate, endDate]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadLogs();
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [loadLogs]);

  const resetFilters = () => {
    setAdminId("");
    setAction("");
    setTargetType("");
    setTargetId("");
    setStartDate("");
    setEndDate("");
    setPage(1);
    setExpandedLog(null);
  };

  const hasFilters = Boolean(
    adminId || action || targetType || targetId || startDate || endDate
  );

  return (
    <div className="min-h-full space-y-6 text-white">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-[#e9a5c8]">SECURITY & ACCOUNTABILITY</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Audit logs
          </h1>
          <p className="mt-2 text-sm text-white/45">
            Track administrative actions and review changes across Kindred.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="rounded-xl border border-white/10 bg-[#17151d] px-5 py-3 text-sm text-white/75 transition hover:bg-white/[0.07] disabled:opacity-40"
        >
          {loading ? "Refreshing..." : "↻ Refresh logs"}
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-4">
          <p className="text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="text-sm text-rose-200 hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
          <p className="text-sm text-white/45">Matching audit entries</p>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {pagination.total.toLocaleString("en-IN")}
          </p>
          <p className="mt-2 text-xs text-white/35">
            Based on current filters
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
          <p className="text-sm text-white/45">Current page</p>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {logs.length}
          </p>
          <p className="mt-2 text-xs text-white/35">
            Entries displayed out of {pagination.total.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <SectionCard
        title="Filter audit history"
        description="Narrow down activity by administrator, action, resource or date."
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs text-white/50">
              Administrator ID
            </label>
            <input
              value={adminId}
              onChange={(event) => {
                setAdminId(event.target.value);
                setPage(1);
              }}
              placeholder="Enter MongoDB admin ID"
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#e9a5c8]/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/50">
              Action
            </label>
            <input
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
              placeholder="e.g. report.resolved"
              maxLength={150}
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#e9a5c8]/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/50">
              Resource type
            </label>
            <select
              value={targetType}
              onChange={(event) => {
                setTargetType(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
            >
              <option value="">All resource types</option>
              {targetTypes.map((type) => (
                <option key={type} value={type}>
                  {formatLabel(type)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/50">
              Target ID
            </label>
            <input
              value={targetId}
              onChange={(event) => {
                setTargetId(event.target.value);
                setPage(1);
              }}
              placeholder="Enter target ID"
              maxLength={100}
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#e9a5c8]/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/50">
              Start date
            </label>
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => {
                setStartDate(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/50">
              End date
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => {
                setEndDate(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-white/10 bg-[#100e15] px-4 py-3 text-sm text-white outline-none focus:border-[#e9a5c8]/50"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          <p className="text-xs text-white/35">
            {hasFilters ? "Filters applied" : "Showing all audit entries"}
          </p>

          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasFilters}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs text-white/65 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
          >
            Clear filters
          </button>
        </div>
      </SectionCard>

      <SectionCard
        title="Activity history"
        description="Newest administrative actions appear first."
      >
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-20 animate-pulse rounded-xl bg-white/[0.04]"
              />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="py-14 text-center">
            <div className="text-3xl">◷</div>
            <p className="mt-3 text-sm font-medium text-white/70">
              No audit entries found
            </p>
            <p className="mt-1 text-xs text-white/35">
              Try changing or clearing your filters.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {logs.map((log) => {
              const expanded = expandedLog === log._id;
              const admin = log.adminId;

              return (
                <div
                  key={log._id}
                  className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#100e15]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedLog(expanded ? null : log._id)
                    }
                    className="flex w-full flex-col gap-4 p-4 text-left transition hover:bg-white/[0.025] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e9a5c8] to-[#a46bba] text-xs font-semibold text-[#21131c]">
                        {getInitials(admin?.name || admin?.email || "Unknown")}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-white">
                            {admin?.name || "Unknown administrator"}
                          </p>

                          {admin?.role && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] ${roleColor(
                                admin.role
                              )}`}
                            >
                              {formatLabel(admin.role)}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 truncate text-xs text-white/40">
                          {admin?.email || "Administrator details unavailable"}
                        </p>

                        <p className="mt-2 text-xs text-white/65">
                          {formatLabel(log.action)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                      <div className="text-left sm:text-right">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium ${targetColor(
                            log.targetType
                          )}`}
                        >
                          {formatLabel(log.targetType)}
                        </span>
                        <p className="mt-2 text-xs text-white/40">
                          {formatDateTime(log.createdAt)}
                        </p>
                      </div>

                      <span className="text-white/35">
                        {expanded ? "−" : "+"}
                      </span>
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-white/[0.07] p-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/35">
                            Audit entry ID
                          </p>
                          <p className="mt-1 break-all font-mono text-xs text-white/65">
                            {log._id}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/35">
                            Target ID
                          </p>
                          <p className="mt-1 break-all font-mono text-xs text-white/65">
                            {log.targetId || "—"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/35">
                            Administrator ID
                          </p>
                          <p className="mt-1 break-all font-mono text-xs text-white/65">
                            {admin?._id || "Unavailable"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/35">
                            Timestamp
                          </p>
                          <p className="mt-1 text-xs text-white/65">
                            {formatDateTime(log.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5">
                        <p className="mb-2 text-[11px] uppercase tracking-wide text-white/35">
                          Action details
                        </p>

                        {log.details &&
                        Object.keys(log.details).length > 0 ? (
                          <pre className="max-h-80 overflow-auto rounded-xl border border-white/[0.07] bg-black/20 p-4 text-xs leading-6 text-white/65">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        ) : (
                          <p className="rounded-xl border border-white/[0.07] bg-black/20 p-4 text-xs text-white/35">
                            No additional details recorded.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center">
          <p className="text-xs text-white/40">
            Showing {logs.length} of {pagination.total.toLocaleString("en-IN")} entries
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => {
                setExpandedLog(null);
                setPage((current) => Math.max(1, current - 1));
              }}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Previous
            </button>

            <span className="px-2 text-xs tabular-nums text-white/45">
              Page {pagination.page} of {Math.max(1, pagination.totalPages)}
            </span>

            <button
              type="button"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => {
                setExpandedLog(null);
                setPage((current) => current + 1);
              }}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
