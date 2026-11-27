
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  adminRequest,
  formatDate,
  getInitials,
} from "../components/admin-api";

type ReportStatus =
  | "pending"
  | "under_review"
  | "resolved"
  | "dismissed";

type ReportCategory =
  | "harassment"
  | "fake_profile"
  | "scam"
  | "inappropriate_content"
  | "spam"
  | "underage"
  | "other";

interface ReportPerson {
  _id?: string;
  name?: string;
  email?: string;
  image?: string;
  role?: string;
  isActive?: boolean;
  isVerified?: boolean;
}

interface ReportedPost {
  _id?: string;
  text?: string;
  visibility?: string;
  status?: string;
  createdAt?: string;
  authorId?: ReportPerson;
}

interface ReportItem {
  _id: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  reporterId?: ReportPerson;
  reportedUserId?: ReportPerson;
  assignedAdminId?: ReportPerson;
  reportedPostId?: ReportedPost | null;
}

interface ReportsResponse {
  success: boolean;
  reports: ReportItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

const statusOptions: {
  value: ReportStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All reports" },
  { value: "pending", label: "Pending" },
  { value: "under_review", label: "Under review" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
];

const categoryLabels: Record<ReportCategory, string> = {
  harassment: "Harassment",
  fake_profile: "Fake profile",
  scam: "Scam",
  inappropriate_content: "Inappropriate content",
  spam: "Spam",
  underage: "Underage",
  other: "Other",
};

function statusClasses(status: ReportStatus) {
  switch (status) {
    case "pending":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "under_review":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "resolved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "dismissed":
      return "bg-gray-100 text-gray-600 border-gray-200";
  }
}

function statusLabel(status: ReportStatus) {
  return status.replace("_", " ").replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

function personName(person?: ReportPerson) {
  return person?.name || person?.email || "Unknown";
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    ReportStatus | "all"
  >("pending");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalReports, setTotalReports] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [selectedReport, setSelectedReport] =
    useState<ReportItem | null>(null);

  const [nextStatus, setNextStatus] =
    useState<ReportStatus | null>(null);

  const [resolutionNote, setResolutionNote] = useState("");
  const [updating, setUpdating] = useState(false);
  const [actionError, setActionError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (statusFilter !== "all") {
        query.set("status", statusFilter);
      }

      const response = await adminRequest<ReportsResponse>(
        `/api/admin/reports?${query.toString()}`
      );

      setReports(response.reports || []);
      setTotalPages(response.pagination?.totalPages || 1);
      setTotalReports(response.pagination?.total || 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load reports."
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  function changeFilter(value: ReportStatus | "all") {
    setStatusFilter(value);
    setPage(1);
    setSuccessMessage("");
  }

  function openAction(
    report: ReportItem,
    status: ReportStatus
  ) {
    setSelectedReport(report);
    setNextStatus(status);
    setResolutionNote("");
    setActionError("");
  }

  function closeAction() {
    if (updating) return;

    setSelectedReport(null);
    setNextStatus(null);
    setResolutionNote("");
    setActionError("");
  }

  async function submitStatusUpdate() {
    if (!selectedReport || !nextStatus) return;

    const closing =
      nextStatus === "resolved" || nextStatus === "dismissed";

    if (closing && !resolutionNote.trim()) {
      setActionError(
        "Please provide a resolution note before closing this report."
      );
      return;
    }

    if (resolutionNote.trim().length > 1000) {
      setActionError(
        "The resolution note cannot exceed 1000 characters."
      );
      return;
    }

    setUpdating(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const body: {
        status: ReportStatus;
        resolutionNote?: string;
      } = {
        status: nextStatus,
      };

      if (closing) {
        body.resolutionNote = resolutionNote.trim();
      }

      await adminRequest(
        `/api/admin/reports/${encodeURIComponent(
          selectedReport._id
        )}/status`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      );

      setSuccessMessage(
        `Report successfully marked as ${statusLabel(nextStatus).toLowerCase()}.`
      );

      setSelectedReport(null);
      setNextStatus(null);
      setResolutionNote("");

      await loadReports();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to update report status."
      );
    } finally {
      setUpdating(false);
    }
  }

  const startItem =
    totalReports === 0 ? 0 : (page - 1) * 20 + 1;

  const endItem = Math.min(page * 20, totalReports);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b16b83]">
            Community safety
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-[#30202b]">
            Reports management
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Review member reports and take appropriate moderation
            actions.
          </p>
        </div>

        <button
          type="button"
          onClick={loadReports}
          disabled={loading}
          className="rounded-xl border border-[#eadfe1] bg-white px-4 py-2.5 text-sm font-medium text-[#543345] transition hover:bg-[#fbf5f6] disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh reports"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#eee3e5] bg-white p-5">
          <p className="text-sm text-gray-500">Reports in this view</p>
          <p className="mt-2 text-3xl font-semibold text-[#30202b]">
            {totalReports}
          </p>
        </div>

        <div className="rounded-2xl border border-[#eee3e5] bg-white p-5">
          <p className="text-sm text-gray-500">Current filter</p>
          <p className="mt-2 text-xl font-semibold text-[#30202b]">
            {statusFilter === "all"
              ? "All reports"
              : statusLabel(statusFilter)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#eee3e5] bg-white p-5">
          <p className="text-sm text-gray-500">Current page</p>
          <p className="mt-2 text-3xl font-semibold text-[#30202b]">
            {page}
            <span className="text-lg font-normal text-gray-400">
              {" "}
              / {totalPages}
            </span>
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-semibold text-[#30202b]">
            Report queue
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Select a status to filter the reports.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(event) =>
            changeFilter(
              event.target.value as ReportStatus | "all"
            )
          }
          className="rounded-xl border border-[#eadfe1] bg-white px-4 py-2.5 text-sm text-[#30202b] outline-none focus:border-[#cf7188]"
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {successMessage}
        </div>
      )}

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-[#eee3e5] bg-white p-10 text-center text-sm text-gray-500">
            Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e5d6da] bg-white px-6 py-14 text-center">
            <div className="text-3xl">♡</div>
            <h3 className="mt-3 font-semibold text-[#30202b]">
              No reports found
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              There are no reports matching this filter.
            </p>
          </div>
        ) : (
          reports.map((report) => {
            const canReview = report.status === "pending";
            const canClose = report.status === "pending" ||
              report.status === "under_review";

            return (
              <article
                key={report._id}
                className="overflow-hidden rounded-2xl border border-[#eee3e5] bg-white"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#f1e8ea] px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#fbf3f5] px-3 py-1.5 text-xs font-semibold text-[#98536b]">
                      {categoryLabels[report.category] ||
                        "Other"}
                    </span>

                    <span
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${statusClasses(
                        report.status
                      )}`}
                    >
                      {statusLabel(report.status)}
                    </span>
                  </div>

                  <p className="text-xs text-gray-400">
                    Submitted {formatDate(report.createdAt)}
                  </p>
                </div>

                <div className="space-y-5 p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Report description
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#44343d]">
                      {report.description || "No description provided."}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl bg-[#fcf8f9] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Reported by
                      </p>

                      <div className="mt-3 flex items-center gap-3">
                        {report.reporterId?.image ? (
                          <img
                            src={report.reporterId.image}
                            alt=""
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1dfe5] text-xs font-semibold text-[#8d4d64]">
                            {getInitials(report.reporterId?.name)}
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#30202b]">
                            {personName(report.reporterId)}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {report.reporterId?.email || "No email"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#fcf8f9] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Reported member
                      </p>

                      <div className="mt-3 flex items-center gap-3">
                        {report.reportedUserId?.image ? (
                          <img
                            src={report.reportedUserId.image}
                            alt=""
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1dfe5] text-xs font-semibold text-[#8d4d64]">
                            {getInitials(report.reportedUserId?.name)}
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#30202b]">
                            {personName(report.reportedUserId)}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {report.reportedUserId?.email || "No email"}
                          </p>
                        </div>
                      </div>

                      {report.reportedUserId && (
                        <p className="mt-3 text-xs text-gray-500">
                          Account:{" "}
                          {report.reportedUserId.isActive
                            ? "Active"
                            : "Suspended"}
                          {" · "}
                          {report.reportedUserId.isVerified
                            ? "Verified"
                            : "Not verified"}
                        </p>
                      )}
                    </div>
                  </div>

                  {report.reportedPostId && (
                    <div className="rounded-xl border border-[#eee3e5] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Reported post
                      </p>

                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#44343d]">
                        {report.reportedPostId.text ||
                          "This post has no text content."}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
                        <span>
                          Author:{" "}
                          {personName(report.reportedPostId.authorId)}
                        </span>
                        <span>
                          Status:{" "}
                          {report.reportedPostId.status || "Unknown"}
                        </span>
                        <span>
                          Visibility:{" "}
                          {report.reportedPostId.visibility || "Unknown"}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col justify-between gap-3 border-t border-[#f1e8ea] pt-4 sm:flex-row sm:items-center">
                    <div className="text-xs text-gray-500">
                      <p>
                        Assigned to:{" "}
                        <span className="font-medium text-[#55434d]">
                          {report.assignedAdminId
                            ? `${personName(report.assignedAdminId)}${
                                report.assignedAdminId.role
                                  ? ` (${report.assignedAdminId.role.replace(
                                      "_",
                                      " "
                                    )})`
                                  : ""
                              }`
                            : "Unassigned"}
                        </span>
                      </p>

                      {report.resolvedAt && (
                        <p className="mt-1">
                          Closed: {formatDate(report.resolvedAt)}
                        </p>
                      )}
                    </div>

                    {canClose ? (
                      <div className="flex flex-wrap gap-2">
                        {canReview && (
                          <button
                            type="button"
                            onClick={() =>
                              openAction(report, "under_review")
                            }
                            className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                          >
                            Start review
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            openAction(report, "resolved")
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          Resolve
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openAction(report, "dismissed")
                          }
                          className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-50"
                        >
                          Dismiss
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-gray-400">
                        This report is closed
                      </span>
                    )}
                  </div>

                  {report.resolutionNote && (
                    <div className="rounded-xl bg-gray-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Resolution note
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                        {report.resolutionNote}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {!loading && totalReports > 0 && (
        <div className="flex flex-col justify-between gap-3 border-t border-[#eee3e5] pt-4 sm:flex-row sm:items-center">
          <p className="text-sm text-gray-500">
            Showing {startItem}–{endItem} of {totalReports} reports
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-[#eadfe1] px-4 py-2 text-sm font-medium text-[#543345] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="px-2 text-sm text-gray-500">
              {page} / {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-[#eadfe1] px-4 py-2 text-sm font-medium text-[#543345] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {selectedReport && nextStatus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAction();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-action-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#b16b83]">
                  Report moderation
                </p>
                <h2
                  id="report-action-title"
                  className="mt-2 text-xl font-semibold text-[#30202b]"
                >
                  {nextStatus === "under_review"
                    ? "Start reviewing report"
                    : nextStatus === "resolved"
                      ? "Resolve report"
                      : "Dismiss report"}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeAction}
                disabled={updating}
                aria-label="Close dialog"
                className="rounded-lg px-2 py-1 text-xl text-gray-400 hover:bg-gray-100"
              >
                ×
              </button>
            </div>

            <p className="mt-3 text-sm leading-6 text-gray-500">
              {nextStatus === "under_review"
                ? "This report will be assigned to your admin account and marked as under review."
                : "This action will close the report. Add a clear note explaining the decision."}
            </p>

            {nextStatus !== "under_review" && (
              <div className="mt-5">
                <label
                  htmlFor="resolution-note"
                  className="mb-2 block text-sm font-medium text-[#30202b]"
                >
                  Resolution note
                </label>

                <textarea
                  id="resolution-note"
                  value={resolutionNote}
                  onChange={(event) =>
                    setResolutionNote(event.target.value)
                  }
                  rows={4}
                  maxLength={1000}
                  placeholder="Explain the moderation decision..."
                  className="w-full resize-y rounded-xl border border-[#eadfe1] px-4 py-3 text-sm text-[#30202b] outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
                />

                <p className="mt-1 text-right text-xs text-gray-400">
                  {resolutionNote.length}/1000
                </p>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {actionError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeAction}
                disabled={updating}
                className="rounded-xl border border-[#eadfe1] px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={submitStatusUpdate}
                disabled={updating}
                className="rounded-xl bg-[#30202b] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#543345] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {updating
                  ? "Updating..."
                  : nextStatus === "under_review"
                    ? "Start review"
                    : nextStatus === "resolved"
                      ? "Confirm resolution"
                      : "Confirm dismissal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
