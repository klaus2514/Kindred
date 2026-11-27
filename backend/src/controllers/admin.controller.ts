
import type { Request, Response } from "express";
import User from "../models/User.js";
import ActivityEvent from "../models/ActivityEvent.js";
import { writeAdminAuditLog } from "../services/adminAudit.service.js";
import mongoose from "mongoose";

export async function getAdminDashboard(
  req: Request,
  res: Response
) {
  try {
    const now = new Date();

    const last24Hours = new Date(
      now.getTime() - 24 * 60 * 60 * 1000
    );

    const last7Days = new Date(
      now.getTime() - 7 * 24 * 60 * 60 * 1000
    );

    const last30Days = new Date(
      now.getTime() - 30 * 24 * 60 * 60 * 1000
    );

    const [
      totalUsers,
      activeUsers,
      dailyActiveUsers,
      newUsersLast7Days,
      eventAnalytics
    ] = await Promise.all([
      User.countDocuments(),

      User.countDocuments({
        isActive: true
      }),

      User.countDocuments({
        isActive: true,
        lastActiveAt: { $gte: last24Hours }
      }),

      User.countDocuments({
        createdAt: { $gte: last7Days }
      }),

      ActivityEvent.aggregate([
        {
          $match: {
            createdAt: { $gte: last30Days }
          }
        },
        {
          $group: {
            _id: "$eventType",
            count: { $sum: 1 }
          }
        },
        {
          $sort: { count: -1 }
        }
      ])
    ]);

    await writeAdminAuditLog(req, {
      action: "admin.view_dashboard",
      targetType: "analytics",
      details: {
        period: "last_30_days"
      }
    });

    return res.status(200).json({
      success: true,
      dashboard: {
        totalUsers,
        activeUsers,
        dailyActiveUsers,
        newUsersLast7Days,
        activityLast30Days: eventAnalytics.map((event) => ({
          event: event._id,
          count: event.count
        }))
      }
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load admin dashboard"
    });
  }
}

export async function getAdminUsers(
  req: Request,
  res: Response
) {
  try {
    const page = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(String(req.query.limit ?? "20"), 10) || 20
      )
    );

    const skip = (page - 1) * limit;
    const search = String(req.query.search ?? "").trim();

    const filter: Record<string, unknown> = {};

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } }
      ];
    }

    const isSupport = req.auth?.role === "support";

    const userFields = isSupport
      ? "name email createdAt isActive"
      : "name email image bio communities createdAt lastActiveAt isActive isVerified onboardingCompleted";

    const [users, total] = await Promise.all([
      User.find(filter)
        .select(userFields)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    await writeAdminAuditLog(req, {
      action: "admin.view_users",
      targetType: "user",
      details: {
        page,
        limit,
        hasSearch: Boolean(search)
      }
    });

    return res.status(200).json({
      success: true,
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error("Admin users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load users"
    });
  }
}



export async function getAdminUserDetails(
  req: Request,
  res: Response
) {
  try {
    const userId = req.params.userId;

    if (
      typeof userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    const page = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(String(req.query.limit ?? "20"), 10) || 20
      )
    );

    const skip = (page - 1) * limit;

    const user = await User.findById(userObjectId)
      .select(
        "name email image dateOfBirth gender bio location photos communities communityVisibility datingIntentions interests preferredAgeRange onboardingStep onboardingCompleted isActive isVerified createdAt updatedAt lastActiveAt"
      )
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const [events, totalEvents] = await Promise.all([
      ActivityEvent.find({ userId: userObjectId })
        .select("eventType targetType targetId createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      ActivityEvent.countDocuments({
        userId: userObjectId
      })
    ]);

    await writeAdminAuditLog(req, {
      action: "admin.view_user_details",
      targetType: "user",
      targetId: userId,
      details: {
        activityPage: page,
        activityLimit: limit
      }
    });

    return res.status(200).json({
      success: true,
      user,
      activity: events,
      pagination: {
        page,
        limit,
        total: totalEvents,
        totalPages: Math.ceil(totalEvents / limit)
      }
    });
  } catch (error) {
    console.error("Admin user details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load user details"
    });
  }
}


export async function updateUserStatus(
  req: Request,
  res: Response
) {
  try {
    const { userId } = req.params;
    const { action, reason } = req.body as {
      action?: string;
      reason?: string;
    };

    if (
      typeof userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    if (!["suspend", "reactivate"].includes(action ?? "")) {
      return res.status(400).json({
        success: false,
        message: "Action must be suspend or reactivate"
      });
    }

    if (
      typeof reason !== "string" ||
      reason.trim().length < 5 ||
      reason.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: "A reason between 5 and 500 characters is required"
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    if (action === "suspend" && !user.isActive) {
      return res.status(409).json({
        success: false,
        message: "This account is already suspended"
      });
    }

    if (action === "reactivate" && user.isActive) {
      return res.status(409).json({
        success: false,
        message: "This account is already active"
      });
    }

    user.isActive = action === "reactivate";
    await user.save();

    await writeAdminAuditLog(req, {
      action:
        action === "suspend"
          ? "admin.suspend_user"
          : "admin.reactivate_user",
      targetType: "user",
      targetId: userId,
      details: {
        reason: reason.trim()
      }
    });

    return res.status(200).json({
      success: true,
      message:
        action === "suspend"
          ? "User account suspended successfully"
          : "User account reactivated successfully",
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error("User status update error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update user status"
    });
  }
}
