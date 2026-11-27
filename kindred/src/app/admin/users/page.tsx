
"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { adminRequest, formatDate, getInitials } from "../components/admin-api";

type Member = {
  _id: string;
  name: string;
  email: string;
  image?: string;
  createdAt?: string;
  lastActiveAt?: string;
  isActive: boolean;
  isVerified?: boolean;
  onboardingCompleted?: boolean;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  pages: number;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<Member[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (search.trim()) params.set("search", search.trim());

      const response = await adminRequest<any>(
        `/api/admin/users?${params.toString()}`
      );

      const data = response.data ?? response;
      const resultUsers = Array.isArray(data.users) ? data.users : [];
      const resultPagination = data.pagination ?? {};

      setUsers(resultUsers);
      setPagination({
        page: Number(resultPagination.page ?? page),
        limit: Number(resultPagination.limit ?? 20),
        total: Number(resultPagination.total ?? resultPagination.totalUsers ?? resultUsers.length),
        pages: Math.max(
          1,
          Number(resultPagination.pages ?? resultPagination.totalPages ?? 1)
        ),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load members."
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  return (
    <div className="space-y-7">
      <section>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#b0527d]">
          Community
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Member management
        </h1>
        <p className="mt-2 text-sm text-[#827a78]">
          Find and review registered Kindred members.
        </p>
      </section>

      <section className="rounded-2xl border border-[#ece6e3] bg-white p-5">
        <form
          onSubmit={handleSearch}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by member name or email..."
            className="min-w-0 flex-1 rounded-xl border border-[#e9e3e0] bg-[#fdfcfb] px-4 py-3 text-sm outline-none transition placeholder:text-[#aaa1a0] focus:border-[#bd5682] focus:ring-2 focus:ring-[#bd5682]/10"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#29232b] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#493542]"
          >
            Search members
          </button>
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setPage(1);
              }}
              className="rounded-xl border border-[#e9e3e0] px-5 py-3 text-sm font-medium text-[#77716f] hover:bg-[#f8f6f4]"
            >
              Clear
            </button>
          )}
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-[#928a88]">
          <span>
            {pagination.total.toLocaleString("en-IN")} members found
          </span>
          <span>Page {pagination.page} of {pagination.pages}</span>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#ece6e3] bg-white">
        {error && (
          <div className="border-b border-red-100 bg-red-50 px-5 py-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-[#faf8f6] text-[11px] uppercase tracking-[0.12em] text-[#928a88]">
              <tr>
                <th className="px-6 py-4 font-semibold">Member</th>
                <th className="px-6 py-4 font-semibold">Joined</th>
                <th className="px-6 py-4 font-semibold">Last active</th>
                <th className="px-6 py-4 font-semibold">Profile</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 text-right font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#f0ece9]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-sm text-[#928a88]">
                    Loading members...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-sm text-[#928a88]">
                    No members found.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user._id} className="transition hover:bg-[#fdfbfa]">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {user.image ? (
                          <img
                            src={user.image}
                            alt=""
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f2e7ed] text-xs font-semibold text-[#a4446e]">
                            {getInitials(user.name)}
                          </div>
                        )}
                        <div>
                          <p className="text-sm font-semibold text-[#302a30]">
                            {user.name || "Unnamed member"}
                          </p>
                          <p className="mt-0.5 text-xs text-[#928a88]">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-sm text-[#77716f]">
                      {formatDate(user.createdAt)}
                    </td>

                    <td className="px-6 py-4 text-sm text-[#77716f]">
                      {formatDate(user.lastActiveAt)}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          user.onboardingCompleted
                            ? "bg-[#edf6ef] text-[#39754b]"
                            : "bg-[#f5f0e8] text-[#92713d]"
                        }`}
                      >
                        {user.onboardingCompleted ? "Complete" : "Incomplete"}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-2 text-xs font-medium ${
                          user.isActive ? "text-[#39754b]" : "text-red-600"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            user.isActive ? "bg-[#55a66d]" : "bg-red-500"
                          }`}
                        />
                        {user.isActive ? "Active" : "Suspended"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-right">
                      <Link
                        href={`/admin/users/${user._id}`}
                        className="text-sm font-semibold text-[#a4446e] hover:text-[#74344f]"
                      >
                        View details →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#f0ece9] px-5 py-4">
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="rounded-lg border border-[#e9e3e0] px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>

          <span className="text-xs text-[#928a88]">
            {pagination.total === 0
              ? "No results"
              : `${(page - 1) * pagination.limit + 1}–${Math.min(
                  page * pagination.limit,
                  pagination.total
                )} of ${pagination.total}`}
          </span>

          <button
            disabled={page >= pagination.pages || loading}
            onClick={() => setPage((current) => current + 1)}
            className="rounded-lg border border-[#e9e3e0] px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}
