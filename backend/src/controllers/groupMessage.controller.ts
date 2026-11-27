
import type { Request, Response } from "express";
import mongoose from "mongoose";

import cloudinary from "../config/cloudinary.js";
import Community from "../models/Community.js";
import CommunityMembership from "../models/CommunityMembership.js";
import GroupMessage from "../models/GroupMessage.js";
import { getIO } from "../socket/index.js";

function getParam(value: unknown): string {
  if (typeof value === "string") return value;

  if (
    Array.isArray(value) &&
    typeof value[0] === "string"
  ) {
    return value[0];
  }

  return "";
}

const validId = (id: unknown): id is string =>
  typeof id === "string" &&
  mongoose.Types.ObjectId.isValid(id);

async function isMember(
  communityId: string,
  userId: string
) {
  return CommunityMembership.exists({
    communityId,
    userId,
    status: "active"
  });
}

function uploadBuffer(
  buffer: Buffer,
  resourceType: "image" | "video"
) {
  return new Promise<{
    secure_url: string;
    public_id: string;
  }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "kindred/group-messages",
        resource_type: resourceType
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            error || new Error("Cloudinary upload failed")
          );
        }

        resolve({
          secure_url: result.secure_url,
          public_id: result.public_id
        });
      }
    );

    stream.end(buffer);
  });
}

export async function listGroupMessages(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (!(await isMember(communityId, userId))) {
      return res.status(403).json({
        success: false,
        message: "Active community membership required"
      });
    }

    const limit = Math.min(
      50,
      Math.max(1, Number(req.query.limit) || 30)
    );

    const filter: Record<string, unknown> = {
      communityId,
      deletedFor: { $ne: userId }
    };

    if (
      typeof req.query.before === "string" &&
      validId(req.query.before)
    ) {
      const cursor = await GroupMessage.findById(
        req.query.before
      ).select("createdAt");

      if (cursor) {
        filter.createdAt = {
          $lt: cursor.createdAt
        };
      }
    }

    const messages = await GroupMessage.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("senderId", "name image isVerified")
      .populate("replyTo", "content type senderId");

    return res.json({
      success: true,
      messages: messages.reverse()
    });
  } catch (error) {
    console.error("List group messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load group messages"
    });
  }
}

export async function sendGroupMessage(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const senderId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (!(await isMember(communityId, senderId))) {
      return res.status(403).json({
        success: false,
        message: "Active community membership required"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    });

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    const clientMessageId =
      typeof req.body.clientMessageId === "string"
        ? req.body.clientMessageId.slice(0, 100)
        : undefined;

    const replyTo =
      typeof req.body.replyTo === "string" &&
      validId(req.body.replyTo)
        ? req.body.replyTo
        : undefined;

    let type: "text" | "image" | "video" = "text";
    let mediaUrl = "";
    let mediaPublicId = "";

    if (req.file) {
      const isVideo =
        req.file.mimetype.startsWith("video/");

      type = isVideo ? "video" : "image";

      const uploaded = await uploadBuffer(
        req.file.buffer,
        isVideo ? "video" : "image"
      );

      mediaUrl = uploaded.secure_url;
      mediaPublicId = uploaded.public_id;
    }

    if (!content && !req.file) {
      return res.status(400).json({
        success: false,
        message: "Message content or media is required"
      });
    }

    if (content.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long"
      });
    }

    if (
      replyTo &&
      !(await GroupMessage.exists({
        _id: replyTo,
        communityId
      }))
    ) {
      return res.status(400).json({
        success: false,
        message: "Reply target not found in this community"
      });
    }

    const message = await GroupMessage.create({
      communityId,
      senderId,
      clientMessageId,
      type,
      content,
      mediaUrl,
      mediaPublicId,
      replyTo
    });

    const populated = await GroupMessage.findById(
      message._id
    )
      .populate("senderId", "name image isVerified")
      .populate("replyTo", "content type senderId");

    getIO()
      .to(`community:${communityId}`)
      .emit("community:message", populated);

    return res.status(201).json({
      success: true,
      message: populated
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: "Message already received"
      });
    }

    console.error("Send group message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send group message"
    });
  }
}

export async function editGroupMessage(
  req: Request,
  res: Response
) {
  try {
    const messageId = getParam(req.params.messageId);
    const userId = req.auth!.id;

    if (!validId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID"
      });
    }

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    if (!content || content.length > 5000) {
      return res.status(400).json({
        success: false,
        message:
          "Message content must be 1–5000 characters"
      });
    }

    const message = await GroupMessage.findOne({
      _id: messageId,
      senderId: userId,
      type: "text",
      isDeletedForEveryone: false
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Editable message not found"
      });
    }

    message.content = content;
    message.isEdited = true;
    message.editedAt = new Date();

    await message.save();

    getIO()
      .to(`community:${message.communityId}`)
      .emit("community:message-updated", message);

    return res.json({
      success: true,
      message
    });
  } catch (error) {
    console.error("Edit group message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to edit message"
    });
  }
}

export async function deleteGroupMessage(
  req: Request,
  res: Response
) {
  try {
    const messageId = getParam(req.params.messageId);
    const userId = req.auth!.id;

    if (!validId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID"
      });
    }

    const message = await GroupMessage.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found"
      });
    }

    const membership =
      await CommunityMembership.findOne({
        communityId: message.communityId,
        userId,
        status: "active"
      });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active community membership required"
      });
    }

    const scope =
      req.query.scope === "me" ? "me" : "everyone";

    if (scope === "everyone") {
      if (
        String(message.senderId) !== userId &&
        !["owner", "moderator"].includes(
          membership.role
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You cannot delete this message for everyone"
        });
      }

      message.isDeletedForEveryone = true;
      message.content = "";
      message.mediaUrl = "";
      message.mediaPublicId = "";

      await message.save();

      getIO()
        .to(`community:${message.communityId}`)
        .emit("community:message-deleted", {
          messageId,
          communityId: String(message.communityId)
        });
    } else {
      const alreadyDeleted = message.deletedFor.some(
        (id: mongoose.Types.ObjectId) =>
          String(id) === userId
      );

      if (!alreadyDeleted) {
        message.deletedFor.push(
          new mongoose.Types.ObjectId(userId)
        );

        await message.save();
      }
    }

    return res.json({
      success: true,
      message:
        scope === "everyone"
          ? "Message deleted for everyone"
          : "Message hidden for you"
    });
  } catch (error) {
    console.error("Delete group message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete message"
    });
  }
}

export async function markGroupMessagesRead(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (!(await isMember(communityId, userId))) {
      return res.status(403).json({
        success: false,
        message: "Active community membership required"
      });
    }

    const ids = Array.isArray(req.body.messageIds)
      ? req.body.messageIds
          .filter(
            (id: unknown) =>
              typeof id === "string" && validId(id)
          )
          .slice(0, 100)
      : [];

    if (!ids.length) {
      return res.status(400).json({
        success: false,
        message:
          "Provide messageIds (maximum 100)"
      });
    }

    await GroupMessage.updateMany(
      {
        _id: { $in: ids },
        communityId,
        senderId: { $ne: userId },
        "readBy.userId": { $ne: userId }
      },
      {
        $push: {
          readBy: {
            userId,
            at: new Date()
          }
        }
      }
    );

    getIO()
      .to(`community:${communityId}`)
      .emit("community:messages-read", {
        communityId,
        userId,
        messageIds: ids
      });

    return res.json({
      success: true
    });
  } catch (error) {
    console.error("Mark group messages read error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update read receipts"
    });
  }
}

export async function markGroupMessagesDelivered(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (!(await isMember(communityId, userId))) {
      return res.status(403).json({
        success: false,
        message: "Active community membership required"
      });
    }

    const ids = Array.isArray(req.body.messageIds)
      ? req.body.messageIds
          .filter(
            (id: unknown) =>
              typeof id === "string" && validId(id)
          )
          .slice(0, 100)
      : [];

    if (!ids.length) {
      return res.status(400).json({
        success: false,
        message:
          "Provide messageIds (maximum 100)"
      });
    }

    await GroupMessage.updateMany(
      {
        _id: { $in: ids },
        communityId,
        senderId: { $ne: userId },
        "deliveredTo.userId": { $ne: userId }
      },
      {
        $push: {
          deliveredTo: {
            userId,
            at: new Date()
          }
        }
      }
    );

    return res.json({
      success: true
    });
  } catch (error) {
    console.error(
      "Mark group messages delivered error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to update delivery receipts"
    });
  }
}
