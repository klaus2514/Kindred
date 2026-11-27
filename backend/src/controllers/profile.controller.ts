
import type { Request, Response } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";

const allowedCommunities = ["sober", "eco", "vegan", "neuro"];

function getUserId(req: Request): string | null {
  const id = req.auth?.id;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  return id;
}

function calculateAge(dateOfBirth: Date | string): number {
  const today = new Date();
  const dob = new Date(dateOfBirth);

  let age = today.getFullYear() - dob.getFullYear();

  const birthdayNotReached =
    today.getMonth() < dob.getMonth() ||
    (today.getMonth() === dob.getMonth() &&
      today.getDate() < dob.getDate());

  if (birthdayNotReached) age--;

  return age;
}

// GET /api/profile/me
export async function getMyProfile(req: Request, res: Response) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const user = await User.findById(userId).select(
      "-googleId -email -__v"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      profile: user
    });
  } catch (error) {
    console.error("Get profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve profile"
    });
  }
}

// GET /api/profile/:userId
export async function getPublicProfile(req: Request, res: Response) {
  try {
    const viewerId = getUserId(req);
    const profileId = req.params.userId;

    if (!viewerId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    if (
      typeof profileId !== "string" ||
      !mongoose.Types.ObjectId.isValid(profileId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile ID"
      });
    }

    if (viewerId === profileId) {
      return res.status(400).json({
        success: false,
        message: "Use your own profile endpoint to view your profile"
      });
    }

    const user = await User.findOne({
      _id: profileId,
      isActive: true,
      onboardingCompleted: true
    }).select(
      "name image dateOfBirth gender bio location photos communities communityVisibility datingIntentions interests isVerified lastActiveAt privacySettings"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "This profile is unavailable"
      });
    }

    const age = user.dateOfBirth
      ? calculateAge(user.dateOfBirth)
      : null;

    const privacy = user.privacySettings;

    const canShowOnlineStatus =
      privacy?.showOnlineStatus !== false;

    const lastSeenVisibility =
      privacy?.lastSeenVisibility ?? "matches_only";

    // Match-only visibility will be implemented with match-aware access.
    // Until then, only "everyone" is allowed to see last activity.
    const canShowLastSeen =
      lastSeenVisibility === "everyone";

    const lastActiveAt = user.lastActiveAt ?? null;

    const onlineThresholdMs = 2 * 60 * 1000;

    const isOnline =
      canShowOnlineStatus &&
      lastActiveAt !== null &&
      Date.now() - new Date(lastActiveAt).getTime() <= onlineThresholdMs;

    const publicProfile = {
      id: user._id.toString(),
      name: user.name,
      image: user.image ?? null,
      age,
      gender: user.gender ?? null,
      bio: user.bio ?? "",
      location: user.location
        ? {
            city: user.location.city,
            country: user.location.country
          }
        : null,

      photos: (user.photos ?? [])
        .sort((a, b) => a.order - b.order)
        .map((photo) => ({
          id: String(
            (photo as unknown as { _id?: mongoose.Types.ObjectId })._id ?? ""
          ),
          url: photo.url,
          isPrimary: photo.isPrimary,
          order: photo.order
        })),

      communities: user.communityVisibility
        ? user.communities ?? []
        : [],

      datingIntentions: user.datingIntentions ?? [],
      interests: user.interests ?? [],
      isVerified: Boolean(user.isVerified),

      isOnline: canShowOnlineStatus ? isOnline : null,

      lastActiveAt: canShowLastSeen
        ? lastActiveAt
        : null
    };

    return res.status(200).json({
      success: true,
      profile: publicProfile
    });
  } catch (error) {
    console.error("Get public profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve this profile"
    });
  }
}

// PATCH /api/profile/me
export async function updateMyProfile(req: Request, res: Response) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const {
      name,
      dateOfBirth,
      gender,
      bio,
      location,
      communities,
      communityVisibility,
      datingIntentions,
      interests,
      preferredAgeRange
    } = req.body;

    const updates: Record<string, unknown> = {};

    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 60
      ) {
        return res.status(400).json({
          success: false,
          message: "Name must be between 2 and 60 characters"
        });
      }

      updates.name = name.trim();
    }

    if (dateOfBirth !== undefined) {
      const dob = new Date(dateOfBirth);

      if (
        typeof dateOfBirth !== "string" ||
        Number.isNaN(dob.getTime()) ||
        dob >= new Date()
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid date of birth"
        });
      }

      if (calculateAge(dob) < 18) {
        return res.status(400).json({
          success: false,
          message: "Kindred is only available to users aged 18 or above"
        });
      }

      updates.dateOfBirth = dob;
    }

    if (gender !== undefined) {
      if (
        typeof gender !== "string" ||
        gender.trim().length > 40
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid gender value"
        });
      }

      updates.gender = gender.trim();
    }

    if (bio !== undefined) {
      if (typeof bio !== "string" || bio.length > 500) {
        return res.status(400).json({
          success: false,
          message: "Bio must not exceed 500 characters"
        });
      }

      updates.bio = bio.trim();
    }

    if (location !== undefined) {
      if (
        !location ||
        typeof location.city !== "string" ||
        typeof location.country !== "string" ||
        location.city.trim().length > 100 ||
        location.country.trim().length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid city and country"
        });
      }

      updates.location = {
        city: location.city.trim(),
        country: location.country.trim()
      };
    }

    if (communities !== undefined) {
      if (
        !Array.isArray(communities) ||
        !communities.every(
          (community: unknown) =>
            typeof community === "string" &&
            allowedCommunities.includes(community)
        ) ||
        new Set(communities).size !== communities.length
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid lifestyle community selection"
        });
      }

      updates.communities = communities;
    }

    if (communityVisibility !== undefined) {
      if (typeof communityVisibility !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Community visibility must be true or false"
        });
      }

      updates.communityVisibility = communityVisibility;
    }

    if (datingIntentions !== undefined) {
      if (
        !Array.isArray(datingIntentions) ||
        datingIntentions.length > 10 ||
        !datingIntentions.every(
          (item: unknown) =>
            typeof item === "string" &&
            item.trim().length > 0 &&
            item.length <= 50
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid dating intentions"
        });
      }

      updates.datingIntentions = datingIntentions.map(
        (item: string) => item.trim()
      );
    }

    if (interests !== undefined) {
      if (
        !Array.isArray(interests) ||
        interests.length > 30 ||
        !interests.every(
          (item: unknown) =>
            typeof item === "string" &&
            item.trim().length > 0 &&
            item.length <= 40
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "You can select up to 30 valid interests"
        });
      }

      updates.interests = interests.map(
        (item: string) => item.trim()
      );
    }

    if (preferredAgeRange !== undefined) {
      const { min, max } = preferredAgeRange;

      if (
        typeof min !== "number" ||
        typeof max !== "number" ||
        !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 18 ||
        max > 99 ||
        min > max
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid preferred age range"
        });
      }

      updates.preferredAgeRange = { min, max };
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid profile fields provided"
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    ).select("-googleId -email -__v");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      profile: user
    });
  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update profile"
    });
  }
}

// PATCH /api/profile/onboarding/progress
export async function updateOnboardingProgress(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const { step } = req.body;

    if (
      typeof step !== "number" ||
      !Number.isInteger(step) ||
      step < 0 ||
      step > 6
    ) {
      return res.status(400).json({
        success: false,
        message: "Onboarding step must be between 0 and 6"
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      {
        $max: { onboardingStep: step }
      },
      { new: true }
    ).select("onboardingStep onboardingCompleted");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Onboarding progress saved",
      onboardingStep: user.onboardingStep,
      onboardingCompleted: user.onboardingCompleted
    });
  } catch (error) {
    console.error("Onboarding progress error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save onboarding progress"
    });
  }
}

export async function completeOnboarding(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication"
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const missingFields: string[] = [];

    if (!user.name?.trim()) missingFields.push("name");
    if (!user.dateOfBirth) missingFields.push("dateOfBirth");
    if (!user.gender?.trim()) missingFields.push("gender");
    if (!user.bio?.trim()) missingFields.push("bio");
    if (!user.location?.city?.trim()) missingFields.push("city");
    if (!user.location?.country?.trim()) missingFields.push("country");
    if (!user.photos || user.photos.length === 0) {
      missingFields.push("photos");
    }

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Please complete the required profile fields",
        missingFields
      });
    }

    if (user.dateOfBirth && calculateAge(user.dateOfBirth) < 18) {
      return res.status(400).json({
        success: false,
        message: "You must be at least 18 years old"
      });
    }

    user.onboardingCompleted = true;
    user.onboardingStep = 6;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Welcome to Kindred! Your profile is ready.",
      onboardingCompleted: user.onboardingCompleted,
      onboardingStep: user.onboardingStep
    });
  } catch (error) {
    console.error("Complete onboarding error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to complete onboarding"
    });
  }
}
