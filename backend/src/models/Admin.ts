
import mongoose, { Schema, Document, Model } from "mongoose";

export type AdminRole =
  | "super_admin"
  | "admin"
  | "moderator"
  | "analyst"
  | "support";

export interface IAdmin extends Document {
  email: string;
  name: string;
  googleId?: string;
  role: AdminRole;
  isActive: boolean;
  isSystemAdmin: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    googleId: {
      type: String,
      sparse: true,
      unique: true,
    },

    role: {
      type: String,
      enum: [
        "super_admin",
        "admin",
        "moderator",
        "analyst",
        "support",
      ],
      default: "support",
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Environment-managed root administrator.
    isSystemAdmin: {
      type: Boolean,
      default: false,
      required: true,
    },

    lastLoginAt: Date,
  },
  { timestamps: true }
);

const Admin: Model<IAdmin> =
  mongoose.models.Admin ||
  mongoose.model<IAdmin>("Admin", AdminSchema);

export default Admin;
