
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type MatchUser = {
  _id: string;
  name: string;
  image?: string | null;
  age?: number | null;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  } | null;
  photos?: {
    id?: string;
    url: string;
    isPrimary?: boolean;
    order?: number;
  }[];
  isVerified?: boolean;
};

type MatchItem = {
  _id: string;
  matchedAt: string;
  lastMessageAt?: string | null;
  user: MatchUser;
};

type MatchResponse = {
  success: boolean;
  matches: MatchItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
  message?: string;
};

function getMatchPhoto(user: MatchUser) {
  const photos = [...(user.photos ?? [])]
    .filter((photo) => photo.url)
    .sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      return (a.order ?? 0) - (b.order ?? 0);
    });

  return photos[0]?.url || user.image || null;
}

function formatMatchDate(date: string) {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return 'Recently matched';

  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);

  const fetchMatches = useCallback(
    async (requestedPage: number, append = false) => {
      try {
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
          setError('');
        }

        const query = new URLSearchParams({
          page: String(requestedPage),
          limit: '12',
        });

        const response = await fetch(
          `${API_URL}/api/matches/?${query.toString()}`,
          {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
            },
          }
        );

        const data = (await response.json()) as MatchResponse;

        if (!response.ok || !data.success) {
          throw new Error(
            data.message ||
              (response.status === 401
                ? 'Please sign in again to see your matches.'
                : 'Unable to load your matches.')
          );
        }

        const incoming = Array.isArray(data.matches)
          ? data.matches
          : [];

        setMatches((current) => {
          if (!append) return incoming;

          const existingIds = new Set(
            current.map((match) => match._id)
          );

          return [
            ...current,
            ...incoming.filter(
              (match) => !existingIds.has(match._id)
            ),
          ];
        });

        setPage(requestedPage);
        setHasMore(data.pagination?.hasMore ?? false);
        setTotal(data.pagination?.total ?? incoming.length);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Something went wrong while loading matches.'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchMatches(1);
  }, [fetchMatches]);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#fffaf7] text-[#30232b]">
      <div className="pointer-events-none fixed -left-40 top-40 h-96 w-96 rounded-full bg-pink-200/20 blur-[100px]" />
      <div className="pointer-events-none fixed -right-40 top-20 h-96 w-96 rounded-full bg-purple-200/20 blur-[100px]" />

      <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-7 lg:px-10">
        <header className="mb-12 flex items-center justify-between">
          <Link
            href="/"
            className="text-2xl font-black tracking-tight text-[#e84e79]"
          >
            kindred<span className="text-[#a56ac4]">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium text-[#806f79]">
            <Link
              href="/discover"
              className="transition hover:text-[#e84e79]"
            >
              Discover
            </Link>

            <Link
              href="/profile"
              className="transition hover:text-[#e84e79]"
            >
              My profile
            </Link>
          </nav>
        </header>

        <section className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#df7091]">
              A little something mutual
            </p>

            <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
              Your connections<span className="text-[#e84e79]">.</span>
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-7 text-[#897a83]">
              Every connection starts somewhere. Here are the people who liked you back.
            </p>
          </div>

          {!loading && !error && (
            <div className="rounded-full border border-[#f0e2e8] bg-white/80 px-5 py-2.5 text-xs font-semibold text-[#987f8c]">
              {total} {total === 1 ? 'connection' : 'connections'}
            </div>
          )}
        </section>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                className="animate-pulse overflow-hidden rounded-[28px] border border-[#f2e5e8] bg-white p-3"
              >
                <div className="aspect-[4/5] rounded-[21px] bg-rose-100" />
                <div className="mt-4 h-5 w-2/3 rounded bg-rose-100" />
                <div className="mt-3 h-3 w-1/2 rounded bg-rose-100" />
                <div className="mt-5 h-11 rounded-full bg-rose-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mx-auto max-w-lg rounded-[30px] border border-[#f2e5e8] bg-white px-8 py-12 text-center shadow-sm">
            <div className="text-5xl text-[#e84e79]">♡</div>

            <h2 className="mt-5 text-2xl font-semibold">
              Your connections are waiting
            </h2>

            <p className="mt-3 text-sm leading-7 text-[#897a83]">
              {error}
            </p>

            <button
              onClick={() => fetchMatches(1)}
              className="mt-7 rounded-full bg-[#e84e79] px-8 py-3.5 text-sm font-bold text-white transition hover:bg-[#d93b69]"
            >
              Try again
            </button>
          </div>
        ) : matches.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-[32px] border border-[#f2e5e8] bg-white px-8 py-14 text-center shadow-sm sm:px-12">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#fff0f4] text-5xl text-[#e84e79]">
              ♡
            </div>

            <p className="mt-7 text-[10px] font-bold uppercase tracking-[0.25em] text-[#df7091]">
              The beginning of something
            </p>

            <h2 className="mt-3 text-3xl font-semibold">
              Your story is still unfolding
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#897a83]">
              When you and someone else like each other, your connection will appear here. Take your time and discover someone worth knowing.
            </p>

            <Link
              href="/discover"
              className="mt-8 inline-flex rounded-full bg-gradient-to-r from-[#e84e79] to-[#a66ac2] px-9 py-4 text-sm font-bold text-white shadow-lg shadow-pink-200/50 transition hover:-translate-y-0.5"
            >
              Discover people
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <AnimatePresence>
                {matches.map((match, index) => {
                  const photo = getMatchPhoto(match.user);

                  return (
                    <motion.article
                      key={match._id}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: Math.min(index * 0.05, 0.3),
                      }}
                      className="group overflow-hidden rounded-[28px] border border-[#f2e5e8] bg-white p-3 shadow-[0_15px_45px_-35px_rgba(116,47,76,0.35)] transition hover:-translate-y-1 hover:shadow-xl"
                    >
                      <Link
                        href={`/profile/${match.user._id}`}
                        className="relative block overflow-hidden rounded-[21px] bg-[#f4e5e9]"
                      >
                        <div className="aspect-[4/5]">
                          {photo ? (
                            <img
                              src={photo}
                              alt={`${match.user.name}'s photo`}
                              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-7xl font-bold text-[#e84e79]">
                              {match.user.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>

                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-5 pt-16 text-white">
                          <h2 className="text-2xl font-bold">
                            {match.user.name}
                            {typeof match.user.age === 'number' && (
                              <span className="ml-2 font-medium">
                                {match.user.age}
                              </span>
                            )}
                          </h2>

                          {match.user.location?.city && (
                            <p className="mt-1 text-xs text-white/85">
                              ⌖ {match.user.location.city}
                              {match.user.location.country
                                ? `, ${match.user.location.country}`
                                : ''}
                            </p>
                          )}
                        </div>

                        {match.user.isVerified && (
                          <span className="absolute right-3 top-3 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                            ✓ Verified
                          </span>
                        )}

                        <div className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-lg text-[#e84e79] shadow-sm">
                          ♥
                        </div>
                      </Link>

                      <div className="px-2 pb-2 pt-4">
                        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#c18a9e]">
                          Connected on {formatMatchDate(match.matchedAt)}
                        </p>

                        <p className="mt-2 min-h-[42px] text-sm leading-6 text-[#897a83]">
                          {match.user.bio
                            ? match.user.bio.length > 75
                              ? `${match.user.bio.slice(0, 75)}…`
                              : match.user.bio
                            : 'There is a new connection waiting to be discovered.'}
                        </p>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <Link
                            href={`/profile/${match.user._id}`}
                            className="flex items-center justify-center rounded-full border border-[#f0dce2] bg-white px-3 py-3 text-xs font-bold text-[#b46e88] transition hover:border-[#e84e79] hover:bg-[#fff5f7]"
                          >
                            View profile ↗
                          </Link>

                          <Link
                            href={`/chat/${match._id}`}
                            className="flex items-center justify-center rounded-full bg-gradient-to-r from-[#e84e79] to-[#a66ac2] px-3 py-3 text-xs font-bold text-white transition hover:shadow-lg hover:shadow-pink-200/50"
                          >
                            Message <span className="ml-1.5">✉</span>
                          </Link>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>

            {hasMore && (
              <div className="mt-12 text-center">
                <button
                  onClick={() => fetchMatches(page + 1, true)}
                  disabled={loadingMore}
                  className="rounded-full border border-[#e8b7c7] bg-white px-9 py-3.5 text-sm font-bold text-[#d94d78] transition hover:bg-[#fff0f4] disabled:opacity-50"
                >
                  {loadingMore ? 'Loading...' : 'Load more connections'}
                </button>
              </div>
            )}
          </>
        )}

        <footer className="mt-20 border-t border-[#f0e4e8] pt-7 text-center text-xs text-[#ad9ca5]">
          Find your kind of connection.{' '}
          <span className="text-[#e84e79]">♥</span>
        </footer>
      </div>
    </main>
  );
}
