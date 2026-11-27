
import { Router } from "express";
import {
  blockUser,
  unblockUser,
  getBlockedUsers
} from "../controllers/block.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/", getBlockedUsers);
router.post("/:userId", blockUser);
router.delete("/:userId", unblockUser);

export default router;
