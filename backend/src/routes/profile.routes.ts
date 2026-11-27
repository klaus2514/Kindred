
import { Router } from "express";

import {
  getMyProfile,
  getPublicProfile,
  updateMyProfile,
  updateOnboardingProgress,
  completeOnboarding
} from "../controllers/profile.controller.js";

import {
  uploadProfilePhotos,
  setPrimaryPhoto,
  deleteProfilePhoto,
  reorderProfilePhotos
} from "../controllers/photo.controller.js";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import upload from "../middleware/upload.js";

const router = Router();

router.use(authenticate, authorize("user"));

// Own profile
router.get("/me", getMyProfile);
router.patch("/me", updateMyProfile);

// Onboarding
router.patch("/onboarding/progress", updateOnboardingProgress);
router.patch("/onboarding/complete", completeOnboarding);

// Profile photos
router.post("/photos", upload.array("photos", 6), uploadProfilePhotos);
router.patch("/photos/reorder", reorderProfilePhotos);
router.patch("/photos/:photoId/primary", setPrimaryPhoto);
router.delete("/photos/:photoId", deleteProfilePhoto);

// Public member profile — keep after static routes
router.get("/:userId", getPublicProfile);

export default router;
