function LoginPage({ onLoggedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post(LOGIN_PATH, { grantType: "password", email: email.trim(), password });
      setToken(data.accessToken);
      await onLoggedIn();
    } catch (issue) {
      setToken(null);
      setError(issue.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <form className="login panel" onSubmit={submit}>
        <span className="brand-mark" aria-hidden="true"></span>
        <h1>Đăng nhập</h1>
        <p className="muted">Quản lý người dùng &amp; phân quyền</p>
        <FormField label="Email">
          <input required name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} />
        </FormField>
        <FormField label="Mật khẩu">
          <input required name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </FormField>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="primary" disabled={loading}>{loading ? "Đang đăng nhập…" : "Đăng nhập"}</button>
      </form>
    </main>
  );
}

function App() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const [tab, setTab] = useState("users");
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const notify = useCallback((type, message) => {
    window.clearTimeout(toastTimer.current);
    setToast({ type, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadMe = useCallback(async () => {
    const token = getToken();
    const { data } = await api.get("/me");
    if (getToken() === token) setMe(data);
  }, []);

  const reloadMe = useCallback(async () => {
    try {
      await loadMe();
    } catch (error) {
      if (error.status !== 401) notify("error", error.message);
    }
  }, [loadMe, notify]);

  const reportError = useCallback(async (error) => {
    if (error.status === 401) return;
    notify("error", error.message);
    if (error.status === 403) await reloadMe();
  }, [notify, reloadMe]);

  useEffect(() => {
    function expire() {
      setMe(null);
      setTab("users");
      notify("error", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    window.addEventListener("auth:expired", expire);

    if (getToken()) {
      void (async () => {
        try {
          await loadMe();
        } catch (error) {
          if (error.status !== 401) notify("error", error.message);
        } finally {
          setChecking(false);
        }
      })();
    }
    return () => {
      window.removeEventListener("auth:expired", expire);
      window.clearTimeout(toastTimer.current);
    };
  }, [loadMe, notify]);

  function logout() {
    setToken(null);
    setMe(null);
    setTab("users");
    setToast(null);
  }

  const tabs = me ? [
    can(me, "users:read") && { id: "users", label: "Người dùng" },
    can(me, "roles:read") && { id: "roles", label: "Vai trò" },
    { id: "profile", label: "Hồ sơ của tôi" },
  ].filter(Boolean) : [];
  const currentTab = tabs.some(({ id }) => id === tab) ? tab : tabs[0]?.id;

  return (
    <>
      {checking ? <main className="workspace" role="status">Đang tải hồ sơ…</main>
        : !me ? <LoginPage onLoggedIn={loadMe} />
        : <>
          <header className="topbar">
            <div className="workspace topbar-inner">
              <div className="brand">
                <span className="brand-mark" aria-hidden="true"></span>
                <h1>Quản lý người dùng &amp; phân quyền</h1>
              </div>
              <div className="account">
                <div className="account-details">
                  <strong>{me.fullName}</strong>
                  <span className="muted">{me.email}</span>
                  <RoleBadges roles={me.roles} />
                </div>
                <button type="button" onClick={logout}>Đăng xuất</button>
              </div>
            </div>
          </header>
          <main className="workspace main">
            <nav className="tabs" aria-label="Mục quản lý">
              {tabs.map(({ id, label }) => <button key={id} type="button" aria-current={currentTab === id ? "page" : undefined}
                onClick={() => setTab(id)}>{label}</button>)}
            </nav>
            {currentTab === "users" && <UsersPage me={me} notify={notify} reportError={reportError} reloadMe={reloadMe} />}
            {currentTab === "roles" && <RolesPage me={me} notify={notify} reportError={reportError} reloadMe={reloadMe} />}
            {currentTab === "profile" && <MyProfile me={me} />}
          </main>
        </>}
      {toast && <div className={`toast ${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>{toast.message}</div>}
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
