import { Router } from "express";

import {
  getMessages,
  sendMessage,
  markMessagesAsRead
} from "../controllers/message.controller.js";

import {
  deleteMessageForMe,
  deleteMessageForEveryone
} from "../controllers/messagePrivacy.controller.js";

import { editMessage } from "../controllers/messageEdit.controller.js";
import { sendMediaMessage } from "../controllers/chatMedia.controller.js";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import chatMediaUpload from "../middleware/chatMediaUpload.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/:matchId", getMessages);
router.post("/:matchId", sendMessage);

router.post(
  "/:matchId/media",
  chatMediaUpload.single("media"),
  sendMediaMessage
);

router.patch("/:matchId/read", markMessagesAsRead);

router.delete("/:messageId/delete-for-me", deleteMessageForMe);
router.delete(
  "/:messageId/delete-for-everyone",
  deleteMessageForEveryone
);

router.patch("/:messageId/edit", editMessage);

export default router;