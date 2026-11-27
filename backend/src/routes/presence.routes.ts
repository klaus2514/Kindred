import { Router } from "express";
import {
  getUserPresence,
  getBatchPresence
} from "../controllers/presence.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/batch", getBatchPresence);
router.get("/:userId", getUserPresence);

export default router;