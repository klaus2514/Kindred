
import type { Request, Response } from "express";
import mongoose from "mongoose";

import Message from "../models/Message.js";
import Match from "../models/Match.js";
import Block from "../models/Block.js";
import cloudinary from "../config/cloudinary.js";
import { getIO } from "../socket/index.js";

type MediaType = "image" | "video";

function getUserId(req: Request): mongoose.Types.ObjectId | null {
  const id = req.auth?.id;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  return new mongoose.Types.ObjectId(id);
}

async function verifyMessageAccess(
  messageId: string,
  userId: mongoose.Types.ObjectId,
  checkBlock = true
) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return { error: "Invalid message ID" as const };
  }

  const message = await Message.findById(messageId);

  if (!message) {
    return { error: "Message not found" as const };
  }

  const match = await Match.findOne({
    _id: message.matchId,
    users: userId,
    status: "active"
  }).select("users");

  if (!match) {
    return {
      error: "You do not have access to this conversation" as const
    };
  }

  const otherUserId = match.users.find(
    (participantId) => !participantId.equals(userId)
  );

  if (!otherUserId) {
    return {
      error: "Conversation participant not found" as const
    };
  }

  if (checkBlock) {
    const block = await Block.findOne({
      $or: [
        {
          blockerId: userId,
          blockedUserId: otherUserId
        },
        {
          blockerId: otherUserId,
          blockedUserId: userId
        }
      ]
    }).select("_id");

    if (block) {
      return {
        error: "You do not have access to this conversation" as const
      };
    }
  }

  return { message };
}

async function deleteCloudinaryMedia(
  publicId: string,
  type: MediaType
): Promise<void> {
  await cloudinary.uploader.destroy(publicId, {
    resource_type: type,
    invalidate: true
  });
}

export async function deleteMessageForMe(
  req: Request,
  res: Response
): Promise<Response> {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid user session"
      });
    }

    const messageId = String(req.params.messageId ?? "");

    // A block should not prevent a user from deleting a message
    // from their own conversation.
    const result = await verifyMessageAccess(
      messageId,
      userId,
      false
    );

    if ("error" in result) {
      return res.status(404).json({
        success: false,
        message: result.error
      });
    }

    const { message } = result;

    if (message.isDeletedForEveryone) {
      return res.status(400).json({
        success: false,
        message: "This message has already been deleted for everyone"
      });
    }

    await Message.updateOne(
      {
        _id: message._id,
        deletedFor: { $ne: userId }
      },
      {
        $addToSet: {
          deletedFor: userId
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: "Message deleted from your conversation"
    });
  } catch (error) {
    console.error("Delete message for me error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete message"
    });
  }
}

export async function deleteMessageForEveryone(
  req: Request,
  res: Response
): Promise<Response> {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid user session"
      });
    }

    const messageId = String(req.params.messageId ?? "");

    const result = await verifyMessageAccess(
      messageId,
      userId,
      true
    );

    if ("error" in result) {
      return res.status(404).json({
        success: false,
        message: result.error
      });
    }

    const { message } = result;

    if (!message.senderId.equals(userId)) {
      return res.status(403).json({
        success: false,
        message: "Only the sender can delete this message for everyone"
      });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({
        success: false,
        message: "This message has already been deleted"
      });
    }

    // Capture Cloudinary details before clearing the database fields.
    const mediaPublicId = message.mediaPublicId
      ? String(message.mediaPublicId)
      : "";

    const mediaType: MediaType | null =
      message.type === "image" || message.type === "video"
        ? message.type
        : null;

    // Persist the deletion first. Cloudinary cleanup must not prevent
    // the message from being deleted for both participants.
    message.isDeletedForEveryone = true;
    message.content = "This message was deleted";
    message.mediaUrl = undefined;
    message.mediaPublicId = undefined;

    await message.save();

    // Notify both participants.
    try {
      getIO()
        .to(`match:${message.matchId.toString()}`)
        .emit("chat:message-deleted", {
          matchId: message.matchId.toString(),
          messageId: message._id.toString(),
          deletedBy: userId.toString()
        });
    } catch (socketError) {
      console.error(
        "Message deletion socket notification error:",
        socketError
      );
    }

    // Remove the associated Cloudinary asset after the deletion is saved.
    if (mediaPublicId && mediaType) {
      try {
        await deleteCloudinaryMedia(mediaPublicId, mediaType);
      } catch (cleanupError) {
        console.error(
          "Deleted chat media Cloudinary cleanup error:",
          cleanupError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Message deleted for everyone",
      messageId: message._id
    });
  } catch (error) {
    console.error("Delete message for everyone error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete message for everyone"
    });
  }
}
