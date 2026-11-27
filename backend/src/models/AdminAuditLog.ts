
import mongoose, { Schema, Document, Model } from "mongoose";

export type AuditTarget =
  | "user"
  | "post"
  | "report"
  | "admin"
  | "settings"
  | "analytics";

export interface IAdminAuditLog extends Document {
  adminId: mongoose.Types.ObjectId;
  action: string;
  targetType: AuditTarget;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const AdminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    adminId: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },

    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    targetType: {
      type: String,
      enum: [
        "user",
        "post",
        "report",
        "admin",
        "settings",
        "analytics",
      ],
      required: true,
    },

    targetId: {
      type: String,
      index: true,
    },

    details: {
      type: Schema.Types.Mixed,
      default: {},
    },

    ipAddress: {
      type: String,
      maxlength: 100,
    },

    userAgent: {
      type: String,
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

// Admin activity history
AdminAuditLogSchema.index({
  adminId: 1,
  createdAt: -1,
});

// Search audit history by affected resource
AdminAuditLogSchema.index({
  targetType: 1,
  targetId: 1,
  createdAt: -1,
});

// Filter audit history by action and date
AdminAuditLogSchema.index({
  action: 1,
  createdAt: -1,
});

const AdminAuditLog: Model<IAdminAuditLog> =
  mongoose.models.AdminAuditLog ||
  mongoose.model<IAdminAuditLog>(
    "AdminAuditLog",
    AdminAuditLogSchema
  );

export default AdminAuditLog;
