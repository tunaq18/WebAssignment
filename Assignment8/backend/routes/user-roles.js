const { Router } = require("express");
const User = require("../models/User");
const { authorize } = require("../middleware/auth");
const { findUser, findRole, writeWithPermission, checkGrant, rejectSelf, protectLastSuperAdmin } = require("../utils/rbac");
const { roleSummary } = require("../utils/views");

const router = Router();

router.get("/:userId/roles", authorize("users:read"), async (req, res) => {
  const user = await findUser(req.params.userId);
  const data = user.roles.map(roleSummary);
  res.json({ data, meta: { totalItems: data.length } });
});

router.put("/:userId/roles/:roleId", writeWithPermission("roles:assign", async (req, res) => {
  const user = await findUser(req.params.userId);
  const role = await findRole(req.params.roleId);
  checkGrant(role.permissions, req.permissions);
  await User.updateOne({ _id: user._id }, { $addToSet: { roles: role._id } });
  res.status(204).end();
}));

router.delete("/:userId/roles/:roleId", writeWithPermission("roles:assign", async (req, res) => {
  const user = await findUser(req.params.userId);
  const role = await findRole(req.params.roleId);
  rejectSelf(req.user, user, "Bạn không thể tự gỡ vai trò của mình.");
  checkGrant(role.permissions, req.permissions);
  if (role.code === "super-admin") await protectLastSuperAdmin(user);
  await User.updateOne({ _id: user._id }, { $pull: { roles: role._id } });
  res.status(204).end();
}));

module.exports = router;
