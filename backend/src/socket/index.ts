
import { Server, Socket } from "socket.io";
import type { Server as HTTPServer } from "http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import Match from "../models/Match.js";
import User from "../models/User.js";
import Block from "../models/Block.js";
import Message from "../models/Message.js";

import {
  addUserSocket,
  removeUserSocket
} from "./presence.js";

interface SocketData {
  userId: string;
}

interface ClientToServerEvents {
  "chat:join": (
    matchId: string,
    callback?: (result: {
      success: boolean;
      message: string;
    }) => void
  ) => void;

  "chat:leave": (matchId: string) => void;

  "chat:typing": (
    matchId: string,
    isTyping: boolean
  ) => void;

  "chat:message-delivered": (
    data: {
      matchId: string;
      messageIds: string[];
    },
    callback?: (result: {
      success: boolean;
      message: string;
      modifiedCount?: number;
    }) => void
  ) => void;
}

interface ServerToClientEvents {
  "chat:user-typing": (data: {
    userId: string;
    isTyping: boolean;
  }) => void;

  "chat:new-message": (message: unknown) => void;

  "chat:message-read": (data: {
    matchId: string;
    readerId: string;
    messageIds: string[];
    readAt: string;
  }) => void;

  "chat:message-delivered": (data: {
    matchId: string;
    receiverId: string;
    messageIds: string[];
    deliveredAt: string;
  }) => void;

  "chat:access-revoked": (data: {
    matchId: string;
    reason: "blocked" | "unmatched";
  }) => void;

  "presence:update": (data: {
    userId: string;
    isOnline?: boolean;
    lastActiveAt?: string;
  }) => void;
  
"chat:message-deleted": (data: {
  matchId: string;
  messageId: string;
  deletedBy: string;
}) => void;
  "chat:message-updated": (message: unknown) => void;
  "community:message": (message: unknown) => void;

  "community:message-updated": (message: unknown) => void;

  "community:message-deleted": (data: {
    messageId: string;
    communityId: string;
  }) => void;

  "community:messages-read": (data: {
    communityId: string;
    userId: string;
    messageIds: string[];
  }) => void;
}

type KindredSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

let io: Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
> | null = null;

function getCookie(
  cookieHeader: string | undefined,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");

  for (const cookie of cookies) {
    const separatorIndex = cookie.indexOf("=");

    if (separatorIndex === -1) continue;

    const name = cookie.slice(0, separatorIndex).trim();
    const value = cookie.slice(separatorIndex + 1).trim();

    if (name === cookieName) {
      return decodeURIComponent(value);
    }
  }

  return null;
}

function getRoomName(matchId: string): string {
  return `match:${matchId}`;
}

export function revokeConversationAccess(
  matchId: string,
  userIds: string[],
  reason: "blocked" | "unmatched"
): void {
  if (!io) return;

  const roomName = getRoomName(matchId);

  for (const userId of new Set(userIds)) {
    io.to(`user:${userId}`).emit("chat:access-revoked", {
      matchId,
      reason
    });

    io.in(`user:${userId}`).socketsLeave(roomName);
  }
}

async function hasConversationAccess(
  matchId: string,
  userId: string
): Promise<boolean> {
  if (
    !mongoose.Types.ObjectId.isValid(matchId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    return false;
  }

  const currentUserId = new mongoose.Types.ObjectId(userId);

  const match = await Match.findOne({
    _id: matchId,
    users: currentUserId,
    status: "active"
  }).select("users");

  if (!match) return false;

  const otherUserId = match.users.find(
    (id) => !id.equals(currentUserId)
  );

  if (!otherUserId) return false;

  const [currentUser, otherUser, block] = await Promise.all([
    User.findById(currentUserId).select("_id isActive"),
    User.findById(otherUserId).select("_id isActive"),

    Block.findOne({
      $or: [
        {
          blockerId: currentUserId,
          blockedUserId: otherUserId
        },
        {
          blockerId: otherUserId,
          blockedUserId: currentUserId
        }
      ]
    }).select("_id")
  ]);

  return Boolean(
    currentUser?.isActive &&
    otherUser?.isActive &&
    !block
  );
}

async function broadcastPresence(
  userId: string,
  isOnline: boolean,
  lastActiveAt?: Date
) {
  if (!io) return;

  try {
    const subjectObjectId = new mongoose.Types.ObjectId(userId);

    const [matches, subject] = await Promise.all([
      Match.find({
        users: subjectObjectId,
        status: "active"
      }).select("users"),

      User.findById(subjectObjectId).select(
        "isActive privacySettings.showOnlineStatus privacySettings.lastSeenVisibility"
      )
    ]);

    if (!subject?.isActive) return;

    const recipientIds = new Set<string>();

    for (const match of matches) {
      for (const participantId of match.users) {
        const participant = participantId.toString();

        if (participant !== userId) {
          recipientIds.add(participant);
        }
      }
    }

    if (recipientIds.size === 0) return;

    const [recipients, blocks] = await Promise.all([
      User.find({
        _id: { $in: Array.from(recipientIds) },
        isActive: true
      }).select("_id"),

      Block.find({
        $or: [
          {
            blockerId: subjectObjectId,
            blockedUserId: { $in: Array.from(recipientIds) }
          },
          {
            blockerId: { $in: Array.from(recipientIds) },
            blockedUserId: subjectObjectId
          }
        ]
      }).select("blockerId blockedUserId")
    ]);

    const blockedIds = new Set<string>();

    for (const block of blocks) {
      const blockerId = block.blockerId.toString();
      const blockedUserId = block.blockedUserId.toString();

      blockedIds.add(
        blockerId === userId ? blockedUserId : blockerId
      );
    }

    const showOnlineStatus =
      subject.privacySettings?.showOnlineStatus !== false;

    const visibility =
      subject.privacySettings?.lastSeenVisibility ??
      "matches_only";

    const canShowLastSeen =
      visibility === "everyone" ||
      visibility === "matches_only";

    if (!showOnlineStatus && !canShowLastSeen) return;

    const presenceData: {
      userId: string;
      isOnline?: boolean;
      lastActiveAt?: string;
    } = {
      userId
    };

    if (showOnlineStatus) {
      presenceData.isOnline = isOnline;
    }

    if (!isOnline && canShowLastSeen && lastActiveAt) {
      presenceData.lastActiveAt = lastActiveAt.toISOString();
    }

    for (const recipient of recipients) {
      const recipientId = recipient._id.toString();

      if (blockedIds.has(recipientId)) continue;

      io.to(`user:${recipientId}`).emit(
        "presence:update",
        presenceData
      );
    }
  } catch (error) {
    console.error("Presence broadcast error:", error);
  }
}

export function initializeSocket(httpServer: HTTPServer) {
  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is missing");
  }

  io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: frontendUrl,
      credentials: true,
      methods: ["GET", "POST"]
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = getCookie(
        socket.handshake.headers.cookie,
        "kindred_token"
      );

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return next(
          new Error("Authentication configuration error")
        );
      }

      const decoded = jwt.verify(
        token,
        secret
      ) as jwt.JwtPayload;

      const userId = decoded.sub;
      const role = decoded.role;

      if (
        typeof userId !== "string" ||
        !mongoose.Types.ObjectId.isValid(userId) ||
        role !== "user"
      ) {
        return next(new Error("Invalid user session"));
      }

      const user = await User.findById(userId).select(
        "_id isActive"
      );

      if (!user || user.isActive !== true) {
        return next(new Error("Account unavailable"));
      }

      socket.data.userId = userId;

      return next();
    } catch (error) {
      console.error("Socket authentication error:", error);

      return next(
        new Error("Session expired or invalid")
      );
    }
  });

  io.on("connection", (socket: KindredSocket) => {
    const userId = socket.data.userId;

    console.log(`User connected: ${userId}`);

    void socket.join(`user:${userId}`);

    const becameOnline = addUserSocket(userId, socket.id);

    if (becameOnline) {
      void broadcastPresence(userId, true);
    }

    socket.on("chat:join", async (matchId, callback) => {
      try {
        if (!mongoose.Types.ObjectId.isValid(matchId)) {
          callback?.({
            success: false,
            message: "Invalid conversation ID"
          });
          return;
        }

        const allowed = await hasConversationAccess(
          matchId,
          userId
        );

        if (!allowed) {
          void socket.leave(getRoomName(matchId));

          callback?.({
            success: false,
            message: "Conversation access is unavailable"
          });
          return;
        }

        await socket.join(getRoomName(matchId));

        callback?.({
          success: true,
          message: "Joined conversation successfully"
        });
      } catch (error) {
        console.error("Socket join error:", error);

        callback?.({
          success: false,
          message: "Unable to join conversation"
        });
      }
    });

    socket.on("chat:leave", (matchId) => {
      if (!mongoose.Types.ObjectId.isValid(matchId)) return;

      void socket.leave(getRoomName(matchId));
    });

    socket.on("chat:typing", async (matchId, isTyping) => {
      try {
        if (
          !mongoose.Types.ObjectId.isValid(matchId) ||
          typeof isTyping !== "boolean"
        ) {
          return;
        }

        const roomName = getRoomName(matchId);

        if (!socket.rooms.has(roomName)) return;

        const allowed = await hasConversationAccess(
          matchId,
          userId
        );

        if (!allowed) {
          revokeConversationAccess(
            matchId,
            [userId],
            "unmatched"
          );

          return;
        }

        const user = await User.findById(userId).select(
          "isActive privacySettings.typingIndicators"
        );

        if (!user?.isActive) {
          void socket.leave(roomName);
          return;
        }

        if (user.privacySettings?.typingIndicators === false) {
          socket.to(roomName).emit("chat:user-typing", {
            userId,
            isTyping: false
          });
          return;
        }

        socket.to(roomName).emit("chat:user-typing", {
          userId,
          isTyping
        });
      } catch (error) {
        console.error("Socket typing error:", error);
      }
    });

    socket.on(
      "chat:message-delivered",
      async (data, callback) => {
        try {
          if (
            !data ||
            typeof data.matchId !== "string" ||
            !mongoose.Types.ObjectId.isValid(data.matchId) ||
            !Array.isArray(data.messageIds) ||
            data.messageIds.length === 0 ||
            data.messageIds.length > 100 ||
            !data.messageIds.every(
              (id) =>
                typeof id === "string" &&
                mongoose.Types.ObjectId.isValid(id)
            )
          ) {
            callback?.({
              success: false,
              message: "Invalid delivery acknowledgement"
            });
            return;
          }

          const roomName = getRoomName(data.matchId);

          if (!socket.rooms.has(roomName)) {
            callback?.({
              success: false,
              message: "Join the conversation first"
            });
            return;
          }

          const allowed = await hasConversationAccess(
            data.matchId,
            userId
          );

          if (!allowed) {
            revokeConversationAccess(
              data.matchId,
              [userId],
              "unmatched"
            );

            callback?.({
              success: false,
              message: "Conversation access is unavailable"
            });
            return;
          }

          const currentUserId = new mongoose.Types.ObjectId(userId);
          const matchObjectId = new mongoose.Types.ObjectId(data.matchId);

          const match = await Match.findById(matchObjectId)
            .select("users");

          if (!match) {
            callback?.({
              success: false,
              message: "Conversation not found"
            });
            return;
          }

          const otherUserId = match.users.find(
            (id) => !id.equals(currentUserId)
          );

          if (!otherUserId) {
            callback?.({
              success: false,
              message: "Conversation participant not found"
            });
            return;
          }

          const messageObjectIds = [
            ...new Set(data.messageIds)
          ].map((id) => new mongoose.Types.ObjectId(id));

          const pendingMessages = await Message.find({
            _id: { $in: messageObjectIds },
            matchId: matchObjectId,
            receiverId: currentUserId,
            isDelivered: false,
            isDeletedForEveryone: false,
            deletedFor: {
              $ne: currentUserId
            }
          }).select("_id senderId");

          if (pendingMessages.length === 0) {
            callback?.({
              success: true,
              message: "No pending delivery acknowledgements",
              modifiedCount: 0
            });
            return;
          }

          const deliveredAt = new Date();

          const pendingIds = pendingMessages.map(
            (message) => message._id
          );

          const updateResult = await Message.updateMany(
            {
              _id: { $in: pendingIds },
              matchId: matchObjectId,
              receiverId: currentUserId,
              isDelivered: false,
              isDeletedForEveryone: false,
              deletedFor: {
                $ne: currentUserId
              }
            },
            {
              $set: {
                isDelivered: true,
                deliveredAt
              }
            }
          );

          const messagesBySender = new Map<string, string[]>();

          for (const message of pendingMessages) {
            const senderId = message.senderId.toString();

            const ids = messagesBySender.get(senderId) ?? [];

            ids.push(message._id.toString());

            messagesBySender.set(senderId, ids);
          }

          for (const [senderId, messageIds] of messagesBySender) {
            io?.to(`user:${senderId}`).emit(
              "chat:message-delivered",
              {
                matchId: data.matchId,
                receiverId: userId,
                messageIds,
                deliveredAt: deliveredAt.toISOString()
              }
            );
          }

          callback?.({
            success: true,
            message: "Delivery acknowledged",
            modifiedCount: updateResult.modifiedCount
          });
        } catch (error) {
          console.error(
            "Message delivery acknowledgement error:",
            error
          );

          callback?.({
            success: false,
            message: "Unable to acknowledge message delivery"
          });
        }
      }
    );

    socket.on("disconnect", async () => {
      console.log(`User disconnected: ${userId}`);

      const becameOffline = removeUserSocket(userId, socket.id);

      if (!becameOffline) return;

      try {
        const lastActiveAt = new Date();

        await User.findByIdAndUpdate(userId, {
          $set: { lastActiveAt }
        });

        await broadcastPresence(
          userId,
          false,
          lastActiveAt
        );
      } catch (error) {
        console.error("Presence disconnect error:", error);
      }
    });
  });

  return io;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
}
