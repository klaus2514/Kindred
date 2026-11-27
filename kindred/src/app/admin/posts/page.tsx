
"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  adminRequest,
  formatDate,
  getInitials,
} from "../components/admin-api";

type PostStatus = "active" | "hidden" | "deleted";
type ModerationAction = "hide" | "restore" | "remove";

type PostAuthor = {
  _id: string;
  name?: string;
  email?: string;
  image?: string;
  isVerified?: boolean;
};

type Post = {
  _id: string;
  text?: string;
  authorId?: PostAuthor | null;
  status: PostStatus;
  createdAt?: string;
  updatedAt?: string;
};

type PostCounts = {
  active: number;
  hidden: number;
  deleted: number;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
};

const emptyCounts: PostCounts = {
  active: 0,
  hidden: 0,
  deleted: 0,
};

const emptyPagination: Pagination = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
};

function statusLabel(status: PostStatus) {
  const labels: Record<PostStatus, string> = {
    active: "Active",
    hidden: "Hidden",
    deleted: "Removed",
  };

  return labels[status];
}

function StatusBadge({ status }: { status: PostStatus }) {
  const styles: Record<PostStatus, string> = {
    active: "bg-[#edf6ef] text-[#39754b]",
    hidden: "bg-[#fff5e8] text-[#99703a]",
    deleted: "bg-red-50 text-red-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {statusLabel(status)}
    </span>
  );
}

function CountCard({
  label,
  count,
  symbol,
}: {
  label: string;
  count: number;
  symbol: string;
}) {
  return (
    <div className="rounded-2xl border border-[#ece6e3] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-[#827a78]">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f8edf2] text-lg text-[#a4446e]">
          {symbol}
        </span>
      </div>

      <p className="mt-4 text-3xl font-semibold tracking-tight text-[#28232a]">
        {count.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

export default function AdminPostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [counts, setCounts] = useState<PostCounts>(emptyCounts);
  const [pagination, setPagination] =
    useState<Pagination>(emptyPagination);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PostStatus | "all">("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [selectedAction, setSelectedAction] =
    useState<ModerationAction | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (status !== "all") {
        params.set("status", status);
      }

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await adminRequest<{
        success: boolean;
        posts: Post[];
        counts: PostCounts;
        pagination: Pagination;
      }>(`/api/admin/posts?${params.toString()}`);

      if (!response.success) {
        throw new Error("Unable to retrieve posts.");
      }

      setPosts(Array.isArray(response.posts) ? response.posts : []);
      setCounts(response.counts ?? emptyCounts);
      setPagination(response.pagination ?? emptyPagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load posts."
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function openModeration(post: Post, action: ModerationAction) {
    setSelectedPost(post);
    setSelectedAction(action);
    setReason("");
    setActionMessage("");
    setActionError(false);
  }

  function closeModeration() {
    if (saving) return;

    setSelectedPost(null);
    setSelectedAction(null);
    setReason("");
    setActionMessage("");
    setActionError(false);
  }

  async function handleModeration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPost || !selectedAction) return;

    const trimmedReason = reason.trim();

    if (trimmedReason.length < 5 || trimmedReason.length > 1000) {
      setActionError(true);
      setActionMessage(
        "The reason must contain between 5 and 1000 characters."
      );
      return;
    }

    setSaving(true);
    setActionMessage("");
    setActionError(false);

    try {
      const response = await adminRequest<{
        success: boolean;
        message: string;
        post: Post;
        auditLogged: boolean;
      }>(
        `/api/admin/posts/${encodeURIComponent(selectedPost._id)}/moderation`,
        {
          method: "PATCH",
          body: JSON.stringify({
            action: selectedAction,
            reason: trimmedReason,
          }),
        }
      );

      if (!response.success) {
        throw new Error("The moderation action could not be completed.");
      }

      const message = response.message || "Moderation action completed.";

      setSelectedPost(null);
      setSelectedAction(null);
      setReason("");

      setActionError(false);
      setActionMessage(
        response.auditLogged
          ? message
          : `${message}. Warning: the audit log could not be recorded.`
      );

      await loadPosts();
    } catch (err) {
      setActionError(true);
      setActionMessage(
        err instanceof Error
          ? err.message
          : "Unable to complete moderation action."
      );
    } finally {
      setSaving(false);
    }
  }

  const actionDescriptions: Record<ModerationAction, string> = {
    hide: "This post will be hidden from the active community feed. It can be restored later.",
    restore: "This post will become active and visible in the community again.",
    remove: "This post will be marked as removed. This action cannot be reversed through the current moderation controller.",
  };

  const actionTitles: Record<ModerationAction, string> = {
    hide: "Hide this post?",
    restore: "Restore this post?",
    remove: "Remove this post?",
  };

  const actionButtonLabels: Record<ModerationAction, string> = {
    hide: "Confirm hide",
    restore: "Confirm restore",
    remove: "Confirm removal",
  };

  const actionButtonStyles: Record<ModerationAction, string> = {
    hide: "bg-[#29232b] hover:bg-[#493542]",
    restore: "bg-[#39754b] hover:bg-[#2e603d]",
    remove: "bg-red-600 hover:bg-red-700",
  };

  return (
    <div className="space-y-7">
      <section>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#b0527d]">
          Community safety
        </p>

        <h1 className="text-3xl font-semibold tracking-tight text-[#28232a]">
          Post moderation
        </h1>

        <p className="mt-2 text-sm text-[#827a78]">
          Review community posts and take action when content violates
          Kindred's community standards.
        </p>
      </section>

      {actionMessage && !selectedPost && (
        <div
          className={`rounded-xl border px-5 py-4 text-sm ${
            actionError
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-[#d9eadd] bg-[#edf6ef] text-[#39754b]"
          }`}
        >
          {actionMessage}
          <button
            type="button"
            onClick={() => setActionMessage("")}
            className="ml-3 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <CountCard
          label="Active posts"
          count={counts.active}
          symbol="▤"
        />
        <CountCard
          label="Hidden posts"
          count={counts.hidden}
          symbol="◷"
        />
        <CountCard
          label="Removed posts"
          count={counts.deleted}
          symbol="⊘"
        />
      </section>

      <section className="rounded-2xl border border-[#ece6e3] bg-white p-5">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 lg:flex-row">
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            maxLength={150}
            placeholder="Search post content, member name or email..."
            className="min-w-0 flex-1 rounded-xl border border-[#e9e3e0] bg-[#fdfcfb] px-4 py-3 text-sm outline-none transition placeholder:text-[#aaa1a0] focus:border-[#bd5682] focus:ring-2 focus:ring-[#bd5682]/10"
          />

          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as PostStatus | "all");
              setPage(1);
            }}
            className="rounded-xl border border-[#e9e3e0] bg-[#fdfcfb] px-4 py-3 text-sm outline-none focus:border-[#bd5682]"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="hidden">Hidden</option>
            <option value="deleted">Removed</option>
          </select>

          <button
            type="submit"
            className="rounded-xl bg-[#29232b] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#493542]"
          >
            Search posts
          </button>

          {(search || status !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setStatus("all");
                setPage(1);
              }}
              className="rounded-xl border border-[#e9e3e0] px-5 py-3 text-sm font-medium text-[#77716f] hover:bg-[#f8f6f4]"
            >
              Clear
            </button>
          )}
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#928a88]">
          <span>
            {pagination.total.toLocaleString("en-IN")} posts found
          </span>
          <span>
            Page {pagination.page} of {Math.max(1, pagination.totalPages)}
          </span>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={loadPosts}
            className="ml-3 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <section className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-[#ece6e3] bg-white py-20 text-center text-sm text-[#928a88]">
            Loading community posts...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-[#ece6e3] bg-white py-20 text-center">
            <p className="text-lg font-semibold text-[#403941]">
              No posts found
            </p>
            <p className="mt-2 text-sm text-[#928a88]">
              Try changing your search or status filter.
            </p>
          </div>
        ) : (
          posts.map((post) => {
            const author =
              post.authorId && typeof post.authorId === "object"
                ? post.authorId
                : null;

            return (
              <article
                key={post._id}
                className="rounded-2xl border border-[#ece6e3] bg-white p-5 md:p-6"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex min-w-0 items-center gap-3">
                    {author?.image ? (
                      <img
                        src={author.image}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f2e7ed] text-sm font-semibold text-[#a4446e]">
                        {getInitials(author?.name)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[#302a30]">
                          {author?.name || "Unknown member"}
                        </p>
                        {author?.isVerified && (
                          <span className="rounded-full bg-[#edf6ef] px-2 py-0.5 text-[10px] font-semibold text-[#39754b]">
                            Verified
                          </span>
                        )}
                      </div>

                      <p className="truncate text-xs text-[#928a88]">
                        {author?.email || "Author information unavailable"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <StatusBadge status={post.status} />
                    <span className="text-xs text-[#a39a98]">
                      {formatDate(post.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="mt-5 rounded-xl bg-[#faf8f6] p-5">
                  <p className="whitespace-pre-wrap break-words text-sm leading-7 text-[#514a50]">
                    {post.text || "This post has no text content."}
                  </p>
                </div>

                <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <p className="text-xs text-[#aaa1a0]">
                    Post ID: {post._id}
                  </p>

                  {post.status !== "deleted" && (
                    <div className="flex flex-wrap gap-2">
                      {post.status === "active" && (
                        <button
                          type="button"
                          onClick={() => openModeration(post, "hide")}
                          className="rounded-lg border border-[#e9e3e0] px-4 py-2 text-xs font-semibold text-[#655c62] transition hover:border-[#d9b8c8] hover:bg-[#faf5f7] hover:text-[#a4446e]"
                        >
                          Hide post
                        </button>
                      )}

                      {post.status === "hidden" && (
                        <button
                          type="button"
                          onClick={() => openModeration(post, "restore")}
                          className="rounded-lg border border-[#d9eadd] px-4 py-2 text-xs font-semibold text-[#39754b] transition hover:bg-[#edf6ef]"
                        >
                          Restore post
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openModeration(post, "remove")}
                        className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                      >
                        Remove post
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="flex items-center justify-between rounded-2xl border border-[#ece6e3] bg-white px-5 py-4">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => setPage((current) => Math.max(1, current - 1))}
          className="rounded-lg border border-[#e9e3e0] px-4 py-2 text-sm font-medium transition hover:bg-[#f8f6f4] disabled:cursor-not-allowed disabled:opacity-40"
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
          type="button"
          disabled={!pagination.hasNextPage || loading}
          onClick={() => setPage((current) => current + 1)}
          className="rounded-lg border border-[#e9e3e0] px-4 py-2 text-sm font-medium transition hover:bg-[#f8f6f4] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </section>

      {selectedPost && selectedAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="moderation-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="moderation-title"
                  className="text-xl font-semibold text-[#302a30]"
                >
                  {actionTitles[selectedAction]}
                </h2>

                <p className="mt-2 text-sm leading-6 text-[#827a78]">
                  {actionDescriptions[selectedAction]}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModeration}
                disabled={saving}
                aria-label="Close dialog"
                className="rounded-lg px-2 py-1 text-xl text-[#928a88] hover:bg-[#f8f6f4] disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <div className="mt-5 rounded-xl bg-[#faf8f6] p-4">
              <p className="text-xs font-semibold text-[#928a88]">
                Selected post
              </p>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm text-[#514a50]">
                {selectedPost.text || "No text content"}
              </p>
            </div>

            <form onSubmit={handleModeration} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="moderation-reason"
                  className="mb-2 block text-sm font-semibold text-[#403941]"
                >
                  Reason for moderation
                </label>

                <textarea
                  id="moderation-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  minLength={5}
                  maxLength={1000}
                  required
                  placeholder="Explain why this moderation action is being taken..."
                  className="w-full resize-y rounded-xl border border-[#e9e3e0] bg-[#fdfcfb] p-4 text-sm outline-none transition focus:border-[#bd5682] focus:ring-2 focus:ring-[#bd5682]/10"
                />

                <p className="mt-2 text-right text-xs text-[#a39a98]">
                  {reason.length}/1000 characters
                </p>
              </div>

              {actionError && actionMessage && (
                <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {actionMessage}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModeration}
                  disabled={saving}
                  className="rounded-xl border border-[#e9e3e0] px-5 py-3 text-sm font-medium text-[#655c62] hover:bg-[#f8f6f4] disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || reason.trim().length < 5}
                  className={`rounded-xl px-5 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${actionButtonStyles[selectedAction]}`}
                >
                  {saving ? "Processing..." : actionButtonLabels[selectedAction]}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
