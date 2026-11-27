import { Router } from "express";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import {
  groupMediaUpload
} from "../middleware/groupMediaUpload.js";

import {
  listGroupMessages,
  sendGroupMessage,
  editGroupMessage,
  deleteGroupMessage,
  markGroupMessagesRead,
  markGroupMessagesDelivered
} from "../controllers/groupMessage.controller.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get(
  "/:communityId",
  listGroupMessages
);

router.post(
  "/:communityId",
  groupMediaUpload.single("file"),
  sendGroupMessage
);

router.post(
  "/:communityId/read",
  markGroupMessagesRead
);

router.post(
  "/:communityId/delivered",
  markGroupMessagesDelivered
);

router.patch(
  "/messages/:messageId",
  editGroupMessage
);

router.delete(
  "/messages/:messageId",
  deleteGroupMessage
);

export default router;