function RolesPage({ me, notify, reloadMe, reportError }) {
  const [search, setSearch] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [editing, setEditing] = useState(undefined);
  const [deleting, setDeleting] = useState(false);
  const canReadCatalog = can(me, "permissions:read");
  const filters = React.useMemo(() => ({ q: search || undefined }), [search]);
  const { rows, meta, limit, loading, load, setPage, changeLimit } = usePagedList("/roles", filters, reportError);

  const onSearch = useCallback((term) => {
    setSearch(term);
    setPage(1);
  }, [setPage]);

  useEffect(() => {
    if (!canReadCatalog) return;
    let current = true;
    void (async () => {
      try {
        const { data } = await api.get("/permissions");
        if (current) setCatalog(data.data);
      } catch (error) {
        if (current) await reportError(error);
      }
    })();
    return () => { current = false; };
  }, [canReadCatalog, reportError]);

  async function actionError(error) {
    if (error.status === 404) {
      setEditing(undefined);
      await load();
    }
    await reportError(error);
  }

  async function deleteRole(role) {
    if (deleting || !window.confirm("Xóa vai trò " + role.name + "?")) return;
    setDeleting(true);
    try {
      await api.delete("/roles/" + role.id);
      notify("success", "Đã xóa vai trò.");
      await load();
    } catch (error) {
      await actionError(error);
    } finally {
      setDeleting(false);
    }
  }

  const refresh = () => Promise.all([load(), reloadMe()]);
  const canEdit = can(me, "roles:update");
  const canDelete = can(me, "roles:delete");
  const actions = canEdit || canDelete;
  return <section className="panel">
    <header className="section-heading">
      <h2>Vai trò</h2>
      {can(me, "roles:create") && <button className="primary" onClick={() => setEditing(null)}>+ Thêm vai trò</button>}
    </header>
    <div className="toolbar">
      <SearchBar label="Tìm vai trò" placeholder="Tìm theo tên hoặc mã vai trò…" onSearch={onSearch} />
    </div>
    <div className="table-wrap">
      <table aria-label="Danh sách vai trò" aria-busy={loading}>
        <thead><tr><th>Mã</th><th>Tên</th><th>Quyền</th><th>Người dùng</th><th>Loại</th>{actions && <th>Thao tác</th>}</tr></thead>
        <tbody>
          {!rows.length && <tr><td className="empty" colSpan={actions ? 6 : 5}>{loading ? "Đang tải…" : "Không có dữ liệu"}</td></tr>}
          {rows.map((role) => <tr key={role.id}>
            <td><Badge tone="code">{role.code}</Badge></td>
            <td><strong>{role.name}</strong>{role.description && <span className="muted">{role.description}</span>}</td>
            <td>{role.permissions.length ? <div className="badges">
              {role.permissions.map((code) => <Badge tone="code" key={code}>{code}</Badge>)}
            </div> : "—"}</td>
            <td>{role.userCount}</td>
            <td><Badge tone={role.isSystem ? "system" : "neutral"}>{role.isSystem ? "Hệ thống" : "Tùy chỉnh"}</Badge></td>
            {actions && <td><div className="row-actions">
              {canEdit && <button type="button" onClick={() => setEditing(role)}>Sửa</button>}
              {canDelete && !role.isSystem && <button type="button" className="danger" disabled={deleting} onClick={() => deleteRole(role)}>Xóa</button>}
            </div></td>}
          </tr>)}
        </tbody>
      </table>
    </div>
    <Pagination meta={meta} limit={limit} loading={loading} onPageChange={setPage} onLimitChange={changeLimit} />
    {editing !== undefined && <RoleModal role={editing} me={me} catalog={canReadCatalog ? catalog : []} notify={notify}
      onClose={() => setEditing(undefined)} onError={actionError} onPartialSaved={refresh} onSaved={async () => {
        setEditing(undefined);
        await refresh();
      }} />}
  </section>;
}

function PermissionChoices({ catalog, selected, me, isSystem, onToggle }) {
  const groups = new Map();
  for (const permission of catalog) {
    if (!groups.has(permission.resource)) groups.set(permission.resource, []);
    groups.get(permission.resource).push(permission);
  }
  return <>
    {[...groups].map(([resource, permissions]) => <fieldset key={resource}>
      <legend>{resource}</legend>
      {permissions.map((permission) => <label className="check" key={permission.code}>
        <input type="checkbox" checked={selected.includes(permission.code)}
          disabled={isSystem || !can(me, permission.code)} onChange={() => onToggle(permission.code)} />
        <span>{permission.code}<small>{permission.description}</small></span>
      </label>)}
    </fieldset>)}
  </>;
}

function RoleModal({ role, me, catalog, notify, onClose, onSaved, onPartialSaved, onError }) {
  const creating = !role;
  const [code, setCode] = useState("");
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState(role?.permissions ?? []);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const saved = useRef(role);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const clean = { name: name.trim(), description: description.trim() || null };
    const issues = {};
    if (creating && !/^[a-z][a-z0-9-]{2,49}$/.test(code.trim())) {
      issues.code = "Dùng 3–50 ký tự chữ thường, số hoặc gạch nối và bắt đầu bằng chữ.";
    }
    if (clean.name.length < 2 || clean.name.length > 100) issues.name = "Tên vai trò phải có từ 2 đến 100 ký tự.";
    setErrors(issues);
    if (Object.keys(issues).length) return;

    let metadataSaved = false;
    setSaving(true);
    try {
      if (creating) {
        await api.post("/roles", { code: code.trim(), ...clean, permissions: selected });
      } else {
        const url = "/roles/" + role.id;
        const changes = Object.fromEntries(Object.entries(clean)
          .filter(([key, value]) => value !== (saved.current[key] ?? null)));
        if (Object.keys(changes).length) {
          const { data } = await api.patch(url, changes);
          saved.current = data;
          metadataSaved = true;
        }
        const previous = saved.current.permissions;
        const changed = previous.length !== selected.length || selected.some((permission) => !previous.includes(permission));
        if (!role.isSystem && changed) await api.put(url + "/permissions", { permissions: selected });
      }
      notify("success", creating ? "Đã tạo vai trò." : "Đã cập nhật vai trò.");
      await onSaved();
    } catch (error) {
      const fields = fieldErrors(error, ["code", "name", "description", "permissions"]);
      if (error.code === "ROLE_CODE_EXISTS") fields.code = error.message;
      setErrors(fields);
      if (error.status === 403 || error.status === 404 || error.status === 401 || error.status === 409) {
        await onError(error);
      }
      if (!Object.keys(fields).length && error.status !== 401 && error.status !== 404) {
        setErrors({ form: metadataSaved ? "Đã lưu tên và mô tả. " + error.message : error.message });
      }
      if (metadataSaved) await onPartialSaved();
    } finally {
      setSaving(false);
    }
  }

  return <Modal title={creating ? "Thêm vai trò" : "Sửa vai trò"} saving={saving} onClose={onClose}>
    <form className="dialog-form" onSubmit={submit} noValidate>
      {creating && <FormField label="Mã vai trò *" error={errors.code}>
        <input required value={code} onChange={(event) => setCode(event.target.value)} />
      </FormField>}
      <FormField label="Tên vai trò *" error={errors.name}>
        <input required value={name} onChange={(event) => setName(event.target.value)} />
      </FormField>
      <FormField label="Mô tả" error={errors.description}>
        <input value={description} onChange={(event) => setDescription(event.target.value)} />
      </FormField>
      {catalog.length > 0 && <PermissionChoices catalog={catalog} me={me} selected={selected}
        isSystem={role?.isSystem} onToggle={(permission) => setSelected((current) => toggleChoice(current, permission))} />}
      {(errors.permissions || errors.form) && <p className="field-error" role="alert">{errors.permissions || errors.form}</p>}
      <FormActions onClose={onClose} saving={saving} />
    </form>
  </Modal>;
}
