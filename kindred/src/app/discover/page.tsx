
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

const PAGE_SIZE = 10;

type Photo = {
  id?: string;
  _id?: string;
  url: string;
  isPrimary?: boolean;
  order?: number;
};

type DiscoveryProfile = {
  _id: string;
  name: string;
  age?: number;
  image?: string | null;
  gender?: string;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  photos?: Photo[];
  communities?: string[];
  communityVisibility?: boolean;
  datingIntentions?: string[];
  interests?: string[];
  isVerified?: boolean;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
};

type DiscoveryResponse = {
  success: boolean;
  profiles: DiscoveryProfile[];
  pagination: Pagination;
  message?: string;
};

type SwipeResponse = {
  success: boolean;
  action?: 'like' | 'pass';
  matched?: boolean;
  match?: {
    _id: string;
  };
  message?: string;
};

type SwipeAction = 'like' | 'pass';

type MatchCelebration = {
  name: string;
  matchId: string;
};

const communityDetails: Record<
  string,
  { label: string; icon: string }
> = {
  sober: { label: 'Sober & alcohol-free', icon: '🌿' },
  eco: { label: 'Eco-conscious', icon: '🌎' },
  vegan: { label: 'Plant-based', icon: '🥑' },
  neuro: { label: 'Neurodivergent-friendly', icon: '🧩' }
};

function getPhotos(profile: DiscoveryProfile) {
  const photos = [...(profile.photos || [])]
    .filter((photo) => photo.url)
    .sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      return (a.order ?? 0) - (b.order ?? 0);
    });

  if (photos.length > 0) return photos;

  if (profile.image) {
    return [{ url: profile.image, isPrimary: true, order: 0 }];
  }

  return [];
}

export default function DiscoverPage() {
  const [profiles, setProfiles] = useState<DiscoveryProfile[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activePhoto, setActivePhoto] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [swiping, setSwiping] = useState(false);

  const [error, setError] = useState('');
  const [selectedCommunity, setSelectedCommunity] = useState('');
  const [notice, setNotice] = useState('');
  const [matchCelebration, setMatchCelebration] =
    useState<MatchCelebration | null>(null);

  const swipeInProgress = useRef(false);
  const loadingMoreRef = useRef(false);

  const fetchProfiles = useCallback(
    async (
      requestedPage: number,
      community: string,
      append: boolean
    ): Promise<number> => {
      if (append && loadingMoreRef.current) return 0;

      try {
        if (append) {
          loadingMoreRef.current = true;
          setLoadingMore(true);
        } else {
          setLoading(true);
          setError('');
        }

        const query = new URLSearchParams({
          page: String(requestedPage),
          limit: String(PAGE_SIZE)
        });

        if (community) {
          query.set('community', community);
        }

        const response = await fetch(
          `${API_URL}/api/discovery/?${query.toString()}`,
          {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json'
            }
          }
        );

        const data = (await response.json()) as DiscoveryResponse;

        if (!response.ok || !data.success) {
          throw new Error(
            data.message ||
              (response.status === 401
                ? 'Please sign in again to discover members.'
                : 'Unable to load discovery profiles.')
          );
        }

        const incoming = Array.isArray(data.profiles)
          ? data.profiles
          : [];

        let addedCount = 0;

        setProfiles((current) => {
          if (!append) {
            addedCount = incoming.length;
            return incoming;
          }

          const existingIds = new Set(
            current.map((item) => item._id)
          );

          const uniqueIncoming = incoming.filter(
            (item) => !existingIds.has(item._id)
          );

          addedCount = uniqueIncoming.length;

          return [...current, ...uniqueIncoming];
        });

        setPagination(data.pagination ?? null);
        setPage(requestedPage);

        return addedCount;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Something went wrong while loading discovery.';

        setError(message);

        if (append) {
          setNotice(message);
        }

        return 0;
      } finally {
        if (append) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        } else {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchProfiles(1, selectedCommunity, false);
  }, [fetchProfiles, selectedCommunity]);

  const currentProfile = profiles[activeIndex] ?? null;
  const currentPhotos = currentProfile
    ? getPhotos(currentProfile)
    : [];

  const currentPhoto = currentPhotos[activePhoto];

  const loadMore = async (): Promise<boolean> => {
    if (!pagination?.hasMore || loadingMoreRef.current) {
      return false;
    }

    const added = await fetchProfiles(
      page + 1,
      selectedCommunity,
      true
    );

    return added > 0;
  };

  const moveToNextProfile = async () => {
    setActivePhoto(0);

    if (activeIndex < profiles.length - 1) {
      setActiveIndex((index) => index + 1);
      return;
    }

    if (pagination?.hasMore) {
      const previousLength = profiles.length;
      const loaded = await loadMore();

      if (loaded) {
        setActiveIndex(previousLength);
        return;
      }
    }

    setNotice(
      'You have seen everyone available in this discovery feed.'
    );
  };

  const handleSwipe = async (action: SwipeAction) => {
    if (!currentProfile || swipeInProgress.current) return;

    swipeInProgress.current = true;
    setSwiping(true);
    setNotice('');

    try {
      const response = await fetch(
        `${API_URL}/api/swipes/${encodeURIComponent(currentProfile._id)}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ action })
        }
      );

      const data = (await response.json()) as SwipeResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            (response.status === 401
              ? 'Please sign in again to continue.'
              : 'Unable to save your swipe. Please try again.')
        );
      }

      if (data.matched) {
        if (!data.match?._id) {
          throw new Error(
            'You matched successfully, but the conversation ID was not returned. Please open your Matches page to continue.'
          );
        }

        setMatchCelebration({
          name: currentProfile.name,
          matchId: data.match._id
        });

        return;
      }

      await moveToNextProfile();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      swipeInProgress.current = false;
      setSwiping(false);
    }
  };

  const closeMatchCelebration = async () => {
    setMatchCelebration(null);
    await moveToNextProfile();
  };

  const changeCommunity = (community: string) => {
    if (swipeInProgress.current) return;

    setSelectedCommunity(community);
    setProfiles([]);
    setPagination(null);
    setPage(1);
    setActiveIndex(0);
    setActivePhoto(0);
    setNotice('');
    setError('');
  };

  const restartDiscoveries = () => {
    if (swipeInProgress.current) return;

    setActiveIndex(0);
    setActivePhoto(0);
    setNotice('');
    setError('');
    fetchProfiles(1, selectedCommunity, false);
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#fffaf7] px-5 py-12">
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="mb-8 h-8 w-52 rounded-lg bg-rose-100" />
          <div className="grid gap-8 md:grid-cols-[1fr_0.8fr]">
            <div className="aspect-[4/5] rounded-[32px] bg-rose-100" />
            <div className="space-y-5 py-8">
              <div className="h-8 w-2/3 rounded bg-rose-100" />
              <div className="h-4 w-1/2 rounded bg-rose-100" />
              <div className="h-28 rounded-2xl bg-rose-100" />
              <div className="h-20 rounded-2xl bg-rose-100" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#fffaf7] text-[#30232b]">
      <div className="pointer-events-none fixed -left-40 top-40 h-96 w-96 rounded-full bg-pink-200/20 blur-[100px]" />
      <div className="pointer-events-none fixed -right-40 top-20 h-96 w-96 rounded-full bg-purple-200/20 blur-[100px]" />

      <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-7 lg:px-10">
        <header className="mb-9 flex items-center justify-between">
          <Link
            href="/"
            className="text-2xl font-black tracking-tight text-[#e84e79]"
          >
            kindred<span className="text-[#a56ac4]">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium text-[#806f79]">
            <Link
              href="/matches"
              className="transition hover:text-[#e84e79]"
            >
              Matches
            </Link>

            <Link
              href="/profile"
              className="transition hover:text-[#e84e79]"
            >
              My profile
            </Link>
          </nav>
        </header>

        <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#df7091]">
              Your next connection
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Discover your kind of person
              <span className="text-[#e84e79]">.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#897a83]">
              Less endless scrolling. More meaningful possibilities.
            </p>
          </div>

          <div className="rounded-full border border-[#f0e2e8] bg-white/80 px-4 py-2 text-xs font-medium text-[#987f8c]">
            {pagination?.total ?? profiles.length} people in this feed
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-[#f2e5e8] bg-white/75 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#51434b]">
                Explore by lifestyle
              </p>
              <p className="mt-1 text-xs text-[#a2939b]">
                Choose a vibe or see everyone.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { value: '', label: 'Everyone' },
                { value: 'sober', label: '🌿 Sober' },
                { value: 'eco', label: '🌎 Eco' },
                { value: 'vegan', label: '🥑 Vegan' },
                { value: 'neuro', label: '🧩 Neuro-friendly' }
              ].map((item) => (
                <button
                  key={item.value}
                  onClick={() => changeCommunity(item.value)}
                  disabled={swiping}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                    selectedCommunity === item.value
                      ? 'bg-[#e84e79] text-white shadow-md shadow-pink-200'
                      : 'border border-[#f0e4e9] bg-white text-[#8d7984] hover:border-[#e9a3b7] hover:text-[#d94d78]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {error && profiles.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-[28px] border border-[#f2e5e8] bg-white p-9 text-center shadow-sm">
            <div className="text-4xl">♡</div>
            <h2 className="mt-4 text-xl font-semibold">
              We couldn't load discovery
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#897a83]">
              {error}
            </p>
            <button
              onClick={() =>
                fetchProfiles(1, selectedCommunity, false)
              }
              className="mt-6 rounded-full bg-[#e84e79] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#d93b69]"
            >
              Try again
            </button>
          </div>
        ) : !currentProfile ? (
          <div className="mx-auto max-w-lg rounded-[30px] border border-[#f2e5e8] bg-white px-7 py-14 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#fff0f4] text-4xl text-[#e84e79]">
              ♡
            </div>
            <h2 className="mt-6 text-2xl font-semibold">
              {selectedCommunity
                ? 'No one here just yet'
                : 'Your discovery journey starts soon'}
            </h2>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-[#897a83]">
              {selectedCommunity
                ? 'There are currently no available profiles for this lifestyle filter. Try another vibe or explore everyone.'
                : 'There are no more profiles available in your feed right now. Check back later for new connections.'}
            </p>

            {selectedCommunity ? (
              <button
                onClick={() => changeCommunity('')}
                className="mt-7 rounded-full bg-[#e84e79] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#d93b69]"
              >
                Explore everyone
              </button>
            ) : (
              <button
                onClick={restartDiscoveries}
                className="mt-7 rounded-full bg-[#e84e79] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#d93b69]"
              >
                Refresh discovery
              </button>
            )}
          </div>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
            <AnimatePresence mode="wait">
              <motion.section
                key={currentProfile._id}
                initial={{ opacity: 0, y: 16, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.985 }}
                transition={{ duration: 0.3 }}
              >
                <div className="relative overflow-hidden rounded-[30px] bg-[#f4e5e9] shadow-[0_25px_70px_-35px_rgba(116,47,76,0.35)] sm:rounded-[38px]">
                  <div className="relative aspect-[4/5]">
                    {currentPhoto ? (
                      <img
                        src={currentPhoto.url}
                        alt={`${currentProfile.name}'s photo`}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-8xl font-bold text-[#e84e79]">
                        {currentProfile.name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="absolute inset-x-0 top-0 flex gap-1.5 px-4 pt-4">
                      {currentPhotos.map((photo, index) => (
                        <button
                          key={photo.id || photo._id || index}
                          onClick={() => setActivePhoto(index)}
                          aria-label={`View photo ${index + 1}`}
                          className={`h-1 flex-1 rounded-full ${
                            activePhoto === index
                              ? 'bg-white'
                              : 'bg-white/45'
                          }`}
                        />
                      ))}
                    </div>

                    {currentPhotos.length > 1 && (
                      <>
                        <button
                          onClick={() =>
                            setActivePhoto((value) =>
                              Math.max(0, value - 1)
                            )
                          }
                          disabled={activePhoto === 0}
                          aria-label="Previous photo"
                          className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/25 text-xl text-white backdrop-blur disabled:opacity-0"
                        >
                          ‹
                        </button>

                        <button
                          onClick={() =>
                            setActivePhoto((value) =>
                              Math.min(currentPhotos.length - 1, value + 1)
                            )
                          }
                          disabled={activePhoto === currentPhotos.length - 1}
                          aria-label="Next photo"
                          className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/25 text-xl text-white backdrop-blur disabled:opacity-0"
                        >
                          ›
                        </button>
                      </>
                    )}

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent p-6 pt-24 text-white sm:p-8">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                            {currentProfile.name}
                            {typeof currentProfile.age === 'number' && (
                              <span className="ml-2 font-medium">
                                {currentProfile.age}
                              </span>
                            )}
                          </h2>

                          {currentProfile.location && (
                            <p className="mt-2 text-sm text-white/85">
                              ⌖ {currentProfile.location.city}
                              {currentProfile.location.country
                                ? `, ${currentProfile.location.country}`
                                : ''}
                            </p>
                          )}
                        </div>

                        {currentProfile.isVerified && (
                          <span className="rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                            ✓ Verified
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {currentPhotos.length > 1 && (
                  <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-3">
                    {currentPhotos.map((photo, index) => (
                      <button
                        key={photo.id || photo._id || index}
                        onClick={() => setActivePhoto(index)}
                        className={`aspect-square overflow-hidden rounded-xl border-2 transition ${
                          activePhoto === index
                            ? 'border-[#e84e79]'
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
            </AnimatePresence>

            <section className="space-y-5">
              <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-sm sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#df7091]">
                  A little introduction
                </p>

                <h2 className="mt-3 text-2xl font-semibold">
                  Get to know {currentProfile.name.split(' ')[0]}
                </h2>

                <p className="mt-4 whitespace-pre-wrap text-[15px] leading-8 text-[#766a72]">
                  {currentProfile.bio || 'Still writing their story...'}
                </p>

                {currentProfile.gender && (
                  <p className="mt-5 border-t border-[#f4edf0] pt-4 text-sm text-[#766a72]">
                    {currentProfile.gender}
                  </p>
                )}
              </div>

              {!!currentProfile.datingIntentions?.length && (
                <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-sm sm:p-8">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#df7091]">
                    Looking for
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {currentProfile.datingIntentions.map((item) => (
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

              {!!currentProfile.interests?.length && (
                <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-sm sm:p-8">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a477c2]">
                    Beyond the basics
                  </p>

                  <h2 className="mt-2 text-xl font-semibold">
                    Things they enjoy
                  </h2>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {currentProfile.interests.map((item) => (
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

              {!!currentProfile.communities?.length &&
                currentProfile.communityVisibility !== false && (
                  <div className="rounded-[28px] border border-[#f2e5e8] bg-white/85 p-6 shadow-sm sm:p-8">
                    <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#78a68c]">
                      Lifestyle & values
                    </p>

                    <div className="mt-4 space-y-3">
                      {currentProfile.communities.map((community) => {
                        const vibe = communityDetails[community];

                        if (!vibe) return null;

                        return (
                          <div
                            key={community}
                            className="flex items-center gap-3 rounded-2xl bg-[#f5faf5] p-3.5"
                          >
                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                              {vibe.icon}
                            </span>

                            <p className="text-sm font-semibold text-[#405c4a]">
                              {vibe.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              <Link
                href={`/profile/${currentProfile._id}`}
                className="flex w-full items-center justify-center rounded-full border border-[#e8b7c7] bg-white px-7 py-4 text-sm font-bold text-[#d94d78] transition hover:bg-[#fff0f4]"
              >
                View full profile <span className="ml-2">↗</span>
              </Link>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleSwipe('pass')}
                  disabled={swiping || loadingMore}
                  className="rounded-full border border-[#eee1e7] bg-white px-5 py-3.5 text-sm font-semibold text-[#806f79] transition hover:border-[#e5a5b9] hover:text-[#d94d78] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {swiping ? 'Saving...' : 'Pass'}
                </button>

                <button
                  onClick={() => handleSwipe('like')}
                  disabled={swiping || loadingMore}
                  className="rounded-full bg-gradient-to-r from-[#e84e79] to-[#a66ac2] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-pink-200/60 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {swiping ? 'Saving...' : '♡ Like'}
                </button>
              </div>

              <p className="text-center text-xs leading-5 text-[#aa9ba3]">
                A like is a little hello. A mutual like is where the story begins.
              </p>
            </section>
          </div>
        )}

        {notice && (
          <div className="fixed bottom-6 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 rounded-2xl border border-[#f1dce5] bg-white px-5 py-4 text-center text-sm text-[#806f79] shadow-xl">
            {notice}
            <button
              onClick={() => setNotice('')}
              className="ml-3 font-semibold text-[#e84e79]"
            >
              Dismiss
            </button>
          </div>
        )}

        <AnimatePresence>
          {matchCelebration && (
            <motion.div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-[#281923]/65 px-5 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.85, y: 25 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                className="w-full max-w-md rounded-[32px] bg-[#fffaf7] px-7 py-10 text-center shadow-2xl sm:px-10"
              >
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#fff0f4] text-6xl text-[#e84e79]">
                  ♥
                </div>

                <p className="mt-7 text-[10px] font-bold uppercase tracking-[0.3em] text-[#df7091]">
                  Something special just happened
                </p>

                <h2 className="mt-3 text-4xl font-bold tracking-tight text-[#30232b]">
                  It&apos;s a match!
                </h2>

                <p className="mt-4 text-sm leading-7 text-[#897a83]">
                  You and {matchCelebration.name} liked each other. Maybe this is the beginning of something lovely.
                </p>

                <Link
                  href={`/chat/${encodeURIComponent(matchCelebration.matchId)}`}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#e84e79] to-[#a66ac2] px-7 py-4 text-sm font-bold text-white shadow-lg shadow-pink-200/60 transition hover:-translate-y-0.5 hover:shadow-xl"
                >
                  Send your first message <span>✉</span>
                </Link>

                <button
                  onClick={closeMatchCelebration}
                  className="mt-3 w-full rounded-full border border-[#f0dce2] bg-white px-7 py-4 text-sm font-semibold text-[#987f8c] transition hover:bg-[#fff5f7] hover:text-[#d94d78]"
                >
                  Keep discovering
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="mt-20 border-t border-[#f0e4e8] pt-7 text-center text-xs text-[#ad9ca5]">
          Find your kind of connection.{' '}
          <span className="text-[#e84e79]">♥</span>
        </footer>
      </div>
    </main>
  );
}
