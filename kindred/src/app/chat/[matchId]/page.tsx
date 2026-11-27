
'use client';

import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Image as ImageIcon,
  MoreVertical,
  Pencil,
  Send,
  Trash2,
  Video,
  X,
  Paperclip,
} from 'lucide-react';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

const PAGE_SIZE = 30;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

type ChatUser = {
  _id: string;
  name: string;
  image?: string;
  age?: number;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  isVerified?: boolean;
  lastActiveAt?: string;
};

type MatchItem = {
  _id: string;
  user: ChatUser;
  matchedAt?: string;
};

type PopulatedUser = {
  _id: string;
  name?: string;
  image?: string;
};

type ChatMessage = {
  _id: string;
  matchId: string;
  senderId: string | PopulatedUser;
  receiverId: string | PopulatedUser;
  type: 'text' | 'image' | 'video';
  content: string;
  mediaUrl?: string;
  mediaPublicId?: string;
  isDelivered?: boolean;
  deliveredAt?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
  isEdited?: boolean;
  editedAt?: string;
  deletedFor?: string[];
  isDeletedForEveryone?: boolean;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
  profile?: { _id: string };
  messages?: ChatMessage[];
  pagination?: Pagination;
};

type TypingPayload = {
  userId: string;
  isTyping: boolean;
};

type ReadPayload = {
  matchId: string;
  readerId: string;
  messageIds: string[];
  readAt: string;
};

type DeliveredPayload = {
  matchId: string;
  receiverId: string;
  messageIds: string[];
  deliveredAt: string;
};

type DeletedPayload = {
  matchId: string;
  messageId: string;
  deletedBy: string;
};

function getUserId(value: string | PopulatedUser): string {
  return typeof value === 'string' ? value : value?._id || '';
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.success === false) {
    throw new Error(result.message || 'Something went wrong');
  }

  return result as T;
}

function createClientMessageId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }

  return `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const matchId = params.matchId as string;

  const [currentUserId, setCurrentUserId] = useState('');
  const [otherUser, setOtherUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [messageInput, setMessageInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [menuMessageId, setMenuMessageId] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');

  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldScrollRef = useRef(true);
  const sendingRef = useRef(false);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      bottomRef.current?.scrollIntoView({ behavior });
    },
    [],
  );

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      return;
    }

    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const markMessagesRead = useCallback(async () => {
    if (!matchId) return;

    try {
      await apiRequest(`/api/messages/${matchId}/read`, {
        method: 'PATCH',
      });
    } catch {
      // Read receipt failure should not interrupt the conversation.
    }
  }, [matchId]);

  const loadConversation = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [profileResult, matchesResult] = await Promise.all([
        apiRequest<ApiResponse<never>>('/api/profile/me'),
        apiRequest<ApiResponse<never>>('/api/matches/?page=1&limit=30'),
      ]);

      const profile = profileResult.profile;
      const matches = (matchesResult as unknown as {
        matches?: MatchItem[];
      }).matches;

      if (!profile?._id) {
        throw new Error('Unable to identify your account.');
      }

      setCurrentUserId(profile._id);

      const match = matches?.find((item) => item._id === matchId);

      if (!match?.user) {
        throw new Error('This conversation is unavailable.');
      }

      setOtherUser(match.user);

      const messageResult = await apiRequest<ApiResponse<never>>(
        `/api/messages/${matchId}?page=1&limit=${PAGE_SIZE}`,
      );

      const result = messageResult as unknown as {
        messages?: ChatMessage[];
        pagination?: Pagination;
      };

      setMessages(result.messages || []);
      setPagination(result.pagination || null);

      await markMessagesRead();
      shouldScrollRef.current = true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load conversation.',
      );
    } finally {
      setLoading(false);
    }
  }, [matchId, markMessagesRead]);

  useEffect(() => {
    if (matchId) void loadConversation();
  }, [matchId, loadConversation]);

  useEffect(() => {
    if (!currentUserId || !otherUser || !matchId) return;

    const socket = io(API_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit(
        'chat:join',
        matchId,
        (result: { success: boolean; message?: string }) => {
          if (!result?.success) {
            setError(result?.message || 'Unable to join this conversation.');
          }
        },
      );
    });

    socket.on('chat:new-message', (incoming: ChatMessage) => {
      if (incoming.matchId !== matchId) return;

      setMessages((previous) => {
        if (previous.some((message) => message._id === incoming._id)) {
          return previous;
        }

        return [...previous, incoming];
      });

      if (getUserId(incoming.senderId) !== currentUserId) {
        shouldScrollRef.current = true;
        void markMessagesRead();
      }
    });

    socket.on('chat:message-updated', (updated: ChatMessage) => {
      if (!updated?._id || updated.matchId !== matchId) return;

      setMessages((previous) =>
        previous.map((message) =>
          message._id === updated._id
            ? { ...message, ...updated }
            : message,
        ),
      );
    });

    socket.on('chat:message-deleted', (payload: DeletedPayload) => {
      if (
        !payload ||
        payload.matchId !== matchId ||
        !payload.messageId
      ) {
        return;
      }

      setMessages((previous) =>
        previous.map((message) =>
          message._id === payload.messageId
            ? {
                ...message,
                content: 'This message was deleted',
                mediaUrl: undefined,
                mediaPublicId: undefined,
                isDeletedForEveryone: true,
              }
            : message,
        ),
      );

      setMenuMessageId((current) =>
        current === payload.messageId ? null : current,
      );

      setEditingMessageId((current) =>
        current === payload.messageId ? null : current,
      );
    });

    socket.on('chat:user-typing', (payload: TypingPayload) => {
      if (payload.userId === otherUser._id) {
        setTyping(payload.isTyping);

        if (typingResetRef.current) {
          clearTimeout(typingResetRef.current);
        }

        if (payload.isTyping) {
          typingResetRef.current = setTimeout(() => {
            setTyping(false);
          }, 4000);
        }
      }
    });

    socket.on('chat:message-read', (payload: ReadPayload) => {
      if (payload.matchId !== matchId) return;
      if (payload.readerId === currentUserId) return;

      const readIds = new Set(payload.messageIds);

      setMessages((previous) =>
        previous.map((message) =>
          readIds.has(message._id)
            ? { ...message, isRead: true, readAt: payload.readAt }
            : message,
        ),
      );
    });

    socket.on('chat:message-delivered', (payload: DeliveredPayload) => {
      if (payload.matchId !== matchId) return;

      const deliveredIds = new Set(payload.messageIds);

      setMessages((previous) =>
        previous.map((message) =>
          deliveredIds.has(message._id)
            ? {
                ...message,
                isDelivered: true,
                deliveredAt: payload.deliveredAt,
              }
            : message,
        ),
      );
    });

    socket.on('chat:access-revoked', () => {
      setError('You can no longer access this conversation.');
      setMessages([]);
      setOtherUser(null);
    });

    return () => {
      if (typingResetRef.current) {
        clearTimeout(typingResetRef.current);
      }

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      socket.emit('chat:typing', matchId, false);
      socket.emit('chat:leave', matchId);
      socket.disconnect();

      socketRef.current = null;
    };
  }, [currentUserId, matchId, otherUser, markMessagesRead]);

  useEffect(() => {
    if (shouldScrollRef.current) {
      scrollToBottom('auto');
      shouldScrollRef.current = false;
    }
  }, [messages, scrollToBottom]);

  const groupedMessages = useMemo(() => {
    const groups: { date: string; messages: ChatMessage[] }[] = [];

    messages.forEach((message) => {
      const date = formatDate(message.createdAt);
      const existing = groups[groups.length - 1];

      if (existing?.date === date) {
        existing.messages.push(message);
      } else {
        groups.push({ date, messages: [message] });
      }
    });

    return groups;
  }, [messages]);

  const handleTyping = (value: string) => {
    setMessageInput(value);

    const socket = socketRef.current;
    if (!socket) return;

    socket.emit('chat:typing', matchId, true);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing', matchId, false);
    }, 1500);
  };

  const chooseMedia = (kind: 'image' | 'video') => {
    if (sending) return;

    const input = fileInputRef.current;
    if (!input) return;

    input.accept =
      kind === 'image'
        ? 'image/jpeg,image/png,image/webp,image/avif'
        : 'video/mp4,video/webm,video/quicktime';

    input.click();
  };

  const handleFileSelection = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again later.
    event.target.value = '';

    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');

    if (!isImage && !isVideo) {
      setError('Choose a supported image or video file.');
      return;
    }

    if (isImage && file.size > MAX_IMAGE_SIZE) {
      setError('Images must be 10 MB or smaller.');
      return;
    }

    if (isVideo && file.size > MAX_VIDEO_SIZE) {
      setError('Videos must be 100 MB or smaller.');
      return;
    }

    setError('');
    setSelectedFile(file);
  };

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();

    const content = messageInput.trim();

    if (sendingRef.current) return;
    if (!selectedFile && !content) return;

    sendingRef.current = true;
    setSending(true);
    setError('');

    try {
      let result: ApiResponse<ChatMessage>;

      if (selectedFile) {
        const formData = new FormData();
        formData.append('media', selectedFile);

        if (content) {
          formData.append('content', content);
        }

        formData.append('clientMessageId', createClientMessageId());

        result = await apiRequest<ApiResponse<ChatMessage>>(
          `/api/messages/${matchId}/media`,
          {
            method: 'POST',
            body: formData,
          },
        );
      } else {
        result = await apiRequest<ApiResponse<ChatMessage>>(
          `/api/messages/${matchId}`,
          {
            method: 'POST',
            body: JSON.stringify({
              content,
              clientMessageId: createClientMessageId(),
            }),
          },
        );
      }

      const sentMessage = result.data;

      if (sentMessage) {
        setMessages((previous) => {
          if (previous.some((message) => message._id === sentMessage._id)) {
            return previous;
          }

          return [...previous, sentMessage];
        });
      }

      setMessageInput('');
      setSelectedFile(null);
      socketRef.current?.emit('chat:typing', matchId, false);
      shouldScrollRef.current = true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Message could not be sent.',
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const loadOlderMessages = async () => {
    if (!pagination?.hasMore || loadingOlder) return;

    setLoadingOlder(true);

    const container = messageListRef.current;
    const previousHeight = container?.scrollHeight || 0;

    try {
      const nextPage = pagination.page + 1;

      const result = await apiRequest<ApiResponse<never>>(
        `/api/messages/${matchId}?page=${nextPage}&limit=${PAGE_SIZE}`,
      );

      const data = result as unknown as {
        messages?: ChatMessage[];
        pagination?: Pagination;
      };

      setMessages((previous) => [
        ...(data.messages || []).filter(
          (message) => !previous.some((item) => item._id === message._id),
        ),
        ...previous,
      ]);

      setPagination(data.pagination || pagination);

      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - previousHeight;
        }
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load older messages.',
      );
    } finally {
      setLoadingOlder(false);
    }
  };

  const editMessage = async (messageId: string) => {
    const content = editingContent.trim();

    if (!content) return;

    const originalMessage = messages.find(
      (message) => message._id === messageId,
    );

    if (
      !originalMessage ||
      getUserId(originalMessage.senderId) !== currentUserId ||
      originalMessage.isDeletedForEveryone
    ) {
      setError('This message can no longer be edited.');
      setEditingMessageId(null);
      return;
    }

    try {
      const result = await apiRequest<ApiResponse<ChatMessage>>(
        `/api/messages/${messageId}/edit`,
        {
          method: 'PATCH',
          body: JSON.stringify({ content }),
        },
      );

      const updated = result.data;

      setMessages((previous) =>
        previous.map((message) =>
          message._id === messageId
            ? updated || {
                ...message,
                content,
                isEdited: true,
                editedAt: new Date().toISOString(),
              }
            : message,
        ),
      );

      setEditingMessageId(null);
      setEditingContent('');
      setMenuMessageId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to edit message.');
    }
  };

  const deleteForMe = async (messageId: string) => {
    if (!window.confirm('Delete this message for you?')) return;

    try {
      await apiRequest(`/api/messages/${messageId}/delete-for-me`, {
        method: 'DELETE',
      });

      setMessages((previous) =>
        previous.filter((message) => message._id !== messageId),
      );

      setMenuMessageId(null);
      setEditingMessageId((current) =>
        current === messageId ? null : current,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete message.');
    }
  };

  const deleteForEveryone = async (messageId: string) => {
    if (!window.confirm('Delete this message for everyone?')) return;

    try {
      await apiRequest(`/api/messages/${messageId}/delete-for-everyone`, {
        method: 'DELETE',
      });

      setMessages((previous) =>
        previous.map((message) =>
          message._id === messageId
            ? {
                ...message,
                content: 'This message was deleted',
                mediaUrl: undefined,
                mediaPublicId: undefined,
                isDeletedForEveryone: true,
              }
            : message,
        ),
      );

      setMenuMessageId(null);
      setEditingMessageId((current) =>
        current === messageId ? null : current,
      );
      setEditingContent('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete message.',
      );
    }
  };

  const handleComposerKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#fffaf8] flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#f2c5d2] border-t-[#d94d78]" />
          <p className="mt-4 text-sm text-[#927b83]">
            Opening your conversation...
          </p>
        </div>
      </main>
    );
  }

  if (!otherUser) {
    return (
      <main className="min-h-screen bg-[#fffaf8] flex items-center justify-center px-5">
        <div className="max-w-sm text-center">
          <h1 className="text-2xl font-semibold text-[#38252d]">
            Conversation unavailable
          </h1>
          <p className="mt-2 text-sm text-[#927b83]">
            {error || 'This conversation could not be opened.'}
          </p>
          <Link
            href="/matches"
            className="mt-6 inline-flex rounded-full bg-[#d94d78] px-6 py-3 text-sm font-semibold text-white"
          >
            Back to matches
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden bg-[#fffaf8] text-[#38252d]">
      <header className="z-20 flex items-center gap-3 border-b border-[#f2e6e8] bg-white/95 px-4 py-3 backdrop-blur">
        <button
          onClick={() => router.push('/matches')}
          className="rounded-full p-2 transition hover:bg-[#fff1f4]"
          aria-label="Back to matches"
        >
          <ArrowLeft size={21} />
        </button>

        <Link
          href={`/profile/${otherUser._id}`}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#f6e3e9]">
            {otherUser.image ? (
              <img
                src={otherUser.image}
                alt={otherUser.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-[#bd6c88]">
                {otherUser.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-sm font-semibold">
                {otherUser.name}
                {otherUser.age ? `, ${otherUser.age}` : ''}
              </h1>
              {otherUser.isVerified && (
                <span className="text-xs text-[#d94d78]" title="Verified">
                  ✓
                </span>
              )}
            </div>
            <p className="text-xs text-[#a28d94]">
              {typing ? 'Typing...' : 'Your Kindred connection'}
            </p>
          </div>
        </Link>

        <Link
          href={`/profile/${otherUser._id}`}
          className="rounded-full border border-[#f1dfe4] px-3 py-2 text-xs font-medium text-[#a54c6b] transition hover:bg-[#fff3f6]"
        >
          Profile
        </Link>
      </header>

      {error && (
        <div className="flex items-center justify-between gap-3 bg-[#fff0f1] px-4 py-2 text-xs text-[#a63c50]">
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      <section
        ref={messageListRef}
        className="flex-1 overflow-y-auto px-4 py-5 sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col">
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="h-20 w-20 overflow-hidden rounded-full border-4 border-white bg-[#f6e3e9] shadow-sm">
              {otherUser.image ? (
                <img
                  src={otherUser.image}
                  alt={otherUser.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-2xl font-semibold text-[#bd6c88]">
                  {otherUser.name.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <h2 className="mt-3 text-lg font-semibold">
              You matched with {otherUser.name}
            </h2>
            <p className="mt-1 max-w-xs text-xs leading-5 text-[#a28d94]">
              This is where your story begins. Say hello and see where the
              conversation goes.
            </p>
          </div>

          {pagination?.hasMore && (
            <button
              onClick={loadOlderMessages}
              disabled={loadingOlder}
              className="mx-auto mb-5 rounded-full border border-[#f0dfe4] bg-white px-4 py-2 text-xs font-medium text-[#a54c6b] disabled:opacity-50"
            >
              {loadingOlder ? 'Loading...' : 'Load older messages'}
            </button>
          )}

          {messages.length === 0 && (
            <div className="py-8 text-center text-sm text-[#a28d94]">
              No messages yet. Start the conversation.
            </div>
          )}

          {groupedMessages.map((group) => (
            <div key={group.date} className="mb-5">
              <div className="mb-5 flex justify-center">
                <span className="rounded-full bg-white px-3 py-1 text-[10px] font-medium text-[#a28d94] shadow-sm">
                  {group.date}
                </span>
              </div>

              <div className="space-y-3">
                {group.messages.map((message) => {
                  const isMine =
                    getUserId(message.senderId) === currentUserId;
                  const isDeleted = message.isDeletedForEveryone;
                  const isMenuOpen = menuMessageId === message._id;
                  const isEditing = editingMessageId === message._id;

                  return (
                    <div
                      key={message._id}
                      className={`group flex ${
                        isMine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div className="relative max-w-[85%] sm:max-w-[70%]">
                        <div
                          className={`rounded-2xl px-4 py-3 shadow-sm ${
                            isMine
                              ? 'rounded-br-md bg-gradient-to-br from-[#dc6488] to-[#bd4775] text-white'
                              : 'rounded-bl-md border border-[#f3e6e9] bg-white text-[#49343c]'
                          }`}
                        >
                          {isEditing && !isDeleted ? (
                            <div className="min-w-[210px]">
                              <textarea
                                value={editingContent}
                                onChange={(event) =>
                                  setEditingContent(event.target.value)
                                }
                                rows={3}
                                maxLength={5000}
                                className="w-full resize-none rounded-lg border border-white/40 bg-white/15 p-2 text-sm text-current outline-none placeholder:text-white/70"
                              />
                              <div className="mt-2 flex justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setEditingMessageId(null);
                                    setEditingContent('');
                                  }}
                                  className="rounded-full px-3 py-1 text-xs"
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={() => void editMessage(message._id)}
                                  disabled={!editingContent.trim()}
                                  className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#bd4775] disabled:opacity-50"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {isDeleted ? (
                                <p className="text-sm italic opacity-75">
                                  This message was deleted
                                </p>
                              ) : (
                                <>
                                  {message.type === 'image' && message.mediaUrl && (
                                    <a
                                      href={message.mediaUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <img
                                        src={message.mediaUrl}
                                        alt="Shared image"
                                        loading="lazy"
                                        className="max-h-72 max-w-full rounded-xl object-cover"
                                      />
                                    </a>
                                  )}

                                  {message.type === 'video' && message.mediaUrl && (
                                    <video
                                      src={message.mediaUrl}
                                      controls
                                      preload="metadata"
                                      className="max-h-72 max-w-full rounded-xl"
                                    />
                                  )}

                                  {message.content && (
                                    <p className="whitespace-pre-wrap break-words text-sm leading-6">
                                      {message.content}
                                    </p>
                                  )}
                                </>
                              )}

                              {message.isEdited && !isDeleted && (
                                <span
                                  className={`mt-1 block text-[9px] ${
                                    isMine
                                      ? 'text-white/70'
                                      : 'text-[#b49da5]'
                                  }`}
                                >
                                  edited
                                </span>
                              )}
                            </>
                          )}

                          <div
                            className={`mt-1.5 flex items-center justify-end gap-1.5 text-[9px] ${
                              isMine ? 'text-white/75' : 'text-[#b49da5]'
                            }`}
                          >
                            <span>{formatTime(message.createdAt)}</span>
                            {isMine && (
                              message.isRead ? (
                                <CheckCheck size={13} className="text-white" />
                              ) : message.isDelivered ? (
                                <CheckCheck size={13} />
                              ) : (
                                <Check size={13} />
                              )
                            )}
                          </div>
                        </div>

                        {!isDeleted && (
                          <div
                            className={`absolute ${
                              isMine ? '-right-2' : '-left-2'
                            } -top-2`}
                          >
                            <button
                              onClick={() =>
                                setMenuMessageId(
                                  isMenuOpen ? null : message._id,
                                )
                              }
                              className="rounded-full border border-[#f0dfe4] bg-white p-1.5 text-[#987984] opacity-0 shadow-sm transition hover:text-[#d94d78] group-hover:opacity-100 focus:opacity-100"
                              aria-label="Message options"
                              aria-expanded={isMenuOpen}
                            >
                              <MoreVertical size={14} />
                            </button>

                            {isMenuOpen && (
                              <div
                                className={`absolute top-8 z-30 w-44 overflow-hidden rounded-xl border border-[#f0e3e7] bg-white py-1 shadow-xl ${
                                  isMine ? 'right-0' : 'left-0'
                                }`}
                              >
                                {isMine && message.type === 'text' && (
                                  <button
                                    onClick={() => {
                                      setEditingMessageId(message._id);
                                      setEditingContent(message.content);
                                      setMenuMessageId(null);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-[#634b55] hover:bg-[#fff4f6]"
                                  >
                                    <Pencil size={14} />
                                    Edit message
                                  </button>
                                )}

                                <button
                                  onClick={() =>
                                    void deleteForMe(message._id)
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-[#634b55] hover:bg-[#fff4f6]"
                                >
                                  <Trash2 size={14} />
                                  Delete for me
                                </button>

                                {isMine && (
                                  <button
                                    onClick={() =>
                                      void deleteForEveryone(message._id)
                                    }
                                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-[#c04461] hover:bg-[#fff4f6]"
                                  >
                                    <Trash2 size={14} />
                                    Delete for everyone
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {typing && (
            <div className="mb-3 flex justify-start">
              <div className="rounded-2xl rounded-bl-md border border-[#f3e6e9] bg-white px-4 py-3 text-xs text-[#a28d94]">
                {otherUser.name} is typing...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </section>

      <footer className="border-t border-[#f2e6e8] bg-white px-3 py-3 sm:px-5">
        {selectedFile && previewUrl && (
          <div className="mx-auto mb-3 flex w-full max-w-3xl items-start gap-3 rounded-xl border border-[#f0e3e7] bg-[#fffaf9] p-3">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#f6e3e9]">
              {selectedFile.type.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt="Selected media preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <video
                  src={previewUrl}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[#634b55]">
                {selectedFile.name}
              </p>
              <p className="mt-1 text-[10px] text-[#a28d94]">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                disabled={sending}
                className="mt-2 text-xs font-medium text-[#c04461] disabled:opacity-50"
              >
                Remove attachment
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={sendMessage}
          className="mx-auto flex w-full max-w-3xl items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            hidden
            onChange={handleFileSelection}
          />

          <div className="flex shrink-0 items-center gap-1 pb-2">
            <button
              type="button"
              onClick={() => chooseMedia('image')}
              disabled={sending}
              title="Attach image"
              className="rounded-full p-2 text-[#b4778d] transition hover:bg-[#fff1f4] disabled:opacity-40"
            >
              <ImageIcon size={19} />
            </button>
            
          </div>

          <textarea
            value={messageInput}
            onChange={(event) => handleTyping(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              selectedFile
                ? 'Add a caption (optional)...'
                : `Message ${otherUser.name}...`
            }
            rows={1}
            maxLength={selectedFile ? 1000 : 5000}
            className="max-h-32 min-h-11 flex-1 resize-y rounded-2xl border border-[#f0e3e7] bg-[#fffaf9] px-4 py-3 text-sm outline-none transition placeholder:text-[#b9a5ac] focus:border-[#e6a5b8] focus:ring-2 focus:ring-[#fbe9ee]"
          />

          <button
            type="submit"
            disabled={(!messageInput.trim() && !selectedFile) || sending}
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e56d91] to-[#c54b79] text-white shadow-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={selectedFile ? 'Send attachment' : 'Send message'}
          >
            {sending ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Send size={17} />
            )}
          </button>
        </form>

        <p className="mx-auto mt-2 max-w-3xl text-center text-[9px] text-[#b9a5ac]">
          Images up to 10 MB · Enter to send · Shift + Enter for a new line
        </p>
      </footer>
    </main>
  );
}
