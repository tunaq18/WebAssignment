const { Router } = require("express");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");
const { authorize } = require("../middleware/auth");
const { HttpError, detail, validationError } = require("../utils/http");
const { readBody, isName, ROLE_CODE } = require("../utils/validation");
const { parseListQuery, addSearch, rejectInvalidQuery, pageMeta } = require("../utils/query");
const { liveUsers, findRole, checkGrant, writeWithPermission } = require("../utils/rbac");
const { roleView, permissionView } = require("../utils/views");

const router = Router();

function countUsers(role) {
  return User.countDocuments({ ...liveUsers, roles: role._id });
}

async function roleWithCount(role) {
  return roleView(role, await countUsers(role));
}

function protectSystemRole(role) {
  if (role.isSystem) {
    throw new HttpError(409, "SYSTEM_ROLE_PROTECTED", "Không thể xóa hoặc thay bộ quyền của vai trò hệ thống.");
  }
}

function validateRoleFields(body, details, creating) {
  if (creating && (typeof body.code !== "string" || !ROLE_CODE.test(body.code.trim()))) {
    details.push(detail("code", "INVALID_VALUE", "Mã vai trò gồm 3–50 ký tự chữ thường, số hoặc gạch nối và bắt đầu bằng chữ."));
  }
  if ((creating || "name" in body) && !isName(body.name)) {
    details.push(detail("name", "INVALID_VALUE", "Tên vai trò phải có từ 2 đến 100 ký tự."));
  }
  if ("description" in body && body.description !== null && typeof body.description !== "string") {
    details.push(detail("description", "INVALID_TYPE", "Mô tả phải là chuỗi hoặc null."));
  }
}

async function readPermissionCodes(codes, details) {
  if (!Array.isArray(codes) || codes.some((code) => typeof code !== "string")) {
    details.push(detail("permissions", "INVALID_TYPE", "permissions phải là mảng mã quyền."));
  }
  if (details.length) throw validationError(details);

  const uniqueCodes = [...new Set(codes)];
  const known = new Set(await Permission.distinct("code", { code: { $in: uniqueCodes } }));
  const unknown = uniqueCodes.filter((code) => !known.has(code));
  if (unknown.length) {
    throw new HttpError(400, "PERMISSION_NOT_FOUND", "Có mã quyền không tồn tại.",
      unknown.map((code) => detail("permissions", "NOT_FOUND", `Quyền '${code}' không tồn tại.`)));
  }
  return uniqueCodes;
}

router.get("/", authorize("roles:read"), async (req, res) => {
  const details = [];
  const filter = {};
  const { page, limit, sort } = parseListQuery(req.query, "name", ["name", "code", "createdAt"], details);
  addSearch(filter, req.query.q, ["name", "code"], 0, details);
  rejectInvalidQuery(details);
  const [roles, totalItems] = await Promise.all([
    Role.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    Role.countDocuments(filter),
  ]);
  res.json({ data: await Promise.all(roles.map(roleWithCount)), meta: pageMeta(page, limit, totalItems) });
});

router.post("/", writeWithPermission("roles:create", async (req, res) => {
  const { body, details } = readBody(req.body ?? {}, ["code", "name", "description", "permissions"]);
  validateRoleFields(body, details, true);
  const permissions = await readPermissionCodes(body.permissions, details);
  checkGrant(permissions, req.permissions);
  const role = await Role.create({
    code: body.code, name: body.name, description: body.description ?? null, permissions,
  });
  res.status(201).location(`${req.baseUrl}/${role.id}`).json(roleView(role, 0));
}));

router.get("/:roleId", authorize("roles:read"), async (req, res) => {
  res.json(await roleWithCount(await findRole(req.params.roleId)));
});

router.patch("/:roleId", writeWithPermission("roles:update", async (req, res) => {
  const role = await findRole(req.params.roleId);
  const { body, details } = readBody(req.body ?? {}, ["name", "description"]);
  validateRoleFields(body, details, false);
  if (details.length) throw validationError(details);
  for (const field of ["name", "description"]) {
    if (Object.hasOwn(body, field)) role[field] = body[field];
  }
  await role.save();
  res.json(await roleWithCount(role));
}));

router.delete("/:roleId", writeWithPermission("roles:delete", async (req, res) => {
  const role = await findRole(req.params.roleId);
  protectSystemRole(role);
  if (await countUsers(role)) {
    throw new HttpError(409, "ROLE_IN_USE", "Vai trò đang được gán cho người dùng.");
  }
  await role.deleteOne();
  res.status(204).end();
}));

router.get("/:roleId/permissions", authorize("roles:read"), async (req, res) => {
  const role = await findRole(req.params.roleId);
  const permissions = await Permission.find({ code: { $in: role.permissions } }).sort({ resource: 1, code: 1 });
  res.json({ data: permissions.map(permissionView), meta: { totalItems: permissions.length } });
});

router.put("/:roleId/permissions", writeWithPermission("roles:update", async (req, res) => {
  const role = await findRole(req.params.roleId);
  protectSystemRole(role);
  const { body, details } = readBody(req.body ?? {}, ["permissions"]);
  const permissions = await readPermissionCodes(body.permissions, details);
  const current = new Set(role.permissions);
  const next = new Set(permissions);
  const added = permissions.filter((code) => !current.has(code));
  const removed = role.permissions.filter((code) => !next.has(code));
  checkGrant([...added, ...removed], req.permissions);
  role.permissions = permissions;
  await role.save();
  res.json(await roleWithCount(role));
}));

module.exports = router;
