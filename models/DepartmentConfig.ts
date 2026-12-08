import mongoose from "mongoose";

const departmentConfigSchema = new mongoose.Schema({
  ownerEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  categoryKey: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
  },
  primaryEmail: {
    type: String,
    default: "",
    trim: true,
  },
  ccEmails: {
    type: [String],
    default: [],
  },
  contactPerson: {
    type: String,
    default: "",
    trim: true,
  },
  defaultSubjectTemplate: {
    type: String,
    default: "KSAC Event Requirement [{category}] — {eventName} ({society}) on {dateDisplay}",
  },
  defaultHeaderNote: {
    type: String,
    default:
      "Kindly arrange the following approved requirements for the upcoming KSAC society event as detailed below:",
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

departmentConfigSchema.index({ ownerEmail: 1, categoryKey: 1 }, { unique: true });

if (mongoose.models.departmentConfig) {
  delete mongoose.models.departmentConfig;
}

export default mongoose.model("departmentConfig", departmentConfigSchema);
