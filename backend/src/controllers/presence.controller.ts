
import type { Request, Response } from "express";
import mongoose from "mongoose";

import User from "../models/User.js";
import Match from "../models/Match.js";
import Block from "../models/Block.js";

import { isUserOnline } from "../socket/presence.js";

// GET /api/presence/:userId
export async function getUserPresence(
  req: Request,
  res: Response
) {
  try {
    const viewerId = req.auth?.id;
    const targetId = String(req.params.userId ?? "").trim();

    if (!viewerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(viewerId) ||
      !mongoose.Types.ObjectId.isValid(targetId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const viewerObjectId = new mongoose.Types.ObjectId(viewerId);
    const targetObjectId = new mongoose.Types.ObjectId(targetId);

    const [viewer, target] = await Promise.all([
      User.findById(viewerObjectId).select("_id isActive"),

      User.findById(targetObjectId).select(
        "_id isActive lastActiveAt privacySettings"
      )
    ]);

    if (!viewer?.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is unavailable"
      });
    }

    if (!target || !target.isActive) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const isSelf = viewer._id.equals(target._id);

    // Prevent presence access between blocked users.
    if (!isSelf) {
      const block = await Block.exists({
        $or: [
          {
            blockerId: viewerObjectId,
            blockedUserId: targetObjectId
          },
          {
            blockerId: targetObjectId,
            blockedUserId: viewerObjectId
          }
        ]
      });

      if (block) {
        return res.status(200).json({
          success: true,
          data: {
            userId: targetId,
            available: false
          }
        });
      }
    }

    const visibility =
      target.privacySettings?.lastSeenVisibility ??
      "matches_only";

    let isMatch = false;

    if (!isSelf) {
      isMatch = Boolean(
        await Match.exists({
          users: {
            $all: [viewerObjectId, targetObjectId]
          },
          status: "active"
        })
      );
    }

    // Respect last-seen visibility.
    if (
      !isSelf &&
      (
        visibility === "nobody" ||
        (visibility === "matches_only" && !isMatch)
      )
    ) {
      return res.status(200).json({
        success: true,
        data: {
          userId: targetId,
          available: false
        }
      });
    }

    const online = isUserOnline(targetId);

    const showOnlineStatus =
      target.privacySettings?.showOnlineStatus !== false;

    const data: {
      userId: string;
      available: boolean;
      isOnline?: boolean;
      lastActiveAt?: Date;
    } = {
      userId: targetId,
      available: true
    };

    if (isSelf || showOnlineStatus) {
      data.isOnline = online;
    }

    if (!online && target.lastActiveAt) {
      data.lastActiveAt = target.lastActiveAt;
    }

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    console.error("Get user presence error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve user presence"
    });
  }
}

// GET /api/presence/batch?userIds=id1,id2,id3
export async function getBatchPresence(
  req: Request,
  res: Response
) {
  try {
    const viewerId = req.auth?.id;

    if (!viewerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(viewerId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication session"
      });
    }

    const rawUserIds = String(req.query.userIds ?? "").trim();

    if (!rawUserIds) {
      return res.status(400).json({
        success: false,
        message: "User IDs are required"
      });
    }

    const userIds = [
      ...new Set(
        rawUserIds
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      )
    ];

    if (userIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "User IDs are required"
      });
    }

    if (userIds.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Maximum 50 users allowed per request"
      });
    }

    if (
      userIds.some(
        (id) => !mongoose.Types.ObjectId.isValid(id)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more user IDs are invalid"
      });
    }

    const viewerObjectId = new mongoose.Types.ObjectId(viewerId);

    const targetObjectIds = userIds.map(
      (id) => new mongoose.Types.ObjectId(id)
    );

    const viewer = await User.findById(viewerObjectId)
      .select("_id isActive");

    if (!viewer?.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is unavailable"
      });
    }

    const targets = await User.find({
      _id: { $in: targetObjectIds },
      isActive: true
    }).select("_id lastActiveAt privacySettings");

    const [activeMatches, blocks] = await Promise.all([
      Match.find({
        users: {
          $all: [viewerObjectId],
          $in: targetObjectIds
        },
        status: "active"
      }).select("users"),

      Block.find({
        $or: [
          {
            blockerId: viewerObjectId,
            blockedUserId: { $in: targetObjectIds }
          },
          {
            blockerId: { $in: targetObjectIds },
            blockedUserId: viewerObjectId
          }
        ]
      }).select("blockerId blockedUserId")
    ]);

    const matchedIds = new Set<string>();

    for (const match of activeMatches) {
      for (const participantId of match.users) {
        const participantIdString = participantId.toString();

        if (participantIdString !== viewerId) {
          matchedIds.add(participantIdString);
        }
      }
    }

    const blockedIds = new Set<string>();

    for (const block of blocks) {
      const blockerId = block.blockerId.toString();
      const blockedUserId = block.blockedUserId.toString();

      blockedIds.add(
        blockerId === viewerId
          ? blockedUserId
          : blockerId
      );
    }

    const targetMap = new Map(
      targets.map((target) => [
        target._id.toString(),
        target
      ])
    );

    const data = userIds.map((targetId) => {
      const target = targetMap.get(targetId);

      if (!target || blockedIds.has(targetId)) {
        return {
          userId: targetId,
          available: false
        };
      }

      const isSelf = targetId === viewerId;

      const visibility =
        target.privacySettings?.lastSeenVisibility ??
        "matches_only";

      const isMatch = matchedIds.has(targetId);

      if (
        !isSelf &&
        (
          visibility === "nobody" ||
          (visibility === "matches_only" && !isMatch)
        )
      ) {
        return {
          userId: targetId,
          available: false
        };
      }

      const online = isUserOnline(targetId);

      const showOnlineStatus =
        target.privacySettings?.showOnlineStatus !== false;

      const result: {
        userId: string;
        available: boolean;
        isOnline?: boolean;
        lastActiveAt?: Date;
      } = {
        userId: targetId,
        available: true
      };

      if (isSelf || showOnlineStatus) {
        result.isOnline = online;
      }

      if (!online && target.lastActiveAt) {
        result.lastActiveAt = target.lastActiveAt;
      }

      return result;
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data
    });
  } catch (error) {
    console.error("Get batch presence error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve user presence"
    });
  }
}
