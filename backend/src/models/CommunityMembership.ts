import mongoose, { Schema } from "mongoose";

const communityMembershipSchema = new Schema({
  communityId: {
    type: Schema.Types.ObjectId,
    ref: "Community",
    required: true
  },
  userId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  role: {
    type: String,
    enum: ["owner", "moderator", "member"],
    default: "member"
  },
  status: {
    type: String,
    enum: [
      "pending",
      "active",
      "rejected",
      "removed",
      "left"
    ],
    default: "pending"
  },
  joinMethod: {
    type: String,
    enum: ["created", "request", "invitation"],
    default: "request"
  },
  invitedBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
    default: null
  },
  reviewedBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
    default: null
  },
  reviewedAt: {
    type: Date,
    default: null
  },
  joinedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

communityMembershipSchema.index(
  { communityId: 1, userId: 1 },
  { unique: true }
);

communityMembershipSchema.index({
  communityId: 1,
  status: 1,
  role: 1
});

communityMembershipSchema.index({
  userId: 1,
  status: 1,
  updatedAt: -1
});

export default mongoose.models.CommunityMembership ||
  mongoose.model("CommunityMembership", communityMembershipSchema);