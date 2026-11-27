
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  adminRequest,
  formatDate,
} from "../components/admin-api";

type PeriodDays = 7 | 30 | 90 | 365;

type ReportStatuses = {
  pending: number;
  under_review: number;
  resolved: number;
  dismissed: number;
};

type PostStatuses = {
  active: number;
  hidden: number;
  deleted: number;
};

type DailyReport = {
  date: string;
  count: number;
};

type ModerationAction = {
  action: string;
  targetType: string;
  count: number;
};

type StaffActivity = {
  adminId: string;
  name?: string;
  email?: string;
  role?: string;
  totalActions: number;
  postsAffected: number;
  reportsAffected: number;
};

type AnalyticsResponse = {
  success: boolean;
  period: {
    days: number;
    startDate: string;
    endDate: string;
  };
  reports: {
    received: number;
    byStatus: ReportStatuses;
    resolvedDuringPeriod: number;
    dismissedDuringPeriod: number;
    totalClosedDuringPeriod: number;
    averageResolutionHours: number;
  };
  posts: {
    currentStatus: PostStatuses;
    total: number;
  };
  trends: {
    dailyReports: DailyReport[];
  };
  moderation: {
    totalActions: number;
    actions: ModerationAction[];
    staffActivity: StaffActivity[];
  };
};

const periods: PeriodDays[] = [7, 30, 90, 365];

const emptyAnalytics: AnalyticsResponse = {
  success: true,
  period: {
    days: 30,
    startDate: "",
    endDate: "",
  },
  reports: {
    received: 0,
    byStatus: {
      pending: 0,
      under_review: 0,
      resolved: 0,
      dismissed: 0,
    },
    resolvedDuringPeriod: 0,
    dismissedDuringPeriod: 0,
    totalClosedDuringPeriod: 0,
    averageResolutionHours: 0,
  },
  posts: {
    currentStatus: {
      active: 0,
      hidden: 0,
      deleted: 0,
    },
    total: 0,
  },
  trends: {
    dailyReports: [],
  },
  moderation: {
    totalActions: 0,
    actions: [],
    staffActivity: [],
  },
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN").format(value || 0);
}

function formatHours(hours: number) {
  if (!Number.isFinite(hours) || hours <= 0) return "—";

  if (hours < 1) {
    return `${Math.round(hours * 60)} min`;
  }

  if (hours < 24) {
    return `${hours.toFixed(1)} hrs`;
  }

  const days = hours / 24;
  return `${days.toFixed(1)} days`;
}

function formatLabel(value: string) {
  return value
    .replace(/[._-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function percentage(value: number, total: number) {
  if (!total || value <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function StatCard({
  label,
  value,
  description,
  icon,
}: {
  label: string;
  value: string | number;
  description: string;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#17151d] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-white/50">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {value}
          </p>
          <p className="mt-2 text-xs text-white/40">{description}</p>
        </div>

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.06] text-xl">
          {icon}
        </div>
      </div>
    </div>
  );
}

function ProgressRow({
  label,
  value,
  total,
  color,
}: {
  label: string;
  value: number;
  total: number;
  color: string;
}) {
  const width = percentage(value, total);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-white/70">{label}</span>
        <span className="font-medium tabular-nums text-white">
          {formatNumber(value)}
          <span className="ml-2 text-xs text-white/35">{width}%</span>
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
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
      <div className="mb-6">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {description && (
          <p className="mt-1 text-sm text-white/40">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export default function ModerationAnalyticsPage() {
  const [days, setDays] = useState<PeriodDays>(30);
  const [analytics, setAnalytics] =
    useState<AnalyticsResponse>(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = (await adminRequest(
        `/api/admin/moderation/analytics?days=${days}`
      )) as AnalyticsResponse;

      if (!response?.success) {
        throw new Error("Unable to load moderation analytics");
      }

      setAnalytics(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading analytics"
      );
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const dailyReports = analytics.trends?.dailyReports ?? [];

  const maxDailyReports = useMemo(
    () => Math.max(1, ...dailyReports.map((item) => item.count)),
    [dailyReports]
  );

  const reportStatuses = analytics.reports?.byStatus ?? emptyAnalytics.reports.byStatus;
  const postStatuses = analytics.posts?.currentStatus ?? emptyAnalytics.posts.currentStatus;

  const statusRows = [
    {
      label: "Pending",
      value: reportStatuses.pending,
      color: "bg-amber-400",
    },
    {
      label: "Under review",
      value: reportStatuses.under_review,
      color: "bg-sky-400",
    },
    {
      label: "Resolved",
      value: reportStatuses.resolved,
      color: "bg-emerald-400",
    },
    {
      label: "Dismissed",
      value: reportStatuses.dismissed,
      color: "bg-white/40",
    },
  ];

  const postRows = [
    {
      label: "Active",
      value: postStatuses.active,
      color: "bg-emerald-400",
    },
    {
      label: "Hidden",
      value: postStatuses.hidden,
      color: "bg-amber-400",
    },
    {
      label: "Deleted",
      value: postStatuses.deleted,
      color: "bg-rose-400",
    },
  ];

  return (
    <div className="min-h-full space-y-6 text-white">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-[#e9a5c8]">ADMINISTRATION</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Moderation analytics
          </h1>
          <p className="mt-2 text-sm text-white/45">
            Monitor reports, content moderation and staff activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/10 bg-[#17151d] p-1">
            {periods.map((period) => (
              <button
                key={period}
                type="button"
                onClick={() => setDays(period)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                  days === period
                    ? "bg-[#e9a5c8] text-[#21131c]"
                    : "text-white/55 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                {period}D
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="rounded-xl border border-white/10 bg-[#17151d] px-4 py-3 text-sm text-white/75 transition hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-4 sm:flex-row sm:items-center">
          <p className="text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="text-sm font-medium text-rose-200 hover:text-white"
          >
            Try again
          </button>
        </div>
      )}

      {loading && !analytics.period.startDate ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl border border-white/10 bg-[#17151d]"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Reports received"
              value={formatNumber(analytics.reports.received)}
              description={`In the last ${days} days`}
              icon="📥"
            />
            <StatCard
              label="Reports closed"
              value={formatNumber(analytics.reports.totalClosedDuringPeriod)}
              description={`${formatNumber(analytics.reports.resolvedDuringPeriod)} resolved · ${formatNumber(analytics.reports.dismissedDuringPeriod)} dismissed`}
              icon="✓"
            />
            <StatCard
              label="Average resolution time"
              value={formatHours(analytics.reports.averageResolutionHours)}
              description="Across reports closed in this period"
              icon="⏱"
            />
            <StatCard
              label="Moderation actions"
              value={formatNumber(analytics.moderation.totalActions)}
              description={`Post and report actions in ${days} days`}
              icon="🛡"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <SectionCard
              title="Report status breakdown"
              description={`Reports received during the selected ${days}-day period`}
            >
              <div className="space-y-5">
                {statusRows.map((item) => (
                  <ProgressRow
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    total={analytics.reports.received}
                    color={item.color}
                  />
                ))}

                {analytics.reports.received === 0 && (
                  <p className="py-5 text-center text-sm text-white/35">
                    No reports received during this period.
                  </p>
                )}
              </div>
            </SectionCard>

            <SectionCard
              title="Current post status"
              description="Current status of all posts, independent of the selected period"
            >
              <div className="mb-6 flex items-end justify-between">
                <div>
                  <p className="text-3xl font-semibold">
                    {formatNumber(analytics.posts.total)}
                  </p>
                  <p className="mt-1 text-xs text-white/40">Total posts</p>
                </div>
                <p className="text-xs text-white/35">All-time snapshot</p>
              </div>

              <div className="space-y-5">
                {postRows.map((item) => (
                  <ProgressRow
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    total={analytics.posts.total}
                    color={item.color}
                  />
                ))}
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="Daily report trend"
            description={`Reports received per day over the last ${days} days`}
          >
            {dailyReports.length === 0 ? (
              <div className="py-10 text-center text-sm text-white/35">
                No daily report data available for this period.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex h-52 items-end gap-1.5 overflow-x-auto pb-2">
                  {dailyReports.map((item) => {
                    const height = Math.max(
                      item.count > 0 ? 4 : 0,
                      (item.count / maxDailyReports) * 100
                    );

                    return (
                      <div
                        key={item.date}
                        className="group flex h-full min-w-[12px] flex-1 flex-col items-center justify-end"
                        title={`${item.date}: ${item.count} reports`}
                      >
                        <span className="mb-1 text-[10px] text-white/50 opacity-0 transition group-hover:opacity-100">
                          {item.count}
                        </span>
                        <div
                          className="w-full max-w-8 rounded-t-md bg-gradient-to-t from-[#b45c91] to-[#edacd0] transition-opacity group-hover:opacity-80"
                          style={{ height: `${height}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-between border-t border-white/[0.07] pt-3 text-[11px] text-white/35">
                  <span>{dailyReports[0]?.date}</span>
                  <span>{dailyReports[dailyReports.length - 1]?.date}</span>
                </div>
              </div>
            )}
          </SectionCard>

          <div className="grid gap-5 xl:grid-cols-2">
            <SectionCard
              title="Moderation actions"
              description="Actions grouped by action type and resource"
            >
              {analytics.moderation.actions.length === 0 ? (
                <p className="py-8 text-center text-sm text-white/35">
                  No moderation actions recorded during this period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[360px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-xs text-white/40">
                        <th className="pb-3 font-medium">Action</th>
                        <th className="pb-3 font-medium">Resource</th>
                        <th className="pb-3 text-right font-medium">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.moderation.actions.map((item, index) => (
                        <tr
                          key={`${item.action}-${item.targetType}-${index}`}
                          className="border-b border-white/[0.06] last:border-0"
                        >
                          <td className="py-4 pr-3 text-white/80">
                            {formatLabel(item.action)}
                          </td>
                          <td className="py-4 pr-3 text-white/50">
                            {formatLabel(item.targetType)}
                          </td>
                          <td className="py-4 text-right font-semibold tabular-nums text-white">
                            {formatNumber(item.count)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Staff activity"
              description="Administrator moderation activity during this period"
            >
              {analytics.moderation.staffActivity.length === 0 ? (
                <p className="py-8 text-center text-sm text-white/35">
                  No staff moderation activity recorded during this period.
                </p>
              ) : (
                <div className="space-y-4">
                  {analytics.moderation.staffActivity.map((staff) => (
                    <div
                      key={staff.adminId}
                      className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-4 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {staff.name || "Unknown administrator"}
                        </p>
                        <p className="mt-1 truncate text-xs text-white/40">
                          {staff.email || "No email available"}
                        </p>
                        <p className="mt-1 text-xs text-[#e9a5c8]">
                          {formatLabel(staff.role || "staff")}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-lg font-semibold tabular-nums text-white">
                          {formatNumber(staff.totalActions)}
                        </p>
                        <p className="mt-1 text-[11px] text-white/40">
                          {formatNumber(staff.postsAffected)} posts ·{" "}
                          {formatNumber(staff.reportsAffected)} reports
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>

          <div className="text-xs text-white/30">
            {analytics.period.startDate && analytics.period.endDate && (
              <p>
                Period: {formatDate(analytics.period.startDate)} –{" "}
                {formatDate(analytics.period.endDate)}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
