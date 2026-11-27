'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import { Search, MessageCircle, ArrowRight } from 'lucide-react';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type ChatUser = {
  _id: string;
  name: string;
  image?: string | null;
  age?: number | null;
  lastActiveAt?: string | null;
  showOnlineStatus?: boolean;
};

type LastMessage = {
  _id: string;
  type: string;
  content: string;
  senderId: string;
  createdAt: string;
  isRead: boolean;
};

type ChatItem = {
  _id: string;
  matchedAt?: string;
  lastMessageAt?: string | null;
  unreadCount: number;
  lastMessage?: LastMessage | null;
  user: ChatUser;
};

type MatchesResponse = {
  success: boolean;
  matches?: ChatItem[];
  message?: string;
};

async function getMatches(): Promise<ChatItem[]> {
  const response = await fetch(
    `${API_URL}/api/matches/?page=1&limit=30`,
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );

  const data = (await response.json()) as MatchesResponse;

  if (!response.ok || data.success !== true) {
    throw new Error(data.message || 'Unable to load your chats.');
  }

  return data.matches || [];
}

function formatChatTime(value?: string | null) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const today = new Date();

  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }

  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
  });
}

function getPreview(message?: LastMessage | null) {
  if (!message) return 'Start a conversation';

  if (message.type === 'image') {
    return message.content ? `📷 ${message.content}` : '📷 Photo';
  }

  if (message.type === 'video') {
    return 'Video';
  }

  return message.content || 'New message';
}

export default function ChatsPage() {
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshChats = useCallback(async () => {
    try {
      const nextChats = await getMatches();
      setChats(nextChats);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your chats.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshChats();
  }, [refreshChats]);

  useEffect(() => {
    let socket: Socket | null = null;
    let cancelled = false;

    async function connectSocket() {
      try {
        const initialChats = await getMatches();

        if (cancelled) return;

        setChats(initialChats);

        socket = io(API_URL, {
          withCredentials: true,
          transports: ['websocket', 'polling'],
        });

        socket.on('connect', () => {
          // Join each active conversation so this page receives its
          // incoming-message events while the user is viewing the list.
          initialChats.forEach((chat) => {
            socket?.emit(
              'chat:join',
              chat._id,
              () => undefined,
            );
          });
        });

        socket.on('chat:new-message', (message: LastMessage & {
          matchId: string;
        }) => {
          if (!message?.matchId) return;
          void refreshChats();
        });

        socket.on('chat:message-read', () => {
          void refreshChats();
        });

        socket.on('chat:message-delivered', () => {
          void refreshChats();
        });

        socket.on('chat:access-revoked', () => {
          void refreshChats();
        });

        socket.on('presence-update', () => {
          void refreshChats();
        });

        socket.on('connect', () => {
          void refreshChats();
        });
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to connect to chats.',
          );
          setLoading(false);
        }
      }
    }

    void connectSocket();

    return () => {
      cancelled = true;

      if (socket) {
        socket.emit('chat:leave-all');
        socket.disconnect();
      }
    };
  }, [refreshChats]);

  const filteredChats = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return chats;

    return chats.filter((chat) =>
      chat.user.name.toLowerCase().includes(query),
    );
  }, [chats, search]);

  const totalUnread = chats.reduce(
    (total, chat) => total + (chat.unreadCount || 0),
    0,
  );

  return (
    <main className="min-h-[calc(100dvh-72px)] bg-[#fffaf8] px-4 py-8 text-[#38252d] sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c56a87]">
              Your connections
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Messages
            </h1>
            <p className="mt-2 text-sm text-[#9d858e]">
              Every good connection starts somewhere.
            </p>
          </div>

          {totalUnread > 0 && (
            <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-[#d94d78] px-3 text-sm font-semibold text-white">
              {totalUnread > 99 ? '99+' : totalUnread}
            </span>
          )}
        </div>

        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[#f0e3e7] bg-white px-4 py-3 shadow-sm">
          <Search size={18} className="shrink-0 text-[#b58a99]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your conversations..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-[#b9a5ac]"
          />
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#fff0f1] px-4 py-3 text-sm text-[#a63c50]">
            {error}
            <button
              type="button"
              onClick={() => void refreshChats()}
              className="ml-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-[#f1e5e8] bg-white py-16 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#f2c5d2] border-t-[#d94d78]" />
            <p className="mt-4 text-sm text-[#9d858e]">
              Loading your conversations...
            </p>
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="rounded-3xl border border-[#f1e5e8] bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#fff0f4] text-[#d45b80]">
              <MessageCircle size={25} />
            </div>
            <h2 className="mt-5 text-lg font-semibold">
              {search ? 'No conversations found' : 'No chats yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#9d858e]">
              {search
                ? 'Try searching with another name.'
                : 'When you match with someone, your conversation will appear here.'}
            </p>
            {!search && (
              <Link
                href="/matches"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#d94d78] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#c6426d]"
              >
                View matches
                <ArrowRight size={16} />
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-[#f1e5e8] bg-white shadow-sm">
            {filteredChats.map((chat, index) => {
              const isOnline =
                chat.user.showOnlineStatus === true &&
                Boolean(chat.user.lastActiveAt) &&
                Date.now() -
                  new Date(chat.user.lastActiveAt as string).getTime() <
                  2 * 60 * 1000;

              return (
                <Link
                  key={chat._id}
                  href={`/chat/${chat._id}`}
                  className={`flex items-center gap-3 px-4 py-4 transition hover:bg-[#fff7f8] sm:px-5 ${
                    index !== filteredChats.length - 1
                      ? 'border-b border-[#f5eaed]'
                      : ''
                  }`}
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#f6e3e9]">
                    {chat.user.image ? (
                      <img
                        src={chat.user.image}
                        alt={chat.user.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-[#bd6c88]">
                        {chat.user.name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    {isOnline && (
                      <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#35b879]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="truncate text-sm font-semibold">
                        {chat.user.name}
                        {chat.user.age ? `, ${chat.user.age}` : ''}
                      </h2>
                      <span className="shrink-0 text-[10px] text-[#ad969e]">
                        {formatChatTime(
                          chat.lastMessage?.createdAt || chat.lastMessageAt,
                        )}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-3">
                      <p
                        className={`truncate text-xs ${
                          chat.unreadCount > 0
                            ? 'font-semibold text-[#634b55]'
                            : 'text-[#a28d94]'
                        }`}
                      >
                        {getPreview(chat.lastMessage)}
                      </p>

                      {chat.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#d94d78] px-1.5 text-[10px] font-semibold text-white">
                          {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-[10px] text-[#b49da5]">
                      {isOnline ? 'Online now' : 'Your Kindred connection'}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}