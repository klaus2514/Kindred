import mongoose, { Schema } from "mongoose";

const receiptSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  at: {
    type: Date,
    default: Date.now
  }
}, {
  _id: false
});

const groupMessageSchema = new Schema({
  communityId: {
    type: Schema.Types.ObjectId,
    ref: "Community",
    required: true,
    index: true
  },
  senderId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  clientMessageId: {
    type: String,
    maxlength: 100,
    default: null
  },
  type: {
    type: String,
    enum: ["text", "image", "video"],
    default: "text"
  },
  content: {
    type: String,
    trim: true,
    maxlength: 5000,
    default: ""
  },
  mediaUrl: {
    type: String,
    default: ""
  },
  mediaPublicId: {
    type: String,
    default: ""
  },
  replyTo: {
    type: Schema.Types.ObjectId,
    ref: "GroupMessage",
    default: null
  },
  deliveredTo: {
    type: [receiptSchema],
    default: []
  },
  readBy: {
    type: [receiptSchema],
    default: []
  },
  deletedFor: [{
    type: Schema.Types.ObjectId,
    ref: "User"
  }],
  isDeletedForEveryone: {
    type: Boolean,
    default: false
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

groupMessageSchema.index({
  communityId: 1,
  createdAt: -1
});

groupMessageSchema.index({
  senderId: 1,
  createdAt: -1
});

groupMessageSchema.index(
  {
    communityId: 1,
    senderId: 1,
    clientMessageId: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      clientMessageId: { $type: "string" }
    }
  }
);

export default mongoose.models.GroupMessage ||
  mongoose.model("GroupMessage", groupMessageSchema);