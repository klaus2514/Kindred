
import mongoose, { Schema, Document, Model } from "mongoose";

export type VisibilityOption = "everyone" | "matches_only" | "nobody";

export interface IUser extends Document {
  googleId?: string;
  email: string;
  passwordHash?: string;
  name: string;
  image: string;
  dateOfBirth?: Date;
  gender?: string;
  bio: string;
  location?: {
    city: string;
    country: string;
  };
  photos: {
    url: string;
    publicId: string;
    isPrimary: boolean;
    order: number;
  }[];
  communities: string[];
  communityVisibility: boolean;
  datingIntentions: string[];
  interests: string[];
  preferredAgeRange: {
    min: number;
    max: number;
  };
  privacySettings: {
    lastSeenVisibility: VisibilityOption;
    showOnlineStatus: boolean;
    readReceipts: boolean;
    typingIndicators: boolean;
  };
  onboardingStep: number;
  onboardingCompleted: boolean;
  isActive: boolean;
  isVerified: boolean;
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PhotoSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    isPrimary: { type: Boolean, default: false },
    order: { type: Number, default: 0 }
  },
  { _id: true }
);

const PrivacySettingsSchema = new Schema(
  {
    lastSeenVisibility: {
      type: String,
      enum: ["everyone", "matches_only", "nobody"],
      default: "matches_only"
    },
    showOnlineStatus: {
      type: Boolean,
      default: true
    },
    readReceipts: {
      type: Boolean,
      default: true
    },
    typingIndicators: {
      type: Boolean,
      default: true
    }
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    googleId: {
      type: String,
      unique: true,
      sparse: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    passwordHash: {
      type: String,
      select: false
    },

    name: {
      type: String,
      required: true,
      trim: true
    },

    image: { type: String, default: "" },

    dateOfBirth: Date,

    gender: String,

    bio: {
      type: String,
      default: "",
      maxlength: 500
    },

    location: {
      city: String,
      country: String
    },

    photos: {
      type: [PhotoSchema],
      default: []
    },

    communities: {
      type: [String],
      default: [],
      enum: ["sober", "eco", "vegan", "neuro"]
    },

    communityVisibility: {
      type: Boolean,
      default: true
    },

    datingIntentions: {
      type: [String],
      default: []
    },

    interests: {
      type: [String],
      default: []
    },

    preferredAgeRange: {
      min: { type: Number, default: 18, min: 18 },
      max: { type: Number, default: 99, max: 99 }
    },

    privacySettings: {
      type: PrivacySettingsSchema,
      default: () => ({})
    },

    onboardingStep: {
      type: Number,
      default: 0
    },

    onboardingCompleted: {
      type: Boolean,
      default: false
    },

    isActive: {
      type: Boolean,
      default: true
    },

    isVerified: {
      type: Boolean,
      default: false
    },

    lastActiveAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

const User: Model<IUser> =
  mongoose.models.User ||
  mongoose.model<IUser>("User", UserSchema);

export default User;
