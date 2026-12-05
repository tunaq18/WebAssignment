function roleSummary(role) {
  return { id: String(role._id), code: role.code, name: role.name };
}

function userView(user) {
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    phone: user.phone ?? null,
    status: user.status,
    roles: user.roles.map(roleSummary),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function roleView(role, userCount) {
  return {
    ...roleSummary(role),
    description: role.description ?? null,
    isSystem: role.isSystem,
    permissions: role.permissions,
    userCount,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

function permissionView({ code, resource, action, description }) {
  return { code, resource, action, description };
}

module.exports = { userView, roleView, roleSummary, permissionView };
