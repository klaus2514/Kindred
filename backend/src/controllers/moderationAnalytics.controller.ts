
import type { Request, Response } from "express";

import Report from "../models/Report.js";
import Post from "../models/Post.js";
import Admin from "../models/Admin.js";
import AdminAuditLog from "../models/AdminAuditLog.js";

const allowedPeriods = [7, 30, 90, 365] as const;

interface CountAggregationResult {
  _id: string;
  count: number;
}

interface ResolutionAggregationResult {
  _id: string;
  count: number;
  averageResolutionHours: number | null;
}

interface DailyReportAggregationResult {
  _id: string;
  count: number;
}

interface ModerationActionAggregationResult {
  _id: {
    action: string;
    targetType: string;
  };
  count: number;
}

interface StaffActivityAggregationResult {
  adminId: string;
  name?: string;
  email?: string;
  role?: string;
  totalActions: number;
  postsAffected: number;
  reportsAffected: number;
}

type ReportStatus = "pending" | "under_review" | "resolved" | "dismissed";
type PostStatus = "active" | "hidden" | "deleted";
type ResolutionStatus = "resolved" | "dismissed";

export async function getModerationAnalytics(
  req: Request,
  res: Response
) {
  try {
    const requestedDays = Number(req.query.days ?? 30);

    if (
      !Number.isInteger(requestedDays) ||
      !allowedPeriods.includes(
        requestedDays as (typeof allowedPeriods)[number]
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Period must be 7, 30, 90 or 365 days",
      });
    }

    const now = new Date();

    const startDate = new Date(
      now.getTime() - requestedDays * 24 * 60 * 60 * 1000
    );

    const reportPeriodFilter = {
      createdAt: { $gte: startDate, $lte: now },
    };

    const resolvedPeriodFilter = {
      resolvedAt: { $gte: startDate, $lte: now },
      status: { $in: ["resolved", "dismissed"] },
    };

    const auditPeriodFilter = {
      targetType: { $in: ["post", "report"] },
      createdAt: { $gte: startDate, $lte: now },
    };

    const [
      totalReports,
      reportStatusResults,
      resolutionResults,
      postStatusResults,
      dailyReportResults,
      moderationActionResults,
      staffActivityResults,
    ] = await Promise.all([
      // Reports received during the selected period.
      Report.countDocuments(reportPeriodFilter),

      // Report status breakdown.
      Report.aggregate<CountAggregationResult>([
        { $match: reportPeriodFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      // Reports resolved or dismissed during the selected period.
      Report.aggregate<ResolutionAggregationResult>([
        { $match: resolvedPeriodFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            averageResolutionHours: {
              $avg: {
                $divide: [
                  { $subtract: ["$resolvedAt", "$createdAt"] },
                  1000 * 60 * 60,
                ],
              },
            },
          },
        },
      ]),

      // Current post status totals, independent of selected period.
      Post.aggregate<CountAggregationResult>([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      // Daily report volume.
      Report.aggregate<DailyReportAggregationResult>([
        { $match: reportPeriodFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Moderation actions grouped by action and resource.
      AdminAuditLog.aggregate<ModerationActionAggregationResult>([
        { $match: auditPeriodFilter },
        {
          $group: {
            _id: {
              action: "$action",
              targetType: "$targetType",
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      // Moderation activity grouped by administrator.
      AdminAuditLog.aggregate<StaffActivityAggregationResult>([
        { $match: auditPeriodFilter },
        {
          $group: {
            _id: "$adminId",
            totalActions: { $sum: 1 },
            postsAffected: {
              $sum: {
                $cond: [
                  { $eq: ["$targetType", "post"] },
                  1,
                  0,
                ],
              },
            },
            reportsAffected: {
              $sum: {
                $cond: [
                  { $eq: ["$targetType", "report"] },
                  1,
                  0,
                ],
              },
            },
          },
        },
        {
          $lookup: {
            from: Admin.collection.name,
            localField: "_id",
            foreignField: "_id",
            as: "admin",
          },
        },
        {
          $unwind: {
            path: "$admin",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            _id: 0,
            adminId: "$_id",
            name: "$admin.name",
            email: "$admin.email",
            role: "$admin.role",
            totalActions: 1,
            postsAffected: 1,
            reportsAffected: 1,
          },
        },
        { $sort: { totalActions: -1 } },
      ]),
    ]);

    // Report status breakdown.
    const reportStatuses: Record<ReportStatus, number> = {
      pending: 0,
      under_review: 0,
      resolved: 0,
      dismissed: 0,
    };

    for (const item of reportStatusResults) {
      switch (item._id) {
        case "pending":
        case "under_review":
        case "resolved":
        case "dismissed":
          reportStatuses[item._id] = Number(item.count) || 0;
          break;
      }
    }

    // Resolution statistics.
    const resolution: {
      resolved: number;
      dismissed: number;
      totalResolved: number;
      averageResolutionHours: number;
    } = {
      resolved: 0,
      dismissed: 0,
      totalResolved: 0,
      averageResolutionHours: 0,
    };

    let weightedResolutionHours = 0;

    for (const item of resolutionResults) {
      if (
        item._id === "resolved" ||
        item._id === "dismissed"
      ) {
        const status: ResolutionStatus = item._id;
        const count = Number(item.count) || 0;

        resolution[status] = count;

        const averageHours = Number(
          item.averageResolutionHours
        );

        if (Number.isFinite(averageHours)) {
          weightedResolutionHours += averageHours * count;
        }
      }
    }

    // Total reports closed during the selected period.
    resolution.totalResolved =
      resolution.resolved + resolution.dismissed;

    // Weighted average across resolved and dismissed reports.
    if (resolution.totalResolved > 0) {
      resolution.averageResolutionHours =
        Math.round(
          (weightedResolutionHours / resolution.totalResolved) * 100
        ) / 100;
    }

    // Current post status breakdown.
    const postStatuses: Record<PostStatus, number> = {
      active: 0,
      hidden: 0,
      deleted: 0,
    };

    for (const item of postStatusResults) {
      switch (item._id) {
        case "active":
        case "hidden":
        case "deleted":
          postStatuses[item._id] = Number(item.count) || 0;
          break;
      }
    }

    // Total moderation actions.
    const totalModerationActions = moderationActionResults.reduce(
      (sum, item) => sum + (Number(item.count) || 0),
      0
    );

    return res.status(200).json({
      success: true,

      period: {
        days: requestedDays,
        startDate,
        endDate: now,
      },

      reports: {
        received: totalReports,
        byStatus: reportStatuses,
        resolvedDuringPeriod: resolution.resolved,
        dismissedDuringPeriod: resolution.dismissed,
        totalClosedDuringPeriod: resolution.totalResolved,
        averageResolutionHours: resolution.averageResolutionHours,
      },

      posts: {
        currentStatus: postStatuses,
        total:
          postStatuses.active +
          postStatuses.hidden +
          postStatuses.deleted,
      },

      trends: {
        dailyReports: dailyReportResults.map((item) => ({
          date: item._id,
          count: item.count,
        })),
      },

      moderation: {
        totalActions: totalModerationActions,

        actions: moderationActionResults.map((item) => ({
          action: item._id.action,
          targetType: item._id.targetType,
          count: item.count,
        })),

        staffActivity: staffActivityResults,
      },
    });
  } catch (error) {
    console.error("Get moderation analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve moderation analytics",
    });
  }
}
