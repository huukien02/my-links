# Plan: Ứng dụng lưu Link cá nhân (tối giản)

**Stack:** HTML + Bootstrap 5 (CDN) + JavaScript thuần (ES Modules) + Firebase (Firestore + Authentication)
**Không cần build tool.** Mở bằng Live Server hoặc deploy lên Firebase Hosting.
**Chỉ dùng cá nhân:** giao diện tối giản, dễ nhìn, có nút đổi theme **Sáng / Tối**.

---

## 1. Mục tiêu

- Dán link → lưu ngay (1 ô input + Enter là xong).
- Xem danh sách, tìm kiếm, sửa tiêu đề, xóa.
- Dữ liệu lưu trên Cloud Firestore, xem được trên mọi thiết bị.
- Chỉ tài khoản Google của tôi đọc/ghi được.

---

## 2. Cấu trúc thư mục (gọn nhất)

```
links/
├── index.html        # Toàn bộ giao diện + chút CSS inline
├── app.js            # Firebase init + auth + CRUD + render + theme
├── firestore.rules   # Security rules
└── plan.md
```

---

## 3. Mô hình dữ liệu Firestore

Collection: `users/{uid}/links/{linkId}`

| Field       | Kiểu      | Ghi chú                                   |
|-------------|-----------|-------------------------------------------|
| `url`       | string    | Bắt buộc                                  |
| `title`     | string    | Mặc định = hostname nếu không nhập        |
| `createdAt` | timestamp | `serverTimestamp()`                       |

> Bỏ danh mục, tags, mô tả, ghim cho gọn. Cần thì thêm sau.

---

## 4. Thiết kế giao diện

Một trang, một cột, rộng tối đa ~720px, căn giữa.

```
┌──────────────────────────────────────────────┐
│ Links                          ☀/🌙   ⎋      │  ← tiêu đề, nút theme, đăng xuất
├──────────────────────────────────────────────┤
│ [ Dán link vào đây...             ] [ Lưu ]  │  ← Enter để lưu
│ [ Tiêu đề (tùy chọn)              ]          │
│ [ 🔍 Tìm...                       ]          │
├──────────────────────────────────────────────┤
│ 🌐 Tài liệu Firebase                 ⧉ ✎ 🗑  │  ← icon hiện khi hover
│    firebase.google.com · 03/12               │
│ 🌐 Bootstrap Docs                    ⧉ ✎ 🗑  │
│    getbootstrap.com · 02/12                  │
└──────────────────────────────────────────────┘
```

- **Danh sách dạng `list-group`**, không dùng card: mỗi dòng gồm favicon, tiêu đề (click mở tab mới), hostname + ngày, màu nhạt.
- Nút **Copy / Sửa / Xóa** dạng icon nhỏ, chỉ hiện khi hover (luôn hiện trên mobile).
- **Sửa:** sửa tiêu đề ngay tại chỗ bằng `prompt()` (không cần modal).
- **Xóa:** `confirm()` trước khi xóa.
- **Thông báo:** dòng chữ nhỏ tự ẩn sau 2s, không dùng toast phức tạp.
- **Màn hình chưa đăng nhập:** chỉ một nút "Đăng nhập với Google" ở giữa.
- **Font:** system font, cỡ chữ 15–16px, khoảng cách dòng thoáng, nhiều khoảng trắng, ít màu (chỉ màu chính cho link).

### Đổi theme Sáng / Tối
- Dùng sẵn tính năng của Bootstrap 5.3: `<html data-bs-theme="light|dark">`.
- Nút ☀/🌙 (Bootstrap Icons `bi-sun` / `bi-moon`) ở góc phải.
- Lưu lựa chọn vào `localStorage('theme')`.
- Lần đầu mở: theo hệ điều hành (`prefers-color-scheme`).
- Đặt một đoạn script nhỏ trong `<head>` để áp theme **trước khi render**, tránh nháy trắng.

---

## 5. Các bước thực hiện

### Bước 1: Thiết lập Firebase
1. https://console.firebase.google.com → **Add project**.
2. **Firestore Database** → Create (region `asia-southeast1`), chế độ production.
3. **Authentication** → bật **Google**.
4. **Project settings → Web app (</>)** → copy `firebaseConfig`.
5. Authorized domains: đã có sẵn `localhost`; thêm `127.0.0.1` nếu dùng Live Server.

### Bước 2: Security Rules
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/links/{linkId} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

### Bước 3: `index.html`
- CDN: Bootstrap 5.3 CSS + Bootstrap Icons (không cần Bootstrap JS).
- Script áp theme trong `<head>`.
- Hai khối: `#login` và `#main`, ẩn/hiện bằng class `d-none`.
- CSS inline vài dòng: hover hiện nút, `max-width`, ellipsis cho tiêu đề dài.

### Bước 4: `app.js`
- Import Firebase modular SDK từ `https://www.gstatic.com/firebasejs/<version>/`.
- **Auth:** `signInWithPopup` (Google), `signOut`, `onAuthStateChanged`.
- **Realtime:** `onSnapshot(query(collection(db,'users',uid,'links'), orderBy('createdAt','desc')))`.
- **Thêm:** tự thêm `https://` nếu thiếu, validate bằng `new URL()`, title trống → hostname.
- **Sửa / Xóa / Copy:** event delegation qua `data-action` + `data-id`.
- **Tìm kiếm:** lọc phía client theo title + url.
- **Theme toggle:** đổi `data-bs-theme`, đổi icon, lưu `localStorage`.
- **An toàn:** render bằng `textContent` / escape HTML, không chèn trực tiếp dữ liệu người dùng vào `innerHTML`.

### Bước 5: Kiểm thử
- [ ] Đăng nhập / đăng xuất.
- [ ] Dán link + Enter lưu được; link sai bị chặn.
- [ ] Sửa tiêu đề, xóa, copy.
- [ ] Tìm kiếm.
- [ ] Đổi theme, reload vẫn giữ theme, không nháy trắng.
- [ ] Hai tab đồng bộ realtime.
- [ ] Hiển thị ổn trên điện thoại.

### Bước 6: Deploy (tùy chọn)
```
npm i -g firebase-tools
firebase login
firebase init hosting   # public dir: .  | SPA: No
firebase deploy
```

---

## 6. Lưu ý

- `firebaseConfig` nằm công khai ở phía client là bình thường. Bảo mật dựa vào **Security Rules**.
- Phải chạy qua HTTP server (Live Server / `npx serve`). Mở trực tiếp file bằng `file://` sẽ lỗi.
