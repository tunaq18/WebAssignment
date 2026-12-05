class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function detail(field, issue, message) {
  return { field, issue, message };
}

function fail(res, status, code, message, details) {
  const error = { code, message };
  if (details?.length) error.details = details;
  return res.status(status).json({ error });
}

function validationError(details) {
  return new HttpError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    return fail(res, error.status, error.code, error.message, error.details);
  }
  if (error.type === "entity.parse.failed") {
    return fail(res, 400, "MALFORMED_JSON", "Body không phải JSON hợp lệ.");
  }
  if (error.type === "entity.too.large") {
    return fail(res, 413, "PAYLOAD_TOO_LARGE", "Dữ liệu gửi lên vượt quá dung lượng cho phép.");
  }
  if (error.status >= 400 && error.status < 500) {
    return fail(res, error.status, "INVALID_REQUEST", "Không thể đọc dữ liệu gửi lên.");
  }
  if (error.code === 11000) {
    if (error.keyPattern?.email) {
      return fail(res, 409, "EMAIL_ALREADY_EXISTS", "Email đã được sử dụng.");
    }
    if (error.keyPattern?.code) {
      return fail(res, 409, "ROLE_CODE_EXISTS", "Mã vai trò đã tồn tại.");
    }
  }
  if (error.name === "ValidationError") {
    const details = Object.values(error.errors).map((issue) =>
      detail(issue.path, issue.kind === "required" ? "REQUIRED" : "INVALID_VALUE", issue.message)
    );
    return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  }
  console.error("Lỗi xử lý yêu cầu", req.method, error.name, error.code ?? "");
  return fail(res, 500, "INTERNAL_ERROR", "Đã có lỗi phía server. Vui lòng thử lại sau.");
}

module.exports = { HttpError, detail, fail, validationError, errorHandler };
