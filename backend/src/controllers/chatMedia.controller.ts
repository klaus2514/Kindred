
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { Readable } from "stream";

import Message from "../models/Message.js";
import Match from "../models/Match.js";
import User from "../models/User.js";
import Block from "../models/Block.js";
import ActivityEvent from "../models/ActivityEvent.js";
import cloudinary from "../config/cloudinary.js";
import { getIO } from "../socket/index.js";
import { validateChatMediaSize } from "../middleware/chatMediaUpload.js";

type MediaType = "image";

function getUserId(req: Request): string | null {
  const id = req.auth?.id;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  return id;
}

function uploadToCloudinary(
  buffer: Buffer,
  userId: string
): Promise<{ url: string; publicId: string }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `kindred/chat/${userId}`,
        resource_type: "image",
        transformation: [
          { width: 1600, height: 1600, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" }
        ]
      },
      (error, result) => {
        if (error || !result) {
          reject(error || new Error("Image upload failed"));
          return;
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id
        });
      }
    );

    Readable.from([buffer]).pipe(stream);
  });
}

async function deleteCloudinaryMedia(
  publicId: string
): Promise<void> {
  await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true
  });
}

// POST /api/messages/:matchId/media
export async function sendMediaMessage(
  req: Request,
  res: Response
): Promise<Response> {
  let uploadedPublicId = "";
  let createdMessageId = "";

  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid user session"
      });
    }

    const matchId = String(req.params.matchId ?? "");

    if (!mongoose.Types.ObjectId.isValid(matchId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid match ID"
      });
    }

    const file = req.file;

    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select an image"
      });
    }

    // Videos and all non-image attachments are rejected.
    if (!file.mimetype.startsWith("image/")) {
      return res.status(400).json({
        success: false,
        message: "Only image attachments are supported"
      });
    }

    if (!validateChatMediaSize(file)) {
      return res.status(400).json({
        success: false,
        message: "Images must be 10 MB or smaller"
      });
    }

    const type: MediaType = "image";

    const caption =
      typeof req.body?.content === "string"
        ? req.body.content.trim()
        : "";

    if (caption.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Caption cannot exceed 1000 characters"
      });
    }

    let clientMessageId: string | undefined;

    if (req.body?.clientMessageId !== undefined) {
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

    // Verify active match membership.
    const match = await Match.findOne({
      _id: matchId,
      status: "active",
      users: senderObjectId
    }).select("users status");

    if (!match) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation"
      });
    }

    const receiverId = match.users.find(
      (participantId) => !participantId.equals(senderObjectId)
    );

    if (!receiverId) {
      return res.status(403).json({
        success: false,
        message: "Conversation participant not found"
      });
    }

    // Both accounts must be active and neither participant may have
    // blocked the other.
    const [sender, receiver, block] = await Promise.all([
      User.findById(senderObjectId).select("_id isActive"),
      User.findById(receiverId).select("_id isActive"),
      Block.findOne({
        $or: [
          {
            blockerId: senderObjectId,
            blockedUserId: receiverId
          },
          {
            blockerId: receiverId,
            blockedUserId: senderObjectId
          }
        ]
      }).select("_id")
    ]);

    if (!sender || !sender.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is unavailable"
      });
    }

    if (!receiver || !receiver.isActive) {
      return res.status(403).json({
        success: false,
        message: "This user is unavailable"
      });
    }

    if (block) {
      return res.status(403).json({
        success: false,
        message: "Messaging is unavailable"
      });
    }

    // Idempotency: do not upload the same image twice on retries.
    if (clientMessageId) {
      const existingMessage = await Message.findOne({
        matchId: match._id,
        senderId: senderObjectId,
        clientMessageId
      })
        .populate("senderId", "name image")
        .populate("receiverId", "name image")
        .lean();

      if (existingMessage) {
        return res.status(200).json({
          success: true,
          message: "Image message already exists",
          duplicate: true,
          data: existingMessage
        });
      }
    }

    // Upload image to Cloudinary.
    const uploaded = await uploadToCloudinary(
      file.buffer,
      userId
    );

    uploadedPublicId = uploaded.publicId;

    // Save image message.
    const message = await Message.create({
      matchId: match._id,
      senderId: senderObjectId,
      receiverId,
      ...(clientMessageId ? { clientMessageId } : {}),
      type,
      content: caption,
      mediaUrl: uploaded.url,
      mediaPublicId: uploaded.publicId
    });

    createdMessageId = message._id.toString();

    // Update conversation preview timestamp.
    await Match.updateOne(
      { _id: match._id },
      {
        $set: {
          lastMessageAt: new Date()
        }
      }
    );

    // Activity logging should not invalidate a successfully sent message.
    try {
      await ActivityEvent.create({
        userId: senderObjectId,
        eventType: "message_sent",
        targetType: "match",
        targetId: match._id.toString()
      });
    } catch (activityError) {
      console.error(
        "Media message activity logging error:",
        activityError
      );
    }

    const populatedMessage = await Message.findById(message._id)
      .populate("senderId", "name image")
      .populate("receiverId", "name image")
      .lean();

    if (!populatedMessage) {
      throw new Error("Unable to retrieve uploaded message");
    }

    // Socket failure must not undo a successfully saved message.
    try {
      getIO()
        .to(`match:${match._id.toString()}`)
        .except(`user:${userId}`)
        .emit("chat:new-message", populatedMessage);
    } catch (socketError) {
      console.error(
        "Media message socket broadcast error:",
        socketError
      );
    }

    return res.status(201).json({
      success: true,
      message: "Image message sent successfully",
      duplicate: false,
      data: populatedMessage
    });
  } catch (error) {
    console.error("Send media message error:", error);

    // Roll back an incomplete message and its uploaded asset.
    if (createdMessageId) {
      try {
        await Message.deleteOne({
          _id: createdMessageId
        });
      } catch (cleanupError) {
        console.error("Message cleanup error:", cleanupError);
      }
    }

    if (uploadedPublicId) {
      try {
        await deleteCloudinaryMedia(uploadedPublicId);
      } catch (cleanupError) {
        console.error("Chat image cleanup error:", cleanupError);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to send image message"
    });
  }
}
