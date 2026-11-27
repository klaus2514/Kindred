
import type { Request, Response } from "express";
import mongoose from "mongoose";

import Event from "../models/Event.js";
import Community from "../models/Community.js";
import CommunityMembership from "../models/CommunityMembership.js";

function getParam(value: unknown): string {
  if (typeof value === "string") return value;

  if (
    Array.isArray(value) &&
    typeof value[0] === "string"
  ) {
    return value[0];
  }

  return "";
}

const validId = (id: unknown): id is string =>
  typeof id === "string" &&
  mongoose.Types.ObjectId.isValid(id);

async function member(
  communityId: string,
  userId: string
) {
  return CommunityMembership.findOne({
    communityId,
    userId,
    status: "active"
  });
}

async function moderator(
  communityId: string,
  userId: string
) {
  return CommunityMembership.findOne({
    communityId,
    userId,
    status: "active",
    role: { $in: ["owner", "moderator"] }
  });
}

export async function listEvents(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    const community = await Community.findOne({
      _id: communityId,
      status: "active"
    });

    if (!community) {
      return res.status(404).json({
        success: false,
        message: "Community not found"
      });
    }

    if (
      community.visibility === "private" &&
      !(await member(communityId, req.auth!.id))
    ) {
      return res.status(403).json({
        success: false,
        message: "Private community membership required"
      });
    }

    const events = await Event.find({
      communityId,
      status: { $ne: "cancelled" }
    })
      .sort({ startsAt: 1 })
      .populate("createdBy", "name image");

    return res.json({
      success: true,
      events
    });
  } catch (error) {
    console.error("List events error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load events"
    });
  }
}

export async function createEvent(
  req: Request,
  res: Response
) {
  try {
    const communityId = getParam(req.params.communityId);
    const userId = req.auth!.id;

    if (!validId(communityId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid community ID"
      });
    }

    if (!(await moderator(communityId, userId))) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const {
      title,
      description = "",
      startsAt,
      endsAt,
      locationName = "",
      locationAddress = "",
      isOnline = false,
      onlineUrl = "",
      capacity = null
    } = req.body;

    const start = new Date(startsAt);
    const end = new Date(endsAt);

    if (
      typeof title !== "string" ||
      title.trim().length < 3 ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start ||
      start <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide a valid title and future start/end dates"
      });
    }

    if (
      capacity !== null &&
      (
        !Number.isInteger(Number(capacity)) ||
        Number(capacity) < 1
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Capacity must be a positive whole number or null"
      });
    }

    if (
      isOnline &&
      onlineUrl &&
      (
        typeof onlineUrl !== "string" ||
        !/^https:\/\/\S+$/i.test(onlineUrl)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Online event URL must use HTTPS"
      });
    }

    const event = await Event.create({
      communityId,
      createdBy: userId,
      title: title.trim(),
      description: String(description).slice(0, 3000),
      startsAt: start,
      endsAt: end,
      locationName,
      locationAddress,
      isOnline: Boolean(isOnline),
      onlineUrl: isOnline ? onlineUrl : "",
      capacity:
        capacity === null ? null : Number(capacity)
    });

    return res.status(201).json({
      success: true,
      event
    });
  } catch (error) {
    console.error("Create event error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create event"
    });
  }
}

export async function updateEvent(
  req: Request,
  res: Response
) {
  try {
    const eventId = getParam(req.params.eventId);

    if (!validId(eventId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID"
      });
    }

    const event = await Event.findById(eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found"
      });
    }

    if (
      !(await moderator(
        String(event.communityId),
        req.auth!.id
      ))
    ) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    const allowed = [
      "title",
      "description",
      "startsAt",
      "endsAt",
      "locationName",
      "locationAddress",
      "isOnline",
      "onlineUrl",
      "capacity"
    ];

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        (event as any)[key] = req.body[key];
      }
    }

    if (
      event.startsAt <= new Date() ||
      event.endsAt <= event.startsAt
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Event dates must be valid and in the future"
      });
    }

    if (
      event.capacity !== null &&
      event.attendees.length > event.capacity
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Capacity cannot be lower than current attendance"
      });
    }

    await event.save();

    return res.json({
      success: true,
      event
    });
  } catch (error) {
    console.error("Update event error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update event"
    });
  }
}

export async function cancelEvent(
  req: Request,
  res: Response
) {
  try {
    const eventId = getParam(req.params.eventId);

    if (!validId(eventId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID"
      });
    }

    const event = await Event.findById(eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found"
      });
    }

    if (
      !(await moderator(
        String(event.communityId),
        req.auth!.id
      ))
    ) {
      return res.status(403).json({
        success: false,
        message: "Moderator access required"
      });
    }

    event.status = "cancelled";
    await event.save();

    return res.json({
      success: true,
      message: "Event cancelled",
      event
    });
  } catch (error) {
    console.error("Cancel event error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to cancel event"
    });
  }
}

export async function registerForEvent(
  req: Request,
  res: Response
) {
  try {
    const eventId = getParam(req.params.eventId);
    const userId = req.auth!.id;

    if (!validId(eventId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID"
      });
    }

    const event = await Event.findById(eventId);

    if (!event || event.status !== "scheduled") {
      return res.status(404).json({
        success: false,
        message: "Event not available"
      });
    }

    if (event.startsAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Event registration is closed"
      });
    }

    if (
      !(await member(
        String(event.communityId),
        userId
      ))
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Join the community before registering"
      });
    }

    if (
      event.attendees.some(
        (id: mongoose.Types.ObjectId) =>
          String(id) === userId
      )
    ) {
      return res.json({
        success: true,
        message: "Already registered",
        event
      });
    }

    const capacityFilter: Record<string, unknown> = {
      _id: eventId,
      status: "scheduled",
      startsAt: { $gt: new Date() },
      attendees: { $ne: userId }
    };

    if (event.capacity !== null) {
      capacityFilter.$expr = {
        $lt: [
          { $size: "$attendees" },
          event.capacity
        ]
      };
    }

    const updated = await Event.findOneAndUpdate(
      capacityFilter,
      {
        $addToSet: {
          attendees: userId
        }
      },
      {
        new: true
      }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message:
          "Event is full or registration is closed"
      });
    }

    return res.json({
      success: true,
      event: updated
    });
  } catch (error) {
    console.error("Register event error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to register for event"
    });
  }
}

export async function withdrawFromEvent(
  req: Request,
  res: Response
) {
  try {
    const eventId = getParam(req.params.eventId);
    const userId = req.auth!.id;

    if (!validId(eventId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID"
      });
    }

    const event = await Event.findOneAndUpdate(
      {
        _id: eventId,
        status: "scheduled"
      },
      {
        $pull: {
          attendees: userId
        }
      },
      {
        new: true
      }
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message:
          "Event not found or registration closed"
      });
    }

    return res.json({
      success: true,
      event
    });
  } catch (error) {
    console.error("Withdraw event error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to withdraw from event"
    });
  }
}

export async function getEventAttendees(
  req: Request,
  res: Response
) {
  try {
    const eventId = getParam(req.params.eventId);

    if (!validId(eventId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID"
      });
    }

    const event = await Event.findById(eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found"
      });
    }

    if (
      !(await member(
        String(event.communityId),
        req.auth!.id
      ))
    ) {
      return res.status(403).json({
        success: false,
        message: "Community membership required"
      });
    }

    const attendees = await Event.findById(eventId)
      .select("attendees")
      .populate("attendees", "name image");

    return res.json({
      success: true,
      attendees: attendees?.attendees ?? []
    });
  } catch (error) {
    console.error("Event attendees error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load attendees"
    });
  }
}
