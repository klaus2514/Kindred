
import type { Request, Response } from "express";
import mongoose from "mongoose";

import Post from "../models/Post.js";
import User from "../models/User.js";
import { writeAdminAuditLog } from "../services/adminAudit.service.js";

const allowedStatuses = ["active", "hidden", "deleted"] as const;
type ModerationStatus = (typeof allowedStatuses)[number];

const allowedActions = ["hide", "restore", "remove"] as const;
type ModerationAction = (typeof allowedActions)[number];

function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

function isModerationAction(value: unknown): value is ModerationAction {
  return (
    typeof value === "string" &&
    allowedActions.includes(value as ModerationAction)
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function writeModerationAudit(
  req: Request,
  action: string,
  postId: string,
  details: Record<string, unknown>
): Promise<boolean> {
  try {
    await writeAdminAuditLog(req, {
      action,
      targetType: "post",
      targetId: postId,
      details,
    });

    return true;
  } catch (error) {
    console.error("Post moderation audit logging failed:", error);
    return false;
  }
}

/**
 * GET /api/admin/posts
 *
 * Query parameters:
 * page, limit, status, search, authorId
 */
export async function getAdminPosts(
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

    const filter: Record<string, unknown> = {};

    if (req.query.status !== undefined) {
      if (
        typeof req.query.status !== "string" ||
        !allowedStatuses.includes(
          req.query.status as ModerationStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid post status filter",
        });
      }

      filter.status = req.query.status;
    }

    if (req.query.authorId !== undefined) {
      if (!isValidObjectId(req.query.authorId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid author ID",
        });
      }

      filter.authorId = new mongoose.Types.ObjectId(req.query.authorId);
    }

    if (req.query.search !== undefined) {
      if (
        typeof req.query.search !== "string" ||
        req.query.search.trim().length > 150
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid search value",
        });
      }

      const search = req.query.search.trim();

      if (search) {
        const escaped = escapeRegex(search);

        const matchingAuthors = await User.find({
          $or: [
            { name: { $regex: escaped, $options: "i" } },
            { email: { $regex: escaped, $options: "i" } },
          ],
        }).select("_id");

        const matchingAuthorIds = matchingAuthors.map(
          (user) => user._id
        );

        const searchConditions: Record<string, unknown>[] = [
          { text: { $regex: escaped, $options: "i" } },
        ];

        if (matchingAuthorIds.length > 0) {
          searchConditions.push({
            authorId: { $in: matchingAuthorIds },
          });
        }

        filter.$or = searchConditions;
      }
    }

    const [posts, total, statusCounts] = await Promise.all([
      Post.find(filter)
        .populate("authorId", "name email image isVerified")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Post.countDocuments(filter),

      Post.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const counts = {
      active: 0,
      hidden: 0,
      deleted: 0,
    };

    for (const item of statusCounts) {
      if (allowedStatuses.includes(item._id)) {
        counts[item._id as ModerationStatus] = item.count;
      }
    }

    return res.status(200).json({
      success: true,
      posts,
      counts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
      },
    });
  } catch (error) {
    console.error("Get admin posts error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve posts",
    });
  }
}

/**
 * PATCH /api/admin/posts/:postId/moderation
 *
 * Body:
 * {
 *   "action": "hide" | "restore" | "remove",
 *   "reason": "..."
 * }
 */
export async function moderatePost(
  req: Request,
  res: Response
) {
  try {
    const postId =
      typeof req.params.postId === "string"
        ? req.params.postId
        : "";

    const { action, reason } = req.body;

    if (!isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID",
      });
    }

    if (!isModerationAction(action)) {
      return res.status(400).json({
        success: false,
        message: "Invalid moderation action",
      });
    }

    if (
      typeof reason !== "string" ||
      reason.trim().length < 5 ||
      reason.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "Moderation reason must contain 5 to 1000 characters",
      });
    }

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const previousStatus = post.status as ModerationStatus;

    let nextStatus: ModerationStatus;

    if (action === "hide") {
      if (previousStatus !== "active") {
        return res.status(409).json({
          success: false,
          message: "Only active posts can be hidden",
        });
      }

      nextStatus = "hidden";
    } else if (action === "restore") {
      if (previousStatus !== "hidden") {
        return res.status(409).json({
          success: false,
          message: "Only hidden posts can be restored",
        });
      }

      nextStatus = "active";
    } else {
      if (
        previousStatus !== "active" &&
        previousStatus !== "hidden"
      ) {
        return res.status(409).json({
          success: false,
          message: "This post has already been removed",
        });
      }

      nextStatus = "deleted";
    }

    // Include the previous status in the update condition to avoid
    // overwriting a simultaneous moderation action.
    const updatedPost = await Post.findOneAndUpdate(
      {
        _id: postId,
        status: previousStatus,
      },
      {
        $set: {
          status: nextStatus,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).populate("authorId", "name email image isVerified");

    if (!updatedPost) {
      return res.status(409).json({
        success: false,
        message: "Post status changed during this action. Refresh and try again.",
      });
    }

    const auditAction = {
      hide: "post.hidden",
      restore: "post.restored",
      remove: "post.removed",
    }[action];

    const auditLogged = await writeModerationAudit(
      req,
      auditAction,
      postId,
      {
        previousStatus,
        newStatus: nextStatus,
        reason: reason.trim(),
        authorId: post.authorId.toString(),
      }
    );

    return res.status(200).json({
      success: true,
      message: {
        hide: "Post hidden successfully",
        restore: "Post restored successfully",
        remove: "Post removed successfully",
      }[action],
      post: updatedPost,
      auditLogged,
    });
  } catch (error) {
    console.error("Moderate post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to moderate post",
    });
  }
}
