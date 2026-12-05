const Role = require("../models/Role");
const User = require("../models/User");
const { loadIdentity, checkPermission } = require("../middleware/auth");
const { HttpError } = require("./http");
const { isObjectId } = require("./validation");

const liveUsers = { status: { $ne: "deleted" } };
let pendingWrite = Promise.resolve();

// Checks and writes share a queue within the API process, including the last-admin
// and role-in-use checks that read more than one MongoDB document.
function writeWithPermission(permission, handle) {
  return async (req, res) => {
    const previous = pendingWrite;
    let release;
    pendingWrite = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      await loadIdentity(req);
      checkPermission(req, permission);
      await handle(req, res);
    } finally {
      release();
    }
  };
}

async function findUser(userId) {
  const user = isObjectId(userId) && await User.findOne({ ...liveUsers, _id: userId }).populate("roles");
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "Không tìm thấy người dùng.");
  return user;
}

async function findRole(roleId) {
  const role = isObjectId(roleId) && await Role.findById(roleId);
  if (!role) throw new HttpError(404, "ROLE_NOT_FOUND", "Không tìm thấy vai trò.");
  return role;
}

function checkGrant(permissions, currentPermissions) {
  const missing = [...new Set(permissions)].filter((permission) => !currentPermissions.has(permission));
  if (missing.length) {
    throw new HttpError(403, "PRIVILEGE_ESCALATION", `Quyền vượt quá phạm vi của bạn: ${missing.join(", ")}.`);
  }
}

function rejectSelf(actor, user, message) {
  if (actor.id === user.id) throw new HttpError(403, "SELF_ACTION_FORBIDDEN", message);
}

async function protectLastSuperAdmin(user) {
  if (user.status !== "active") return;
  const role = user.roles.find(({ code }) => code === "super-admin");
  if (role && !await User.exists({ _id: { $ne: user._id }, status: "active", roles: role._id })) {
    throw new HttpError(409, "LAST_SUPER_ADMIN", "Phải duy trì ít nhất một super-admin đang hoạt động.");
  }
}

module.exports = {
  liveUsers, writeWithPermission, findUser, findRole, checkGrant, rejectSelf, protectLastSuperAdmin,
};
