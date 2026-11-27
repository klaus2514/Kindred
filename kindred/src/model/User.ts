
import mongoose, { Schema, models, model } from "mongoose";

const PhotoSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    isPrimary: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { _id: true }
);

const UserSchema = new Schema(
  {
    googleId: { type: String, required: true, unique: true, sparse: true },
    name: { type: String, default: "" },
    email: { type: String, required: true, unique: true, lowercase: true },
    image: { type: String, default: "" },

    bio: { type: String, default: "" },
    communities: { type: [String], default: [] },
    communityVisibility: { type: Boolean, default: true },

    datingIntentions: { type: [String], default: [] },
    interests: { type: [String], default: [] },

    photos: { type: [PhotoSchema], default: [] },
    onboardingCompleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const User = models.User || model("User", UserSchema);

export default User;
