
import type { Request, Response } from "express";
import mongoose from "mongoose";
import Message from "../models/Message.js";
import Match from "../models/Match.js";
import { getIO } from "../socket/index.js";

export async function editMessage(
  req: Request,
  res: Response
): Promise<Response> {
  try {
    const userId = req.auth?.id;
    const messageId = String(req.params.messageId ?? "");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID"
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

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found"
      });
    }

    if (!message.senderId.equals(userId)) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own messages"
      });
    }

    if (message.type !== "text") {
      return res.status(400).json({
        success: false,
        message: "Only text messages can be edited"
      });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({
        success: false,
        message: "Deleted messages cannot be edited"
      });
    }

    if (message.deletedFor.some((id) => id.equals(userId))) {
      return res.status(400).json({
        success: false,
        message: "This message is deleted from your conversation"
      });
    }

    const match = await Match.findOne({
      _id: message.matchId,
      users: new mongoose.Types.ObjectId(userId),
      status: "active"
    }).select("_id");

    if (!match) {
      return res.status(403).json({
        success: false,
        message: "You no longer have access to this conversation"
      });
    }

    message.content = content;
    message.isEdited = true;
    message.editedAt = new Date();

    await message.save();

    const updatedMessage = await Message.findById(message._id)
      .populate("senderId", "name image")
      .populate("receiverId", "name image")
      .lean();

    if (!updatedMessage) {
      return res.status(500).json({
        success: false,
        message: "Unable to retrieve updated message"
      });
    }

    // Notify both participants in the active conversation.
    try {
      getIO()
        .to(`match:${message.matchId.toString()}`)
        .emit("chat:message-updated", updatedMessage);
    } catch (socketError) {
      console.error("Message edit socket broadcast error:", socketError);
    }

    return res.status(200).json({
      success: true,
      message: "Message edited successfully",
      data: updatedMessage
    });
  } catch (error) {
    console.error("Edit message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to edit message"
    });
  }
}
