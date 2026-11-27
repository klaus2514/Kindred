
import type { Request, Response, NextFunction } from "express";
import Admin from "../models/Admin.js";
import User from "../models/User.js";
import type { AuthPayload } from "./authenticate.js";

type Role = AuthPayload["role"];

export function authorize(...allowedRoles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.auth;

      if (!auth) {
        return res.status(401).json({
          success: false,
          message: "Authentication required"
        });
      }

      if (!allowedRoles.includes(auth.role)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to access this resource"
        });
      }

      // Verify the current admin account and role in MongoDB.
      if (auth.role !== "user") {
        const admin = await Admin.findById(auth.id).select(
          "_id email role isActive"
        );

        if (!admin || !admin.isActive || admin.role !== auth.role) {
          return res.status(403).json({
            success: false,
            message: "Administrator account is inactive or permissions have changed"
          });
        }
      } else {
        // Verify that the user account is still active.
        const user = await User.findById(auth.id).select(
          "_id isActive"
        );

        if (!user || !user.isActive) {
          return res.status(403).json({
            success: false,
            message: "User account is inactive"
          });
        }
      }

      return next();
    } catch (error) {
      console.error("Authorization error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to verify permissions"
      });
    }
  };
}
