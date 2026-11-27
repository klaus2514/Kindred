
"use client";

import { useEffect, useState } from "react";
import { adminRequest, formatDate } from "./components/admin-api";

type ActivityItem = {
  event: string;
  count: number;
};

type DashboardData = {
  totalUsers: number;
  activeUsers: number;
  dailyActiveUsers: number;
  newUsersLast7Days: number;
  activityLast30Days: ActivityItem[];
};

function StatCard({
  label,
  value,
  note,
  symbol,
}: {
  label: string;
  value: number;
  note: string;
  symbol: string;
}) {
  return (
    <div className="rounded-2xl border border-[#ece6e3] bg-white p-5 shadow-[0_3px_15px_rgba(40,25,30,0.025)]">
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm font-medium text-[#827a78]">{label}</p>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8edf2] text-lg text-[#a4446e]">
          {symbol}
        </span>
      </div>

      <p className="text-3xl font-semibold tracking-tight text-[#28232a]">
        {value.toLocaleString("en-IN")}
      </p>

      <p className="mt-2 text-xs text-[#a39a98]">{note}</p>
    </div>
  );
}

function readableEvent(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const response = await adminRequest<{
          success: boolean;
          dashboard: DashboardData;
        }>("/api/admin/dashboard");

        if (!active) return;

        if (!response.success || !response.dashboard) {
          throw new Error("Invalid dashboard response");
        }

        setDashboard(response.dashboard);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard data."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="py-24 text-center text-sm text-[#827a78]">
        Loading your dashboard...
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6">
        <p className="font-semibold text-red-700">
          Dashboard unavailable
        </p>
        <p className="mt-2 text-sm text-[#827a78]">
          {error || "No dashboard data received."}
        </p>
      </div>
    );
  }

  const activities = dashboard.activityLast30Days ?? [];

  const maxActivity = Math.max(
    1,
    ...activities.map((item) => Number(item.count || 0))
  );

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#b0527d]">
            Your workspace
          </p>

          <h1 className="text-3xl font-semibold tracking-tight text-[#28232a]">
            Good to see you.
          </h1>

          <p className="mt-2 text-sm text-[#827a78]">
            Here's what's happening across your Kindred community.
          </p>
        </div>

        <p className="text-xs text-[#a39a98]">
          Updated {formatDate(new Date())}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total members"
          value={dashboard.totalUsers}
          note="All registered accounts"
          symbol="♙"
        />

        <StatCard
          label="Active accounts"
          value={dashboard.activeUsers}
          note="Accounts not suspended"
          symbol="✓"
        />

        <StatCard
          label="Daily active"
          value={dashboard.dailyActiveUsers}
          note="Active in the last 24 hours"
          symbol="↗"
        />

        <StatCard
          label="New members"
          value={dashboard.newUsersLast7Days}
          note="Registered in the last 7 days"
          symbol="+"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-[#ece6e3] bg-white p-6">
          <div className="mb-7">
            <h2 className="text-lg font-semibold">
              Community activity
            </h2>

            <p className="mt-1 text-sm text-[#928a88]">
              Event breakdown over the last 30 days
            </p>
          </div>

          {activities.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center text-sm text-[#a39a98]">
              No activity recorded in this period yet.
            </div>
          ) : (
            <div className="space-y-5">
              {activities.map((item, index) => {
                const count = Number(item.count || 0);
                const width = Math.max(
                  2,
                  (count / maxActivity) * 100
                );

                return (
                  <div key={`${item.event}-${index}`}>
                    <div className="mb-2 flex items-center justify-between gap-4">
                      <p className="truncate text-sm font-medium text-[#514a50]">
                        {readableEvent(item.event)}
                      </p>

                      <p className="text-sm font-semibold tabular-nums">
                        {count.toLocaleString("en-IN")}
                      </p>
                    </div>

                    <div className="h-2.5 overflow-hidden rounded-full bg-[#f2eeec]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#bd5682] to-[#8b6ac2]"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#ece6e3] bg-white p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b0527d]">
            Administration
          </p>

          <h2 className="mt-3 text-xl font-semibold">
            Keep Kindred a good place to connect.
          </h2>

          <p className="mt-3 text-sm leading-6 text-[#827a78]">
            Review member accounts, monitor activity, and take action
            when community standards are not being followed.
          </p>

          <div className="mt-7 rounded-xl bg-[#faf5f7] p-4">
            <p className="text-sm font-semibold text-[#8e4166]">
              Account status
            </p>

            <p className="mt-2 text-xs leading-5 text-[#827a78]">
              Active accounts include all accounts that have not been
              suspended. Daily active members are calculated separately
              using their last activity timestamp.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
