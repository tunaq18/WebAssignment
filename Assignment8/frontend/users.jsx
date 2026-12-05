function UsersPage({ me, notify, reloadMe, reportError }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [roleId, setRoleId] = useState("");
  const [roles, setRoles] = useState([]);
  const [editing, setEditing] = useState(undefined);
  const [assigning, setAssigning] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const canReadRoles = can(me, "roles:read");

  const filters = React.useMemo(() => ({
    q: search.length >= 2 ? search : undefined,
    status: status || undefined,
    roleId: canReadRoles && roleId ? roleId : undefined,
  }), [search, status, roleId, canReadRoles]);
  const { rows, meta, limit, loading, load, setPage, changeLimit } = usePagedList("/users", filters, reportError);
  const onSearch = useCallback((term) => {
    setSearch(term);
    setPage(1);
  }, [setPage]);

  useEffect(() => {
    if (!canReadRoles) return;
    let current = true;
    void (async () => {
      try {
        const allRoles = await fetchAllRoles();
        if (current) setRoles(allRoles);
      } catch (error) {
        if (current) await reportError(error);
      }
    })();
    return () => { current = false; };
  }, [canReadRoles, reportError]);

  async function actionError(error) {
    if (error.status === 404) {
      setEditing(undefined);
      setAssigning(null);
      await load();
    }
    await reportError(error);
  }

  async function updateUser(user, deleting = false) {
    if (pendingId || (deleting && !window.confirm("Xóa người dùng " + user.fullName + "?"))) return;
    const url = "/users/" + user.id;
    const status = user.status === "locked" ? "active" : "locked";
    setPendingId(user.id);
    try {
      if (deleting) await api.delete(url);
      else await api.patch(url, { status });
      notify("success", deleting ? "Đã xóa người dùng." : "Đã cập nhật trạng thái.");
      await load();
    } catch (error) {
      await actionError(error);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section className="panel">
      <header className="section-heading">
        <h2>Người dùng</h2>
        {can(me, "users:create") && <button className="primary" onClick={() => setEditing(null)}>+ Thêm người dùng</button>}
      </header>
      <div className="toolbar">
        <SearchBar label="Tìm người dùng" placeholder="Tìm theo họ tên hoặc email…" onSearch={onSearch} />
        <select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => {
          setStatus(event.target.value); setPage(1);
        }}>
          <option value="">Mọi trạng thái</option>
          <option value="active">Hoạt động</option>
          <option value="locked">Đã khóa</option>
        </select>
        {canReadRoles && <select aria-label="Lọc theo vai trò" value={roleId} onChange={(event) => {
          setRoleId(event.target.value); setPage(1);
        }}>
          <option value="">Mọi vai trò</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>}
      </div>
      <UserTable users={rows} me={me} loading={loading} offset={(meta.page - 1) * meta.limit}
        onEdit={setEditing} onAssign={setAssigning} onUpdate={updateUser} pending={Boolean(pendingId)} />
      <Pagination meta={meta} limit={limit} loading={loading} onPageChange={setPage} onLimitChange={changeLimit} />
      {editing !== undefined && <UserModal me={me} user={editing} roles={canReadRoles ? roles : []} notify={notify}
        onClose={() => setEditing(undefined)} onError={actionError} onSaved={async () => {
          setEditing(undefined);
          await load();
          if (editing && sameId(editing.id, me.id)) await reloadMe();
        }} />}
      {assigning && <RoleAssignModal me={me} user={assigning} roles={roles} notify={notify}
        onClose={() => setAssigning(null)} onError={actionError} onSaved={async () => {
          setAssigning(null);
          await load();
          if (sameId(assigning.id, me.id)) await reloadMe();
        }} />}
    </section>
  );
}

async function fetchAllRoles() {
  const first = await api.get("/roles", { params: { page: 1, limit: 100 } });
  const roles = [...first.data.data];
  for (let page = 2; page <= first.data.meta.totalPages; page++) {
    const { data } = await api.get("/roles", { params: { page, limit: 100 } });
    roles.push(...data.data);
  }
  return roles;
}

function UserTable({ users, me, loading, offset, onEdit, onAssign, onUpdate, pending }) {
  const canEdit = can(me, "users:update");
  const canAssign = can(me, "roles:assign") && can(me, "roles:read");
  const canDelete = can(me, "users:delete");
  const actions = canEdit || canAssign || canDelete;
  return (
    <div className="table-wrap">
      <table aria-label="Danh sách người dùng" aria-busy={loading}>
        <thead><tr><th>STT</th><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th>{actions && <th>Thao tác</th>}</tr></thead>
        <tbody>
          {users.length === 0 && <tr><td className="empty" colSpan={actions ? 6 : 5}>{loading ? "Đang tải…" : "Không có dữ liệu"}</td></tr>}
          {users.map((user, index) => {
            const self = sameId(user.id, me.id);
            return <tr key={user.id}>
              <td>{offset + index + 1}</td>
              <td><strong>{user.fullName}</strong>{self && <span className="muted">(bạn)</span>}</td>
              <td>{user.email}</td>
              <td><RoleBadges roles={user.roles} /></td>
              <td><Badge tone={user.status}>{user.status === "locked" ? "Đã khóa" : "Hoạt động"}</Badge></td>
              {actions && <td>
                <div className="row-actions">
                  {canEdit && <button type="button" onClick={() => onEdit(user)}>Sửa</button>}
                  {canAssign && <button type="button" onClick={() => onAssign(user)}>Vai trò</button>}
                  {canEdit && <button type="button" disabled={self || pending} onClick={() => onUpdate(user)}>
                    {user.status === "locked" ? "Mở khóa" : "Khóa"}
                  </button>}
                  {canDelete && <button type="button" className="danger" disabled={self || pending} onClick={() => onUpdate(user, true)}>Xóa</button>}
                </div>
              </td>}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

function UserModal({ me, user, roles, notify, onClose, onSaved, onError }) {
  const creating = !user;
  const [form, setForm] = useState({
    email: user?.email ?? "", fullName: user?.fullName ?? "", phone: user?.phone ?? "", password: "",
  });
  const [roleIds, setRoleIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  function field(name) {
    return { name, value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) };
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const clean = {
      email: form.email.trim().toLowerCase(),
      fullName: form.fullName.trim(),
      phone: form.phone.trim() || null,
    };
    const password = form.password.trim();
    const issues = {};
    if (!/^\S+@\S+\.\S+$/.test(clean.email)) issues.email = "Email không hợp lệ.";
    if (clean.fullName.length < 2 || clean.fullName.length > 100) issues.fullName = "Họ tên phải có từ 2 đến 100 ký tự.";
    if (clean.phone && !/^\+[1-9]\d{7,14}$/.test(clean.phone)) issues.phone = "Dùng định dạng E.164, ví dụ +84912345678.";
    if (creating && (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)
      || new TextEncoder().encode(password).length > 72)) {
      issues.password = "Cần tối thiểu 8 ký tự, có chữ hoa, số, ký tự đặc biệt và tối đa 72 byte.";
    }
    setErrors(issues);
    if (Object.keys(issues).length) return;

    setSaving(true);
    try {
      if (creating) {
        await api.post("/users", { ...clean, password, ...(roleIds.length ? { roleIds } : {}) });
      } else {
        const changes = Object.fromEntries(Object.entries(clean).filter(([key, value]) => value !== (user[key] ?? null)));
        if (Object.keys(changes).length) await api.patch("/users/" + user.id, changes);
      }
      notify("success", creating ? "Đã tạo người dùng." : "Đã cập nhật người dùng.");
      await onSaved();
    } catch (error) {
      const fields = fieldErrors(error, ["email", "fullName", "phone", "password", "roleIds"]);
      if (error.code === "EMAIL_ALREADY_EXISTS") fields.email = error.message;
      setErrors(fields);
      if (!Object.keys(fields).length) {
        if (error.status === 403 || error.status === 404 || error.status === 401) await onError(error);
        if (error.status !== 401 && error.status !== 404) setErrors({ form: error.message });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={creating ? "Thêm người dùng" : "Sửa người dùng"} saving={saving} onClose={onClose}>
      <form className="dialog-form" onSubmit={submit} noValidate>
        <FormField label="Email *" error={errors.email}><input type="email" required {...field("email")} /></FormField>
        <FormField label="Họ tên *" error={errors.fullName}><input required {...field("fullName")} /></FormField>
        <FormField label="Số điện thoại" error={errors.phone}><input type="tel" placeholder="+84912345678" {...field("phone")} /></FormField>
        {creating && <FormField label="Mật khẩu *" error={errors.password}>
          <input type="password" autoComplete="new-password" required {...field("password")} />
        </FormField>}
        {creating && can(me, "roles:assign") && roles.length > 0 &&
          <RoleChoices roles={roles} me={me} selected={roleIds} onToggle={(id) => setRoleIds((current) => toggleChoice(current, id))} />}
        {(errors.roleIds || errors.form) && <p className="field-error" role="alert">{errors.roleIds || errors.form}</p>}
        <FormActions onClose={onClose} saving={saving} />
      </form>
    </Modal>
  );
}

function RoleChoices({ roles, me, selected, onToggle, ownRoles = [] }) {
  return <fieldset>
    <legend>Vai trò</legend>
    {roles.map((role) => {
      const id = String(role.id);
      const overLimit = exceedsPermissions(me, role);
      const ownRole = ownRoles.includes(id);
      return <label className="check" key={id}>
        <input type="checkbox" checked={selected.includes(id)} disabled={overLimit || ownRole} onChange={() => onToggle(id)} />
        <span>{role.name} <small>{role.code} · {role.permissions.length} quyền
          {overLimit && " · Vượt quyền của bạn"}{ownRole && " · Không thể tự gỡ"}
        </small></span>
      </label>;
    })}
  </fieldset>;
}

function RoleAssignModal({ me, user, roles, notify, onClose, onSaved, onError }) {
  const original = user.roles.map((role) => String(role.id));
  const [selected, setSelected] = useState(original);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const added = selected.filter((id) => !original.includes(id));
    const removed = original.filter((id) => !selected.includes(id));
    if (!added.length && !removed.length) return onClose();

    setSaving(true);
    const operations = [
      ...added.map((id) => ({ id, verb: "gán", method: "put" })),
      ...removed.map((id) => ({ id, verb: "gỡ", method: "delete" })),
    ];
    try {
      const results = await Promise.allSettled(operations.map(({ id, method }) =>
        api[method]("/users/" + user.id + "/roles/" + id)));
      const failures = results.flatMap((result, index) => {
        if (result.status === "fulfilled") return [];
        const { id, verb } = operations[index];
        const role = roles.find((item) => sameId(item.id, id));
        return [{ error: result.reason, message: "Không thể " + verb + " " + role?.name + ". " + result.reason.message }];
      });
      if (failures.length) {
        const cause = failures.find(({ error }) => error.status === 403) ??
          failures.find(({ error }) => error.status === 404) ?? failures[0];
        await onError({ ...cause.error, message: failures.map(({ message }) => message).join(" ") });
      } else {
        notify("success", "Đã cập nhật vai trò cho " + user.fullName + ".");
      }
      await onSaved();
    } finally {
      setSaving(false);
    }
  }

  return <Modal title={"Vai trò của " + user.fullName} saving={saving} onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      <RoleChoices me={me} roles={roles} selected={selected} ownRoles={sameId(me.id, user.id) ? original : []}
        onToggle={(id) => setSelected((current) => toggleChoice(current, id))} />
      <FormActions saving={saving} onClose={onClose} />
    </form>
  </Modal>;
}
