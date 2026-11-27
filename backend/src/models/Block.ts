
import mongoose, { Schema, Document, Model } from "mongoose";

export interface IBlock extends Document {
  blockerId: mongoose.Types.ObjectId;
  blockedUserId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BlockSchema = new Schema<IBlock>(
  {
    blockerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    blockedUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

BlockSchema.index(
  { blockerId: 1, blockedUserId: 1 },
  { unique: true }
);

BlockSchema.index({ blockedUserId: 1 });

const Block: Model<IBlock> =
  mongoose.models.Block ||
  mongoose.model<IBlock>("Block", BlockSchema);

export default Block;
