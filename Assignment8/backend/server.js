const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { fail, errorHandler } = require("./utils/http");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

function createApp() {
  const app = express();
  const origins = new Set(
    (process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean)
  );

  app.disable("x-powered-by");
  app.use(cors({
    origin: (origin, done) => done(null, !origin || origins.has(origin)),
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
    exposedHeaders: ["Location"],
  }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1", require("./routes/auth"));
  app.use("/api/v1/users", require("./routes/users"));
  app.use("/api/v1/roles", require("./routes/roles"));
  app.use("/api/v1/permissions", require("./routes/permissions"));

  app.use((req, res) => fail(res, 404, "ENDPOINT_NOT_FOUND", "Không tìm thấy endpoint."));
  app.use(errorHandler);
  return app;
}

async function start() {
  const { MONGODB_URI, JWT_SECRET, PORT = "3001", ACCESS_TOKEN_TTL = "3600" } = process.env;
  if (!MONGODB_URI || !JWT_SECRET?.trim()) {
    throw new Error("Cần thiết lập MONGODB_URI và JWT_SECRET.");
  }
  if (!Number.isSafeInteger(Number(ACCESS_TOKEN_TTL)) || Number(ACCESS_TOKEN_TTL) < 1) {
    throw new Error("ACCESS_TOKEN_TTL phải là số nguyên dương.");
  }
  await mongoose.connect(MONGODB_URI);
  await Promise.all([Permission.init(), Role.init(), User.init()]);
  await new Promise((resolve, reject) => {
    const server = createApp().listen(Number(PORT), () => {
      console.log(`API đang chạy tại http://localhost:${server.address().port}/api/v1`);
      resolve();
    });
    server.once("error", reject);
  });
}

if (require.main === module) {
  void (async () => {
    try {
      await start();
    } catch (error) {
      console.error(`Không thể khởi động API (${error.code || error.name}).`);
      await mongoose.disconnect();
      process.exitCode = 1;
    }
  })();
}

module.exports = { createApp };
