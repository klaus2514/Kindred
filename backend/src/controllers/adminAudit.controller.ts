
import type { Request, Response } from "express";
import mongoose from "mongoose";

import AdminAuditLog from "../models/AdminAuditLog.js";

const allowedTargetTypes = [
  "user",
  "post",
  "report",
  "admin",
  "settings",
  "analytics",
] as const;

function validObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

function parseDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * GET /api/admin/audit-logs
 *
 * Query parameters:
 * page, limit, adminId, action, targetType,
 * targetId, startDate, endDate
 */
export async function getAdminAuditLogs(
  req: Request,
  res: Response
) {
  try {
    const page = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(String(req.query.limit ?? "20"), 10) || 20
      )
    );

    const skip = (page - 1) * limit;

    const {
      adminId,
      action,
      targetType,
      targetId,
      startDate,
      endDate,
    } = req.query;

    const filter: Record<string, unknown> = {};

    if (adminId !== undefined) {
      if (!validObjectId(adminId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid admin ID",
        });
      }

      filter.adminId = new mongoose.Types.ObjectId(adminId);
    }

    if (action !== undefined) {
      if (
        typeof action !== "string" ||
        action.trim().length === 0 ||
        action.length > 150
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid action filter",
        });
      }

      filter.action = {
        $regex: action.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    }

    if (targetType !== undefined) {
      if (
        typeof targetType !== "string" ||
        !allowedTargetTypes.includes(
          targetType as (typeof allowedTargetTypes)[number]
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid target type",
        });
      }

      filter.targetType = targetType;
    }

    if (targetId !== undefined) {
      if (
        typeof targetId !== "string" ||
        targetId.trim().length === 0 ||
        targetId.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid target ID filter",
        });
      }

      filter.targetId = targetId.trim();
    }

    const parsedStartDate = parseDate(startDate);
    const parsedEndDate = parseDate(endDate);

    if (parsedStartDate === null || parsedEndDate === null) {
      return res.status(400).json({
        success: false,
        message: "Invalid date filter",
      });
    }

    if (
      parsedStartDate &&
      parsedEndDate &&
      parsedStartDate > parsedEndDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date",
      });
    }

    if (parsedStartDate || parsedEndDate) {
      const createdAt: Record<string, Date> = {};

      if (parsedStartDate) {
        createdAt.$gte = parsedStartDate;
      }

      if (parsedEndDate) {
        createdAt.$lte = parsedEndDate;
      }

      filter.createdAt = createdAt;
    }

    const [logs, total] = await Promise.all([
      AdminAuditLog.find(filter)
        .populate("adminId", "name email role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      AdminAuditLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
      },
    });
  } catch (error) {
    console.error("Get admin audit logs error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve audit logs",
    });
  }
}
