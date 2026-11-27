import type { Request, Response } from "express";
import mongoose from "mongoose";

import Match from "../models/Match.js";
import Message from "../models/Message.js";
import Block from "../models/Block.js";

function calculateAge(dateOfBirth: Date): number {
  const today = new Date();

  let age = today.getFullYear() - dateOfBirth.getFullYear();

  if (
    today.getMonth() < dateOfBirth.getMonth() ||
    (
      today.getMonth() === dateOfBirth.getMonth() &&
      today.getDate() < dateOfBirth.getDate()
    )
  ) {
    age--;
  }

  return age;
}

export async function getMyMatches(req: Request, res: Response) {
  try {
    const userId = req.auth?.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const currentUserId = new mongoose.Types.ObjectId(userId);

    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);

    const page =
      Number.isFinite(requestedPage) && requestedPage >= 1
        ? Math.min(Math.floor(requestedPage), 1_000_000)
        : 1;

    const limit =
      Number.isFinite(requestedLimit) && requestedLimit >= 1
        ? Math.min(Math.floor(requestedLimit), 30)
        : 10;

    const skip = (page - 1) * limit;

    const blocks = await Block.find({
      $or: [
        { blockerId: currentUserId },
        { blockedUserId: currentUserId }
      ]
    }).select("blockerId blockedUserId");

    const blockedUserIds = blocks.map((block) =>
      block.blockerId.toString() === userId
        ? block.blockedUserId
        : block.blockerId
    );

    const filter = {
      users: currentUserId,
      status: "active" as const,
      $and: [
        {
          users: {
            $nin: blockedUserIds
          }
        }
      ]
    };

    const [matches, total] = await Promise.all([
      Match.find(filter)
        .populate({
          path: "users",
          select: [
            "name",
            "image",
            "bio",
            "dateOfBirth",
            "gender",
            "location",
            "photos",
            "communities",
            "communityVisibility",
            "datingIntentions",
            "interests",
            "isActive",
            "isVerified",
            "lastActiveAt",
            "privacySettings"
          ].join(" "),
          match: { isActive: true }
        })
        .sort({
          lastMessageAt: -1,
          matchedAt: -1
        })
        .skip(skip)
        .limit(limit)
        .lean(),

      Match.countDocuments(filter)
    ]);

    const visibleMatches = matches.filter((match) => {
      const users = match.users as unknown as (
        | {
            _id: mongoose.Types.ObjectId;
            isActive: boolean;
          }
        | null
      )[];

      return users.length === 2 && users.every(Boolean);
    });

    const matchIds = visibleMatches.map((match) => match._id);

    // Fetch latest message for every visible conversation.
    const latestMessages = matchIds.length
      ? await Message.aggregate([
          {
            $match: {
              matchId: { $in: matchIds },
              deletedFor: { $ne: currentUserId }
            }
          },
          { $sort: { createdAt: -1 } },
          {
            $group: {
              _id: "$matchId",
              message: { $first: "$$ROOT" }
            }
          }
        ])
      : [];

    // Count unread messages addressed to the current user.
    const unreadCounts = matchIds.length
      ? await Message.aggregate([
          {
            $match: {
              matchId: { $in: matchIds },
              receiverId: currentUserId,
              senderId: { $ne: currentUserId },
              isRead: false,
              deletedFor: { $ne: currentUserId },
              isDeletedForEveryone: { $ne: true }
            }
          },
          {
            $group: {
              _id: "$matchId",
              count: { $sum: 1 }
            }
          }
        ])
      : [];

    const latestMessageMap = new Map(
      latestMessages.map((entry) => [
        entry._id.toString(),
        entry.message
      ])
    );

    const unreadCountMap = new Map(
      unreadCounts.map((entry) => [
        entry._id.toString(),
        entry.count
      ])
    );

    const formattedMatches = visibleMatches
      .map((match) => {
        const users = match.users as unknown as {
          _id: mongoose.Types.ObjectId;
          name: string;
          image?: string | null;
          bio?: string;
          dateOfBirth?: Date;
          gender?: string;
          location?: {
            city?: string;
            country?: string;
          };
          photos?: {
            _id?: mongoose.Types.ObjectId;
            url: string;
            isPrimary: boolean;
            order: number;
          }[];
          communities?: string[];
          communityVisibility?: boolean;
          datingIntentions?: string[];
          interests?: string[];
          isVerified?: boolean;
          lastActiveAt?: Date;
          privacySettings?: {
            lastSeenVisibility?: "everyone" | "matches_only" | "nobody";
            showOnlineStatus?: boolean;
          };
        }[];

        const otherUser = users.find(
          (user) => user._id.toString() !== userId
        );

        if (!otherUser) return null;

        const canShowCommunities =
          otherUser.communityVisibility !== false;

        // This endpoint only returns active matches, so matches_only
        // visibility permits this user to see the last-active timestamp.
        const lastSeenVisibility =
          otherUser.privacySettings?.lastSeenVisibility ?? "matches_only";

        const canShowLastActive =
          lastSeenVisibility === "everyone" ||
          lastSeenVisibility === "matches_only";

        const latestMessage = latestMessageMap.get(
          match._id.toString()
        );

        let lastMessage: {
          _id: string;
          type: string;
          content: string;
          senderId: string;
          createdAt: Date;
          isRead: boolean;
        } | null = null;

        if (latestMessage) {
          const hiddenForEveryone =
            latestMessage.isDeletedForEveryone === true;

          lastMessage = {
            _id: latestMessage._id.toString(),
            type: hiddenForEveryone ? "text" : latestMessage.type,
            content: hiddenForEveryone
              ? "This message was deleted"
              : latestMessage.content || (
                  latestMessage.type === "image" ? "Photo" : ""
                ),
            senderId: latestMessage.senderId.toString(),
            createdAt: latestMessage.createdAt,
            isRead: Boolean(latestMessage.isRead)
          };
        }

        return {
          _id: match._id.toString(),
          matchedAt: match.matchedAt,
          lastMessageAt: match.lastMessageAt ?? null,
          unreadCount: unreadCountMap.get(match._id.toString()) ?? 0,
          lastMessage,

          user: {
            _id: otherUser._id.toString(),
            name: otherUser.name,
            image: otherUser.image ?? null,
            age: otherUser.dateOfBirth
              ? calculateAge(new Date(otherUser.dateOfBirth))
              : null,
            gender: otherUser.gender ?? null,
            bio: otherUser.bio ?? "",

            location: otherUser.location
              ? {
                  city: otherUser.location.city,
                  country: otherUser.location.country
                }
              : null,

            photos: (otherUser.photos ?? []).map((photo) => ({
              id: String(photo._id ?? ""),
              url: photo.url,
              isPrimary: photo.isPrimary,
              order: photo.order
            })),

            communities: canShowCommunities
              ? otherUser.communities ?? []
              : [],

            communityVisibility: canShowCommunities,
            datingIntentions: otherUser.datingIntentions ?? [],
            interests: otherUser.interests ?? [],
            isVerified: Boolean(otherUser.isVerified),

            showOnlineStatus:
              otherUser.privacySettings?.showOnlineStatus !== false,

            lastActiveAt:
              canShowLastActive && otherUser.lastActiveAt
                ? new Date(otherUser.lastActiveAt).toISOString()
                : null
          }
        };
      })
      .filter((match) => match !== null);

    const visibleTotal =
      formattedMatches.length === matches.length
        ? total
        : Math.max(
            formattedMatches.length,
            total - (matches.length - formattedMatches.length)
          );

    return res.status(200).json({
      success: true,
      matches: formattedMatches,
      pagination: {
        page,
        limit,
        total: visibleTotal,
        totalPages: Math.ceil(visibleTotal / limit),
        hasMore: skip + matches.length < total
      }
    });
  } catch (error) {
    console.error("Get matches error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load matches"
    });
  }
}