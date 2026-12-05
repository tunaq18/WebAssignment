const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { HttpError } = require("../utils/http");
const { isObjectId } = require("../utils/validation");

async function loadIdentity(req) {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.get("Authorization") ?? "");
  if (!bearer) throw new HttpError(401, "UNAUTHENTICATED", "Cần gửi access token Bearer.");

  let payload;
  try {
    payload = jwt.verify(bearer[1], process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw new HttpError(401, "TOKEN_EXPIRED", "Phiên đăng nhập đã hết hạn.");
    }
    throw new HttpError(401, "INVALID_TOKEN", "Access token không hợp lệ.");
  }
  if (!isObjectId(payload.sub)) {
    throw new HttpError(401, "INVALID_TOKEN", "Access token không hợp lệ.");
  }

  const user = await User.findOne({ _id: payload.sub, status: "active" }).populate("roles");
  if (!user) throw new HttpError(401, "INVALID_TOKEN", "Phiên đăng nhập không còn hiệu lực.");

  req.user = user;
  req.permissions = new Set(user.roles.flatMap((role) => role.permissions));
}

function checkPermission(req, permission) {
  if (!req.permissions.has(permission)) {
    throw new HttpError(403, "FORBIDDEN", "Bạn cần quyền " + permission + " để thực hiện thao tác này.");
  }
}

async function authenticate(req, res, next) {
  await loadIdentity(req);
  next();
}

function authorize(permission) {
  return async (req, res, next) => {
    await loadIdentity(req);
    checkPermission(req, permission);
    next();
  };
}

module.exports = { authenticate, authorize, loadIdentity, checkPermission };
