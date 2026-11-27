import mongoose, { Schema } from "mongoose";

const eventSchema = new Schema({
  communityId: {
    type: Schema.Types.ObjectId,
    ref: "Community",
    required: true,
    index: true
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 120
  },
  description: {
    type: String,
    trim: true,
    maxlength: 3000,
    default: ""
  },
  startsAt: {
    type: Date,
    required: true
  },
  endsAt: {
    type: Date,
    required: true
  },
  locationName: {
    type: String,
    trim: true,
    maxlength: 200,
    default: ""
  },
  locationAddress: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ""
  },
  isOnline: {
    type: Boolean,
    default: false
  },
  onlineUrl: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
  },
  capacity: {
    type: Number,
    min: 1,
    default: null
  },
  attendees: [{
    type: Schema.Types.ObjectId,
    ref: "User"
  }],
  status: {
    type: String,
    enum: ["scheduled", "cancelled", "completed"],
    default: "scheduled"
  }
}, {
  timestamps: true
});

eventSchema.index({
  communityId: 1,
  startsAt: 1,
  status: 1
});

export default mongoose.models.Event ||
  mongoose.model("Event", eventSchema);