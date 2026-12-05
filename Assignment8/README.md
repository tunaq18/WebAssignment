# Quản lý người dùng và phân quyền RBAC

Ứng dụng thực hành dùng Express 5, MongoDB với Mongoose và React 18 qua CDN. API chạy tại `http://localhost:3001/api/v1`. Frontend gọi cùng một API thông qua Axios.

## Chạy backend

Cần Node.js từ 20.19 và một MongoDB đang chạy. Từ thư mục dự án:

```powershell
Set-Location backend
npm ci
Copy-Item .env.example .env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Điền chuỗi vừa tạo vào `JWT_SECRET` và URI của database bài tập vào `MONGODB_URI` trong `backend/.env`. Ví dụ khi MongoDB chạy cục bộ tại cổng mặc định, URI demo là `mongodb://127.0.0.1:27017/it4409_rbac_demo`.

Để dùng dữ liệu demo:

```powershell
npm run seed
npm start
```

| Vai trò | Email demo |
| --- | --- |
| Super-admin | `admin@rbac.example` |
| User-manager | `manager@rbac.example` |
| Auditor | `auditor@rbac.example` |
| Member | `member@rbac.example` |

Bốn tài khoản demo dùng mật khẩu `Demo@2026!`.

### Seed bằng dữ liệu của bạn

1. Mở `backend/seed.users.local.json` và điền họ tên, email sinh viên và mật khẩu cho từng người. Nếu cần tạo lại tệp này, sao chép `backend/seed-users.example.json` thành `backend/seed.users.local.json`.
2. Giữ tài khoản của bạn ở mục đầu tiên với `super-admin`, có thêm ít nhất một `user-manager`, một `auditor`, các `member` và một người mang vai trò tùy chỉnh `tro-giang`.
3. Trỏ `MONGODB_URI` sang database riêng `it4409_rbac` hoặc database bài tập được cấp. Từ `backend`, chạy `npm run seed:local`, sau đó `npm start`.

Seed thêm người dùng theo email và giữ nguyên bản ghi đã tồn tại. `backend/.env` và `backend/seed.users.local.json` được Git bỏ qua.

## Chạy frontend

Mở [frontend/index.html](frontend/index.html) bằng VS Code Live Server ở cổng 5500. Bạn cũng có thể chạy lệnh sau ở thư mục dự án:

```powershell
npx --yes http-server frontend -a 127.0.0.1 -p 5500
```

Mở `http://127.0.0.1:5500/` và đăng nhập. Trình duyệt cần kết nối tới CDN để tải React, Babel và Axios. Để dùng mock server, thay duy nhất `API_BASE` trong [frontend/api.js](frontend/api.js). Nếu frontend chạy ở origin khác, bổ sung origin đó vào `CORS_ORIGINS` của backend.

## Kiểm thử

Import [Postman collection](postman/rbac.postman_collection.json) và chạy cả collection theo thứ tự với database demo. Các request chuẩn bị tự lấy token và ID. Các request cuối dọn dữ liệu phát sinh theo quy tắc xóa mềm. Có thể chạy từ CLI:

```powershell
npx --yes newman run postman/rbac.postman_collection.json
```

Kết quả kiểm thử cục bộ gồm 44 request và 90 xác nhận đạt, bao phủ T01–T24. Ảnh giao diện dùng dữ liệu demo có trong [screenshots](screenshots).

## Luồng phân quyền

JWT mang định danh người dùng. Mỗi request có token nạp lại người dùng và vai trò từ MongoDB rồi tính hợp các quyền. Các thao tác ghi quản trị chạy lần lượt trong một tiến trình API để việc kiểm tra super-admin cuối cùng và vai trò đang dùng nhất quán với thao tác ghi. Frontend dùng quyền từ `GET /me` để hiển thị tab và nút tương ứng.
