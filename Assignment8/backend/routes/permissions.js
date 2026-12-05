const { Router } = require("express");
const Permission = require("../models/Permission");
const { authorize } = require("../middleware/auth");
const { detail } = require("../utils/http");
const { rejectInvalidQuery } = require("../utils/query");
const { permissionView } = require("../utils/views");

const router = Router();

router.get("/", authorize("permissions:read"), async (req, res) => {
  const { resource } = req.query;
  const filter = {};
  if (resource !== undefined) {
    if (typeof resource !== "string" || !resource.trim()) {
      rejectInvalidQuery([detail("resource", "INVALID_VALUE", "resource phải là chuỗi hợp lệ.")]);
    }
    filter.resource = resource.trim();
  }
  const permissions = await Permission.find(filter).sort({ resource: 1, code: 1 });
  res.json({ data: permissions.map(permissionView), meta: { totalItems: permissions.length } });
});

module.exports = router;
