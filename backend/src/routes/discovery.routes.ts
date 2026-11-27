
import { Router } from "express";
import { getDiscoveryProfiles } from "../controllers/discovery.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/", getDiscoveryProfiles);

export default router;
