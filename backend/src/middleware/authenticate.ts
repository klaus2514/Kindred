
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthPayload {
  id: string;
  email: string;
  role:
    | "user"
    | "super_admin"
    | "admin"
    | "moderator"
    | "analyst"
    | "support";
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

const validRoles: AuthPayload["role"][] = [
  "user",
  "super_admin",
  "admin",
  "moderator",
  "analyst",
  "support"
];

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = req.cookies?.kindred_token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return res.status(500).json({
      success: false,
      message: "Authentication configuration error"
    });
  }

  try {
    const decoded = jwt.verify(token, secret);

    if (typeof decoded === "string") {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token"
      });
    }

    // Support both the existing "id" payload and standard JWT "sub".
    const userId = decoded.id ?? decoded.sub;
    const email = decoded.email;
    const role = decoded.role;

    if (
      typeof userId !== "string" ||
      !userId ||
      typeof email !== "string" ||
      !email ||
      typeof role !== "string" ||
      !validRoles.includes(role as AuthPayload["role"])
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token"
      });
    }

    req.auth = {
      id: userId,
      email,
      role: role as AuthPayload["role"]
    };

    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Session expired or invalid"
    });
  }
}
