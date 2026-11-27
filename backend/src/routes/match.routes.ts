
import { Router } from "express";
import { getMyMatches } from "../controllers/match.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/", getMyMatches);

export default router;
