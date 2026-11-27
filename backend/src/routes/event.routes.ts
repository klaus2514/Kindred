import { Router } from "express";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

import {
  listEvents,
  createEvent,
  updateEvent,
  cancelEvent,
  registerForEvent,
  withdrawFromEvent,
  getEventAttendees
} from "../controllers/event.controller.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get(
  "/community/:communityId",
  listEvents
);

router.post(
  "/community/:communityId",
  createEvent
);

router.patch(
  "/:eventId",
  updateEvent
);

router.delete(
  "/:eventId",
  cancelEvent
);

router.post(
  "/:eventId/register",
  registerForEvent
);

router.delete(
  "/:eventId/register",
  withdrawFromEvent
);

router.get(
  "/:eventId/attendees",
  getEventAttendees
);

export default router;