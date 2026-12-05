const { HttpError, detail } = require("./http");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseListQuery(query, defaultSort, allowedSort, details) {
  const page = query.page === undefined ? 1 : positiveInteger(query.page);
  const limit = query.limit === undefined ? 10 : positiveInteger(query.limit);
  if (!page || (limit && !Number.isSafeInteger((page - 1) * limit))) {
    details.push(detail("page", "INVALID_VALUE", "page phải là số nguyên dương hợp lệ."));
  }
  if (!limit || limit > 100) {
    details.push(detail("limit", "OUT_OF_RANGE", "limit phải nằm trong khoảng 1–100."));
  }

  const rawSort = query.sort ?? defaultSort;
  const sort = {};
  const parts = typeof rawSort === "string" ? rawSort.split(",") : [""];
  for (const part of parts) {
    const term = part.trim();
    const descending = term.startsWith("-");
    const key = descending ? term.slice(1) : term;
    if (!allowedSort.includes(key)) {
      details.push(detail("sort", "FIELD_NOT_SORTABLE", "Trường sắp xếp không hợp lệ."));
    } else {
      sort[key] = descending ? -1 : 1;
    }
  }

  return { page, limit, sort: { ...sort, _id: 1 } };
}

function positiveInteger(raw) {
  const value = Number(raw);
  if (typeof raw === "string" && /^\d+$/.test(raw) && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  return null;
}

function addSearch(filter, query, fields, minimumLength, details) {
  if (query === undefined) return;
  if (typeof query !== "string" || query.trim().length < minimumLength) {
    details.push(detail("q", "INVALID_VALUE", "Từ khóa tìm kiếm không hợp lệ."));
    return;
  }
  const term = query.trim();
  if (term) {
    filter.$or = fields.map((field) => ({
      [field]: { $regex: escapeRegex(term), $options: "i" },
    }));
  }
}

function rejectInvalidQuery(details) {
  if (details.length) {
    throw new HttpError(400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);
  }
}

function pageMeta(page, limit, totalItems) {
  return { page, limit, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)) };
}

module.exports = { parseListQuery, addSearch, rejectInvalidQuery, pageMeta };
