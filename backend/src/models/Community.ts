import mongoose, { Schema, type InferSchemaType } from "mongoose";

const communitySchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 80
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 100
  },
  description: {
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 2000
  },
  category: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: 30
  }],
  coverImage: {
    type: String,
    default: ""
  },
  coverPublicId: {
    type: String,
    default: ""
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  visibility: {
    type: String,
    enum: ["public", "private"],
    default: "public"
  },
  status: {
    type: String,
    enum: ["active", "suspended", "deleted"],
    default: "active"
  },
  rules: [{
    type: String,
    trim: true,
    maxlength: 300
  }],
  memberCount: {
    type: Number,
    default: 1,
    min: 0
  },
  location: {
    city: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ""
    },
    country: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ""
    }
  }
}, {
  timestamps: true
});

communitySchema.index({
  status: 1,
  visibility: 1,
  createdAt: -1
});

communitySchema.index({
  name: "text",
  description: "text",
  tags: "text"
});

communitySchema.index({
  category: 1,
  status: 1
});

export type CommunityDocument =
  InferSchemaType<typeof communitySchema> & mongoose.Document;

export default mongoose.models.Community ||
  mongoose.model("Community", communitySchema);