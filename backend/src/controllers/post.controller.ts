
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import Post from "../models/Post.js";
import PostLike from "../models/PostLike.js";
import PostComment from "../models/PostComment.js";
import Report from "../models/Report.js";
import Match from "../models/Match.js";
import Block from "../models/Block.js";
import ActivityEvent from "../models/ActivityEvent.js";

type UploadedMedia = {
  url: string;
  publicId: string;
  resourceType: "image" | "video";
  format: string;
  width?: number;
  height?: number;
  duration?: number;
};

type CloudinaryMediaReference = Pick<
  UploadedMedia,
  "publicId" | "resourceType"
>;

function getParam(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function validObjectId(value: string): boolean {
  return mongoose.Types.ObjectId.isValid(value);
}

function getUserId(req: Request): string | null {
  return req.auth?.id ?? null;
}

function getUploadedFiles(req: Request): Express.Multer.File[] {
  return Array.isArray(req.files)
    ? (req.files as Express.Multer.File[])
    : [];
}

async function uploadMedia(
  file: Express.Multer.File
): Promise<UploadedMedia> {
  const resourceType = file.mimetype.startsWith("video/")
    ? "video"
    : "image";

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "kindred/posts",
        resource_type: resourceType,
        transformation:
          resourceType === "image"
            ? [{ quality: "auto", fetch_format: "auto" }]
            : undefined
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Media upload failed"));
          return;
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType,
          format: result.format,
          width: result.width,
          height: result.height,
          duration: result.duration
        });
      }
    );

    stream.end(file.buffer);
  });
}

async function deleteCloudinaryMedia(
  media: CloudinaryMediaReference[]
): Promise<void> {
  await Promise.allSettled(
    media.map((item) =>
      cloudinary.uploader.destroy(item.publicId, {
        resource_type: item.resourceType
      })
    )
  );
}

async function getBlockedIds(
  userId: mongoose.Types.ObjectId
): Promise<mongoose.Types.ObjectId[]> {
  const blocks = await Block.find({
    $or: [
      { blockerId: userId },
      { blockedUserId: userId }
    ]
  }).select("blockerId blockedUserId");

  return blocks.map((block) =>
    block.blockerId.equals(userId)
      ? block.blockedUserId
      : block.blockerId
  );
}

async function canViewPost(
  post: {
    authorId: mongoose.Types.ObjectId;
    visibility: string;
    status: string;
  },
  viewerId: mongoose.Types.ObjectId
): Promise<boolean> {
  if (post.status !== "active") return false;

  if (post.authorId.equals(viewerId)) return true;

  const blockedIds = await getBlockedIds(viewerId);

  if (blockedIds.some((id) => id.equals(post.authorId))) {
    return false;
  }

  if (post.visibility === "everyone") return true;

  if (post.visibility !== "matches_only") return false;

  const match = await Match.findOne({
    users: { $all: [viewerId, post.authorId] },
    status: "active"
  }).select("_id");

  return Boolean(match);
}

function parsePagination(req: Request) {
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
    skip: (page - 1) * limit
  };
}

async function buildFeed(
  req: Request,
  res: Response,
  discoverOnly: boolean
) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const viewerId = new mongoose.Types.ObjectId(userId);
    const { page, limit, skip } = parsePagination(req);

    const [blockedIds, matches] = await Promise.all([
      getBlockedIds(viewerId),
      Match.find({
        users: viewerId,
        status: "active"
      }).select("users")
    ]);

    const matchedUserIds = matches.flatMap((match) =>
      match.users.filter((id) => !id.equals(viewerId))
    );

    const visibleAuthors = discoverOnly
      ? matchedUserIds
      : [...matchedUserIds, viewerId];

    const authorFilter = discoverOnly
      ? { $nin: [...blockedIds, viewerId] }
      : { $nin: blockedIds };

    const visibilityConditions: Record<string, unknown>[] = [
      { visibility: "everyone" }
    ];

    if (matchedUserIds.length > 0) {
      visibilityConditions.push({
        visibility: "matches_only",
        authorId: { $in: visibleAuthors }
      });
    }

    const filter = {
      status: "active",
      authorId: authorFilter,
      $or: visibilityConditions
    };

    const [posts, total] = await Promise.all([
      Post.find(filter as any)
        .populate("authorId", "name image isVerified")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Post.countDocuments(filter as any)
    ]);

    const postIds = posts.map((post) => post._id);

    const likedPosts = postIds.length
      ? await PostLike.find({
          postId: { $in: postIds },
          userId: viewerId
        }).select("postId")
      : [];

    const likedIds = new Set(
      likedPosts.map((like) => like.postId.toString())
    );

    const result = posts.map((post) => ({
      ...post.toObject(),
      isLikedByMe: likedIds.has(post._id.toString())
    }));

    return res.status(200).json({
      success: true,
      posts: result,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total
      }
    });
  } catch (error) {
    console.error("Build feed error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load posts"
    });
  }
}

export async function getFeed(req: Request, res: Response) {
  return buildFeed(req, res, false);
}

export async function getDiscoverFeed(
  req: Request,
  res: Response
) {
  return buildFeed(req, res, true);
}

export async function createPost(req: Request, res: Response) {
  let uploadedMedia: UploadedMedia[] = [];

  try {
    const userId = getUserId(req);
    const { text, visibility } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (
      typeof text !== "string" ||
      text.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Post text must be 2000 characters or fewer"
      });
    }

    if (
      visibility !== undefined &&
      !["everyone", "matches_only"].includes(visibility)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid post visibility"
      });
    }

    const files = getUploadedFiles(req);

    if (!text.trim() && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "A post must contain text or media"
      });
    }

    if (files.length > 4) {
      return res.status(400).json({
        success: false,
        message: "A maximum of 4 media files is allowed"
      });
    }

    uploadedMedia = await Promise.all(
      files.map(uploadMedia)
    );

    const post = await Post.create({
      authorId: userId,
      text: text.trim(),
      media: uploadedMedia,
      visibility: visibility ?? "everyone"
    });

    await ActivityEvent.create({
      userId,
      eventType: "post_created",
      targetType: "post",
      targetId: post._id.toString()
    });

    const populatedPost = await Post.findById(post._id)
      .populate("authorId", "name image isVerified");

    return res.status(201).json({
      success: true,
      message: "Post created successfully",
      post: populatedPost
    });
  } catch (error) {
    await deleteCloudinaryMedia(uploadedMedia);

    console.error("Create post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create post"
    });
  }
}

export async function getPost(req: Request, res: Response) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    const post = await Post.findById(postId)
      .populate("authorId", "name image isVerified");

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    const allowed = await canViewPost(
      post,
      new mongoose.Types.ObjectId(userId)
    );

    if (!allowed) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    const isLiked = await PostLike.exists({
      postId,
      userId
    });

    await ActivityEvent.create({
      userId,
      eventType: "post_viewed",
      targetType: "post",
      targetId: postId
    });

    return res.status(200).json({
      success: true,
      post: {
        ...post.toObject(),
        isLikedByMe: Boolean(isLiked)
      }
    });
  } catch (error) {
    console.error("Get post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load post"
    });
  }
}

export async function updatePost(req: Request, res: Response) {
  let uploadedMedia: UploadedMedia[] = [];

  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);
    const { text, visibility } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    if (
      text !== undefined &&
      (
        typeof text !== "string" ||
        text.trim().length > 2000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Post text must be 2000 characters or fewer"
      });
    }

    if (
      visibility !== undefined &&
      !["everyone", "matches_only"].includes(visibility)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid post visibility"
      });
    }

    const post = await Post.findOne({
      _id: postId,
      authorId: userId,
      status: "active"
    });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found or you do not own it"
      });
    }

    const files = getUploadedFiles(req);

    if (files.length > 4) {
      return res.status(400).json({
        success: false,
        message: "A maximum of 4 media files is allowed"
      });
    }

    const oldMedia: CloudinaryMediaReference[] =
      files.length > 0
        ? post.media.map((item) => ({
            publicId: item.publicId,
            resourceType: item.resourceType
          }))
        : [];

    if (files.length > 0) {
      uploadedMedia = await Promise.all(files.map(uploadMedia));
      post.media = uploadedMedia;
    }

    if (text !== undefined) {
      post.text = text.trim();
    }

    if (visibility !== undefined) {
      post.visibility = visibility;
    }

    if (!post.text.trim() && post.media.length === 0) {
      await deleteCloudinaryMedia(uploadedMedia);

      return res.status(400).json({
        success: false,
        message: "A post must contain text or media"
      });
    }

    await post.save();

    if (oldMedia.length > 0) {
      await deleteCloudinaryMedia(oldMedia);
    }

    const populatedPost = await Post.findById(post._id)
      .populate("authorId", "name image isVerified");

    return res.status(200).json({
      success: true,
      message: "Post updated successfully",
      post: populatedPost
    });
  } catch (error) {
    await deleteCloudinaryMedia(uploadedMedia);

    console.error("Update post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update post"
    });
  }
}

export async function deletePost(req: Request, res: Response) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    const post = await Post.findOne({
      _id: postId,
      authorId: userId,
      status: "active"
    });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found or you do not own it"
      });
    }

    const media: CloudinaryMediaReference[] = post.media.map(
      (item) => ({
        publicId: item.publicId,
        resourceType: item.resourceType
      })
    );

    post.status = "deleted";
    await post.save();

    await deleteCloudinaryMedia(media);

    await PostComment.updateMany(
      { postId },
      { $set: { isDeleted: true } }
    );

    await PostLike.deleteMany({ postId });

    return res.status(200).json({
      success: true,
      message: "Post deleted successfully"
    });
  } catch (error) {
    console.error("Delete post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete post"
    });
  }
}

export async function likePost(req: Request, res: Response) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    const post = await Post.findById(postId);

    if (
      !post ||
      !(await canViewPost(
        post,
        new mongoose.Types.ObjectId(userId)
      ))
    ) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    try {
      await PostLike.create({ postId, userId });
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === 11000
      ) {
        return res.status(409).json({
          success: false,
          message: "You have already liked this post"
        });
      }

      throw error;
    }

    await Post.updateOne(
      { _id: postId },
      { $inc: { likesCount: 1 } }
    );

    await ActivityEvent.create({
      userId,
      eventType: "post_liked",
      targetType: "post",
      targetId: postId
    });

    return res.status(200).json({
      success: true,
      message: "Post liked successfully"
    });
  } catch (error) {
    console.error("Like post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to like post"
    });
  }
}

export async function unlikePost(req: Request, res: Response) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    const post = await Post.findById(postId);

    if (
      !post ||
      !(await canViewPost(
        post,
        new mongoose.Types.ObjectId(userId)
      ))
    ) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    const deleted = await PostLike.findOneAndDelete({
      postId,
      userId
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "You have not liked this post"
      });
    }

    await Post.updateOne(
      { _id: postId, likesCount: { $gt: 0 } },
      { $inc: { likesCount: -1 } }
    );

    return res.status(200).json({
      success: true,
      message: "Post unliked successfully"
    });
  } catch (error) {
    console.error("Unlike post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to unlike post"
    });
  }
}

export async function createComment(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);
    const { text } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    if (
      typeof text !== "string" ||
      text.trim().length < 1 ||
      text.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain 1 to 1000 characters"
      });
    }

    const post = await Post.findById(postId);

    if (
      !post ||
      !(await canViewPost(
        post,
        new mongoose.Types.ObjectId(userId)
      ))
    ) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    const comment = await PostComment.create({
      postId,
      authorId: userId,
      text: text.trim()
    });

    await Post.updateOne(
      { _id: postId },
      { $inc: { commentsCount: 1 } }
    );

    await ActivityEvent.create({
      userId,
      eventType: "post_commented",
      targetType: "post",
      targetId: postId,
      metadata: {
        commentId: comment._id.toString()
      }
    });

    const populatedComment = await PostComment.findById(
      comment._id
    ).populate("authorId", "name image isVerified");

    return res.status(201).json({
      success: true,
      message: "Comment added successfully",
      comment: populatedComment
    });
  } catch (error) {
    console.error("Create comment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add comment"
    });
  }
}

export async function getComments(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    const post = await Post.findById(postId);

    if (
      !post ||
      !(await canViewPost(
        post,
        new mongoose.Types.ObjectId(userId)
      ))
    ) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    const { page, limit, skip } = parsePagination(req);

    const [comments, total] = await Promise.all([
      PostComment.find({
        postId,
        isDeleted: false
      })
        .populate("authorId", "name image isVerified")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      PostComment.countDocuments({
        postId,
        isDeleted: false
      })
    ]);

    return res.status(200).json({
      success: true,
      comments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total
      }
    });
  } catch (error) {
    console.error("Get comments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load comments"
    });
  }
}

export async function deleteComment(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);
    const commentId = getParam(req.params.commentId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (
      !validObjectId(postId) ||
      !validObjectId(commentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid post or comment ID"
      });
    }

    const comment = await PostComment.findOne({
      _id: commentId,
      postId,
      isDeleted: false
    });

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found"
      });
    }

    const post = await Post.findById(postId);

    const isCommentOwner =
      comment.authorId.toString() === userId;

    const isPostOwner =
      post?.authorId.toString() === userId;

    if (!isCommentOwner && !isPostOwner) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this comment"
      });
    }

    comment.isDeleted = true;
    await comment.save();

    await Post.updateOne(
      { _id: postId, commentsCount: { $gt: 0 } },
      { $inc: { commentsCount: -1 } }
    );

    return res.status(200).json({
      success: true,
      message: "Comment deleted successfully"
    });
  } catch (error) {
    console.error("Delete comment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete comment"
    });
  }
}

export async function reportPost(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const postId = getParam(req.params.postId);
    const { category, description } = req.body;

    const allowedCategories = [
      "harassment",
      "fake_profile",
      "scam",
      "inappropriate_content",
      "spam",
      "underage",
      "other"
    ];

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    if (!validObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID"
      });
    }

    if (!allowedCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report category"
      });
    }

    if (
      typeof description !== "string" ||
      description.trim().length < 10 ||
      description.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must contain 10 to 2000 characters"
      });
    }

    const post = await Post.findOne({
      _id: postId,
      status: "active"
    });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found"
      });
    }

    if (post.authorId.toString() === userId) {
      return res.status(400).json({
        success: false,
        message: "You cannot report your own post"
      });
    }

    const existingReport = await Report.findOne({
      reporterId: userId,
      reportedPostId: postId,
      status: { $in: ["pending", "under_review"] }
    });

    if (existingReport) {
      return res.status(409).json({
        success: false,
        message: "You already have an open report for this post"
      });
    }

    const report = await Report.create({
      reporterId: userId,
      reportedUserId: post.authorId,
      reportedPostId: post._id,
      category,
      description: description.trim()
    });

    await ActivityEvent.create({
      userId,
      eventType: "post_reported",
      targetType: "post",
      targetId: postId,
      metadata: {
        reportId: report._id.toString(),
        category
      }
    });

    return res.status(201).json({
      success: true,
      message: "Post reported successfully",
      report: {
        id: report._id.toString(),
        category: report.category,
        status: report.status,
        createdAt: report.createdAt
      }
    });
  } catch (error) {
    console.error("Report post error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit post report"
    });
  }
}

export async function getMyPosts(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const { page, limit, skip } = parsePagination(req);

    const [posts, total] = await Promise.all([
      Post.find({
        authorId: userId,
        status: "active"
      })
        .populate("authorId", "name image isVerified")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Post.countDocuments({
        authorId: userId,
        status: "active"
      })
    ]);

    return res.status(200).json({
      success: true,
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total
      }
    });
  } catch (error) {
    console.error("Get my posts error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load your posts"
    });
  }
}
