const path = require("node:path");
const { readFile } = require("node:fs/promises");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");
const { isEmail, isName, isPhone, isPassword } = require("./utils/validation");

const permissions = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa hoặc mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem vai trò và quyền của vai trò"],
  ["roles:create", "Tạo vai trò"],
  ["roles:update", "Sửa vai trò, thay bộ quyền của vai trò"],
  ["roles:delete", "Xóa vai trò"],
  ["roles:assign", "Gán hoặc gỡ vai trò cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => {
  const [resource, action] = code.split(":");
  return { code, resource, action, description };
});

const auditorPermissions = ["users:read", "roles:read", "permissions:read"];
const roles = [
  { code: "super-admin", name: "Quản trị viên tối cao", isSystem: true, permissions: permissions.map(({ code }) => code) },
  { code: "user-manager", name: "Quản lý người dùng", isSystem: true, permissions: [...auditorPermissions, "users:create", "users:update", "roles:assign"] },
  { code: "auditor", name: "Kiểm toán viên", isSystem: true, permissions: auditorPermissions },
  { code: "member", name: "Thành viên", isSystem: true, permissions: [] },
  { code: "tro-giang", name: "Trợ giảng", isSystem: false, description: "Hỗ trợ xem danh sách người dùng", permissions: ["users:read"] },
];

const demoUsers = [
  ["admin", "Nguyễn Minh Anh", ["super-admin"]],
  ["manager", "Nguyễn Hoàng Linh", ["user-manager"]],
  ["auditor", "Trần Khánh Vy", ["auditor"]],
  ["member", "Lê Gia Hân", ["member"]],
  ["assistant", "Phạm Đức Minh", ["member", "tro-giang"]],
  ["nguyen.an", "Nguyễn Văn An", ["member"]],
  ["vu.ngoc", "Vũ Thanh Ngọc", ["member"]],
  ["do.khoa", "Đỗ Minh Khoa", ["member"]],
].map(([alias, fullName, roleCodes]) => ({
  email: `${alias}@rbac.example`,
  fullName,
  password: "Demo@2026!",
  roles: roleCodes,
}));

function validateUsers(users) {
  if (!Array.isArray(users) || !users[0]?.roles?.includes("super-admin")) {
    throw new Error("Tệp seed phải là mảng và tài khoản đầu tiên phải có vai trò super-admin.");
  }
  const emails = new Set();
  const knownRoles = new Set(roles.map(({ code }) => code));
  const usedRoles = new Set();
  for (const [index, user] of users.entries()) {
    if (!user || !isEmail(user.email) || !isName(user.fullName) ||
      !isPhone(user.phone ?? null) || !isPassword(user.password) ||
      !Array.isArray(user.roles) || !user.roles.length ||
      user.roles.some((code) => !knownRoles.has(code))) {
      throw new Error(`Dòng ${index + 1} trong tệp seed có dữ liệu không hợp lệ.`);
    }
    const email = user.email.trim().toLowerCase();
    if (emails.has(email)) throw new Error(`Dòng ${index + 1} có email bị trùng.`);
    emails.add(email);
    for (const code of user.roles) usedRoles.add(code);
  }
  if (roles.some(({ code }) => !usedRoles.has(code))) {
    throw new Error("Tệp seed phải có đủ 4 vai trò hệ thống và vai trò tùy chỉnh tro-giang.");
  }
}

async function seed() {
  const demo = process.argv.includes("--demo");
  const localFile = path.join(__dirname, "seed.users.local.json");
  const users = demo ? demoUsers : JSON.parse(await readFile(localFile, "utf8"));
  validateUsers(users);
  if (!process.env.MONGODB_URI) throw new Error("Cần thiết lập MONGODB_URI.");

  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Permission.init(), Role.init(), User.init()]);
  await Permission.bulkWrite(permissions.map((entry) => ({
    updateOne: { filter: { code: entry.code }, update: { $set: entry }, upsert: true },
  })));

  const roleIds = new Map();
  for (const role of roles) {
    const entry = await Role.findOneAndUpdate(
      { code: role.code }, { $setOnInsert: role }, { upsert: true, returnDocument: "after" }
    );
    roleIds.set(entry.code, entry.id);
  }
  let created = 0;
  for (const user of users) {
    const email = user.email.trim().toLowerCase();
    if (await User.exists({ email })) continue;
    const result = await User.updateOne({ email }, {
      $setOnInsert: {
        email,
        fullName: user.fullName.trim(),
        phone: user.phone?.trim() ?? null,
        passwordHash: await bcrypt.hash(user.password, 10),
        roles: [...new Set(user.roles)].map((code) => roleIds.get(code)),
      },
    }, { upsert: true, runValidators: true });
    created += result.upsertedCount;
  }
  console.log(`Đã chuẩn bị ${permissions.length} quyền, ${roles.length} vai trò và tạo thêm ${created} tài khoản.`);
}

void (async () => {
  try {
    await seed();
  } catch (error) {
    const message = error.code === "ENOENT" ? "Không tìm thấy seed.users.local.json." : error.message;
    console.error("Seed thất bại.", error instanceof SyntaxError ? "Tệp seed không phải JSON hợp lệ." : message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
