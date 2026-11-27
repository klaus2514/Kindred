
import type { Request, Response } from "express";
import mongoose from "mongoose";

import User from "../models/User.js";
import Swipe from "../models/Swipe.js";
import Block from "../models/Block.js";

const VALID_COMMUNITIES = [
  "sober",
  "eco",
  "vegan",
  "neuro"
] as const;

function calculateAge(dateOfBirth: Date): number {
  const today = new Date();

  let age = today.getFullYear() - dateOfBirth.getFullYear();

  const hasHadBirthdayThisYear =
    today.getMonth() > dateOfBirth.getMonth() ||
    (
      today.getMonth() === dateOfBirth.getMonth() &&
      today.getDate() >= dateOfBirth.getDate()
    );

  if (!hasHadBirthdayThisYear) {
    age -= 1;
  }

  return age;
}

export async function getDiscoveryProfiles(
  req: Request,
  res: Response
) {
  try {
    const userId = req.auth?.id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const currentUser = await User.findById(userId).select(
      "preferredAgeRange communities"
    );

    if (!currentUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // Pagination
    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);

    const page =
      Number.isFinite(requestedPage) && requestedPage >= 1
        ? Math.floor(requestedPage)
        : 1;

    const limit =
      Number.isFinite(requestedLimit) && requestedLimit >= 1
        ? Math.min(30, Math.floor(requestedLimit))
        : 10;

    const skip = (page - 1) * limit;

    // Preferred age range
    const minAge = Math.max(
      18,
      Math.min(99, currentUser.preferredAgeRange?.min ?? 18)
    );

    const maxAge = Math.max(
      minAge,
      Math.min(99, currentUser.preferredAgeRange?.max ?? 99)
    );

    const today = new Date();

    const youngestBirthDate = new Date(
      today.getFullYear() - minAge,
      today.getMonth(),
      today.getDate()
    );

    const oldestBirthDate = new Date(
      today.getFullYear() - maxAge - 1,
      today.getMonth(),
      today.getDate()
    );

    const currentUserObjectId = new mongoose.Types.ObjectId(userId);

    // Exclude users already swiped on.
    const swipedUsers = await Swipe.find({
      swiperId: currentUserObjectId
    }).distinct("targetUserId");

    // Exclude blocks in either direction.
    const blocks = await Block.find({
      $or: [
        { blockerId: currentUserObjectId },
        { blockedUserId: currentUserObjectId }
      ]
    }).select("blockerId blockedUserId");

    const blockedUserIds = blocks.map((block) =>
      block.blockerId.toString() === userId
        ? block.blockedUserId
        : block.blockerId
    );

    const excludedUserIds = [
      ...swipedUsers,
      ...blockedUserIds
    ];

    const query: Record<string, unknown> = {
      _id: {
        $ne: currentUserObjectId,
        $nin: excludedUserIds
      },
      isActive: true,
      onboardingCompleted: true,
      dateOfBirth: {
        $lte: youngestBirthDate,
        $gt: oldestBirthDate
      }
    };

    // Optional community filter.
    const requestedCommunity =
      typeof req.query.community === "string"
        ? req.query.community
        : undefined;

    if (requestedCommunity) {
      if (
        !VALID_COMMUNITIES.includes(
          requestedCommunity as (typeof VALID_COMMUNITIES)[number]
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid community filter"
        });
      }

      query.communities = requestedCommunity;
      query.communityVisibility = { $ne: false };
    }

    const [profiles, total] = await Promise.all([
      User.find(query)
        .select(
          [
            "_id",
            "name",
            "image",
            "dateOfBirth",
            "gender",
            "bio",
            "location",
            "photos",
            "communities",
            "communityVisibility",
            "datingIntentions",
            "interests",
            "isVerified",
            "lastActiveAt",
            "privacySettings"
          ].join(" ")
        )
        .sort({ lastActiveAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(query)
    ]);

    // Explicitly construct public profile responses.
    const publicProfiles = profiles
      // The database query requires a DOB, but the model type
      // correctly marks it optional. Guard it before calculating age.
      .filter((profile) => profile.dateOfBirth != null)
      .map((profile) => {
        const canShowCommunities =
          profile.communityVisibility !== false;

        const canShowLastActive =
          profile.privacySettings?.lastSeenVisibility === "everyone";

        return {
          _id: profile._id.toString(),

          name: profile.name,
          image: profile.image,
          age: calculateAge(profile.dateOfBirth as Date),

          gender: profile.gender,
          bio: profile.bio,

          location: profile.location
            ? {
                city: profile.location.city,
                country: profile.location.country
              }
            : undefined,

          photos: (profile.photos ?? []).map((photo) => ({
            id: String(
              (photo as typeof photo & { _id?: mongoose.Types.ObjectId })._id ?? ""
            ),
            url: photo.url,
            isPrimary: photo.isPrimary,
            order: photo.order
          })),

          communities: canShowCommunities
            ? profile.communities ?? []
            : [],

          communityVisibility: canShowCommunities,

          datingIntentions: profile.datingIntentions ?? [],
          interests: profile.interests ?? [],

          isVerified: Boolean(profile.isVerified),

          lastActiveAt:
            canShowLastActive && profile.lastActiveAt
              ? new Date(profile.lastActiveAt).toISOString()
              : null
        };
      });

    return res.status(200).json({
      success: true,
      profiles: publicProfiles,
      pagination: {
        page,
        limit,
        total: publicProfiles.length < profiles.length
          ? total - (profiles.length - publicProfiles.length)
          : total,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + profiles.length < total
      }
    });
  } catch (error) {
    console.error("Discovery error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load discovery profiles"
    });
  }
}
