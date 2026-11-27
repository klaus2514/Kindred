
import type { Request, Response } from "express";
import mongoose from "mongoose";

import Report from "../models/Report.js";
import User from "../models/User.js";
import Post from "../models/Post.js";
import ActivityEvent from "../models/ActivityEvent.js";
import { writeAdminAuditLog } from "../services/adminAudit.service.js";

import type {
  ReportCategory,
  ReportStatus,
} from "../models/Report.js";

const allowedCategories: ReportCategory[] = [
  "harassment",
  "fake_profile",
  "scam",
  "inappropriate_content",
  "spam",
  "underage",
  "other",
];

const allowedStatuses: ReportStatus[] = [
  "pending",
  "under_review",
  "resolved",
  "dismissed",
];

const OPEN_STATUSES: ReportStatus[] = [
  "pending",
  "under_review",
];

const validTransitions: Record<ReportStatus, ReportStatus[]> = {
  pending: ["under_review", "resolved", "dismissed"],
  under_review: ["resolved", "dismissed"],
  resolved: [],
  dismissed: [],
};

function validObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

function getParam(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getPagination(req: Request) {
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

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

async function logActivitySafely(
  input: {
    userId: string;
    eventType: "user_reported" | "post_reported";
    targetType: "user" | "post";
    targetId: string;
  }
) {
  try {
    await ActivityEvent.create(input);
  } catch (error) {
    console.error("Report activity logging error:", error);
  }
}

async function logAdminAuditSafely(
  req: Request,
  input: {
    action: string;
    targetType: "report";
    targetId?: string;
    details?: Record<string, unknown>;
  }
) {
  try {
    await writeAdminAuditLog(req, input);
  } catch (error) {
    console.error("Report audit logging error:", error);
  }
}

/**
 * USER: Submit a report against a user or post.
 *
 * POST /api/reports
 *
 * User report:
 * {
 *   "reportedUserId": "...",
 *   "category": "harassment",
 *   "description": "..."
 * }
 *
 * Post report:
 * {
 *   "reportedPostId": "...",
 *   "category": "inappropriate_content",
 *   "description": "..."
 * }
 */
export async function createReport(
  req: Request,
  res: Response
) {
  try {
    const reporterId = req.auth?.id;

    if (!reporterId || req.auth?.role !== "user") {
      return res.status(403).json({
        success: false,
        message: "Only authenticated users can submit reports",
      });
    }

    const body = req.body ?? {};

    const reportedUserId = body.reportedUserId;
    const reportedPostId = body.reportedPostId;
    const category = body.category;
    const description = body.description;

    if (
      reportedUserId !== undefined &&
      !validObjectId(reportedUserId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid reported user ID",
      });
    }

    if (
      reportedPostId !== undefined &&
      !validObjectId(reportedPostId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid reported post ID",
      });
    }

    if (!reportedUserId && !reportedPostId) {
      return res.status(400).json({
        success: false,
        message: "A reported user or post is required",
      });
    }

    if (
      typeof category !== "string" ||
      !allowedCategories.includes(category as ReportCategory)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid report category",
      });
    }

    if (
      typeof description !== "string" ||
      description.trim().length < 10 ||
      description.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must contain 10 to 2000 characters",
      });
    }

    let finalReportedUserId: string;

    if (reportedPostId) {
      const post = await Post.findById(reportedPostId)
        .select("authorId")
        .lean();

      if (!post) {
        return res.status(404).json({
          success: false,
          message: "Reported post not found",
        });
      }

      const authorId = String(post.authorId ?? "");

      if (!validObjectId(authorId)) {
        return res.status(400).json({
          success: false,
          message: "The post does not have a valid author",
        });
      }

      if (
        reportedUserId &&
        reportedUserId !== authorId
      ) {
        return res.status(400).json({
          success: false,
          message: "The reported user must be the post author",
        });
      }

      finalReportedUserId = authorId;
    } else {
      finalReportedUserId = reportedUserId;
    }

    if (finalReportedUserId === reporterId) {
      return res.status(400).json({
        success: false,
        message: "You cannot report yourself or your own post",
      });
    }

    const reportedUser = await User.findById(finalReportedUserId)
      .select("_id");

    if (!reportedUser) {
      return res.status(404).json({
        success: false,
        message: "Reported user not found",
      });
    }

    // A user can have one open report per target.
    const duplicateFilter: Record<string, unknown> = {
      reporterId,
      reportedUserId: finalReportedUserId,
      status: { $in: OPEN_STATUSES },
    };

    if (reportedPostId) {
      duplicateFilter.reportedPostId = reportedPostId;
    } else {
      duplicateFilter.reportedPostId = { $exists: false };
    }

    const existingReport = await Report.findOne(duplicateFilter)
      .select("_id");

    if (existingReport) {
      return res.status(409).json({
        success: false,
        message: "You already have an open report for this target",
      });
    }

    const report = await Report.create({
      reporterId,
      reportedUserId: finalReportedUserId,
      ...(reportedPostId ? { reportedPostId } : {}),
      category: category as ReportCategory,
      description: description.trim(),
    });

    await logActivitySafely({
      userId: reporterId,
      eventType: reportedPostId ? "post_reported" : "user_reported",
      targetType: reportedPostId ? "post" : "user",
      targetId: reportedPostId || finalReportedUserId,
    });

    return res.status(201).json({
      success: true,
      message: "Report submitted successfully",
      report: {
        id: report._id.toString(),
        category: report.category,
        status: report.status,
        createdAt: report.createdAt,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({
        success: false,
        message: "You already have an open report for this target",
      });
    }

    console.error("Create report error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit report",
    });
  }
}

/**
 * ADMIN: Retrieve reports with pagination and filtering.
 *
 * GET /api/admin/reports?page=1&limit=20&status=pending
 */
export async function getAdminReports(
  req: Request,
  res: Response
) {
  try {
    const { page, limit, skip } = getPagination(req);
    const status = req.query.status;

    if (
      status !== undefined &&
      (
        typeof status !== "string" ||
        !allowedStatuses.includes(status as ReportStatus)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid report status",
      });
    }

    const filter: Record<string, unknown> = {};

    if (status) {
      filter.status = status;
    }

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .populate("reporterId", "name email image")
        .populate(
          "reportedUserId",
          "name email image isActive isVerified"
        )
        .populate("assignedAdminId", "name email role")
        .populate({
          path: "reportedPostId",
          model: Post,
          select: "text media visibility status createdAt authorId",
          populate: {
            path: "authorId",
            select: "name image isVerified",
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Report.countDocuments(filter),
    ]);

    await logAdminAuditSafely(req, {
      action: "admin.view_reports",
      targetType: "report",
      details: {
        page,
        limit,
        status: status ?? "all",
      },
    });

    return res.status(200).json({
      success: true,
      reports,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
      },
    });
  } catch (error) {
    console.error("Get admin reports error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve reports",
    });
  }
}

/**
 * ADMIN: Update report status and assign the reviewing admin.
 *
 * PATCH /api/admin/reports/:reportId/status
 *
 * Under review:
 * {
 *   "status": "under_review"
 * }
 *
 * Resolve or dismiss:
 * {
 *   "status": "resolved",
 *   "resolutionNote": "Action taken..."
 * }
 */
export async function updateReportStatus(
  req: Request,
  res: Response
) {
  try {
    const adminId = req.auth?.id;
    const reportId = getParam(req.params.reportId);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!validObjectId(reportId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID",
      });
    }

    const body = req.body ?? {};
    const status = body.status;
    const resolutionNote = body.resolutionNote;

    if (
      typeof status !== "string" ||
      !allowedStatuses.includes(status as ReportStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid report status",
      });
    }

    if (
      resolutionNote !== undefined &&
      (
        typeof resolutionNote !== "string" ||
        resolutionNote.trim().length > 1000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Resolution note must be 1000 characters or fewer",
      });
    }

    const report = await Report.findById(reportId);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Report not found",
      });
    }

    if (
      report.status === "resolved" ||
      report.status === "dismissed"
    ) {
      return res.status(409).json({
        success: false,
        message: "This report has already been closed",
      });
    }

    const nextStatus = status as ReportStatus;

    if (!validTransitions[report.status].includes(nextStatus)) {
      return res.status(409).json({
        success: false,
        message: `Cannot change report from ${report.status} to ${nextStatus}`,
      });
    }

    const isClosing =
      nextStatus === "resolved" ||
      nextStatus === "dismissed";

    if (
      isClosing &&
      (
        typeof resolutionNote !== "string" ||
        !resolutionNote.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "A resolution note is required",
      });
    }

    report.status = nextStatus;
    report.assignedAdminId = new mongoose.Types.ObjectId(adminId);

    if (isClosing) {
      report.resolutionNote = resolutionNote.trim();
      report.resolvedAt = new Date();
    } else {
      report.resolutionNote = undefined;
      report.resolvedAt = undefined;
    }

    await report.save();

    await logAdminAuditSafely(req, {
      action: `admin.report_${nextStatus}`,
      targetType: "report",
      targetId: reportId,
      details: {
        status: nextStatus,
        resolutionNote: isClosing
          ? resolutionNote.trim()
          : undefined,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Report status updated successfully",
      report: {
        id: report._id.toString(),
        status: report.status,
        assignedAdminId: report.assignedAdminId?.toString(),
        resolutionNote: report.resolutionNote,
        resolvedAt: report.resolvedAt,
        updatedAt: report.updatedAt,
      },
    });
  } catch (error) {
    console.error("Update report status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update report status",
    });
  }
}
