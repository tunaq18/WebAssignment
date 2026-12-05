const { Router } = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const { HttpError, detail, validationError } = require("../utils/http");
const { isEmail, readBody } = require("../utils/validation");
const { userView } = require("../utils/views");

const router = Router();
const credentialsError = () => new HttpError(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
const lockedError = () => new HttpError(403, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa.");

router.post("/auth/tokens", async (req, res) => {
  const { body, details } = readBody(req.body ?? {}, ["grantType", "email", "password"]);
  if (body.grantType !== "password") {
    details.push(detail("grantType", "UNSUPPORTED", "grantType phải là password."));
  }
  if (!isEmail(body.email)) details.push(detail("email", "INVALID_VALUE", "Email không hợp lệ."));
  if (typeof body.password !== "string" || !body.password.length) {
    details.push(detail("password", "REQUIRED", "Vui lòng nhập mật khẩu."));
  }
  if (details.length) throw validationError(details);

  const user = await User.findOne({
    email: body.email.trim().toLowerCase(), status: { $ne: "deleted" },
  }).select("+passwordHash");
  if (Buffer.byteLength(body.password, "utf8") > 72 || !user ||
      !await bcrypt.compare(body.password, user.passwordHash)) throw credentialsError();
  if (user.status === "locked") throw lockedError();

  const result = await User.updateOne({ _id: user._id, status: "active" }, {
    $set: { lastLoginAt: new Date() },
  });
  if (!result.matchedCount) {
    if (await User.exists({ _id: user._id, status: "locked" })) throw lockedError();
    throw credentialsError();
  }

  const expiresIn = Number(process.env.ACCESS_TOKEN_TTL ?? 3600);
  const accessToken = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
    algorithm: "HS256", expiresIn,
  });
  res.set("Cache-Control", "no-store").json({ tokenType: "Bearer", accessToken, expiresIn });
});

router.get("/me", authenticate, (req, res) => {
  res.json({ ...userView(req.user), permissions: [...req.permissions].sort() });
});

module.exports = router;
