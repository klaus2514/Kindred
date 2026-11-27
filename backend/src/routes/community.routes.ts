import { Router } from "express";

import {
  createCommunity,
  listCommunities,
  getMyCommunities,
  getCommunity,
  updateCommunity,
  deleteCommunity,
  joinCommunity,
  leaveCommunity,
  getCommunityMembers,
  getJoinRequests,
  reviewJoinRequest,
  inviteMember,
  removeMember,
  updateMemberRole
} from "../controllers/community.controller.js";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/", listCommunities);
router.get("/mine", getMyCommunities);

router.post("/", createCommunity);

router.get("/:communityId", getCommunity);
router.patch("/:communityId", updateCommunity);
router.delete("/:communityId", deleteCommunity);

router.post("/:communityId/join", joinCommunity);
router.post("/:communityId/leave", leaveCommunity);

router.get(
  "/:communityId/members",
  getCommunityMembers
);

router.get(
  "/:communityId/requests",
  getJoinRequests
);

router.patch(
  "/:communityId/requests/:userId",
  reviewJoinRequest
);

router.post(
  "/:communityId/invitations/:userId",
  inviteMember
);

router.delete(
  "/:communityId/members/:userId",
  removeMember
);

router.patch(
  "/:communityId/members/:userId/role",
  updateMemberRole
);

export default router;