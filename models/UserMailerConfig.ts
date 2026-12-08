import mongoose from "mongoose";

const userMailerConfigSchema = new mongoose.Schema({
  ownerEmail: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
  },
  smtpUser: {
    type: String,
    default: "",
    trim: true,
  },
  smtpPasswordEncrypted: {
    type: String,
    default: "",
  },
  smtpPasswordMask: {
    type: String,
    default: "",
  },
  smtpHost: {
    type: String,
    default: "",
    trim: true,
  },
  smtpPort: {
    type: Number,
    default: 587,
  },
  smtpSecure: {
    type: Boolean,
    default: false,
  },
  senderDisplayName: {
    type: String,
    default: "",
    trim: true,
  },
  officialSenderEmail: {
    type: String,
    default: "",
    trim: true,
  },
  replyToEmail: {
    type: String,
    default: "",
    trim: true,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.userMailerConfig ||
  mongoose.model("userMailerConfig", userMailerConfigSchema);
