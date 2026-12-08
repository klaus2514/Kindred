
import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import User from "../models/User.js";
import Admin from "../models/Admin.js";
import ActivityEvent from "../models/ActivityEvent.js";
import type { GoogleIdentity } from "../config/passport.js";

const TOKEN_COOKIE = "kindred_token";
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

function frontendUrl(path = "") {
  const base = (process.env.FRONTEND_URL || "http://localhost:3000")
    .replace(/\/$/, "");

  return `${base}${path}`;
}

function issueToken(id: string, email: string, role: string) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is missing");
  }

  return jwt.sign({ id, email, role }, secret, {
    expiresIn: "7d",
  });
}

const isProduction = process.env.NODE_ENV === "production";

// Vercel and Render use different sites. In production, the browser must be
// allowed to send this cookie on cross-site API fetch requests.
const authCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  path: "/",
};

function setAuthCookie(res: Response, token: string) {
  res.cookie(TOKEN_COOKIE, token, {
    ...authCookieOptions,
    maxAge: TOKEN_MAX_AGE,
  });
}

// Return the JWT in JSON for mobile requests.
// Supports both the request header and query parameter.
function getMobileToken(req: Request, token: string) {
  const headerPlatform = req.get("X-Client-Platform");

  const queryPlatform =
    typeof req.query.platform === "string"
      ? req.query.platform
      : undefined;

  const isMobile =
    headerPlatform?.trim().toLowerCase() === "mobile" ||
    queryPlatform?.trim().toLowerCase() === "mobile";

  console.log("[Auth] Mobile token response:", isMobile);

  return isMobile ? { token } : {};
}

function clearAuthCookie(res: Response) {
  res.clearCookie(TOKEN_COOKIE, authCookieOptions);
}

function getAuthenticatedUserId(req: Request): string | null {
  const id = req.auth?.id;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  if (req.auth?.role !== "user") {
    return null;
  }

  return id;
}

function validPassword(password: unknown): password is string {
  return (
    typeof password === "string" &&
    password.length >= PASSWORD_MIN_LENGTH &&
    Buffer.byteLength(password, "utf8") <= PASSWORD_MAX_BYTES
  );
}

async function recordUserActivity(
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
    console.error("Authentication activity logging error:", error);
  }
}

// Shared Super Admin authentication logic.
async function authenticateSuperAdmin(
  req: Request,
  res: Response
) {
  const configuredName = process.env.SUPER_ADMIN_NAME?.trim();
  const configuredEmail = process.env.SUPER_ADMIN_EMAIL
    ?.trim()
    .toLowerCase();
  const configuredPasswordHash =
    process.env.SUPER_ADMIN_PASSWORD_HASH?.trim();

  if (!configuredName || !configuredEmail || !configuredPasswordHash) {
    console.error("Super Admin login configuration is incomplete.");

    return res.status(503).json({
      success: false,
      message: "Super Admin login is not configured.",
    });
  }

  const { email, password } = req.body;

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      success: false,
      message: "Please enter your email and password.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedEmail !== configuredEmail) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  const passwordMatches = await bcrypt.compare(
    password,
    configuredPasswordHash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  // The email in the filter is automatically included in an upsert.
  // Do not also place it in $setOnInsert.
  const admin = await Admin.findOneAndUpdate(
    { email: configuredEmail },
    {
      $set: {
        name: configuredName,
        role: "super_admin",
        isActive: true,
        isSystemAdmin: true,
        lastLoginAt: new Date(),
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  const token = issueToken(
    admin._id.toString(),
    admin.email,
    "super_admin"
  );

  setAuthCookie(res, token);

  return res.status(200).json({
    success: true,
    message: "Welcome to the Kindred administration panel.",
    role: "super_admin",
    redirectTo: "/admin",
    admin: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isSystemAdmin: admin.isSystemAdmin,
    },
  });
}

// POST /api/auth/register
export async function registerWithEmail(
  req: Request,
  res: Response
) {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 60
    ) {
      return res.status(400).json({
        success: false,
        message: "Name must be between 2 and 60 characters",
      });
    }

    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (!validPassword(password)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters and no more than 72 bytes",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      process.env.SUPER_ADMIN_EMAIL &&
      normalizedEmail === process.env.SUPER_ADMIN_EMAIL.trim().toLowerCase()
    ) {
      return res.status(403).json({
        success: false,
        message: "This email is reserved for administrator access.",
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message:
          "An account with this email already exists. Please log in.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      image: "",
      onboardingStep: 0,
      onboardingCompleted: false,
      lastActiveAt: new Date(),
    });

    await recordUserActivity(user._id.toString(), "user_registered");

    const token = issueToken(
      user._id.toString(),
      user.email,
      "user"
    );

    setAuthCookie(res, token);

    return res.status(201).json({
      success: true,
      message: "Your Kindred account has been created.",
      ...getMobileToken(req, token),
      onboardingCompleted: false,
      redirectTo: "/onboarding",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        hasPassword: true,
      },
    });
  } catch (error) {
    console.error("Email registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create your account. Please try again.",
    });
  }
}

// POST /api/auth/login
// Supports normal users and the environment-managed Super Admin.
export async function loginWithEmail(
  req: Request,
  res: Response
) {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter your email and password",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Route the configured Super Admin through the same login form.
    const configuredSuperAdminEmail =
      process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

    if (
      configuredSuperAdminEmail &&
      normalizedEmail === configuredSuperAdminEmail
    ) {
      return await authenticateSuperAdmin(req, res);
    }

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+passwordHash");

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "This account is currently unavailable",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    user.lastActiveAt = new Date();
    await user.save();

    await recordUserActivity(user._id.toString(), "user_login");

    const token = issueToken(
      user._id.toString(),
      user.email,
      "user"
    );

    setAuthCookie(res, token);

    return res.status(200).json({
      success: true,
      message: "Welcome back.",
      ...getMobileToken(req, token),
      role: "user",
      onboardingCompleted: user.onboardingCompleted,
      redirectTo: user.onboardingCompleted
        ? "/discover"
        : "/onboarding",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        hasPassword: true,
      },
    });
  } catch (error) {
    console.error("Email login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again.",
    });
  }
}

// POST /api/auth/super-admin/login
// Kept available for compatibility, but the normal login page
// no longer needs to call this endpoint.
export async function loginWithSuperAdmin(
  req: Request,
  res: Response
) {
  try {
    return await authenticateSuperAdmin(req, res);
  } catch (error) {
    console.error("Super Admin login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in as Super Admin.",
    });
  }
}

// POST /api/auth/set-password
export async function setPassword(
  req: Request,
  res: Response
) {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in again",
      });
    }

    const { password, confirmPassword } = req.body;

    if (!validPassword(password)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters and no more than 72 bytes",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    const user = await User.findById(userId).select("+passwordHash");

    if (!user || !user.isActive) {
      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }

    if (user.passwordHash) {
      return res.status(409).json({
        success: false,
        message:
          "A password already exists. Use Change Password instead.",
      });
    }

    user.passwordHash = await bcrypt.hash(password, 12);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Your password has been created successfully.",
      hasPassword: true,
    });
  } catch (error) {
    console.error("Set password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create your password",
    });
  }
}

// PATCH /api/auth/change-password
export async function changePassword(
  req: Request,
  res: Response
) {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in again",
      });
    }

    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = req.body;

    if (
      typeof currentPassword !== "string" ||
      !currentPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter your current password",
      });
    }

    if (!validPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message:
          "New password must be at least 8 characters and no more than 72 bytes",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "New passwords do not match",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message:
          "Your new password must be different from your current password",
      });
    }

    const user = await User.findById(userId).select("+passwordHash");

    if (!user || !user.isActive) {
      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        success: false,
        message:
          "You have not created a password yet. Use Create Password instead.",
      });
    }

    const matches = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );

    if (!matches) {
      return res.status(401).json({
        success: false,
        message: "Your current password is incorrect",
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Your password has been changed successfully.",
    });
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to change your password",
    });
  }
}

// Google OAuth callback
export async function googleLoginSuccess(
  req: Request,
  res: Response
) {
  try {
    const identity = req.user as GoogleIdentity | undefined;

    if (!identity?.googleId || !identity.email) {
      return res.redirect(
        frontendUrl("/login?error=google_auth_failed")
      );
    }

    const normalizedEmail = identity.email.trim().toLowerCase();

    if (
      process.env.SUPER_ADMIN_EMAIL &&
      normalizedEmail ===
        process.env.SUPER_ADMIN_EMAIL.trim().toLowerCase()
    ) {
      return res.redirect(
        frontendUrl("/login?error=use_super_admin_login")
      );
    }

    const admin = await Admin.findOne({
      $or: [
        { email: normalizedEmail },
        { googleId: identity.googleId },
      ],
    });

    if (admin) {
      if (!admin.isActive) {
        return res.redirect(
          frontendUrl("/login?error=account_disabled")
        );
      }

      if (admin.isSystemAdmin) {
        return res.redirect(
          frontendUrl("/login?error=use_super_admin_login")
        );
      }

      admin.googleId = identity.googleId;
      admin.name = identity.name;
      admin.lastLoginAt = new Date();

      await admin.save();

      const token = issueToken(
        admin._id.toString(),
        admin.email,
        admin.role
      );

      setAuthCookie(res, token);

      return res.redirect(frontendUrl("/admin"));
    }

    let user = await User.findOne({
      $or: [
        { email: normalizedEmail },
        { googleId: identity.googleId },
      ],
    });

    if (user) {
      if (!user.isActive) {
        return res.redirect(
          frontendUrl("/login?error=account_disabled")
        );
      }

      if (
        user.googleId &&
        user.googleId !== identity.googleId
      ) {
        return res.redirect(
          frontendUrl("/login?error=google_account_mismatch")
        );
      }

      user.googleId = identity.googleId;
      user.name = identity.name || user.name;
      user.image = identity.image || user.image;
      user.lastActiveAt = new Date();

      await user.save();

      await recordUserActivity(
        user._id.toString(),
        "user_login"
      );
    } else {
      user = await User.create({
        googleId: identity.googleId,
        email: normalizedEmail,
        name: identity.name || "Kindred Member",
        image: identity.image || "",
        onboardingStep: 0,
        onboardingCompleted: false,
        lastActiveAt: new Date(),
      });

      await recordUserActivity(
        user._id.toString(),
        "user_registered"
      );
    }

    const token = issueToken(
      user._id.toString(),
      user.email,
      "user"
    );

    setAuthCookie(res, token);

    return res.redirect(
      frontendUrl(
        user.onboardingCompleted ? "/discover" : "/onboarding"
      )
    );
  } catch (error) {
    console.error("Google login error:", error);

    return res.redirect(
      frontendUrl("/login?error=google_auth_failed")
    );
  }
}

// POST /api/auth/logout
export async function logout(
  _req: Request,
  res: Response
) {
  clearAuthCookie(res);

  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
}

// GET /api/auth/me
export async function getCurrentSession(
  req: Request,
  res: Response
) {
  try {
    const auth = req.auth;

    if (
      !auth?.id ||
      !mongoose.Types.ObjectId.isValid(auth.id)
    ) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "Not authenticated",
      });
    }

    if (auth.role !== "user") {
      const admin = await Admin.findById(auth.id).select("-__v");

      if (
        !admin ||
        !admin.isActive ||
        admin.role !== auth.role
      ) {
        clearAuthCookie(res);

        return res.status(401).json({
          success: false,
          message: "Session is no longer valid",
        });
      }

      return res.status(200).json({
        success: true,
        role: admin.role,
        admin,
      });
    }

    const user = await User.findById(auth.id).select("+passwordHash");

    if (!user || !user.isActive) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "Session is no longer valid",
      });
    }

    return res.status(200).json({
      success: true,
      role: "user",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        image: user.image,
        onboardingCompleted: user.onboardingCompleted,
        hasPassword: Boolean(user.passwordHash),
      },
    });
  } catch (error) {
    console.error("Get current session error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve session",
    });
  }
}
