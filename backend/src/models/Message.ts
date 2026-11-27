
import mongoose, { Schema, Document, Model } from "mongoose";

export type MessageType = "text" | "image" | "video";

export interface IMessage extends Document {
  matchId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  receiverId: mongoose.Types.ObjectId;
  clientMessageId?: string;
  type: MessageType;
  content: string;
  mediaUrl?: string;
  mediaPublicId?: string;
  isDelivered: boolean;
  deliveredAt?: Date;
  isRead: boolean;
  readAt?: Date;
  deletedFor: mongoose.Types.ObjectId[];
  isDeletedForEveryone: boolean;
  isEdited: boolean;
  editedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    matchId: {
      type: Schema.Types.ObjectId,
      ref: "Match",
      required: true
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    receiverId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    clientMessageId: {
      type: String,
      trim: true,
      maxlength: 100
    },
    type: {
      type: String,
      enum: ["text", "image", "video"],
      required: true,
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
      trim: true
    },
    mediaPublicId: {
      type: String,
      trim: true
    },
    isDelivered: {
      type: Boolean,
      default: false
    },
    deliveredAt: Date,
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: Date,
    deletedFor: [
      {
        type: Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    isDeletedForEveryone: {
      type: Boolean,
      default: false
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: Date
  },
  { timestamps: true }
);

MessageSchema.index({
  matchId: 1,
  createdAt: -1
});

MessageSchema.index({
  receiverId: 1,
  isRead: 1
});

MessageSchema.index({
  senderId: 1,
  createdAt: -1
});

MessageSchema.index(
  {
    matchId: 1,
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

MessageSchema.index({
  matchId: 1,
  receiverId: 1,
  isDelivered: 1
});

const Message: Model<IMessage> =
  mongoose.models.Message ||
  mongoose.model<IMessage>("Message", MessageSchema);

export default Message;
