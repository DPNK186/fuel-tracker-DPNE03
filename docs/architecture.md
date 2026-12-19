# Kiến trúc hệ thống Xăng Xe (Architecture)

Ứng dụng **Xăng Xe** được xây dựng theo kiến trúc **Offline-First**, tối ưu hóa trải nghiệm sử dụng trên thiết bị di động ngay cả khi không có kết nối Internet.

---

## 1. Mô hình Offline-First
Ứng dụng hoạt động độc lập và lưu trữ toàn bộ dữ liệu trực tiếp trên thiết bị của người dùng. Kết nối mạng chỉ cần thiết khi người dùng thực hiện sao lưu/khôi phục dữ liệu lên đám mây (Google Drive).

```mermaid
graph TD
    UI[Giao diện React] -->|Đọc/Ghi trực tiếp| LocalDB[(IndexedDB - Dexie.js)]
    LocalDB -->|Sao lưu dữ liệu| BackupService[Backup Service - Google Drive API]
    BackupService -->|Lưu trữ file ẩn| GoogleDrive((Google Drive AppData))
    PWA[Service Worker / PWA] -->|Chạy ngoại tuyến| UI
```

---

## 2. Các thành phần chính

### A. Cơ sở dữ liệu cục bộ (IndexedDB - Dexie.js)
Nằm tại [src/db/db.js](file:///d:/AI-Fuel-Tracker/src/db/db.js), Dexie.js được sử dụng để bọc ngoài IndexedDB giúp việc truy vấn dữ liệu dễ dàng và an toàn hơn.
* **Bảng `vehicles`**: Quản lý thông tin phương tiện bao gồm:
  * `name` (Tên xe).
  * `type` (Phân loại: `Motorcycle` hoặc `Car`).
  * `plateNumber` (Biển số xe).
  * `tankCapacity` (Dung tích bình xăng - Lít, dùng để tối ưu thuật toán cảnh báo nhập liệu).
* **Bảng `refuelings`**: Quản lý lịch sử đổ xăng (ODO, số lít, đơn giá, tổng tiền, loại xăng `fuelType`, trạng thái đầy bình `fullTank`, trạng thái cảnh báo dữ liệu `hasWarning` và lý do `warningReason`).
* **Bảng `expenses`**: Quản lý các chi phí phát sinh khác (Bảo dưỡng, rửa xe, sửa chữa, ảnh hóa đơn, danh sách thẻ `maintenanceItems` tùy chọn để đối chiếu lịch bảo dưỡng...).

### B. Cơ chế đồng bộ đa phương tiện & Bộ lọc dữ liệu theo Xe
* **Trạng thái xe hiện hành (Active Vehicle)**: Ứng dụng ghi nhớ ID xe đang chọn và lưu trong `localStorage`. Header của ứng dụng sẽ tự động hiển thị biểu tượng động (Icon **`Bike`** cho xe máy và **`Car`** cho ô tô) và tên của chiếc xe đó.
* **Bộ lọc thông tin**: Toàn bộ dữ liệu thống kê trên Dashboard (Tổng chi phí, Hiệu suất km/L, Tổng nhiên liệu đã tiêu thụ, Biểu đồ lịch sử) và Lịch sử ghi chép ở các form chỉ hiển thị các bản ghi thuộc về xe hiện hành đang chọn.
* **Dọn dẹp dữ liệu mẫu tự động**: Khi người dùng thêm chiếc xe cá nhân thật đầu tiên của mình, hệ thống sẽ tự động phát hiện và xóa xe mẫu mặc định ("Honda Vision - 29A-123.45") cùng các bản ghi mẫu liên kết để cung cấp không gian dữ liệu sạch hoàn toàn.

### C. Cơ chế tính toán hiệu suất nhiên liệu (km/L)
* Hiệu suất tiêu hao nhiên liệu được tính theo phương pháp **Cộng dồn đến kỳ đầy bình tiếp theo**:
  * Nếu người dùng không tích chọn "Đổ đầy bình" ở một số lần đổ xăng lẻ, lượng xăng (lít) của các lần đó sẽ được **cộng dồn**.
  * Đến lần tiếp theo người dùng tích chọn "Đổ đầy bình", ứng dụng sẽ tính quãng đường đi được từ lần đầy bình trước đó chia cho tổng lượng xăng đã đổ trong toàn bộ các kỳ đó để cho ra con số hiệu suất trung bình chính xác nhất.

### D. Service Worker & PWA
Được tích hợp qua `@vitejs/plugin-pwa` cấu hình trong [vite.config.js](file:///d:/AI-Fuel-Tracker/vite.config.js).
* Tự động cache các tài nguyên tĩnh (HTML, CSS, JS, Icon) khi cài đặt ứng dụng.
* Tự động kiểm tra trạng thái **Standalone** để ẩn banner gợi ý cài đặt nếu người dùng đã thêm app ra màn hình chính.
* Cơ chế **Snooze 7 ngày**: Khi người dùng nhấn tắt banner gợi ý cài đặt, app sẽ ẩn gợi ý này trong vòng 7 ngày để tránh làm phiền.

### E. Hệ thống Tiện ích & Trợ lý Gemini AI qua Cloudflare Worker Proxy
* **Tra cứu Offline tức thì ([src/data/vehicleUtilities.js](file:///d:/AI-Fuel-Tracker/src/data/vehicleUtilities.js)):** Cung cấp bảng áp suất lốp chuẩn theo phân khúc xe và danh mục mốc bảo dưỡng định kỳ cho xe máy (xe số / tay ga / côn tay) và ô tô, tự động đối chiếu ODO cao nhất từ lịch sử đổ xăng & chi phí.
* **AI Proxy an toàn ([cloudflare-worker/oauth-worker.js](file:///d:/AI-Fuel-Tracker/cloudflare-worker/oauth-worker.js)):** Toàn bộ tính năng Gemini AI (`/ocr-odo`, `/normalize-expense`, `/vehicle-advice`, `/maintenance-advice`) đều đi qua Cloudflare Worker để giữ kín `GEMINI_API_KEY`, áp dụng kiểm tra `Origin`, Rate Limit theo IP (`8 req/phút`, `30 req/ngày`), Edge Cache 24h, `system_instruction` cố định chống Prompt Injection và hậu kiểm dữ liệu JSON trước khi trả về client.

### F. Tối ưu Hiệu năng & Khả năng truy cập (Performance & Accessibility — v1.7.0)
* **Loại bỏ tài nguyên chặn hiển thị (Render-blocking):** Google Fonts (`Outfit`) được nạp bất đồng bộ qua `media="print"` và kích hoạt `media="all"` bằng JS CSP-safe trong [src/main.jsx](file:///d:/AI-Fuel-Tracker/src/main.jsx) kèm fallback `<noscript>`; CSS màn hình khởi động (`splash.css`) được inline trực tiếp vào [index.html](file:///d:/AI-Fuel-Tracker/index.html) cùng `width/height` và `fetchpriority="high"` cho logo splash.
* **Code-splitting & nạp theo nhu cầu:**
  * Áp dụng `React.lazy()` + `Suspense` cho 4 tab phụ (`RefuelingForm`, `ExpenseForm`, `UtilitiesView`, `SyncBackup`) và `OdoScannerModal`.
  * Dynamic import `popularVehicles.js` khi mở modal Thêm/Sửa xe và `googleDrive.js` kèm trì hoãn warmup `/health` sau first paint qua `requestIdleCallback`.
  * Tách helper nhẹ vào [src/utils/textUtils.js](file:///d:/AI-Fuel-Tracker/src/utils/textUtils.js) và [src/utils/vehicleSyncUtils.js](file:///d:/AI-Fuel-Tracker/src/utils/vehicleSyncUtils.js) để cắt dây chuyền import nặng (giữ re-export tương thích ngược).
* **Nạp Google GIS SDK theo nhu cầu:** Gỡ thẻ `<script src="https://accounts.google.com/gsi/client">` khỏi `index.html`; tự động preload SDK trong [src/components/SyncBackup.jsx](file:///d:/AI-Fuel-Tracker/src/components/SyncBackup.jsx) khi người dùng mở tab Đồng bộ.
* **Chống CLS, GPU Animation & Accessibility:** Gộp 3 `useLiveQuery` trong [src/components/Dashboard.jsx](file:///d:/AI-Fuel-Tracker/src/components/Dashboard.jsx) thành 1 truy vấn nguyên tử (`Promise.all`) kèm skeleton chống nhảy bố cục; đặt kích thước tối thiểu cho nút chọn xe trên Header; chuyển thanh tiến trình chi tiêu sang `transform: scaleX(...)` ghép trên GPU; chuẩn hóa thứ tự heading (`h1` → `h2`).
* **PWA Precache gọn nhẹ:** Loại bỏ `Icon1.png` (`1.71 MB` không sử dụng) và `splash.css` khỏi `VitePWA.includeAssets` trong [vite.config.js](file:///d:/AI-Fuel-Tracker/vite.config.js), đưa tổng dung lượng precache xuống `~619 KiB`.
