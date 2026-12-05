const { detail, validationError } = require("./http");

const EMAIL = /^\S+@\S+\.\S+$/;
const PHONE = /^\+[1-9]\d{7,14}$/;
const PASSWORD = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const ROLE_CODE = /^[a-z][a-z0-9-]{2,49}$/;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

function isObjectId(value) {
  return typeof value === "string" && OBJECT_ID.test(value);
}

function readBody(body, allowedFields) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw validationError([detail("body", "INVALID_TYPE", "Body phải là một đối tượng JSON.")]);
  }
  const details = Object.keys(body)
    .filter((field) => !allowedFields.includes(field))
    .map((field) => detail(field, "FIELD_NOT_ALLOWED", "Không được gửi trường này."));
  return { body, details };
}

function isName(value) {
  return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 100;
}

function isEmail(value) {
  return typeof value === "string" && EMAIL.test(value.trim());
}

function isPhone(value) {
  return value === null || (typeof value === "string" && PHONE.test(value.trim()));
}

function isPassword(value) {
  return typeof value === "string" && PASSWORD.test(value) && Buffer.byteLength(value, "utf8") <= 72;
}

module.exports = {
  EMAIL, PHONE, ROLE_CODE, isObjectId, readBody, isName, isEmail, isPhone, isPassword,
};
