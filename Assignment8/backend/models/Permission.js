const { Schema, model } = require("mongoose");

const permissionSchema = new Schema({
  code: { type: String, required: true, unique: true },
  resource: { type: String, required: true },
  action: { type: String, required: true },
  description: { type: String, default: "" },
});

module.exports = model("Permission", permissionSchema);
