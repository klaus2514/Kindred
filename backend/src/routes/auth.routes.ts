
import { Router } from "express";
import passport from "passport";

import {
  googleLoginSuccess,
  registerWithEmail,
  loginWithEmail,
  loginWithSuperAdmin,
  setPassword,
  changePassword,
  logout,
  getCurrentSession,
} from "../controllers/auth.controller.js";

import {
  googleMobileLogin,
} from "../controllers/google-mobile.controller.js";

import {
  getAdminReports,
  updateReportStatus,
} from "../controllers/report.controller.js";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

// Browser Google OAuth
router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: true,
  })
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${process.env.FRONTEND_URL}/login?error=google_auth_failed`,
    session: false,
  }),
  googleLoginSuccess
);

// Native mobile Google OAuth
router.post("/google/mobile", googleMobileLogin);

// Normal user authentication
router.post("/register", registerWithEmail);
router.post("/login", loginWithEmail);

// Environment-managed Super Admin authentication
router.post("/super-admin/login", loginWithSuperAdmin);

// Logout and current session
router.post("/logout", logout);
router.get("/me", authenticate, getCurrentSession);

// User password management
router.post(
  "/set-password",
  authenticate,
  authorize("user"),
  setPassword
);

router.patch(
  "/change-password",
  authenticate,
  authorize("user"),
  changePassword
);

// Admin report management
router.get(
  "/reports",
  authenticate,
  authorize("super_admin", "admin", "moderator"),
  getAdminReports
);

router.patch(
  "/reports/:reportId/status",
  authenticate,
  authorize("super_admin", "admin", "moderator"),
  updateReportStatus
);

export default router;
