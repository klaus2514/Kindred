
import { Router } from "express";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

import {
  getAdminDashboard,
  getAdminUsers,
  getAdminUserDetails,
  updateUserStatus,
} from "../controllers/admin.controller.js";

import {
  getAdminReports,
  updateReportStatus,
} from "../controllers/report.controller.js";

import {
  getAdminAuditLogs,
} from "../controllers/adminAudit.controller.js";

import {
  getManagedAdmins,
  createManagedAdmin,
  updateManagedAdminRole,
  updateManagedAdminStatus,
} from "../controllers/adminManagement.controller.js";

import {
  getAdminPosts,
  moderatePost,
} from "../controllers/postModeration.controller.js";

import {
  getModerationAnalytics,
} from "../controllers/moderationAnalytics.controller.js";

const router = Router();

router.use(authenticate);

// Dashboard
router.get(
  "/dashboard",
  authorize("super_admin", "admin", "analyst"),
  getAdminDashboard
);

// Moderation analytics
router.get(
  "/moderation/analytics",
  authorize("super_admin", "admin", "analyst"),
  getModerationAnalytics
);

// User directory
router.get(
  "/users",
  authorize("super_admin", "admin", "support"),
  getAdminUsers
);

// User details
router.get(
  "/users/:userId",
  authorize("super_admin", "admin", "moderator"),
  getAdminUserDetails
);

// Suspend/reactivate users
router.patch(
  "/users/:userId/status",
  authorize("super_admin", "admin", "moderator"),
  updateUserStatus
);

// Post moderation
router.get(
  "/posts",
  authorize("super_admin", "admin", "moderator"),
  getAdminPosts
);

router.patch(
  "/posts/:postId/moderation",
  authorize("super_admin", "admin", "moderator"),
  moderatePost
);

// Reports
router.get(
  "/reports",
  authorize("super_admin", "admin", "moderator"),
  getAdminReports
);

router.patch(
  "/reports/:reportId/status",
  authorize("super_admin", "admin", "moderator"),
  updateReportStatus
);

// Audit history
router.get(
  "/audit-logs",
  authorize("super_admin", "admin"),
  getAdminAuditLogs
);

// Administrator management: Super Admin only
router.get(
  "/management",
  authorize("super_admin"),
  getManagedAdmins
);

router.post(
  "/management",
  authorize("super_admin"),
  createManagedAdmin
);

router.patch(
  "/management/:adminId/role",
  authorize("super_admin"),
  updateManagedAdminRole
);

router.patch(
  "/management/:adminId/status",
  authorize("super_admin"),
  updateManagedAdminStatus
);

export default router;
