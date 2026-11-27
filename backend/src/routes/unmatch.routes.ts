
import { Router } from "express";
import { unmatchUser } from "../controllers/unmatch.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.patch("/:matchId", unmatchUser);

export default router;
