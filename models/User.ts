import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  rollNo: {
    type: String,
    sparse: true,
    unique: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: { type: String, required: true },
  role: {
    type: String,
    enum: [
      "student",
      "fic",
      "ksac_admin",
      "dean",
      "superadmin",
      "admin",
      "warden",
      "ksac",
      "president",
      "vice_president",
    ],
    required: true,
  },
  department: { type: String }, // e.g. "School of Computer Engineering" for FIC
  deanWing: {
    type: String,
    enum: ["TECHNICAL", "NON_TECHNICAL", "ALL"],
  },
  hostel: {
    type: String,
    default: "KP-7A",
  },
  isSocietyLead: { type: Boolean, default: false },
  society: { type: String },
  assignedSocieties: {
    type: [String],
    default: [],
    validate: {
      validator: function (this: any, val: string[]) {
        if (this?.role === "fic" && Array.isArray(val) && val.length > 1) {
          return false;
        }
        return true;
      },
      message: "A Faculty In-Charge (FIC) can be assigned to at most one society.",
    },
  },
  position: { type: String }, // "President" | "Vice-President" | "Faculty In-Charge" | "KSAC Admin" | "Dean KSAC" | "Superadmin"
  allocatedRoom: { type: String },
  societyPositions: [
    {
      _id: false,
      society: { type: String, required: true },
      position: { type: String, required: true },
      allocatedRoom: { type: String },
    },
  ],
  refreshToken: { type: String },
  tokenVersion: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

userSchema.index({ role: 1 });
userSchema.index({ hostel: 1 });
userSchema.index({ isSocietyLead: 1 });
userSchema.index({ society: 1 });
userSchema.index({ assignedSocieties: 1 });
userSchema.index({ "societyPositions.society": 1 });

if (mongoose.models.user && !mongoose.models.user.schema.path("tokenVersion")) {
  mongoose.models.user.schema.add({ tokenVersion: { type: Number, default: 0 } });
}
if (mongoose.models.user && !mongoose.models.user.schema.path("deanWing")) {
  mongoose.models.user.schema.add({
    deanWing: { type: String, enum: ["TECHNICAL", "NON_TECHNICAL", "ALL"] },
  });
}

export default mongoose.models.user || mongoose.model("user", userSchema);
