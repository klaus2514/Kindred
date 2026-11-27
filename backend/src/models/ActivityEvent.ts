
import mongoose, { Schema, Document, Model } from "mongoose";

export type ActivityEventType =
  | "user_registered"
  | "user_login"
  | "profile_completed"
  | "profile_viewed"
  | "like_sent"
  | "like_received"
  | "pass_sent"
  | "match_created"
  | "post_created"
  | "post_viewed"
  | "post_liked"
  | "post_commented"
  | "post_reported"
  | "message_sent"
  | "community_joined"
  | "user_reported"
  | "user_blocked";

export interface IActivityEvent extends Document {
  userId?: mongoose.Types.ObjectId;
  eventType: ActivityEventType;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const ActivityEventSchema = new Schema<IActivityEvent>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User"
    },
    eventType: {
      type: String,
      enum: [
        "user_registered",
        "user_login",
        "profile_completed",
        "profile_viewed",
        "like_sent",
        "like_received",
        "pass_sent",
        "match_created",
        "post_created",
        "post_viewed",
        "post_liked",
        "post_commented",
        "post_reported",
        "message_sent",
        "community_joined",
        "user_reported",
        "user_blocked"
      ],
      required: true
    },
    targetType: String,
    targetId: String,
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ActivityEventSchema.index({ eventType: 1, createdAt: -1 });
ActivityEventSchema.index({ userId: 1, createdAt: -1 });
ActivityEventSchema.index({ targetType: 1, targetId: 1 });

const ActivityEvent: Model<IActivityEvent> =
  mongoose.models.ActivityEvent ||
  mongoose.model<IActivityEvent>(
    "ActivityEvent",
    ActivityEventSchema
  );

export default ActivityEvent;
