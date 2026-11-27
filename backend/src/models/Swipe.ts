
import mongoose, { Schema, Document, Model } from "mongoose";

export type SwipeAction = "like" | "pass";

export interface ISwipe extends Document {
  swiperId: mongoose.Types.ObjectId;
  targetUserId: mongoose.Types.ObjectId;
  action: SwipeAction;
  createdAt: Date;
  updatedAt: Date;
}

const SwipeSchema = new Schema<ISwipe>(
  {
    swiperId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    targetUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    action: {
      type: String,
      enum: ["like", "pass"],
      required: true
    }
  },
  { timestamps: true }
);

SwipeSchema.index(
  { swiperId: 1, targetUserId: 1 },
  { unique: true }
);

SwipeSchema.index({ targetUserId: 1, action: 1 });

const Swipe: Model<ISwipe> =
  mongoose.models.Swipe ||
  mongoose.model<ISwipe>("Swipe", SwipeSchema);

export default Swipe;
