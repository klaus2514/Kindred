'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { ThemeToggle } from '@/components/ThemeToggle';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type MatchItem = {
  _id: string;
  unreadCount?: number;
};

type MatchesResponse = {
  success: boolean;
  matches?: MatchItem[];
};

type ProfileResponse = {
  success: boolean;
  profile?: {
    _id: string;
  };
};

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const path = usePathname();
  const router = useRouter();

  const appArea =
    path.startsWith('/discover') ||
    path.startsWith('/profile') ||
    path.startsWith('/matches') ||
    path.startsWith('/chats') ||
    path.startsWith('/chat') ||
    path.startsWith('/onboarding');

  const refreshUnreadCount = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/?page=1&limit=30`,
        {
          credentials: 'include',
          cache: 'no-store',
        },
      );

      if (!response.ok) return;

      const data = (await response.json()) as MatchesResponse;

      if (data.success && Array.isArray(data.matches)) {
        const total = data.matches.reduce(
          (sum, match) => sum + (match.unreadCount || 0),
          0,
        );

        setUnreadCount(total);
      }
    } catch (error) {
      console.error('Unread count error:', error);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function checkAuthentication() {
      setCheckingAuth(true);

      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          method: 'GET',
          credentials: 'include',
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) {
          if (!controller.signal.aborted) {
            setAuthenticated(false);
            setUnreadCount(0);
          }
          return;
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          setAuthenticated(
            data.success === true &&
              (data.role === 'user' || data.role !== undefined),
          );
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('Session check error:', error);
          setAuthenticated(false);
          setUnreadCount(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCheckingAuth(false);
        }
      }
    }

    void checkAuthentication();

    return () => controller.abort();
  }, [path]);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!authenticated) {
      setUnreadCount(0);
      return;
    }

    let socket: Socket | null = null;
    let cancelled = false;

    async function connectNotifications() {
      await refreshUnreadCount();

      try {
        const profileResponse = await fetch(`${API_URL}/api/profile/me`, {
          credentials: 'include',
          cache: 'no-store',
        });

        const profileData =
          (await profileResponse.json()) as ProfileResponse;

        if (
          cancelled ||
          !profileResponse.ok ||
          !profileData.profile?._id
        ) {
          return;
        }

        socket = io(API_URL, {
          withCredentials: true,
          transports: ['websocket', 'polling'],
        });

        socket.on('connect', async () => {
          try {
            const matchesResponse = await fetch(
              `${API_URL}/api/matches/?page=1&limit=30`,
              {
                credentials: 'include',
                cache: 'no-store',
              },
            );

            const matchesData =
              (await matchesResponse.json()) as MatchesResponse;

            if (!matchesResponse.ok || !matchesData.matches) return;

            matchesData.matches.forEach((match) => {
              socket?.emit('chat:join', match._id, () => undefined);
            });

            await refreshUnreadCount();
          } catch (error) {
            console.error('Notification conversation join error:', error);
          }
        });

        socket.on('chat:new-message', () => {
          void refreshUnreadCount();
        });

        socket.on('chat:message-read', () => {
          void refreshUnreadCount();
        });

        socket.on('chat:message-delivered', () => {
          void refreshUnreadCount();
        });

        socket.on('chat:access-revoked', () => {
          void refreshUnreadCount();
        });
      } catch (error) {
        console.error('Notification socket error:', error);
      }
    }

    void connectNotifications();

    // Automatic fallback sync if the socket disconnects or an event is missed.
    const syncInterval = window.setInterval(() => {
      void refreshUnreadCount();
    }, 20000);

    return () => {
      cancelled = true;
      window.clearInterval(syncInterval);

      if (socket) {
        socket.disconnect();
        socket = null;
      }
    };
  }, [authenticated, refreshUnreadCount]);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setAuthenticated(false);
      setUnreadCount(0);
      setLoggingOut(false);
      router.replace('/');
      router.refresh();
    }
  }

  if (path.startsWith('/onboarding')) return null;

  return (
    <header className="site-header">
      <div className="nav-wrap">
        <Link
          href={authenticated ? '/discover' : '/'}
          className="wordmark"
          aria-label="Kindred home"
        >
          kindred<span>.</span>
        </Link>

        <button
          className="mobile-menu"
          onClick={() => setOpen(!open)}
          aria-label="Toggle navigation"
          aria-expanded={open}
        >
          {open ? '×' : '☰'}
        </button>

        <nav className={`nav-links ${open ? 'is-open' : ''}`}>
          {authenticated ? (
            <>
              <Link href="/discover">Discover</Link>
              <Link href="/matches">Matches</Link>

              <Link
                href="/chats"
                className="relative inline-flex items-center gap-2"
              >
                Chats
                {unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d94d78] px-1.5 text-[10px] font-semibold leading-none text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>

              <Link href="/profile">My Profile</Link>

              <div className="nav-actions">
                <ThemeToggle />

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="nav-login"
                >
                  {loggingOut ? 'Signing out…' : 'Log out'}
                </button>
              </div>
            </>
          ) : (
            <>
              {!appArea && (
                <>
                  <Link href="/#how-it-works">How it works</Link>
                  <Link href="/#communities">Communities</Link>
                  <Link href="/#our-way">Our way</Link>
                </>
              )}

              <div className="nav-actions">
                <ThemeToggle />

                {!checkingAuth && (
                  <>
                    <Link className="nav-login" href="/login">
                      Log in
                    </Link>

                    <Link className="button button-small" href="/signup">
                      Join Kindred <span>↗</span>
                    </Link>
                  </>
                )}
              </div>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}