
import { Router } from "express";
import { swipeOnUser } from "../controllers/swipe.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.post("/:userId", swipeOnUser);

export default router;
