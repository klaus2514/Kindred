
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  adminRequest,
  formatDate,
  getInitials,
} from "../../components/admin-api";

type Member = {
  _id: string;
  name: string;
  email: string;
  image?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  photos?: Array<{
    _id?: string;
    url?: string;
    isPrimary?: boolean;
  }>;
  communities?: string[];
  communityVisibility?: boolean;
  datingIntentions?: string[];
  interests?: string[];
  preferredAgeRange?: {
    min?: number;
    max?: number;
  };
  onboardingStep?: number;
  onboardingCompleted?: boolean;
  isActive: boolean;
  isVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastActiveAt?: string;
};

type Activity = {
  _id?: string;
  eventType: string;
  targetType?: string;
  targetId?: string;
  createdAt?: string;
};

function humanize(value?: string) {
  if (!value) return "—";

  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Info({
  label,
  value,
}: {
  label: string;
  value?: string | number;
}) {
  return (
    <div>
      <p className="text-xs text-[#a39a98]">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-[#403941]">
        {value === undefined || value === "" ? "—" : value}
      </p>
    </div>
  );
}

export default function AdminUserDetailsPage() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params.userId;

  const [user, setUser] = useState<Member | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showModeration, setShowModeration] = useState(false);
  const [reason, setReason] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await adminRequest<any>(
        `/api/admin/users/${encodeURIComponent(userId)}`
      );

      const data = response.data ?? response;

      setUser(data.user ?? data.member ?? null);
      setActivities(
        Array.isArray(data.activities)
          ? data.activities
          : Array.isArray(data.activity)
            ? data.activity
            : []
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this member."
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) loadDetails();
  }, [userId, loadDetails]);

  async function handleStatusChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) return;

    const action = user.isActive ? "suspend" : "reactivate";

    if (reason.trim().length < 5) {
      setActionMessage("Please provide a reason of at least 5 characters.");
      return;
    }

    if (reason.trim().length > 500) {
      setActionMessage("The reason cannot exceed 500 characters.");
      return;
    }

    setSavingStatus(true);
    setActionMessage("");

    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          action,
          reason: reason.trim(),
        }),
      });

      setShowModeration(false);
      setReason("");
      setActionMessage(
        action === "suspend"
          ? "Member account suspended successfully."
          : "Member account reactivated successfully."
      );

      await loadDetails();
    } catch (err) {
      setActionMessage(
        err instanceof Error
          ? err.message
          : "Unable to update this account."
      );
    } finally {
      setSavingStatus(false);
    }
  }

  if (loading) {
    return (
      <div className="py-24 text-center text-sm text-[#827a78]">
        Loading member details...
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="rounded-2xl border border-[#ece6e3] bg-white p-7">
        <p className="font-semibold text-[#302a30]">
          Unable to load member
        </p>
        <p className="mt-2 text-sm text-[#827a78]">
          {error || "The requested member could not be found."}
        </p>
        <Link
          href="/admin/users"
          className="mt-5 inline-block text-sm font-semibold text-[#a4446e]"
        >
          ← Back to members
        </Link>
      </div>
    );
  }

  const location = [
    user.location?.city,
    user.location?.country,
  ].filter(Boolean).join(", ");

  return (
    <div className="space-y-7">
      <Link
        href="/admin/users"
        className="inline-flex text-sm font-medium text-[#a4446e] hover:text-[#74344f]"
      >
        ← Back to members
      </Link>

      <section className="rounded-2xl border border-[#ece6e3] bg-white p-6 md:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            {user.image ? (
              <img
                src={user.image}
                alt=""
                className="h-20 w-20 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#f2e7ed] text-xl font-semibold text-[#a4446e]">
                {getInitials(user.name)}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {user.name || "Unnamed member"}
                </h1>
                {user.isVerified && (
                  <span className="rounded-full bg-[#edf6ef] px-2.5 py-1 text-[10px] font-semibold text-[#39754b]">
                    Verified
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-[#827a78]">{user.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    user.isActive
                      ? "bg-[#edf6ef] text-[#39754b]"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {user.isActive ? "Active account" : "Suspended account"}
                </span>
                <span className="text-xs text-[#a39a98]">
                  Member since {formatDate(user.createdAt)}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              setActionMessage("");
              setShowModeration(true);
            }}
            className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${
              user.isActive
                ? "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                : "bg-[#29232b] text-white hover:bg-[#493542]"
            }`}
          >
            {user.isActive ? "Suspend account" : "Reactivate account"}
          </button>
        </div>

        {actionMessage && (
          <p className="mt-5 rounded-xl bg-[#f8f5f3] px-4 py-3 text-sm text-[#655c62]">
            {actionMessage}
          </p>
        )}
      </section>

      {showModeration && (
        <section className="rounded-2xl border border-[#e9d7df] bg-white p-6">
          <h2 className="text-lg font-semibold">
            {user.isActive ? "Suspend this account?" : "Reactivate this account?"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#827a78]">
            {user.isActive
              ? "The member will no longer be able to use their account while it is suspended."
              : "This will restore the member's ability to access their account."}
            {" "}Please provide a reason for the audit record.
          </p>

          <form onSubmit={handleStatusChange} className="mt-5 space-y-4">
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={5}
              maxLength={500}
              required
              rows={3}
              placeholder="Enter the reason for this action..."
              className="w-full rounded-xl border border-[#e9e3e0] bg-[#fdfcfb] p-4 text-sm outline-none focus:border-[#bd5682] focus:ring-2 focus:ring-[#bd5682]/10"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#a39a98]">
                {reason.length}/500 characters
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowModeration(false);
                    setReason("");
                    setActionMessage("");
                  }}
                  className="rounded-xl border border-[#e9e3e0] px-5 py-2.5 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStatus || reason.trim().length < 5}
                  className="rounded-xl bg-[#29232b] px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingStatus
                    ? "Processing..."
                    : user.isActive
                      ? "Confirm suspension"
                      : "Confirm reactivation"}
                </button>
              </div>
            </div>

            {actionMessage && (
              <p className="text-sm text-red-600">{actionMessage}</p>
            )}
          </form>
        </section>
      )}

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-[#ece6e3] bg-white p-6">
          <h2 className="mb-6 text-lg font-semibold">Personal information</h2>
          <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
            <Info label="Email address" value={user.email} />
            <Info label="Date of birth" value={user.dateOfBirth ? formatDate(user.dateOfBirth).split(",")[0] : "—"} />
            <Info label="Gender" value={user.gender} />
            <Info label="Location" value={location} />
            <Info label="Last active" value={formatDate(user.lastActiveAt)} />
            <Info label="Last profile update" value={formatDate(user.updatedAt)} />
            <Info
              label="Onboarding"
              value={user.onboardingCompleted ? "Completed" : `Step ${user.onboardingStep ?? 0}`}
            />
            <Info
              label="Verified"
              value={user.isVerified ? "Yes" : "No"}
            />
          </div>

          <div className="mt-7 border-t border-[#f0ece9] pt-5">
            <p className="text-xs text-[#a39a98]">About</p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#514a50]">
              {user.bio || "No bio provided."}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#ece6e3] bg-white p-6">
          <h2 className="mb-6 text-lg font-semibold">Dating profile</h2>

          <div className="space-y-6">
            <div>
              <p className="mb-3 text-xs text-[#a39a98]">Selected vibes</p>
              <div className="flex flex-wrap gap-2">
                {user.communities?.length ? (
                  user.communities.map((vibe) => (
                    <span
                      key={vibe}
                      className="rounded-full bg-[#f8edf2] px-3 py-1.5 text-xs font-medium text-[#a4446e]"
                    >
                      {humanize(vibe)}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-[#928a88]">No vibes selected</span>
                )}
              </div>
              <p className="mt-2 text-xs text-[#a39a98]">
                Vibe visibility: {user.communityVisibility === false ? "Hidden" : "Visible"}
              </p>
            </div>

            <div>
              <p className="mb-3 text-xs text-[#a39a98]">Dating intentions</p>
              <div className="flex flex-wrap gap-2">
                {user.datingIntentions?.length ? (
                  user.datingIntentions.map((item) => (
                    <span key={item} className="rounded-full bg-[#f3f0ed] px-3 py-1.5 text-xs text-[#655c62]">
                      {humanize(item)}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-[#928a88]">Not specified</span>
                )}
              </div>
            </div>

            <div>
              <p className="mb-3 text-xs text-[#a39a98]">Interests</p>
              <div className="flex flex-wrap gap-2">
                {user.interests?.length ? (
                  user.interests.map((item) => (
                    <span key={item} className="rounded-full bg-[#f3f0ed] px-3 py-1.5 text-xs text-[#655c62]">
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-[#928a88]">Not specified</span>
                )}
              </div>
            </div>

            <Info
              label="Preferred age range"
              value={
                user.preferredAgeRange?.min && user.preferredAgeRange?.max
                  ? `${user.preferredAgeRange.min}–${user.preferredAgeRange.max}`
                  : "Not specified"
              }
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#ece6e3] bg-white p-6">
        <h2 className="text-lg font-semibold">Profile photos</h2>
        <p className="mt-1 text-sm text-[#928a88]">
          {user.photos?.length ?? 0} uploaded photo(s)
        </p>

        {user.photos?.length ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {user.photos.map((photo, index) => (
              <div
                key={photo._id || photo.url || index}
                className="relative aspect-[3/4] overflow-hidden rounded-xl bg-[#f3f0ed]"
              >
                {photo.url && (
                  <img
                    src={photo.url}
                    alt={`Member photo ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                )}
                {photo.isPrimary && (
                  <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold text-[#a4446e]">
                    Primary
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-5 text-sm text-[#928a88]">
            No profile photos uploaded.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-[#ece6e3] bg-white p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold">Activity history</h2>
          <p className="mt-1 text-sm text-[#928a88]">
            Recent recorded events for this member.
          </p>
        </div>

        {activities.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#928a88]">
            No activity history available.
          </p>
        ) : (
          <div className="space-y-0">
            {activities.map((activity, index) => (
              <div
                key={activity._id || `${activity.eventType}-${index}`}
                className="flex gap-4 border-b border-[#f0ece9] py-4 last:border-0"
              >
                <div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#bd5682]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#403941]">
                    {humanize(activity.eventType)}
                  </p>
                  <p className="mt-1 text-xs text-[#a39a98]">
                    {activity.targetType
                      ? `Target: ${humanize(activity.targetType)}`
                      : "Member activity"}
                  </p>
                </div>
                <p className="shrink-0 text-right text-xs text-[#928a88]">
                  {formatDate(activity.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
