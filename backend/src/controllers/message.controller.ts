
import type { Request, Response } from "express";
import mongoose from "mongoose";
import Match from "../models/Match.js";
import Message from "../models/Message.js";
import Block from "../models/Block.js";
import ActivityEvent from "../models/ActivityEvent.js";
import User from "../models/User.js";
import { getIO } from "../socket/index.js";

async function getConversationAccess(
  matchId: string,
  userId: string
) {
  if (
    !mongoose.Types.ObjectId.isValid(matchId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    return { error: "Invalid ID", status: 400 as const };
  }

  const match = await Match.findOne({
    _id: matchId,
    users: new mongoose.Types.ObjectId(userId),
    status: "active"
  });

  if (!match) {
    return {
      error: "Active conversation not found",
      status: 404 as const
    };
  }

  const otherUserId = match.users.find(
    (id) => id.toString() !== userId
  );

  if (!otherUserId) {
    return {
      error: "Conversation participant not found",
      status: 404 as const
    };
  }

  const [otherUser, block] = await Promise.all([
    User.findById(otherUserId).select("_id isActive"),

    Block.findOne({
      $or: [
        {
          blockerId: new mongoose.Types.ObjectId(userId),
          blockedUserId: otherUserId
        },
        {
          blockerId: otherUserId,
          blockedUserId: new mongoose.Types.ObjectId(userId)
        }
      ]
    }).select("_id")
  ]);

  if (!otherUser || !otherUser.isActive) {
    return {
      error: "This user is unavailable",
      status: 403 as const
    };
  }

  if (block) {
    return {
      error: "Messaging is unavailable",
      status: 403 as const
    };
  }

  return {
    match,
    otherUserId,
    error: null,
    status: 200 as const
  };
}

function parsePositiveInteger(
  value: unknown,
  fallback: number,
  maximum: number
): number {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(Math.floor(parsed), maximum);
}

async function getPopulatedMessage(
  messageId: mongoose.Types.ObjectId | string
) {
  return Message.findById(messageId)
    .populate("senderId", "name image")
    .populate("receiverId", "name image")
    .lean();
}

/**
 * Marks fetched incoming messages as delivered.
 *
 * This covers messages received while the recipient was offline
 * and subsequently loaded through chat history.
 *
 * Returns delivery timestamps keyed by message ID.
 */
async function markFetchedMessagesAsDelivered(
  matchId: mongoose.Types.ObjectId,
  receiverId: mongoose.Types.ObjectId,
  messageIds: mongoose.Types.ObjectId[]
): Promise<Map<string, Date>> {
  const deliveryTimestamps = new Map<string, Date>();

  if (messageIds.length === 0) {
    return deliveryTimestamps;
  }

  const pendingMessages = await Message.find({
    _id: { $in: messageIds },
    matchId,
    receiverId,
    isDelivered: false,
    isDeletedForEveryone: false,
    deletedFor: {
      $ne: receiverId
    }
  }).select("_id senderId");

  if (pendingMessages.length === 0) {
    return deliveryTimestamps;
  }

  const pendingIds = pendingMessages.map(
    (message) => message._id
  );

  const deliveredAt = new Date();

  await Message.updateMany(
    {
      _id: { $in: pendingIds },
      matchId,
      receiverId,
      isDelivered: false,
      isDeletedForEveryone: false,
      deletedFor: {
        $ne: receiverId
      }
    },
    {
      $set: {
        isDelivered: true,
        deliveredAt
      }
    }
  );

  // Retrieve the final state in case another acknowledgement
  // updated a message concurrently.
  const deliveredMessages = await Message.find({
    _id: { $in: pendingIds },
    matchId,
    receiverId,
    isDelivered: true
  }).select("_id senderId deliveredAt").lean();

  const messagesBySender = new Map<string, string[]>();

  for (const message of deliveredMessages) {
    const messageId = message._id.toString();
    const senderId = message.senderId.toString();

    deliveryTimestamps.set(
      messageId,
      message.deliveredAt ?? deliveredAt
    );

    const ids = messagesBySender.get(senderId) ?? [];

    ids.push(messageId);
    messagesBySender.set(senderId, ids);
  }

  // Notify each original sender about their delivered messages.
  if (messagesBySender.size > 0) {
    try {
      const io = getIO();

      for (const [senderId, ids] of messagesBySender) {
        io.to(`user:${senderId}`).emit(
          "chat:message-delivered",
          {
            matchId: matchId.toString(),
            receiverId: receiverId.toString(),
            messageIds: ids,
            deliveredAt: deliveredAt.toISOString()
          }
        );
      }
    } catch (socketError) {
      console.error(
        "History delivery notification error:",
        socketError
      );
    }
  }

  return deliveryTimestamps;
}

// GET /api/messages/:matchId
export async function getMessages(req: Request, res: Response) {
  try {
    const userId = req.auth?.id;
    const matchId = String(req.params.matchId ?? "");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const access = await getConversationAccess(matchId, userId);

    if (access.error || !access.match || !access.otherUserId) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const currentUserId = new mongoose.Types.ObjectId(userId);

    const otherUser = await User.findById(access.otherUserId)
      .select("privacySettings.readReceipts");

    const canShowReadReceipts =
      otherUser?.privacySettings?.readReceipts !== false;

    const page = parsePositiveInteger(
      req.query.page,
      1,
      1_000_000
    );

    const limit = parsePositiveInteger(
      req.query.limit,
      30,
      50
    );

    const skip = (page - 1) * limit;

    const filter = {
      matchId: access.match._id,
      deletedFor: {
        $ne: currentUserId
      }
    };

    const [messages, total] = await Promise.all([
      Message.find(filter)
        .populate("senderId", "name image")
        .populate("receiverId", "name image")
        .sort({
          createdAt: -1,
          _id: -1
        })
        .skip(skip)
        .limit(limit)
        .lean(),

      Message.countDocuments(filter)
    ]);

    // Only messages addressed to the current user need delivery
    // acknowledgement. Deleted messages are never acknowledged.
    const incomingMessageIds = messages
      .filter((message) => {
        const receiverId =
          typeof message.receiverId === "object" &&
          message.receiverId !== null &&
          "_id" in message.receiverId
            ? String(message.receiverId._id)
            : String(message.receiverId);

        return (
          receiverId === userId &&
          !message.isDelivered &&
          !message.isDeletedForEveryone
        );
      })
      .map((message) => message._id);

    const deliveryTimestamps =
      await markFetchedMessagesAsDelivered(
        access.match._id,
        currentUserId,
        incomingMessageIds
      );

    // Reflect newly acknowledged delivery in this response.
    const messagesWithDelivery = messages.map((message) => {
      const deliveredAt = deliveryTimestamps.get(
        message._id.toString()
      );

      if (!deliveredAt) {
        return message;
      }

      return {
        ...message,
        isDelivered: true,
        deliveredAt
      };
    });

    const formattedMessages = messagesWithDelivery
      .reverse()
      .map((message) => {
        if (message.isDeletedForEveryone) {
          return {
            ...message,
            content: "This message was deleted",
            mediaUrl: undefined,
            mediaPublicId: undefined
          };
        }

        return message;
      });

    // Respect the sender's read-receipt privacy setting.
    const privacySafeMessages = formattedMessages.map((message) => {
      const senderId =
        typeof message.senderId === "object" &&
        message.senderId !== null &&
        "_id" in message.senderId
          ? String(message.senderId._id)
          : String(message.senderId);

      if (
        senderId === userId &&
        !canShowReadReceipts
      ) {
        return {
          ...message,
          isRead: false,
          readAt: undefined
        };
      }

      return message;
    });

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      messages: privacySafeMessages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: skip + messages.length < total
      }
    });
  } catch (error) {
    console.error("Get messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load messages"
    });
  }
}

// POST /api/messages/:matchId
export async function sendMessage(req: Request, res: Response) {
  try {
    const userId = req.auth?.id;
    const matchId = String(req.params.matchId ?? "");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const access = await getConversationAccess(matchId, userId);

    if (access.error || !access.match || !access.otherUserId) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    if (!content) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty"
      });
    }

    if (content.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 5000 characters"
      });
    }

    let clientMessageId: string | undefined;

    if (req.body.clientMessageId !== undefined) {
      if (typeof req.body.clientMessageId !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid client message ID"
        });
      }

      clientMessageId = req.body.clientMessageId.trim();

      if (
        !clientMessageId ||
        clientMessageId.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Client message ID must contain 1 to 100 characters"
        });
      }
    }

    const senderObjectId = new mongoose.Types.ObjectId(userId);

    // Return an existing message if this is a retry.
    if (clientMessageId) {
      const existingMessage = await Message.findOne({
        matchId: access.match._id,
        senderId: senderObjectId,
        clientMessageId
      }).select("_id");

      if (existingMessage) {
        const populatedMessage = await getPopulatedMessage(
          existingMessage._id
        );

        if (!populatedMessage) {
          return res.status(500).json({
            success: false,
            message: "Unable to retrieve existing message"
          });
        }

        return res.status(200).json({
          success: true,
          message: "Message was already sent",
          duplicate: true,
          data: populatedMessage
        });
      }
    }

    let message;

    try {
      message = await Message.create({
        matchId: access.match._id,
        senderId: senderObjectId,
        receiverId: access.otherUserId,
        ...(clientMessageId ? { clientMessageId } : {}),
        type: "text",
        content
      });
    } catch (error: unknown) {
      const mongoError = error as {
        code?: number;
      };

      if (mongoError.code === 11000 && clientMessageId) {
        const existingMessage = await Message.findOne({
          matchId: access.match._id,
          senderId: senderObjectId,
          clientMessageId
        }).select("_id");

        if (existingMessage) {
          const populatedMessage = await getPopulatedMessage(
            existingMessage._id
          );

          if (!populatedMessage) {
            return res.status(500).json({
              success: false,
              message: "Unable to retrieve existing message"
            });
          }

          return res.status(200).json({
            success: true,
            message: "Message was already sent",
            duplicate: true,
            data: populatedMessage
          });
        }
      }

      throw error;
    }

    access.match.lastMessageAt = new Date();
    await access.match.save();

    await ActivityEvent.create({
      userId: senderObjectId,
      eventType: "message_sent",
      targetType: "match",
      targetId: access.match._id.toString()
    });

    const populatedMessage = await getPopulatedMessage(message._id);

    if (!populatedMessage) {
      return res.status(500).json({
        success: false,
        message: "Message was saved but could not be retrieved"
      });
    }

    try {
      getIO()
        .to(`match:${access.match._id.toString()}`)
        .except(`user:${userId}`)
        .emit("chat:new-message", populatedMessage);
    } catch (socketError) {
      console.error("Socket message broadcast error:", socketError);
    }

    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      duplicate: false,
      data: populatedMessage
    });
  } catch (error) {
    console.error("Send message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send message"
    });
  }
}

// PATCH /api/messages/:matchId/read
export async function markMessagesAsRead(
  req: Request,
  res: Response
) {
  try {
    const userId = req.auth?.id;
    const matchId = String(req.params.matchId ?? "");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const access = await getConversationAccess(matchId, userId);

    if (access.error || !access.match || !access.otherUserId) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const currentUserId = new mongoose.Types.ObjectId(userId);

    const currentUser = await User.findById(currentUserId)
      .select("privacySettings.readReceipts");

    if (!currentUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const readAt = new Date();

    const unreadMessages = await Message.find({
      matchId: access.match._id,
      receiverId: currentUserId,
      isRead: false,
      isDeletedForEveryone: false,
      deletedFor: {
        $ne: currentUserId
      }
    }).select("_id isDelivered");

    if (unreadMessages.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No unread messages",
        modifiedCount: 0
      });
    }

    const messageIds = unreadMessages.map((message) =>
      message._id.toString()
    );

    const previouslyUndeliveredIds = unreadMessages
      .filter((message) => !message.isDelivered)
      .map((message) => message._id.toString());

    const result = await Message.updateMany(
      {
        _id: {
          $in: unreadMessages.map((message) => message._id)
        },
        matchId: access.match._id,
        receiverId: currentUserId,
        isRead: false
      },
      {
        $set: {
          isRead: true,
          readAt,
          isDelivered: true,
          deliveredAt: readAt
        }
      }
    );

    // Reading a message also confirms its delivery.
    if (previouslyUndeliveredIds.length > 0) {
      try {
        getIO()
          .to(`user:${access.otherUserId.toString()}`)
          .emit("chat:message-delivered", {
            matchId: access.match._id.toString(),
            receiverId: userId,
            messageIds: previouslyUndeliveredIds,
            deliveredAt: readAt.toISOString()
          });
      } catch (socketError) {
        console.error(
          "Delivery receipt broadcast error:",
          socketError
        );
      }
    }

    // Read receipts remain controlled by the recipient's privacy setting.
    if (
      currentUser.privacySettings?.readReceipts !== false &&
      result.modifiedCount > 0
    ) {
      try {
        getIO()
          .to(`user:${access.otherUserId.toString()}`)
          .emit("chat:message-read", {
            matchId: access.match._id.toString(),
            readerId: userId,
            messageIds,
            readAt: readAt.toISOString()
          });
      } catch (socketError) {
        console.error(
          "Read receipt broadcast error:",
          socketError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Messages marked as read",
      modifiedCount: result.modifiedCount
    });
  } catch (error) {
    console.error("Mark messages read error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update read receipts"
    });
  }
}
