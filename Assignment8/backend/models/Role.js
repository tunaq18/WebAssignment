const { Schema, model } = require("mongoose");
const { ROLE_CODE } = require("../utils/validation");

const roleSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true, match: ROLE_CODE, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  description: { type: String, trim: true, default: null },
  isSystem: { type: Boolean, default: false, immutable: true },
  permissions: { type: [String], default: [] },
}, { timestamps: true });

module.exports = model("Role", roleSchema);
