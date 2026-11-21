const EMPTY_USER = {
  name: "",
  username: "",
  email: "",
  address: { street: "", suite: "", city: "" },
  phone: "",
  website: ""
};

function SearchForm({ onChangeValue }) {
  return (
    <input
      className="search-input"
      type="text"
      placeholder="Tìm theo name, username"
      onChange={(event) => onChangeValue(event.target.value)}
    />
  );
}

function AddUser({ onAdd }) {
  const [adding, setAdding] = React.useState(false);
  const [user, setUser] = React.useState({
    ...EMPTY_USER,
    address: { ...EMPTY_USER.address }
  });

  const handleChange = (event) => {
    const { id, value } = event.target;

    if (["street", "suite", "city"].includes(id)) {
      setUser((prev) => ({
        ...prev,
        address: { ...prev.address, [id]: value }
      }));
    } else {
      setUser((prev) => ({ ...prev, [id]: value }));
    }
  };

  const closeModal = () => {
    setAdding(false);
    setUser({
      ...EMPTY_USER,
      address: { ...EMPTY_USER.address }
    });
  };

  const handleAdd = () => {
    if (!user.name.trim() || !user.username.trim()) {
      alert("Vui lòng nhập Name và Username!");
      return;
    }

    onAdd({
      ...user,
      name: user.name.trim(),
      username: user.username.trim(),
      address: { ...user.address }
    });
    closeModal();
  };

  return (
    <>
      <button className="btn btn-primary" onClick={() => setAdding(true)}>
        Thêm người dùng
      </button>

      {adding && (
        <div className="modal-overlay" onMouseDown={closeModal}>
          <div
            className="modal-content"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2>Thêm người dùng</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="name">Name</label>
                <input id="name" value={user.name} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="username">Username</label>
                <input id="username" value={user.username} onChange={handleChange} />
              </div>
              <div className="field full">
                <label htmlFor="email">Email</label>
                <input id="email" type="email" value={user.email} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="street">Street</label>
                <input id="street" value={user.address.street} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="suite">Suite</label>
                <input id="suite" value={user.address.suite} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="city">City</label>
                <input id="city" value={user.address.city} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="phone">Phone</label>
                <input id="phone" value={user.phone} onChange={handleChange} />
              </div>
              <div className="field full">
                <label htmlFor="website">Website</label>
                <input id="website" value={user.website} onChange={handleChange} />
              </div>
            </div>
            <div className="form-actions">
              <button className="btn" onClick={closeModal}>Hủy</button>
              <button className="btn btn-primary" onClick={handleAdd}>Thêm</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function normalizeUser(user) {
  return {
    ...user,
    address: {
      street: user.address?.street || "",
      suite: user.address?.suite || "",
      city: user.address?.city || ""
    }
  };
}

function ResultTable({ keyword, user, onAdded }) {
  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [editing, setEditing] = React.useState(null);

  React.useEffect(() => {
    fetch("https://jsonplaceholder.typicode.com/users")
      .then((response) => {
        if (!response.ok) throw new Error("Không thể tải danh sách người dùng");
        return response.json();
      })
      .then((data) => {
        setUsers(data.map(normalizeUser));
        setLoading(false);
      })
      .catch((fetchError) => {
        setError(fetchError.message);
        setLoading(false);
      });
  }, []);

  React.useEffect(() => {
    if (user) {
      setUsers((prev) => {
        const nextId = prev.length
          ? Math.max(...prev.map((item) => Number(item.id) || 0)) + 1
          : 1;
        return [...prev, { ...normalizeUser(user), id: nextId }];
      });
      onAdded();
    }
  }, [user]);

  const filteredUsers = users.filter((item) =>
    `${item.name} ${item.username}`
      .toLowerCase()
      .includes(keyword.trim().toLowerCase())
  );

  const editUser = (selectedUser) => {
    setEditing({
      ...selectedUser,
      address: { ...selectedUser.address }
    });
  };

  const handleEditChange = (field, value) => {
    setEditing((prev) => ({ ...prev, [field]: value }));
  };

  const handleAddressChange = (field, value) => {
    setEditing((prev) => ({
      ...prev,
      address: { ...prev.address, [field]: value }
    }));
  };

  const saveUser = () => {
    setUsers((prev) =>
      prev.map((item) => (item.id === editing.id ? editing : item))
    );
    setEditing(null);
  };

  const removeUser = (id) => {
    setUsers((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <>
      {loading && <div className="status">Đang tải dữ liệu...</div>}
      {error && <div className="status">{error}</div>}

      {!loading && !error && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Username</th>
                <th>Email</th>
                <th>Address</th>
                <th>Phone</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.name}</td>
                  <td>{item.username}</td>
                  <td>{item.email}</td>
                  <td>
                    {item.address.street}, {item.address.suite}, {item.address.city}
                  </td>
                  <td>{item.phone}</td>
                  <td>
                    <div className="actions">
                      <button className="btn" onClick={() => editUser(item)}>Sửa</button>
                      <button
                        className="btn btn-delete"
                        onClick={() => removeUser(item.id)}
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredUsers.length === 0 && (
            <div className="empty">Không tìm thấy người dùng phù hợp.</div>
          )}
        </div>
      )}

      {editing && (
        <div className="modal-overlay" onMouseDown={() => setEditing(null)}>
          <div
            className="modal-content"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2>Sửa người dùng</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-name">Name</label>
                <input
                  id="edit-name"
                  value={editing.name}
                  onChange={(event) => handleEditChange("name", event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-username">Username</label>
                <input
                  id="edit-username"
                  value={editing.username}
                  onChange={(event) => handleEditChange("username", event.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="edit-email">Email</label>
                <input
                  id="edit-email"
                  type="email"
                  value={editing.email}
                  onChange={(event) => handleEditChange("email", event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-street">Street</label>
                <input
                  id="edit-street"
                  value={editing.address.street}
                  onChange={(event) => handleAddressChange("street", event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-suite">Suite</label>
                <input
                  id="edit-suite"
                  value={editing.address.suite}
                  onChange={(event) => handleAddressChange("suite", event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-city">City</label>
                <input
                  id="edit-city"
                  value={editing.address.city}
                  onChange={(event) => handleAddressChange("city", event.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="edit-phone">Phone</label>
                <input
                  id="edit-phone"
                  value={editing.phone}
                  onChange={(event) => handleEditChange("phone", event.target.value)}
                />
              </div>
            </div>
            <div className="form-actions">
              <button className="btn" onClick={() => setEditing(null)}>Hủy</button>
              <button className="btn btn-primary" onClick={saveUser}>Lưu</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function App() {
  const [kw, setKeyword] = React.useState("");
  const [newUser, setNewUser] = React.useState(null);

  return (
    <main className="app">
      <header className="app-header">
        <h1>Quản lý người dùng</h1>
      </header>
      <div className="toolbar">
        <SearchForm onChangeValue={setKeyword} />
        <AddUser onAdd={setNewUser} />
      </div>
      <ResultTable
        keyword={kw}
        user={newUser}
        onAdded={() => setNewUser(null)}
      />
    </main>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
