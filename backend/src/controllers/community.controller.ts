
import type { Request, Response } from "express";
import mongoose from "mongoose";

import Community from "../models/Community.js";
import CommunityMembership from "../models/CommunityMembership.js";
import User from "../models/User.js";
import ActivityEvent from "../models/ActivityEvent.js";

function getParam(value: unknown): string {
  if (typeof value === "string") return value;

  if (
    Array.isArray(value) &&
    typeof value[0] === "string"
  ) {
    return value[0];
  }

  return "";
}

const validId = (id: unknown): id is string =>
  typeof id === "string" &&
  mongoose.Types.ObjectId.isValid(id);

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function activeMember(
  communityId: string,
  userId: string
) {
  return CommunityMembership.findOne({
    communityId,
    userId,
    status: "active"
  });
}

async function canModerate(
  communityId: string,
  userId: string
) {
  return CommunityMembership.findOne({
    communityId,
    userId,
    status: "active",
    role: { $in: ["owner", "moderator"] }
  });
}

export async function createCommunity(
  req: Request,
  res: Response
) {
  try {
    const userId = req.auth?.id;

    const {
      name,
      description,
      category,
      tags = [],
      rules = [],
      visibility = "public",
      location
    } = req.body;

    if (!userId || !validId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (
      typeof name !== "string" ||
      name.trim().length < 3 ||
      typeof description !== "string" ||
      description.trim().length < 10 ||
      typeof category !== "string" ||
      !["public", "private"].includes(visibility)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Valid name, description, category and visibility are required"
      });
    }

    if (
      !Array.isArray(tags) ||
      tags.length > 20 ||
      !Array.isArray(rules) ||
      rules.length > 20
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid tags or rules"
      });
    }

    const slug = slugify(name);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: "Community name is invalid"
      });
    }

    if (await Community.exists({ slug })) {
      return res.status(409).json({
        success: false,
        message: "A community with this name already exists"
      });
    }

    const user = await User.findById(userId)
      .select("_id isActive");

    if (!user || user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Active account required"
      });
    }

    const community = await Community.create({
      name: name.trim(),
      slug,
      description: description.trim(),
      category: category.trim(),

      tags: tags
        .map((x: unknown) => String(x).trim())
        .filter(Boolean)
        .slice(0, 20),

      rules: rules
        .map((x: unknown) => String(x).trim())
        .filter(Boolean)
        .slice(0, 20),

      visibility,
      location:
        location && typeof location === "object"
          ? location
          : undefined,

      createdBy: userId,
      memberCount: 1
    });

    await CommunityMembership.create({
      communityId: community._id,
      userId,
      role: "owner",
      status: "active",
      joinMethod: "created",
      joinedAt: new Date()
    });

    await ActivityEvent.create({
      userId,
      eventType: "community_joined",
      targetType: "community",
      targetId: String(community._id)
    });

    return res.status(201).json({
      success: true,
      community
    });
  } catch (error) {
    console.error("Create community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create community"
    });
  }
}

export async function listCommunities(
  req: Request,
  res: Response
) {
  try {
    const page = Math.max(
      1,
      Number(req.query.page) || 1
    );

    const limit = Math.min(
      30,
      Math.max(1, Number(req.query.limit) || 20)
    );

    const filter: Record<string, unknown> = {
      status: "active",
      visibility: "public"
    };

    if (
      typeof req.query.category === "string" &&
      req.query.category.trim()
    ) {
      filter.category = req.query.category.trim();
    }

    if (
      typeof req.query.q === "string" &&
      req.query.q.trim()
    ) {
      filter.$text = {
        $search: req.query.q.trim().slice(0, 100)
      };
    }

    const communities = await Community.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("createdBy", "name image");

    return res.json({
      success: true,
      communities,
      page,
      limit
    });
  } catch (error) {
    console.error("List communities error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load communities"
    });
  }
}

export async function getMyCommunities(
  req: Request,
  res: Response
) {
  try {
    const userId = req.auth!.id;

    const memberships = await CommunityMembership.find({
      userId,
      status: { $in: ["active", "pending"] }
    })
      .sort({ updatedAt: -1 })
      .populate("communityId");

    return res.json({
      success: true,
      memberships
    });
  } catch (error) {
    console.error("My communities error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load your communities"
    });
  }
}

export async function getCommunity(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    }).populate("createdBy", "name image");

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    if (
      community.visibility === "private" &&
      !(await activeMember(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "This is a private community"
      });
    }

    const membership = await CommunityMembership.findOne({
      communityId,
      userId: req.auth!.id
    });

    return res.json({
      success: true,
      community,
      membership
    });
  } catch (error) {
    console.error("Get community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load community"
    });
  }
}

export async function updateCommunity(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (
      !(await canModerate(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const allowed = [
      "name",
      "description",
      "category",
      "tags",
      "rules",
      "visibility",
      "location"
    ];

    const update: Record<string, unknown> = {};

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        update[key] = req.body[key];
      }
    }

    if (
      update.name !== undefined &&
      (
        typeof update.name !== "string" ||
        update.name.trim().length < 3 ||
        update.name.length > 80
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Community name must be 3–80 characters"
      });
    }

    if (
      update.description !== undefined &&
      (
        typeof update.description !== "string" ||
        update.description.trim().length < 10 ||
        update.description.length > 2000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be 10–2000 characters"
      });
    }

    if (
      update.visibility !== undefined &&
      !["public", "private"].includes(
        String(update.visibility)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid visibility"
      });
    }

    const community = await Community.findOneAndUpdate(
      {
        _id: communityId,
        status: "active"
      },
      {
        $set: update
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    return res.json({
      success: true,
      community
    });
  } catch (error) {
    console.error("Update community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update community"
    });
  }
}

export async function deleteCommunity(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const owner = await CommunityMembership.findOne({
      communityId,
      userId: req.auth!.id,
      role: "owner",
      status: "active"
    });

    if (!owner) {
      return res.status(403).json({
        success: false,
        message: "Only the owner can delete this community"
      });
    }

    await Community.updateOne(
      { _id: communityId },
      { $set: { status: "deleted", memberCount: 0 } }
    );

    await CommunityMembership.updateMany(
      {
        communityId,
        status: { $in: ["active", "pending"] }
      },
      {
        $set: { status: "removed" }
      }
    );

    return res.json({
      success: true,
      message: "Community deleted"
    });
  } catch (error) {
    console.error("Delete community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete community"
    });
  }
}

export async function joinCommunity(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    });

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    const existing = await CommunityMembership.findOne({
      communityId,
      userId
    });

    if (existing?.status === "active") {
      return res.json({
        success: true,
        message: "Already a member",
        membership: existing
      });
    }

    if (existing?.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "Join request is already pending"
      });
    }

    const status =
      community.visibility === "public"
        ? "active"
        : "pending";

    const membership = existing
      ? await CommunityMembership.findByIdAndUpdate(
          existing._id,
          {
            $set: {
              status,
              role: "member",
              joinMethod: "request",
              joinedAt:
                status === "active" ? new Date() : null
            }
          },
          { new: true }
        )
      : await CommunityMembership.create({
          communityId,
          userId,
          status,
          role: "member",
          joinMethod: "request",
          joinedAt:
            status === "active" ? new Date() : null
        });

    if (status === "active") {
      await Community.updateOne(
        { _id: communityId },
        { $inc: { memberCount: 1 } }
      );

      await ActivityEvent.create({
        userId,
        eventType: "community_joined",
        targetType: "community",
        targetId: communityId
      });
    }

    return res
      .status(status === "active" ? 200 : 202)
      .json({
        success: true,
        message:
          status === "active"
            ? "Joined community"
            : "Join request submitted",
        membership
      });
  } catch (error) {
    console.error("Join community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to join community"
    });
  }
}

export async function leaveCommunity(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const membership = await CommunityMembership.findOne({
      communityId,
      userId,
      status: { $in: ["active", "pending"] }
    });

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "Membership not found"
      });
    }

    if (membership.role === "owner") {
      return res.status(400).json({
        success: false,
        message:
          "Community owner must delete the community or transfer ownership before leaving"
      });
    }

    const wasActive = membership.status === "active";

    membership.status = "left";
    await membership.save();

    if (wasActive) {
      await Community.updateOne(
        {
          _id: communityId,
          memberCount: { $gt: 0 }
        },
        {
          $inc: { memberCount: -1 }
        }
      );
    }

    return res.json({
      success: true,
      message: "You left the community"
    });
  } catch (error) {
    console.error("Leave community error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to leave community"
    });
  }
}

export async function getCommunityMembers(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    });

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    if (
      community.visibility === "private" &&
      !(await activeMember(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "Private community membership required"
      });
    }

    const members = await CommunityMembership.find({
      communityId,
      status: "active"
    })
      .populate(
        "userId",
        "name image bio isVerified"
      )
      .sort({
        role: 1,
        joinedAt: 1
      });

    return res.json({
      success: true,
      members
    });
  } catch (error) {
    console.error("Community members error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load members"
    });
  }
}

export async function getJoinRequests(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (
      !(await canModerate(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const requests = await CommunityMembership.find({
      communityId,
      status: "pending"
    }).populate("userId", "name image");

    return res.json({
      success: true,
      requests
    });
  } catch (error) {
    console.error("Join requests error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load requests"
    });
  }
}

export async function reviewJoinRequest(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = getParam(req.params.userId);
    const decision = req.body.status;

    if (!validId(communityId) || !validId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ID"
      });
    }

    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected"
      });
    }

    if (
      !(await canModerate(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const membership = await CommunityMembership.findOne({
      communityId,
      userId,
      status: "pending"
    });

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "Pending request not found"
      });
    }

    membership.status =
      decision === "approved" ? "active" : "rejected";

    membership.reviewedBy =
      new mongoose.Types.ObjectId(req.auth!.id);

    membership.reviewedAt = new Date();

    membership.joinedAt =
      decision === "approved" ? new Date() : null;

    await membership.save();

    if (decision === "approved") {
      await Community.updateOne(
        { _id: communityId },
        { $inc: { memberCount: 1 } }
      );

      await ActivityEvent.create({
        userId,
        eventType: "community_joined",
        targetType: "community",
        targetId: communityId
      });
    }

    return res.json({
      success: true,
      membership
    });
  } catch (error) {
    console.error("Review join request error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to review request"
    });
  }
}

export async function inviteMember(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = getParam(req.params.userId);
    const inviterId = req.auth!.id;

    if (!validId(communityId) || !validId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ID"
      });
    }

    if (!(await canModerate(communityId, inviterId))) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    });

    const target = await User.findById(userId)
      .select("_id isActive");

    if (!community || !target || target.isActive === false) {
      return res.status(404).json({
        success: false,
        message: "Community or user not found"
      });
    }

    const existing = await CommunityMembership.findOne({
      communityId,
      userId
    });

    if (existing?.status === "active") {
      return res.status(409).json({
        success: false,
        message: "User is already a member"
      });
    }

    const membership =
      await CommunityMembership.findOneAndUpdate(
        { communityId, userId },
        {
          $set: {
            status: "active",
            role: "member",
            joinMethod: "invitation",
            invitedBy: inviterId,
            joinedAt: new Date(),
            reviewedBy: inviterId,
            reviewedAt: new Date()
          }
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true
        }
      );

    if (!existing || existing.status !== "active") {
      await Community.updateOne(
        { _id: communityId },
        { $inc: { memberCount: 1 } }
      );

      await ActivityEvent.create({
        userId,
        eventType: "community_joined",
        targetType: "community",
        targetId: communityId
      });
    }

    return res.status(201).json({
      success: true,
      membership
    });
  } catch (error) {
    console.error("Invite member error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to invite user"
    });
  }
}

export async function removeMember(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = getParam(req.params.userId);
    const actorId = req.auth!.id;

    if (!validId(communityId) || !validId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ID"
      });
    }

    const actor = await canModerate(
      communityId,
      actorId
    );

    if (!actor) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const target = await CommunityMembership.findOne({
      communityId,
      userId,
      status: "active"
    });

    if (!target) {
      return res.status(404).json({
        success: false,
        message: "Active member not found"
      });
    }

    if (target.role === "owner") {
      return res.status(400).json({
        success: false,
        message: "The owner cannot be removed"
      });
    }

    if (
      target.role === "moderator" &&
      actor.role !== "owner"
    ) {
      return res.status(403).json({
        success: false,
        message: "Only the owner can remove a moderator"
      });
    }

    target.status = "removed";
    await target.save();

    await Community.updateOne(
      {
        _id: communityId,
        memberCount: { $gt: 0 }
      },
      {
        $inc: { memberCount: -1 }
      }
    );

    return res.json({
      success: true,
      message: "Member removed"
    });
  } catch (error) {
    console.error("Remove member error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to remove member"
    });
  }
}

export async function updateMemberRole(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = getParam(req.params.userId);

    if (!validId(communityId) || !validId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ID"
      });
    }

    const owner = await CommunityMembership.findOne({
      communityId,
      userId: req.auth!.id,
      role: "owner",
      status: "active"
    });

    if (!owner) {
      return res.status(403).json({
        success: false,
        message:
          "Only the owner can manage moderator roles"
      });
    }

    const role = req.body.role;

    if (!["moderator", "member"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be moderator or member"
      });
    }

    const target =
      await CommunityMembership.findOneAndUpdate(
        {
          communityId,
          userId,
          status: "active",
          role: { $ne: "owner" }
        },
        {
          $set: { role }
        },
        {
          new: true
        }
      );

    if (!target) {
      return res.status(404).json({
        success: false,
        message: "Member not found"
      });
    }

    return res.json({
      success: true,
      membership: target
    });
  } catch (error) {
    console.error("Update member role error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update role"
    });
  }
}
