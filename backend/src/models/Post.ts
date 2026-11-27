
import mongoose, { Schema, Document, Model } from "mongoose";

export type PostVisibility = "everyone" | "matches_only";
export type PostStatus = "active" | "hidden" | "deleted";

export interface IPostMedia {
  url: string;
  publicId: string;
  resourceType: "image" | "video";
  format: string;
  width?: number;
  height?: number;
  duration?: number;
}

export interface IPost extends Document {
  authorId: mongoose.Types.ObjectId;
  text: string;
  media: IPostMedia[];
  visibility: PostVisibility;
  status: PostStatus;
  likesCount: number;
  commentsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const PostMediaSchema = new Schema<IPostMedia>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    resourceType: {
      type: String,
      enum: ["image", "video"],
      required: true
    },
    format: { type: String, required: true },
    width: Number,
    height: Number,
    duration: Number
  },
  { _id: false }
);

const PostSchema = new Schema<IPost>(
  {
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    text: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    },
    media: {
      type: [PostMediaSchema],
      default: []
    },
    visibility: {
      type: String,
      enum: ["everyone", "matches_only"],
      default: "everyone",
      index: true
    },
    status: {
      type: String,
      enum: ["active", "hidden", "deleted"],
      default: "active",
      index: true
    },
    likesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    commentsCount: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  { timestamps: true }
);

PostSchema.index({ authorId: 1, status: 1, createdAt: -1 });
PostSchema.index({ visibility: 1, status: 1, createdAt: -1 });

const Post: Model<IPost> =
  mongoose.models.Post ||
  mongoose.model<IPost>("Post", PostSchema);

export default Post;
