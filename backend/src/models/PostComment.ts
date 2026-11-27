
import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPostComment extends Document {
  postId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  text: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PostCommentSchema = new Schema<IPostComment>(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
      index: true
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  { timestamps: true }
);

PostCommentSchema.index({ postId: 1, createdAt: -1 });

const PostComment: Model<IPostComment> =
  mongoose.models.PostComment ||
  mongoose.model<IPostComment>("PostComment", PostCommentSchema);

export default PostComment;
