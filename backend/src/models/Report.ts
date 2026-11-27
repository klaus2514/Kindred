
import mongoose, { Schema, Document, Model } from "mongoose";

export type ReportCategory =
  | "harassment"
  | "fake_profile"
  | "scam"
  | "inappropriate_content"
  | "spam"
  | "underage"
  | "other";

export type ReportStatus =
  | "pending"
  | "under_review"
  | "resolved"
  | "dismissed";

export interface IReport extends Document {
  reporterId: mongoose.Types.ObjectId;
  reportedUserId: mongoose.Types.ObjectId;
  reportedPostId?: mongoose.Types.ObjectId;
  category: ReportCategory;
  description: string;
  evidenceUrls: string[];
  status: ReportStatus;
  assignedAdminId?: mongoose.Types.ObjectId;
  resolutionNote?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReportSchema = new Schema<IReport>(
  {
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    reportedPostId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      index: true,
    },

    category: {
      type: String,
      enum: [
        "harassment",
        "fake_profile",
        "scam",
        "inappropriate_content",
        "spam",
        "underage",
        "other",
      ],
      required: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },

    evidenceUrls: {
      type: [String],
      default: [],
    },

    status: {
      type: String,
      enum: ["pending", "under_review", "resolved", "dismissed"],
      default: "pending",
      index: true,
    },

    assignedAdminId: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
    },

    resolutionNote: {
      type: String,
      maxlength: 1000,
    },

    resolvedAt: Date,
  },
  { timestamps: true }
);

ReportSchema.index({ status: 1, createdAt: -1 });
ReportSchema.index({ reportedUserId: 1, createdAt: -1 });
ReportSchema.index({ reportedPostId: 1, createdAt: -1 });

ReportSchema.index(
  {
    reporterId: 1,
    reportedUserId: 1,
    reportedPostId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["pending", "under_review"] },
    },
    name: "unique_open_report_per_target",
  }
);

const Report: Model<IReport> =
  mongoose.models.Report ||
  mongoose.model<IReport>("Report", ReportSchema);

export default Report;
