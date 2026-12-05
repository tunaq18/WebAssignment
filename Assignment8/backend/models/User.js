const { Schema, model } = require("mongoose");
const { EMAIL, PHONE } = require("../utils/validation");

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, match: EMAIL },
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  phone: { type: String, trim: true, default: null, match: PHONE },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "locked", "deleted"], default: "active" },
  roles: [{ type: Schema.Types.ObjectId, ref: "Role" }],
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.index({ roles: 1, status: 1 });

module.exports = model("User", userSchema);
