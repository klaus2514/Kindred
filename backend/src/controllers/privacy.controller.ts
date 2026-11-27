
import type { Request, Response } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";

const visibilityOptions = [
  "everyone",
  "matches_only",
  "nobody"
] as const;

export async function getPrivacySettings(
  req: Request,
  res: Response
): Promise<Response> {
  try {
    const userId = req.auth?.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const user = await User.findById(userId).select("privacySettings");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      settings: user.privacySettings
    });
  } catch (error) {
    console.error("Get privacy settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve privacy settings"
    });
  }
}

export async function updatePrivacySettings(
  req: Request,
  res: Response
): Promise<Response> {
  try {
    const userId = req.auth?.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const allowedFields = [
      "lastSeenVisibility",
      "showOnlineStatus",
      "readReceipts",
      "typingIndicators"
    ];

    const body = req.body as Record<string, unknown>;

    const submittedFields = Object.keys(body);

    if (
      submittedFields.length === 0 ||
      submittedFields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide valid privacy settings to update"
      });
    }

    if (
      body.lastSeenVisibility !== undefined &&
      !visibilityOptions.includes(
        body.lastSeenVisibility as typeof visibilityOptions[number]
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid last-seen visibility option"
      });
    }

    const booleanFields = [
      "showOnlineStatus",
      "readReceipts",
      "typingIndicators"
    ];

    for (const field of booleanFields) {
      if (
        body[field] !== undefined &&
        typeof body[field] !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} must be a boolean`
        });
      }
    }

    const updates: Record<string, unknown> = {};

    for (const field of submittedFields) {
      updates[`privacySettings.${field}`] = body[field];
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    ).select("privacySettings");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Privacy settings updated successfully",
      settings: user.privacySettings
    });
  } catch (error) {
    console.error("Update privacy settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update privacy settings"
    });
  }
}
