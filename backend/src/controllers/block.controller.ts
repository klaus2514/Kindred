
import type { Request, Response } from "express";
import mongoose from "mongoose";

import User from "../models/User.js";
import Block from "../models/Block.js";
import Match from "../models/Match.js";
import ActivityEvent from "../models/ActivityEvent.js";

import {
  revokeConversationAccess
} from "../socket/index.js";

export async function blockUser(req: Request, res: Response) {
  try {
    const blockerId = req.auth?.id;
    const blockedUserId = String(req.params.userId ?? "");

    if (!blockerId || !mongoose.Types.ObjectId.isValid(blockerId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(blockedUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    if (blockerId === blockedUserId) {
      return res.status(400).json({
        success: false,
        message: "You cannot block yourself"
      });
    }

    const targetUser = await User.findById(blockedUserId).select("_id");

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const blockerObjectId = new mongoose.Types.ObjectId(blockerId);
    const blockedObjectId = new mongoose.Types.ObjectId(blockedUserId);

    // Create the block only if it does not already exist.
    const existingBlock = await Block.findOne({
      blockerId: blockerObjectId,
      blockedUserId: blockedObjectId
    });

    let newlyBlocked = false;

    if (!existingBlock) {
      await Block.create({
        blockerId: blockerObjectId,
        blockedUserId: blockedObjectId
      });

      newlyBlocked = true;
    }

    // Find active conversations before terminating them.
    const activeMatches = await Match.find({
      users: {
        $all: [
          blockerObjectId,
          blockedObjectId
        ]
      },
      status: "active"
    }).select("_id users");

    // End all active conversations between these users.
    if (activeMatches.length > 0) {
      await Match.updateMany(
        {
          _id: {
            $in: activeMatches.map((match) => match._id)
          },
          status: "active"
        },
        {
          $set: {
            status: "unmatched"
          }
        }
      );

      // Immediately revoke access on every connected device.
      for (const match of activeMatches) {
        revokeConversationAccess(
          match._id.toString(),
          [blockerId, blockedUserId],
          "blocked"
        );
      }
    }

    if (newlyBlocked) {
      await ActivityEvent.create({
        userId: blockerObjectId,
        eventType: "user_blocked",
        targetType: "user",
        targetId: blockedUserId
      });
    }

    return res.status(200).json({
      success: true,
      message: newlyBlocked
        ? "User blocked successfully"
        : "User is already blocked",
      endedConversations: activeMatches.length
    });
  } catch (error) {
    console.error("Block user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to block user"
    });
  }
}

export async function unblockUser(req: Request, res: Response) {
  try {
    const blockerId = req.auth?.id;
    const blockedUserId = String(req.params.userId ?? "");

    if (!blockerId || !mongoose.Types.ObjectId.isValid(blockerId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(blockedUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const result = await Block.findOneAndDelete({
      blockerId,
      blockedUserId
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "This user is not in your blocked list"
      });
    }

    return res.status(200).json({
      success: true,
      message: "User unblocked successfully"
    });
  } catch (error) {
    console.error("Unblock user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to unblock user"
    });
  }
}

export async function getBlockedUsers(req: Request, res: Response) {
  try {
    const blockerId = req.auth?.id;

    if (!blockerId || !mongoose.Types.ObjectId.isValid(blockerId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const blockedUsers = await Block.find({ blockerId })
      .populate({
        path: "blockedUserId",
        select: "name image bio photos"
      })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      blockedUsers
    });
  } catch (error) {
    console.error("Get blocked users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load blocked users"
    });
  }
}
