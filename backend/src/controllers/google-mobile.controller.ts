
import type { Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Admin from "../models/Admin.js";
import ActivityEvent from "../models/ActivityEvent.js";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

function issueToken(id: string, email: string) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is missing");
  }

  return jwt.sign(
    { id, email, role: "user" },
    secret,
    { expiresIn: "7d" }
  );
}

async function recordActivity(
  userId: string,
  eventType: "user_registered" | "user_login"
) {
  try {
    await ActivityEvent.create({
      userId,
      eventType,
      targetType: "user",
      targetId: userId,
    });
  } catch (error) {
    console.error("[Google Mobile] Activity logging error:", error);
  }
}

// POST /api/auth/google/mobile
export async function googleMobileLogin(
  req: Request,
  res: Response
) {
  try {
    if (!GOOGLE_CLIENT_ID) {
      console.error("[Google Mobile] GOOGLE_CLIENT_ID is missing");

      return res.status(500).json({
        success: false,
        message: "Google authentication is not configured.",
      });
    }

    const { idToken } = req.body;

    if (
      typeof idToken !== "string" ||
      !idToken.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Google ID token is required.",
      });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true
    ) {
      return res.status(401).json({
        success: false,
        message: "Google account verification failed.",
      });
    }

    const googleId = payload.sub;
    const email = payload.email.trim().toLowerCase();
    const name =
      payload.name?.trim() ||
      "Kindred Member";
    const image = payload.picture || "";

    const reservedAdminEmail =
      process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

    if (reservedAdminEmail && email === reservedAdminEmail) {
      return res.status(403).json({
        success: false,
        message: "This email is reserved for administrator access.",
      });
    }

    const existingAdmin = await Admin.findOne({
      $or: [
        { email },
        { googleId },
      ],
    });

    if (existingAdmin) {
      return res.status(403).json({
        success: false,
        message: "Administrator accounts cannot use mobile user login.",
      });
    }

    let user = await User.findOne({
      $or: [
        { googleId },
        { email },
      ],
    });

    let isNewUser = false;

    if (user) {
      if (user.isActive === false) {
        return res.status(403).json({
          success: false,
          message: "This account is currently unavailable.",
        });
      }

      if (user.googleId && user.googleId !== googleId) {
        return res.status(409).json({
          success: false,
          message: "This email is linked to a different Google account.",
        });
      }

      user.googleId = googleId;
      user.name = name || user.name;
      user.image = image || user.image;
      user.lastActiveAt = new Date();

      await user.save();

      await recordActivity(
        user._id.toString(),
        "user_login"
      );
    } else {
      user = await User.create({
        googleId,
        email,
        name,
        image,
        onboardingStep: 0,
        onboardingCompleted: false,
        lastActiveAt: new Date(),
      });

      isNewUser = true;

      await recordActivity(
        user._id.toString(),
        "user_registered"
      );
    }

    const token = issueToken(
      user._id.toString(),
      user.email
    );

    return res.status(isNewUser ? 201 : 200).json({
      success: true,
      message: isNewUser
        ? "Your Kindred account has been created."
        : "Welcome back.",
      token,
      role: "user",
      onboardingCompleted: user.onboardingCompleted,
      redirectTo: user.onboardingCompleted
        ? "/discover"
        : "/onboarding",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        image: user.image,
        hasPassword: Boolean(user.passwordHash),
      },
    });
  } catch (error) {
    console.error("[Google Mobile] Login error:", error);

    return res.status(401).json({
      success: false,
      message: "Google sign-in failed. Please try again.",
    });
  }
}
