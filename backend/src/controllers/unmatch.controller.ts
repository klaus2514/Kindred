
import type { Request, Response } from "express";
import mongoose from "mongoose";
import Match from "../models/Match.js";

export async function unmatchUser(req: Request, res: Response) {
  try {
    const userId = req.auth?.id;
    const matchId = String(req.params.matchId ?? "");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(matchId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid match ID"
      });
    }

    const match = await Match.findOne({
      _id: matchId,
      users: new mongoose.Types.ObjectId(userId),
      status: "active"
    });

    if (!match) {
      return res.status(404).json({
        success: false,
        message: "Active match not found"
      });
    }

    match.status = "unmatched";
    await match.save();

    return res.status(200).json({
      success: true,
      message: "You have unmatched successfully"
    });
  } catch (error) {
    console.error("Unmatch error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to unmatch"
    });
  }
}
