
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type Photo = {
  id: string;
  url: string;
  isPrimary: boolean;
  order: number;
};

type PublicProfile = {
  id: string;
  name: string;
  image: string | null;
  age: number | null;
  gender: string | null;
  bio: string;
  location: {
    city: string;
    country: string;
  } | null;
  photos: Photo[];
  communities: string[];
  datingIntentions: string[];
  interests: string[];
  isVerified: boolean;
  isOnline: boolean | null;
  lastActiveAt: string | null;
};

const vibeDetails: Record<
  string,
  { label: string; icon: string; description: string }
> = {
  sober: {
    label: 'Sober & alcohol-free',
    icon: '🌿',
    description: 'Enjoys an alcohol-free lifestyle'
  },
  eco: {
    label: 'Eco-conscious',
    icon: '🌎',
    description: 'Cares about sustainable living'
  },
  vegan: {
    label: 'Vegan & plant-based',
    icon: '🥑',
    description: 'Values plant-based living'
  },
  neuro: {
    label: 'Neurodivergent-friendly',
    icon: '🧩',
    description: 'Values understanding and inclusivity'
  }
};

function getActivityText(profile: PublicProfile) {
  if (profile.isOnline === true) return 'Online now';

  if (profile.lastActiveAt) {
    const elapsed = Date.now() - new Date(profile.lastActiveAt).getTime();
    const minutes = Math.floor(elapsed / 60000);

    if (minutes < 1) return 'Active just now';
    if (minutes < 60) return `Active ${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Active ${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `Active ${days}d ago`;
  }

  return null;
}

export default function PublicProfilePage() {
  const params = useParams();
  const router = useRouter();

  const userId = Array.isArray(params.userId)
    ? params.userId[0]
    : params.userId;

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activePhoto, setActivePhoto] = useState(0);

  const fetchProfile = useCallback(async () => {
    if (!userId || typeof userId !== 'string') {
      setError('Invalid profile link.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const response = await fetch(
        `${API_URL}/api/profile/${encodeURIComponent(userId)}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store'
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.profile) {
        throw new Error(
          data.message || 'This profile is currently unavailable.'
        );
      }

      setProfile(data.profile);
      setActivePhoto(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load this profile.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const photos = profile?.photos?.length
    ? [...profile.photos].sort((a, b) => a.order - b.order)
    : profile?.image
      ? [{
          id: 'profile-image',
          url: profile.image,
          isPrimary: true,
          order: 0
        }]
      : [];

  const activityText = profile ? getActivityText(profile) : null;

  if (loading) {
    return (
      <main className="min-h-screen bg-[#fffaf7] px-5 py-20">
        <div className="mx-auto max-w-5xl animate-pulse">
          <div className="h-5 w-32 rounded bg-rose-100" />
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <div className="aspect-[4/5] rounded-[32px] bg-rose-100" />
            <div className="space-y-5 py-8">
              <div className="h-10 w-2/3 rounded bg-rose-100" />
              <div className="h-5 w-1/2 rounded bg-rose-100" />
              <div className="h-28 rounded-2xl bg-rose-100" />
              <div className="h-24 rounded-2xl bg-rose-100" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#fffaf7] px-5">
        <div className="max-w-md text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-rose-100 text-3xl">
            ♡
          </div>
          <h1 className="mt-6 text-3xl font-semibold text-[#30232b]">
            Profile unavailable
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#887b83]">
            {error || 'This member profile could not be found.'}
          </p>
          <button
            onClick={() => router.push('/discover')}
            className="mt-7 rounded-full bg-[#e84e79] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#d93b69]"
          >
            Back to discovery
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#fffaf7] text-[#30232b]">
      <div className="pointer-events-none fixed -left-40 top-40 h-96 w-96 rounded-full bg-pink-200/20 blur-[100px]" />
      <div className="pointer-events-none fixed -right-40 top-20 h-96 w-96 rounded-full bg-purple-200/20 blur-[100px]" />

      <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-7 lg:px-10">
        <header className="mb-8 flex items-center justify-between">
          <Link
            href="/discover"
            className="flex items-center gap-2 text-sm font-medium text-[#806f79] transition hover:text-[#e84e79]"
          >
            <span className="text-lg">←</span>
            Back to discovery
          </Link>

          <Link
            href="/"
            className="text-2xl font-black tracking-tight text-[#e84e79]"
          >
            kindred<span className="text-[#a56ac4]">.</span>
          </Link>
        </header>

        <div className="grid items-start gap-9 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          {/* Photo gallery */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="relative overflow-hidden rounded-[30px] bg-[#f4e5e9] shadow-[0_25px_70px_-35px_rgba(116,47,76,0.35)] sm:rounded-[38px]">
              <div className="relative aspect-[4/5] w-full">
                {photos.length > 0 ? (
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={photos[activePhoto]?.id || activePhoto}
                      src={photos[activePhoto]?.url}
                      alt={`${profile.name}'s photo`}
                      initial={{ opacity: 0, scale: 1.025 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </AnimatePresence>
                ) : (
                  <div className="flex h-full items-center justify-center text-8xl text-[#e84e79]">
                    {profile.name.charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="absolute inset-x-0 top-0 flex gap-1.5 px-4 pt-4">
                  {photos.map((photo, index) => (
                    <button
                      key={photo.id}
                      onClick={() => setActivePhoto(index)}
                      aria-label={`View photo ${index + 1}`}
                      className={`h-1 flex-1 rounded-full transition ${
                        index === activePhoto
                          ? 'bg-white'
                          : 'bg-white/45'
                      }`}
                    />
                  ))}
                </div>

                {photos.length > 1 && (
                  <>
                    <button
                      onClick={() =>
                        setActivePhoto((current) =>
                          Math.max(0, current - 1)
                        )
                      }
                      disabled={activePhoto === 0}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/25 text-xl text-white backdrop-blur transition hover:bg-black/45 disabled:opacity-0"
                    >
                      ‹
                    </button>

                    <button
                      onClick={() =>
                        setActivePhoto((current) =>
                          Math.min(photos.length - 1, current + 1)
                        )
                      }
                      disabled={activePhoto === photos.length - 1}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/25 text-xl text-white backdrop-blur transition hover:bg-black/45 disabled:opacity-0"
                    >
                      ›
                    </button>
                  </>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent p-6 pt-20 text-white sm:p-8">
                  {profile.isVerified && (
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                      <span>✓</span> Verified member
                    </span>
                  )}

                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                        {profile.name}
                        {profile.age !== null && (
                          <span className="ml-2 font-medium">
                            {profile.age}
                          </span>
                        )}
                      </h1>

                      {profile.location && (
                        <p className="mt-2 flex items-center gap-2 text-sm text-white/85">
                          <span>⌖</span>
                          {profile.location.city}, {profile.location.country}
                        </p>
                      )}
                    </div>

                    {activityText && (
                      <span className="flex items-center gap-2 rounded-full bg-black/25 px-3 py-2 text-xs backdrop-blur">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            profile.isOnline
                              ? 'bg-emerald-400'
                              : 'bg-white/70'
                          }`}
                        />
                        {activityText}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {photos.length > 1 && (
              <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-3">
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    onClick={() => setActivePhoto(index)}
                    className={`aspect-square overflow-hidden rounded-xl border-2 transition sm:rounded-2xl ${
                      activePhoto === index
                        ? 'border-[#e84e79] opacity-100'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={`Photo ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </motion.section>

          {/* Profile details */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="space-y-5"
          >
            <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-[0_12px_45px_-35px_rgba(80,35,55,0.25)] sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#df7091]">
                A little introduction
              </p>

              <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                Get to know {profile.name.split(' ')[0]}
              </h2>

              <p className="mt-4 whitespace-pre-wrap text-[15px] leading-8 text-[#766a72]">
                {profile.bio || 'Still writing their story...'}
              </p>

              {profile.gender && (
                <div className="mt-5 border-t border-[#f4edf0] pt-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#a4969d]">
                    Gender
                  </p>
                  <p className="mt-2 text-sm font-medium text-[#51434b]">
                    {profile.gender}
                  </p>
                </div>
              )}
            </div>

            {profile.datingIntentions.length > 0 && (
              <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-[0_12px_45px_-35px_rgba(80,35,55,0.25)] sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#df7091]">
                  Looking for
                </p>
                <h2 className="mt-2 text-xl font-semibold">
                  What matters to them
                </h2>

                <div className="mt-5 flex flex-wrap gap-2">
                  {profile.datingIntentions.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-[#fff0f4] px-4 py-2.5 text-sm font-medium text-[#bb5274]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profile.interests.length > 0 && (
              <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-[0_12px_45px_-35px_rgba(80,35,55,0.25)] sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a477c2]">
                  Beyond the basics
                </p>
                <h2 className="mt-2 text-xl font-semibold">
                  Things they enjoy
                </h2>

                <div className="mt-5 flex flex-wrap gap-2">
                  {profile.interests.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-[#eee5f4] bg-[#faf6fd] px-4 py-2.5 text-sm font-medium text-[#79628c]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profile.communities.length > 0 && (
              <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-[0_12px_45px_-35px_rgba(80,35,55,0.25)] sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#78a68c]">
                  Lifestyle & values
                </p>
                <h2 className="mt-2 text-xl font-semibold">
                  Their kind of living
                </h2>

                <div className="mt-5 space-y-3">
                  {profile.communities.map((community) => {
                    const vibe = vibeDetails[community];

                    if (!vibe) return null;

                    return (
                      <div
                        key={community}
                        className="flex items-center gap-3 rounded-2xl bg-[#f5faf5] p-3.5"
                      >
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                          {vibe.icon}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#405c4a]">
                            {vibe.label}
                          </p>
                          <p className="mt-0.5 text-xs text-[#82968a]">
                            {vibe.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-[24px] bg-gradient-to-r from-[#fce8ef] via-[#f7eafa] to-[#eee8fb] p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="text-2xl">♡</span>
                <div>
                  <p className="text-sm font-semibold text-[#64465a]">
                    Good connections start with curiosity.
                  </p>
                  <p className="mt-1 text-xs text-[#92798c]">
                    Take your time. Get to know the person.
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={() => router.push('/discover')}
              className="w-full rounded-full bg-gradient-to-r from-[#e84e79] to-[#a66ac2] px-7 py-4 text-sm font-bold text-white shadow-[0_12px_30px_-12px_rgba(207,76,130,0.55)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_35px_-12px_rgba(207,76,130,0.65)]"
            >
              Back to discovering people
            </button>
          </motion.section>
        </div>

        <footer className="mt-20 border-t border-[#f0e4e8] pt-7 text-center text-xs text-[#ad9ca5]">
          Find your kind of connection. <span className="text-[#e84e79]">♥</span>
        </footer>
      </div>
    </main>
  );
}
