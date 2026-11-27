
import type { Request, Response } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Swipe from "../models/Swipe.js";
import Match from "../models/Match.js";
import Block from "../models/Block.js";
import ActivityEvent from "../models/ActivityEvent.js";

type SwipeAction = "like" | "pass";

export async function swipeOnUser(req: Request, res: Response) {
  try {
    const swiperId = req.auth?.id;
    const targetUserId = String(req.params.userId ?? "");
    const { action } = req.body as { action?: SwipeAction };

    if (!swiperId || !mongoose.Types.ObjectId.isValid(swiperId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid target user ID"
      });
    }

    if (swiperId === targetUserId) {
      return res.status(400).json({
        success: false,
        message: "You cannot swipe on your own profile"
      });
    }

    if (action !== "like" && action !== "pass") {
      return res.status(400).json({
        success: false,
        message: "Action must be like or pass"
      });
    }

    const swiperObjectId = new mongoose.Types.ObjectId(swiperId);
    const targetObjectId = new mongoose.Types.ObjectId(targetUserId);

    const [swiper, target, existingBlock] = await Promise.all([
      User.findById(swiperId).select("_id isActive onboardingCompleted"),
      User.findById(targetUserId).select("_id isActive onboardingCompleted"),
      Block.findOne({
        $or: [
          {
            blockerId: swiperObjectId,
            blockedUserId: targetObjectId
          },
          {
            blockerId: targetObjectId,
            blockedUserId: swiperObjectId
          }
        ]
      }).select("_id")
    ]);

    if (!swiper || !swiper.isActive || !swiper.onboardingCompleted) {
      return res.status(403).json({
        success: false,
        message: "Your account is not eligible to swipe"
      });
    }

    if (!target || !target.isActive || !target.onboardingCompleted) {
      return res.status(404).json({
        success: false,
        message: "This profile is no longer available"
      });
    }

    if (existingBlock) {
      return res.status(403).json({
        success: false,
        message: "You cannot interact with this profile"
      });
    }

    const existingSwipe = await Swipe.findOne({
      swiperId: swiperObjectId,
      targetUserId: targetObjectId
    });

    if (existingSwipe) {
      return res.status(409).json({
        success: false,
        message: "You have already swiped on this profile"
      });
    }

    await Swipe.create({
      swiperId: swiperObjectId,
      targetUserId: targetObjectId,
      action
    });

    await ActivityEvent.create({
      userId: swiperObjectId,
      eventType: action === "like" ? "like_sent" : "pass_sent",
      targetType: "user",
      targetId: targetUserId
    });

    if (action === "pass") {
      return res.status(200).json({
        success: true,
        action: "pass",
        matched: false,
        message: "Profile passed"
      });
    }

    const reciprocalLike = await Swipe.findOne({
      swiperId: targetObjectId,
      targetUserId: swiperObjectId,
      action: "like"
    });

    if (!reciprocalLike) {
      return res.status(200).json({
        success: true,
        action: "like",
        matched: false,
        message: "Like sent successfully"
      });
    }

    const sortedIds = [swiperId, targetUserId].sort();
    const pairKey = sortedIds.join("_");

    const existingMatch = await Match.findOne({ pairKey });

    if (existingMatch?.status === "unmatched") {
      return res.status(200).json({
        success: true,
        action: "like",
        matched: false,
        message: "This match was previously ended"
      });
    }

    const match = existingMatch || await Match.create({
      users: sortedIds.map(
        (id) => new mongoose.Types.ObjectId(id)
      ),
      pairKey,
      status: "active",
      matchedAt: new Date()
    });

    if (!existingMatch) {
      await Promise.all([
        ActivityEvent.create({
          userId: swiperObjectId,
          eventType: "match_created",
          targetType: "match",
          targetId: match._id.toString()
        }),
        ActivityEvent.create({
          userId: targetObjectId,
          eventType: "match_created",
          targetType: "match",
          targetId: match._id.toString()
        })
      ]);
    }

    return res.status(200).json({
      success: true,
      action: "like",
      matched: true,
      match
    });
  } catch (error) {
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message: "This swipe has already been recorded"
      });
    }

    console.error("Swipe error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process swipe"
    });
  }
}
