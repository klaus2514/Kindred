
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

      if (auth.role !== "user") {
        const admin = await Admin.findById(auth.id).select(
          "_id email role isActive"
        );

        console.log("[ADMIN ACCOUNT CHECK]", {
          userFound: Boolean(admin),
          roleMatches: admin?.role === auth.role,
          isActive: admin?.isActive
        });

        if (
          !admin ||
          admin.isActive !== true ||
          admin.role !== auth.role
        ) {
          return res.status(403).json({
            success: false,
            message: "Administrator account is inactive or permissions have changed"
          });
        }
      } else {
        const user = await User.findById(auth.id).select(
          "_id email isActive"
        );

        console.log("[USER ACCOUNT CHECK]", {
          requestPath: req.originalUrl,
          tokenId: auth.id,
          userFound: Boolean(user),
          databaseId: user?._id?.toString(),
          idMatches: user
            ? user._id.toString() === auth.id
            : false,
          isActive: user?.isActive
        });

        if (!user || user.isActive === false) {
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
