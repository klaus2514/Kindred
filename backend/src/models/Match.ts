
import mongoose, { Schema, Document, Model } from "mongoose";

export interface IMatch extends Document {
  users: mongoose.Types.ObjectId[];
  pairKey: string;
  status: "active" | "unmatched";
  matchedAt: Date;
  lastMessageAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const MatchSchema = new Schema<IMatch>(
  {
    users: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
      }
    ],
    pairKey: {
      type: String,
      required: true,
      unique: true
    },
    status: {
      type: String,
      enum: ["active", "unmatched"],
      default: "active"
    },
    matchedAt: {
      type: Date,
      default: Date.now
    },
    lastMessageAt: Date
  },
  { timestamps: true }
);

MatchSchema.index({ users: 1, status: 1 });
MatchSchema.index({ status: 1, lastMessageAt: -1 });

const Match: Model<IMatch> =
  mongoose.models.Match ||
  mongoose.model<IMatch>("Match", MatchSchema);

export default Match;
