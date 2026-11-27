
import type { Request, Response } from "express";

import Admin from "../models/Admin.js";
import { writeAdminAuditLog } from "../services/adminAudit.service.js";

const manageableRoles = [
  "admin",
  "moderator",
  "analyst",
  "support",
] as const;

type ManageableRole = (typeof manageableRoles)[number];

function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

function isManageableRole(value: unknown): value is ManageableRole {
  return (
    typeof value === "string" &&
    manageableRoles.includes(value as ManageableRole)
  );
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

/**
 * Protect the environment-managed system administrator.
 *
 * The email check also protects the account before its first
 * successful Super Admin login sets isSystemAdmin in MongoDB.
 */
function isSystemAdminAccount(admin: {
  email?: string;
  isSystemAdmin?: boolean;
}): boolean {
  const configuredEmail = process.env.SUPER_ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  return (
    admin.isSystemAdmin === true ||
    Boolean(
      configuredEmail &&
      admin.email?.trim().toLowerCase() === configuredEmail
    )
  );
}

async function writeManagementAudit(
  req: Request,
  action: string,
  targetId: string,
  details: Record<string, unknown> = {}
): Promise<boolean> {
  try {
    await writeAdminAuditLog(req, {
      action,
      targetType: "admin",
      targetId,
      details,
    });

    return true;
  } catch (error) {
    console.error("Admin management audit logging failed:", error);
    return false;
  }
}

/**
 * GET /api/admin/management
 *
 * List administrator accounts.
 */
export async function getManagedAdmins(
  req: Request,
  res: Response
) {
  try {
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

    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (req.query.search !== undefined) {
      if (
        typeof req.query.search !== "string" ||
        req.query.search.trim().length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid search value",
        });
      }

      const search = req.query.search.trim();

      if (search) {
        const escaped = search.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

        filter.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
        ];
      }
    }

    if (req.query.role !== undefined) {
      if (
        typeof req.query.role !== "string" ||
        ![
          "super_admin",
          ...manageableRoles,
        ].includes(req.query.role)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid administrator role",
        });
      }

      filter.role = req.query.role;
    }

    if (req.query.isActive !== undefined) {
      if (
        req.query.isActive !== "true" &&
        req.query.isActive !== "false"
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status filter",
        });
      }

      filter.isActive = req.query.isActive === "true";
    }

    const [admins, total] = await Promise.all([
      Admin.find(filter)
        .select("-googleId -__v")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Admin.countDocuments(filter),
    ]);

    const auditLogged = await writeManagementAudit(
      req,
      "admin.view_staff",
      "admin_directory",
      {
        page,
        limit,
        search: req.query.search ?? null,
      }
    );

    return res.status(200).json({
      success: true,
      admins,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      auditLogged,
    });
  } catch (error) {
    console.error("Get managed admins error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve administrator accounts",
    });
  }
}

/**
 * POST /api/admin/management
 *
 * Create an administrator account.
 *
 * Administrators sign in using Google OAuth.
 * Super Admin accounts can only be configured through environment credentials.
 */
export async function createManagedAdmin(
  req: Request,
  res: Response
) {
  try {
    const { name, email, role } = req.body;

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 80
    ) {
      return res.status(400).json({
        success: false,
        message: "Name must contain between 2 and 80 characters",
      });
    }

    if (
      typeof email !== "string" ||
      email.trim().length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (!isManageableRole(role)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid administrator role. Super Admin accounts cannot be created here.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const configuredSuperAdminEmail =
      process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

    if (
      configuredSuperAdminEmail &&
      normalizedEmail === configuredSuperAdminEmail
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This email is reserved for the environment-managed Super Admin.",
      });
    }

    const existingAdmin = await Admin.findOne({
      email: normalizedEmail,
    }).select("_id");

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "An administrator with this email already exists",
      });
    }

    const admin = await Admin.create({
      name: name.trim(),
      email: normalizedEmail,
      role,
      isActive: true,
      isSystemAdmin: false,
    });

    const auditLogged = await writeManagementAudit(
      req,
      "admin.created",
      admin._id.toString(),
      {
        name: admin.name,
        email: admin.email,
        role: admin.role,
      }
    );

    return res.status(201).json({
      success: true,
      message: "Administrator account created successfully",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        isActive: admin.isActive,
        isSystemAdmin: admin.isSystemAdmin,
        createdAt: admin.createdAt,
      },
      auditLogged,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({
        success: false,
        message: "An administrator with this email already exists",
      });
    }

    console.error("Create managed admin error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create administrator account",
    });
  }
}

/**
 * PATCH /api/admin/management/:adminId/role
 *
 * Change an administrator's role.
 */
export async function updateManagedAdminRole(
  req: Request,
  res: Response
) {
  try {
    const { adminId } = req.params;
    const { role } = req.body;

    if (!isValidObjectId(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID",
      });
    }

    if (!isManageableRole(role)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid administrator role. Super Admin cannot be assigned through this endpoint.",
      });
    }

    const admin = await Admin.findById(adminId);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Administrator not found",
      });
    }

    if (isSystemAdminAccount(admin)) {
      return res.status(403).json({
        success: false,
        message:
          "The system Super Admin account cannot be modified through administrator management.",
      });
    }

    if (admin.role === "super_admin") {
      return res.status(403).json({
        success: false,
        message:
          "Super Admin roles cannot be changed through this endpoint.",
      });
    }

    const previousRole = admin.role;

    if (previousRole === role) {
      return res.status(409).json({
        success: false,
        message: "Administrator already has this role",
      });
    }

    admin.role = role;
    await admin.save();

    const auditLogged = await writeManagementAudit(
      req,
      "admin.role_updated",
      admin._id.toString(),
      {
        previousRole,
        newRole: role,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Administrator role updated successfully",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        isActive: admin.isActive,
        isSystemAdmin: admin.isSystemAdmin,
      },
      auditLogged,
    });
  } catch (error) {
    console.error("Update managed admin role error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update administrator role",
    });
  }
}

/**
 * PATCH /api/admin/management/:adminId/status
 *
 * Activate or deactivate an administrator.
 */
export async function updateManagedAdminStatus(
  req: Request,
  res: Response
) {
  try {
    const { adminId } = req.params;
    const { isActive, reason } = req.body;

    if (!isValidObjectId(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false",
      });
    }

    if (
      typeof reason !== "string" ||
      reason.trim().length < 5 ||
      reason.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide a reason between 5 and 500 characters",
      });
    }

    const admin = await Admin.findById(adminId);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Administrator not found",
      });
    }

    if (isSystemAdminAccount(admin)) {
      return res.status(403).json({
        success: false,
        message:
          "The system Super Admin account cannot be deactivated or modified through administrator management.",
      });
    }

    const currentAdminId = req.auth?.id;

    if (
      !isActive &&
      currentAdminId &&
      admin._id.toString() === currentAdminId
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You cannot deactivate your own administrator account",
      });
    }

    if (admin.role === "super_admin" && !isActive) {
      const activeSuperAdmins = await Admin.countDocuments({
        role: "super_admin",
        isActive: true,
      });

      if (activeSuperAdmins <= 1) {
        return res.status(409).json({
          success: false,
          message:
            "The last active Super Admin cannot be deactivated",
        });
      }
    }

    if (admin.isActive === isActive) {
      return res.status(409).json({
        success: false,
        message: `Administrator is already ${
          isActive ? "active" : "inactive"
        }`,
      });
    }

    const previousStatus = admin.isActive;

    admin.isActive = isActive;
    await admin.save();

    const auditLogged = await writeManagementAudit(
      req,
      isActive ? "admin.activated" : "admin.deactivated",
      admin._id.toString(),
      {
        previousStatus,
        newStatus: isActive,
        reason: reason.trim(),
      }
    );

    return res.status(200).json({
      success: true,
      message: `Administrator ${
        isActive ? "activated" : "deactivated"
      } successfully`,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        isActive: admin.isActive,
        isSystemAdmin: admin.isSystemAdmin,
      },
      auditLogged,
    });
  } catch (error) {
    console.error("Update managed admin status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update administrator status",
    });
  }
}
