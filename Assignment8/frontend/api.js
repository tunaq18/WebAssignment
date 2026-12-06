const API_BASE = "https://webassignment-kzvf.onrender.com/api/v1";
const TOKEN_KEY = "rbac_token";
const LOGIN_PATH = "/auth/tokens";

function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

const api = axios.create({ baseURL: API_BASE, timeout: 10000 });

api.interceptors.request.use((config) => {
  if (config.url !== LOGIN_PATH) {
    config.sessionToken = getToken();
    if (config.sessionToken)
      config.headers.set("Authorization", `Bearer ${config.sessionToken}`);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      throw {
        status: 0,
        code: "NETWORK_ERROR",
        details: [],
        message:
          error.code === "ECONNABORTED"
            ? "Máy chủ phản hồi quá lâu."
            : "Không kết nối được máy chủ. Vui lòng kiểm tra kết nối hoặc CORS.",
      };
    }
    const { status, data } = error.response;
    if (
      status === 401 &&
      error.config.url !== LOGIN_PATH &&
      error.config.sessionToken === getToken()
    ) {
      setToken(null);
      window.dispatchEvent(new Event("auth:expired"));
    }
    throw {
      status,
      code: data?.error?.code ?? `HTTP_${status}`,
      message: data?.error?.message ?? `Máy chủ trả lỗi ${status}.`,
      details: Array.isArray(data?.error?.details) ? data.error.details : [],
    };
  },
);

const can = (me, permission) => me.permissions.includes(permission);
const sameId = (left, right) => String(left) === String(right);
const exceedsPermissions = (me, role) =>
  role.permissions.some((permission) => !can(me, permission));
