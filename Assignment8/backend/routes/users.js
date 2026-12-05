const { Router } = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Role = require("../models/Role");
const { authorize, checkPermission } = require("../middleware/auth");
const { HttpError, detail, validationError } = require("../utils/http");
const { isObjectId, readBody, isName, isEmail, isPhone, isPassword } = require("../utils/validation");
const { parseListQuery, addSearch, rejectInvalidQuery, pageMeta } = require("../utils/query");
const { liveUsers, writeWithPermission, findUser, checkGrant, rejectSelf, protectLastSuperAdmin } = require("../utils/rbac");
const { userView } = require("../utils/views");

const router = Router();
const editableFields = ["email", "fullName", "phone", "status"];
const creationFields = ["email", "fullName", "phone", "password", "roleIds"];
const statuses = ["active", "locked"];

function validateUserFields(body, details, creating) {
  if ((creating || "email" in body) && !isEmail(body.email)) {
    details.push(detail("email", "INVALID_VALUE", "Email không hợp lệ."));
  }
  if ((creating || "fullName" in body) && !isName(body.fullName)) {
    details.push(detail("fullName", "INVALID_VALUE", "Họ tên phải có từ 2 đến 100 ký tự."));
  }
  if ("phone" in body && !isPhone(body.phone)) {
    details.push(detail("phone", "INVALID_VALUE", "Số điện thoại phải theo định dạng E.164, ví dụ +84912345678."));
  }
  if (creating && !isPassword(body.password)) {
    details.push(body.password === undefined || body.password === ""
      ? detail("password", "REQUIRED", "Vui lòng nhập mật khẩu.")
      : detail("password", "WEAK_PASSWORD", "Mật khẩu cần tối thiểu 8 ký tự, có chữ hoa, số, ký tự đặc biệt và tối đa 72 byte."));
  }
  if ("roleIds" in body && (!Array.isArray(body.roleIds) || !body.roleIds.every(isObjectId))) {
    details.push(detail("roleIds", "INVALID_VALUE", "roleIds phải là mảng ObjectId."));
  }
  if ("status" in body && !statuses.includes(body.status)) {
    details.push(detail("status", "INVALID_VALUE", "status phải là active hoặc locked."));
  }
  if (details.length) throw validationError(details);
}

router.get("/", authorize("users:read"), async (req, res) => {
  const { q, status, roleId } = req.query;
  const details = [];
  const { page, limit, sort } = parseListQuery(req.query, "-createdAt",
    ["fullName", "email", "createdAt", "lastLoginAt"], details);
  if (status !== undefined && !statuses.includes(status)) {
    details.push(detail("status", "INVALID_VALUE", "status phải là active hoặc locked."));
  }
  if (roleId !== undefined && !isObjectId(roleId)) {
    details.push(detail("roleId", "INVALID_VALUE", "roleId phải là ObjectId hợp lệ."));
  }
  const filter = { ...liveUsers };
  addSearch(filter, q, ["fullName", "email"], 2, details);
  rejectInvalidQuery(details);
  if (status !== undefined) filter.status = status;
  if (roleId !== undefined) filter.roles = roleId;

  const [users, totalItems] = await Promise.all([
    User.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate("roles"),
    User.countDocuments(filter),
  ]);
  res.json({ data: users.map(userView), meta: pageMeta(page, limit, totalItems) });
});

router.post("/", writeWithPermission("users:create", async (req, res) => {
  const { body, details } = readBody(req.body ?? {}, creationFields);
  validateUserFields(body, details, true);

  if ("roleIds" in body) checkPermission(req, "roles:assign");
  const roleIds = [...new Set((body.roleIds ?? []).map((id) => id.toLowerCase()))];
  let roles;
  if (roleIds.length) {
    roles = await Role.find({ _id: { $in: roleIds } });
    if (roles.length !== roleIds.length) {
      throw new HttpError(400, "ROLE_NOT_FOUND", "Có vai trò trong roleIds không tồn tại.");
    }
    checkGrant(roles.flatMap(({ permissions }) => permissions), req.permissions);
  } else {
    const member = await Role.findOne({ code: "member" });
    if (!member) throw new Error("Cơ sở dữ liệu chưa có vai trò member.");
    roles = [member];
  }

  const user = await User.create({
    email: body.email,
    fullName: body.fullName,
    phone: body.phone ?? null,
    passwordHash: await bcrypt.hash(body.password, 10),
    roles: roles.map(({ _id }) => _id),
  });
  await user.populate("roles");
  res.status(201).location(`${req.baseUrl}/${user.id}`).json(userView(user));
}));

router.get("/:userId", authorize("users:read"), async (req, res) => {
  res.json(userView(await findUser(req.params.userId)));
});

router.patch("/:userId", writeWithPermission("users:update", async (req, res) => {
  const user = await findUser(req.params.userId);
  const { body, details } = readBody(req.body ?? {}, editableFields);
  validateUserFields(body, details, false);
  if (body.status === "locked") {
    rejectSelf(req.user, user, "Bạn không thể tự khóa tài khoản.");
    await protectLastSuperAdmin(user);
  }
  for (const field of editableFields) {
    if (Object.hasOwn(body, field)) user[field] = body[field];
  }
  await user.save();
  res.json(userView(user));
}));

router.delete("/:userId", writeWithPermission("users:delete", async (req, res) => {
  const user = await findUser(req.params.userId);
  rejectSelf(req.user, user, "Bạn không thể tự xóa tài khoản.");
  await protectLastSuperAdmin(user);
  user.status = "deleted";
  await user.save();
  res.status(204).end();
}));

router.use(require("./user-roles"));
module.exports = router;
