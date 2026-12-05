const { useState, useEffect, useRef, useCallback } = React;

function Badge({ children, tone = "neutral" }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function RoleBadges({ roles }) {
  return <div className="badges">{roles.map((role) => <Badge key={role.id}>{role.name}</Badge>)}</div>;
}

function Modal({ title, onClose, saving, children }) {
  const dialog = useRef(null);
  const titleId = React.useId();
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => {
      event.preventDefault();
      if (!saving) onClose();
    }}>
      <header className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" disabled={saving} onClick={onClose} aria-label="Đóng">×</button>
      </header>
      {children}
    </dialog>
  );
}

function FormField({ label, error, children }) {
  const inputId = React.useId();
  const errorId = inputId + "-error";
  return <div className="field"><label htmlFor={inputId}>{label}</label>
    {React.cloneElement(children, { id: inputId, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
    {error && <span id={errorId} className="field-error">{error}</span>}
  </div>;
}

function FormActions({ onClose, saving }) {
  return (
    <div className="form-actions">
      <button type="button" onClick={onClose} disabled={saving}>Hủy</button>
      <button type="submit" className="primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}</button>
    </div>
  );
}

function fieldErrors(error, fields) {
  return Object.fromEntries(error.details.filter(({ field }) => fields.includes(field))
    .map(({ field, message }) => [field, message]));
}

function toggleChoice(values, choice) {
  return values.includes(choice) ? values.filter((value) => value !== choice) : [...values, choice];
}

function usePagedList(path, filters, reportError) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(5);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 5, totalItems: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    try {
      const { data } = await api.get(path, { params: { ...filters, page, limit } });
      if (request !== sequence.current) return;
      const lastPage = Math.max(1, data.meta.totalPages);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setRows(data.data);
      setMeta({ ...data.meta, totalPages: lastPage });
    } catch (error) {
      if (request === sequence.current) await reportError(error);
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [path, filters, page, limit, reportError]);

  useEffect(() => {
    void load();
    return () => { sequence.current += 1; };
  }, [load]);

  function changeLimit(value) {
    setLimit(value);
    setPage(1);
  }
  return { rows, meta, limit, loading, load, setPage, changeLimit };
}

function Pagination({ meta, limit, onLimitChange, onPageChange, loading }) {
  return (
    <footer className="pagination">
      <label>Hiển thị <select aria-label="Số dòng mỗi trang" value={limit} onChange={(event) => onLimitChange(Number(event.target.value))}>
        {[5, 10, 20].map((size) => <option value={size} key={size}>{size}</option>)}
      </select> dòng · Tổng {meta.totalItems}</label>
      <div className="pagination-controls">
        <button type="button" onClick={() => onPageChange(meta.page - 1)} disabled={loading || meta.page <= 1}>Trước</button>
        <span>Trang {meta.page}/{meta.totalPages}</span>
        <button type="button" onClick={() => onPageChange(meta.page + 1)} disabled={loading || meta.page >= meta.totalPages}>Sau</button>
      </div>
    </footer>
  );
}

function SearchBar({ label, placeholder, onSearch }) {
  const [input, setInput] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => onSearch(input.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [input, onSearch]);
  return <input type="search" className="search" aria-label={label} placeholder={placeholder} value={input} onChange={(event) => setInput(event.target.value)} />;
}

function MyProfile({ me }) {
  return (
    <section className="panel profile">
      <header className="section-heading"><h2>Hồ sơ của tôi</h2></header>
      <dl className="profile-details">
        <div><dt>Họ tên</dt><dd>{me.fullName}</dd></div>
        <div><dt>Email</dt><dd>{me.email}</dd></div>
        <div><dt>Số điện thoại</dt><dd>{me.phone ?? "Chưa cập nhật"}</dd></div>
        <div><dt>Vai trò</dt><dd>{me.roles.length ? <RoleBadges roles={me.roles} /> : "Chưa có vai trò"}</dd></div>
      </dl>
      <div className="profile-permissions">
        <h3>Quyền hiệu lực</h3>
        {me.permissions.length
          ? <div className="badges">{me.permissions.map((permission) => <Badge tone="code" key={permission}>{permission}</Badge>)}</div>
          : <p>Không có quyền quản trị.</p>}
      </div>
    </section>
  );
}
