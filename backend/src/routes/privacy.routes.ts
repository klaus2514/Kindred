
import { Router } from "express";
import {
  getPrivacySettings,
  updatePrivacySettings
} from "../controllers/privacy.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/", getPrivacySettings);
router.patch("/", updatePrivacySettings);

export default router;
