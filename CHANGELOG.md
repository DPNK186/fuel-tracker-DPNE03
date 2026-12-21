# Changelog

Tất cả các thay đổi quan trọng của dự án sẽ được ghi nhận tại đây.

## 🚀 [1.7.2] - 2026-12-21

### Changed (Nâng cấp Dependencies Đợt 2 — Cụm Build, Minifier & PWA)

- **Nâng cấp cụm công cụ build & PWA (`package.json`, `package-lock.json`):**
  - `vite`: `8.1.4` → `8.4.4` (Rolldown gộp `rolldown-runtime`, giảm tổng `dist/assets` `-4.69 KiB` raw / `-0.32 KiB` gzip và `index.html` từ `4.06 kB` → `3.21 kB`).
  - `@vitejs/plugin-react`: `6.0.3` → `6.3.1`.
  - `vite-plugin-pwa`: `1.3.0` → `2.0.0` (đã xác minh `dist/sw.js`, `dist/workbox-2fbc6a65.js`, `dist/manifest.webmanifest` với precache `30 entries / 647.91 KiB`).
  - `terser`: `5.49.0` → `5.51.4`, `postcss`: `8.5.18` → `8.5.35`, `autoprefixer`: `10.5.2` → `10.7.1`.
  - Giữ nguyên `tailwindcss` v3 (`3.4.19`).
- **Đồng bộ nhãn phiên bản (`package.json`, `SyncBackup.jsx`):** Cập nhật lên `v1.7.2`.

## 🚀 [1.7.1] - 2026-12-21

### Changed (Nâng cấp Dependencies Đợt 1 & Cấu hình Linter)

- **Nâng cấp thư viện runtime & icon (`package.json`, `package-lock.json`):**
  - `react` & `react-dom`: `19.2.7` → `19.3.1` (cùng `@types/react` `19.3.4`, `@types/react-dom` `19.3.0`).
  - `lucide-react`: `1.24.0` → `1.94.0` (đã xác minh đủ 52/52 icon dùng trong `src/`).
  - `dexie`: `4.4.4` → `4.4.7`.
  - `oxlint`: `1.73.0` → `1.98.0`.
- **Chuẩn hóa cấu hình linter (`.oxlintrc.json`):** Bổ sung `"ignorePatterns": [".agents/**", "dist/**"]` để `npm run lint` chỉ kiểm tra mã nguồn dự án (`0 errors`).
- **Đồng bộ nhãn phiên bản (`package.json`, `SyncBackup.jsx`):** Cập nhật lên `v1.7.1`.

## 🚀 [1.7.0] - 2026-12-19

### Improved (Tối ưu Hiệu năng Lighthouse, Code-Splitting, CLS & Accessibility)

- **Loại bỏ tài nguyên chặn hiển thị (Render-blocking) & tối ưu LCP (`index.html`, `src/main.jsx`, `src/index.css`):**
  - Xóa `@import` Google Fonts khỏi CSS bundle; chuyển sang nạp non-blocking (`media="print"` → kích hoạt `media="all"` bằng JS CSP-safe trong `main.jsx` kèm fallback `<noscript>`).
  - Inline trực tiếp CSS màn hình khởi động (`splash.css`) vào `index.html`, bổ sung `width/height` và `fetchpriority="high"` cho logo splash.
- **Code-splitting & giảm mạnh JavaScript khởi động (`App.jsx`, `RefuelingForm.jsx`, `ExpenseForm.jsx`, `SyncBackup.jsx`, `src/utils/`):**
  - Gỡ thẻ `<script src="https://accounts.google.com/gsi/client">` tải sẵn ở `index.html` (`-104.5 KiB` lúc mở trang), tự động preload GIS SDK chỉ khi người dùng mở tab **Đồng bộ**.
  - Tách `src/utils/textUtils.js` (`removeVietnameseTones`) và `src/utils/vehicleSyncUtils.js` (`normalizePlate`, `trackDeletedVehicle`...) để cắt dây chuyền import nặng; giữ re-export tương thích ngược tại `popularVehicles.js` và `googleDrive.js`.
  - Áp dụng `React.lazy()` + `Suspense` cho 4 tab phụ (`RefuelingForm`, `ExpenseForm`, `UtilitiesView`, `SyncBackup`) và `OdoScannerModal`; dynamic import `popularVehicles` khi mở modal Thêm/Sửa xe và `googleDrive` kèm trì hoãn warmup `/health` sau first paint (`requestIdleCallback`).
  - Giảm bundle khởi động `index-*.js` từ `546.89 kB` (`~153 kB` gzip) xuống `367.93 kB` (`114.20 kB` gzip).
- **Tối ưu Accessibility, CLS & GPU Animation (`Dashboard.jsx`, `App.jsx`):**
  - Chuẩn hóa thứ tự thẻ tiêu đề (`h1` → `h2`, chuyển tiêu đề toast/banner sang `p`) nhằm khắc phục lỗi nhảy cấp heading trên Lighthouse.
  - Gộp 3 `useLiveQuery` trong `Dashboard` thành 1 truy vấn nguyên tử (`Promise.all`) kèm skeleton chống nhảy bố cục (CLS), đặt kích thước tối thiểu cho nút chọn xe trên Header.
  - Chuyển 2 thanh tiến trình chi tiêu sang `transform: scaleX(...)` (`origin-left transition-transform`) để ghép animation trên GPU.
- **Tối ưu PWA Precache (`vite.config.js`):** Loại bỏ `Icon1.png` (`1.71 MB` không sử dụng) và `splash.css` khỏi `VitePWA.includeAssets`, đưa tổng dung lượng precache xuống `~619 KiB`.
- **Cập nhật nhãn phiên bản trong app (`package.json`, `SyncBackup.jsx`):** Đồng bộ lên `v1.7.0`.

## 🚀 [1.6.2] - 2026-12-11

### Improved (Đồng bộ Fast-Forward 3-Way theo `last_synced_cloud_timestamp`)

- **Loại bỏ popup hỏi xác nhận thừa khi đồng bộ 1 chiều (`googleDrive.js`, `SyncBackup.jsx`):**
  - Đối chiếu `cloudData.timestamp` với `google_drive_last_synced_cloud_timestamp` và cờ `google_drive_unsynced_changes`:
    - Tự động **Fast-forward Upload** (`use_local`) khi Cloud không thay đổi kể từ lần đồng bộ trước.
    - Tự động **Fast-forward Pull** (`use_cloud`) khi thiết bị chưa có chỉnh sửa mới và Cloud có bản mới hơn.
    - Chỉ bật Modal Đối soát (và dừng Auto-Sync nền) khi **thực sự có xung đột 2 chiều**.

## 🚀 [1.6.1] - 2026-12-11

### Fixed (Tối ưu Tốc độ Gợi ý Bảo dưỡng AI & Giới hạn Tần suất Worker)

- **Khắc phục lỗi phản hồi chậm / timeout ở `/maintenance-advice` & `/vehicle-advice` (`oauth-worker.js`, `aiAssistant.js`):**
  - Chuyển `DEFAULT_ADVISOR_MODEL` về `gemini-3.5-flash-lite` (giảm thời gian phản hồi xuống ~1–2 giây, vẫn cho phép ghi đè qua `GEMINI_ADVISOR_MODEL`), rút ngắn upstream timeout mỗi lượt xuống `10s` để chuyển fallback nhanh hơn.
  - Bỏ tự động retry khi gặp `timeout` phía client nhằm tránh tiêu tốn gấp đôi lượt gọi AI.
- **Điều chỉnh ngưỡng Rate Limit theo IP (`oauth-worker.js`):** Nâng ngưỡng bảo vệ từ `8/phút · 30/ngày` lên `12/phút · 80/ngày` để phù hợp hơn khi sử dụng nhiều xe/thiết bị trên cùng Wi-Fi gia đình.

## 🚀 [1.6.0] - 2026-12-11

### Added & Security (Bảo mật Token WebCrypto PWA, Tối ưu Model Gemini & Quét Hóa Đơn Vision AI)

- **Bảo mật Token Google Drive theo chuẩn Offline PWA (`secureTokenStore.js`, `googleDrive.js`):**
  - Chuyển `access_token` lưu hoàn toàn trong RAM (in-memory closure), xóa bỏ khỏi `localStorage`.
  - Mã hóa `refresh_token` bằng WebCrypto `AES-GCM` 256-bit với `CryptoKey` không xuất được (`extractable: false`) trong IndexedDB riêng biệt `FuelTrackerAuthVault` (có tự động di trú từ phiên cũ không cần đăng nhập lại).
  - Thay thế polling `setInterval` bằng lắng nghe sự kiện `load` của GIS script; nâng cấp `logout()` gọi `revoke` và `disableAutoSelect()`.
- **Phân tầng Model Gemini, Auto-Fallback & Backup Key (`cloudflare-worker/oauth-worker.js`):**
  - Dùng `gemini-4-hydrogen` cho các route tư vấn chuyên sâu (`/vehicle-advice`, `/maintenance-advice`) và `gemini-3.5-flash-lite` cho các route tốc độ cao (`/ocr-odo`, `/normalize-expense`, `/classify-expenses-batch`, `/scan-receipt`).
  - Tự động fallback sang `gemini-3.1-flash-lite` khi gặp `429` / `503` / `404`; bổ sung secret dự phòng tùy chọn `GEMINI_API_KEY_BACKUP` cho lỗi `401` / `403` / `503` và xoay vòng key không gián đoạn.
  - Nâng `maxOutputTokens` cho `/maintenance-advice` (`1200`) và `/classify-expenses-batch` (`1500`) để tránh cắt cụt JSON khi trả về đủ 12+ hạng mục bảo dưỡng tiếng Việt.
  - Tăng timeout client lên `30s` cho `/maintenance-advice` & `/vehicle-advice` và thêm `AbortSignal.timeout(14s)` phía Worker để tự fallback sang `gemini-3.1-flash-lite` kịp thời khi model chính phản hồi chậm.
- **Quét Ảnh Hóa Đơn Sửa Xe / Bảo Dưỡng bằng Gemini Vision (`POST /scan-receipt`, `aiAssistant.js`, `ExpenseForm.jsx`):**
  - Thêm nút **Đọc hóa đơn AI** ngay dưới ảnh biên lai (dùng ảnh nén tạm `1200px` trong RAM để đọc rõ mã phụ tùng, giữ nguyên bản `600px` nhẹ khi lưu IndexedDB).
  - Bảo toàn tuyệt đối dữ liệu nhập tay (chỉ tự điền khi ô đang trống; nếu đã có ghi chú sẽ gợi ý **Nối vào cuối ghi chú** hoặc **Thay ghi chú** tùy chọn).

## 🚀 [1.5.1] - 2026-12-11

### Fixed & Improved (Đồng bộ Có Mốc Thời Gian & Đối soát Xung đột Chi phí / Tiện ích)

- **Gắn mốc thời gian `updatedAt` đồng nhất (`ExpenseForm.jsx`, `UtilitiesView.jsx`, `googleDrive.js`):**
  - Tự động ghi tem thời gian `updatedAt` cho mọi thao tác thêm/sửa chi phí, chạy phân loại Batch AI và mọi thay đổi ở Tiện ích (đời xe, loại nhớt, mốc bảo dưỡng tùy chỉnh/AI).
  - Khắc phục triệt để lỗi thiết bị cũ âm thầm ghi đè mất thẻ phân loại và cài đặt mới từ thiết bị khác khi hợp nhất 2 chiều.
- **Đối soát xung đột Chi phí & Tiện ích kèm khuyến cáo (`googleDrive.js`, `SyncBackup.jsx`):**
  - Thêm `inspectContentConflicts()` phát hiện các bản ghi Chi phí hoặc Cài đặt Tiện ích bị vênh giữa Thiết bị và Đám mây; hiển thị rõ 2 phiên bản, mốc giờ, số thẻ phân loại và **Khuyến cáo** trong Modal Đối soát để người dùng tự chọn thay vì tự ý ghi đè.
  - Auto-Sync nền tự dừng an toàn khi phát hiện xung đột nội dung.

## 🚀 [1.5.0] - 2026-12-11

### Added & Improved (Bảo toàn Ghi chú Tay, Mở rộng Danh mục & Sổ Tổng hợp Bảo dưỡng / Sửa chữa)

- **Bảo vệ tuyệt đối ghi chú nhập tay của người dùng (`ExpenseForm.jsx`):**
  - Bỏ hành vi AI tự động ghi đè ô `Ghi chú` (`notes`), bảo toàn 100% số hiệu phụ tùng, khuyến cáo và chu kỳ hãng; tăng giới hạn nhập lên 500 ký tự và hiển thị đầy đủ nhiều dòng (`whitespace-pre-line`).
  - Tự động phát hiện chu kỳ phụ tùng trong ghi chú (`suggestedIntervals`, VD: nước làm mát 50.000 km) kèm nút **Áp dụng** tùy chọn; bản viết gọn của AI chỉ hiển thị dạng gợi ý tham khảo, không tự ghi đè.
- **Mở rộng Danh mục Bảo dưỡng & Sửa chữa (`vehicleUtilities.js`, `ExpenseForm.jsx`):**
  - Thêm 4 hạng mục bảo dưỡng định kỳ mới: **Kim phun & Buồng đốt**, **Bộ côn / Bố nồi**, **Vòng bi & Cổ xe**, **Phuộc / Giảm xóc**.
  - Thêm danh mục Sửa chữa / Nâng cấp không nhắc kỳ (`REPAIR_CATALOG`: *Điện & Smartkey*, *Bình & Bơm xăng*, *Động cơ & Phốt*, *Dàn áo & Phụ kiện*) và hỗ trợ thẻ `customTags` động từ Gemini AI.
- **Sổ Tổng hợp Bảo dưỡng & Sửa chữa & Phân loại Batch AI (`UtilitiesView.jsx`, `aiAssistant.js`, `oauth-worker.js`):**
  - Bổ sung chế độ **Sổ tổng hợp** ngay trong tab Bảo dưỡng, gom 100% bản ghi Bảo dưỡng & Sửa chữa theo 6 nhóm hệ thống (số lần, tổng chi phí, ODO gần nhất, giữ nguyên ghi chú gốc & mã phụ tùng).
  - Thêm endpoint `POST /classify-expenses-batch` trên Cloudflare Worker và nút **Phân loại lịch sử cũ bằng AI (1 lần)** giúp gắn thẻ hàng loạt tối đa 25 bản ghi cũ mà không sửa ghi chú gốc.
- **Bảo mật dữ liệu cá nhân (`.gitignore`):** Thêm `fuel_tracker_backup_*.json` vào `.gitignore`.

## 🚀 [1.4.3] - 2026-12-10

### Added (Card Mốc Bảo Dưỡng trên Trang Tổng Quan)

- **Thêm Card nhắc Mốc bảo dưỡng ngay trên Trang chủ / Tổng quan (`Dashboard.jsx`, `UtilitiesView.jsx`, `App.jsx`):**
  - Tự động hiển thị theo 3 trạng thái của xe hiện tại: **Quá hạn / Sắp đến hạn** (nêu rõ hạng mục ưu tiên, mốc ODO, số km còn lại/vượt quá + nút **Ghi nhận đã làm**), **Chưa khai báo lần đầu** (nhắc nhở cần chú ý + nút **Khai báo bảo dưỡng**), hoặc **Ổn định** (hiển thị mốc bảo dưỡng tiếp theo gần nhất).
  - Bấm **Chi tiết** trên hàng tiêu đề card sẽ mở thẳng sang tab `Tiện ích → Mốc bảo dưỡng`; tối ưu khoảng cách giữa các card và vùng đệm trên/dưới cho gọn gàng.

## 🚀 [1.4.2] - 2026-12-10

### Added & Improved (Cache Vô Thời Hạn & Đồng bộ Tiện ích lên AppData)

- **Cache AI vô thời hạn (`aiAssistant.js`):** Loại bỏ giới hạn 30 ngày; toàn bộ kết quả gợi ý áp suất lốp và mốc bảo dưỡng AI được lưu vĩnh viễn trên thiết bị, chỉ tạo request mới khi người dùng chủ động bấm làm mới/hỏi lại.
- **Sao lưu & Hợp nhất dữ liệu Tiện ích vào Google Drive AppData + JSON (`googleDrive.js`, `SyncBackup.jsx`, `UtilitiesView.jsx`, `App.jsx`):**
  - Đưa thông tin xe bổ sung (`extraSpecsByVehicle`), chu kỳ bảo dưỡng tùy chỉnh (`customIntervalsByVehicle`), cache áp suất lốp (`tireAdviceCache`) và cache gợi ý bảo dưỡng (`maintenanceAdviceCache`) vào trường `utilitiesData` của bản sao lưu (tương thích ngược hoàn toàn với bản cũ).
  - Tự động hợp nhất theo `vehicleId` khi đồng bộ nhiều thiết bị và tự làm mới giao diện sau khi khôi phục.
- **Cập nhật thông tin phiên bản hiển thị trong app (`SyncBackup.jsx`):** Đồng bộ nhãn phiên bản lên `v1.4.2`.

## 🚀 [1.4.1] - 2026-12-10

### Added & Improved (Gợi ý Bảo dưỡng AI 1 Chạm & Cache Trọn Gói Áp Suất Lốp)

- **Gợi ý Mốc bảo dưỡng từ Gemini AI — Áp dụng 1 chạm (`UtilitiesView.jsx`, `aiAssistant.js`, `oauth-worker.js`):**
  - Thêm endpoint `POST /maintenance-advice` trên Cloudflare Worker (kèm bảo vệ Origin, Rate Limit IP, Edge Cache 24h, `system_instruction` cố định chống Prompt Injection và hậu kiểm whitelist `ALLOWED_MAINTENANCE_IDS`).
  - Thêm nút **Gợi ý mốc từ AI** ngay trên tab **Mốc bảo dưỡng**. Nếu xe chưa có đủ thông tin (**Dòng xe chi tiết**, **Đời xe / năm SX**, **Phân loại**, **Loại nhớt đang dùng**), app tự động hỏi bổ sung và lưu riêng theo từng xe.
  - Hiển thị bảng xem trước so sánh chu kỳ cũ → mới kèm lý do ngắn từ Gemini AI và nút **Áp dụng tất cả (1 chạm)**.
- **Cache trọn gói Áp suất lốp Gemini AI (`oauth-worker.js`, `aiAssistant.js`, `UtilitiesView.jsx`):**
  - Endpoint `POST /vehicle-advice` trả về trọn gói trong 1 lần gọi: **trọng lượng không tải chuẩn (`weightKg`)**, **lời khuyên**, và đầy đủ ma trận **`matrix[loadId][usageId]`** (3 mức tải × 3 nhu cầu: Đi phố / Tiêu chuẩn / Đường trường).
  - Lưu cache 30 ngày theo dòng xe (`ai_tire_advice_cache_v2`) và tự động điền `weightKg`; khi đổi số người ngồi hoặc nhu cầu di chuyển, số liệu cập nhật tức thì từ cache mà không tốn thêm lượt gọi AI.

## 🚀 [1.4.0] - 2026-12-10

### Added & Improved (Tab Tiện ích, Chuẩn hóa Chi phí AI & Thanh điều hướng 5 Tab)

- **Thêm menu thứ 5 — Tab Tiện ích (`UtilitiesView.jsx`, `vehicleUtilities.js`):**
  - **Gợi ý Áp suất lốp trước / sau:** Tự động nhận diện phân khúc từ xe đang chọn, hỗ trợ tùy chỉnh trọng lượng không tải, số người ngồi/tải trọng và nhu cầu di chuyển (đi phố êm ái / tiêu chuẩn / đi xa - cao tốc), chuyển nhanh đơn vị `kg/cm²` ↔ `PSI` (100% offline), kèm tùy chọn tra cứu sâu theo dòng xe bằng Gemini AI (có cache 30 ngày).
  - **Gợi ý Mốc bảo dưỡng theo ODO & lịch sử:** Tự động đọc ODO hiện tại và đối chiếu lịch sử chi phí (hỗ trợ cả thẻ chuẩn mới lẫn nhận diện từ khóa cho dữ liệu cũ), hiển thị trạng thái **Quá hạn / Sắp đến / Ổn định** cùng nút **Ghi nhận** mở nhanh sang biểu mẫu Chi phí. Tách chu kỳ nhớt máy theo dòng xe (tay ga/côn tay 2.500 km, xe số 2.000 km, nhớt láp 5.000 km, bugi xe máy 12.000 km) và cho phép **tùy chỉnh chu kỳ km** theo từng hạng mục & từng xe.
- **Chuẩn hóa dữ liệu Chi phí bằng Gemini AI (`ExpenseForm.jsx`, `aiAssistant.js`):**
  - Bổ sung nút **Chuẩn hóa AI** giúp tự động phân loại danh mục, bóc tách số tiền/ODO, chuẩn hóa ghi chú tiếng Việt và gắn thẻ `maintenanceItems` đồng bộ trực tiếp với tab Tiện ích.
  - Bổ sung dãy chip chọn nhanh hạng mục bảo dưỡng hoạt động 100% offline và hiển thị thẻ bảo dưỡng trên danh sách lịch sử chi phí (tương thích ngược hoàn toàn với Google Drive Sync).
- **Mở rộng & Gia cố bảo mật Cloudflare Worker (`cloudflare-worker/oauth-worker.js`):**
  - Thêm 2 endpoint `POST /normalize-expense` và `POST /vehicle-advice` dùng Gemini API.
  - Áp dụng lớp bảo vệ chống **Prompt Injection** & lạm dụng quota miễn phí: Rate Limiting theo IP (`8 req/phút`, `30 req/ngày` qua `caches.default`), Edge Cache 24h cho tra cứu áp suất lốp, tách `system_instruction`, allowlist tham số, ép `responseSchema` + `maxOutputTokens` thấp và hậu kiểm kết quả phía server.
- **Tối ưu Thanh điều hướng đáy 5 Tab (`App.jsx`):**
  - Nâng cấp lên 5 tab (`Tổng quan · Đổ xăng · Chi phí · Tiện ích · Đồng bộ`), **chỉ hiển thị chữ cho tab đang chọn** dạng pill nổi bật, 4 tab còn lại hiển thị Icon gọn gàng với vùng chạm tối thiểu `48×48px`.

## 🚀 [1.3.8] - 2026-12-06

### Added & Improved (Online-first Warm-up & Auto-Sync Nền)

- **Chuyển khởi động sang Online-first (Warm-up Cloudflare Worker & Gemini AI):**
  - Tự động gọi `warmupWorker()` (`GET /health` có retry khi cold-start, cache 5 phút) ngay khi mở app, khi có mạng trở lại (`online`), khi quay lại tab (`visibilitychange`) và khi mở modal Quét ODO.
  - Tự động gia hạn `access_token` ngầm ngay khi Worker thức dậy và tự retry 1 lần cho request Gemini Vision AI nếu gặp lỗi mạng/timeout thoáng qua do cold-start.
- **Auto Sync Backup chạy ngầm (Throttle ≥ 1 giờ + Ưu tiên Sync thủ công):**
  - Tự động đồng bộ & hợp nhất dữ liệu ngầm sau khi kết nối Worker nhưng chống spam (chỉ chạy nếu lần đồng bộ gần nhất đã cách đây ≥ 1 giờ, không tự bật popup, tự dừng an toàn nếu phát hiện chênh lệch danh sách xe).
  - Sync thủ công luôn được phép chạy bất cứ lúc nào (bỏ qua giới hạn 1 giờ) và được ưu tiên cao hơn: nếu người dùng bấm trùng lúc Auto-sync đang chạy sẽ tự động nhường quyền sớm (preempt) hoặc chờ gọn hoàn tất ghi DB (tối đa 8 giây) rồi chạy tiếp phiên thủ công với dữ liệu mới nhất.

## 🚀 [1.3.7] - 2026-12-03

### Improved (HTML CSP, Mobile UX & Chuẩn hóa UX Copy)

- **Nâng cấp các trang HTML tuân thủ CSP & đồng bộ `docs/DESIGN.md`:**
  - Tách toàn bộ CSS nội tuyến (`<style>`, `style="..."`) trong `public/privacy.html` và `public/terms.html` sang `public/legal.css` (0 inline style/script), đồng bộ màu Lime `#a3e635` trên `#0b0f19`/`#111827`, font `Outfit`, chống tràn ngang URL dài trên màn hình nhỏ (`320px–390px`), thêm header/footer điều hướng và `#en` gắn `lang="en"`.
  - Cập nhật mục 3 của `public/privacy.html` phản ánh đúng thực tế cả 2 chế độ quét ODO (Offline cục bộ và AI Gemini gửi vùng cắt 5:1).
  - Nâng cấp `index.html` với màn hình tải ban đầu tối giản (`public/splash.css`), `<noscript>` fallback, `viewport-fit=cover` cho iOS safe-area, `theme-color: #0b0f19` và `preconnect` Google Fonts; đồng bộ `vite.config.js`.
- **Rà soát & Chuẩn hóa toàn bộ UX Copy (Modal, nhãn nút, cảnh báo & tooltip):**
  - Rút gọn thông báo xác nhận, cảnh báo ODO, trạng thái đồng bộ và lỗi trên `App.jsx`, `RefuelingForm.jsx`, `ExpenseForm.jsx`, `SyncBackup.jsx`, `OdoScannerModal.jsx`, `googleDrive.js`.
  - Thống nhất thuật ngữ (*xe / đổ xăng / chi phí / ODO / đồng bộ*), bỏ văn phong thừa và cập nhật tooltip quét ODO cho đúng thực tế.

## 🚀 [1.3.6] - 2026-12-03

### Added & Improved (UX Quét ODO, Nhận diện Thương hiệu & Design System)

- **Cải tiến mạnh UX Quét ODO (`OdoScannerModal.jsx`, `odoOcr.js`):**
  - Bỏ 4 thanh slider rườm rà, thay bằng **chạm/kéo trực tiếp lên ảnh** để đặt nhanh ô chữ nhật tỉ lệ cố định **5:1** (`touch-none`, có nhãn `5:1` và tâm ngắm).
  - Tích hợp `detectOdoCenterOffline()` dùng OCR offline trên ảnh thu nhỏ để tự động gợi ý vị trí tâm dãy số ODO ngay khi nạp ảnh.
  - Chỉ giữ **1 thanh slider duy nhất** chỉnh kích thước khung 5:1 và nâng cấp nút **Gửi AI đọc số ODO** to, nổi bật dễ bấm trên điện thoại.
- **Bộ Logo & Icon PWA mới (*Fuel Gauge Drop* — Lime Green `#a3e635` trên `#0f172a`):**
  - Thiết kế mới logo SVG hình học tối giản (giọt nhiên liệu + đồng hồ đo không gian âm) lưu tại `src/assets/logo.svg`.
  - Xuất trọn bộ icon sắc nét ở mọi kích thước: `public/favicon.svg`, `public/favicon-32.png`, `public/favicon.ico`, `public/icon-128.png`, `public/icon-192.png`, `public/icon-512.png` (chuẩn PWA maskable) và cập nhật `index.html`, `vite.config.js`.
- **Chuẩn hóa Hệ thống Design Tokens & Nâng cấp Giao diện WCAG AA/AAA (`docs/DESIGN.md`):**
  - Lập tài liệu hệ thống thiết kế `docs/DESIGN.md` kèm báo cáo kiểm toán giao diện.
  - Đồng bộ toàn bộ màu nhấn `brand` sang **Lime Green (`#a3e635`)** kết hợp chữ tối `#020617` trên CTA chính (tương phản **13.5:1 AAA**), phân tầng nền tối qua CSS variables (`--bg-canvas`, `--bg-surface`, `--bg-surface-elevated`, `--bg-input`).
  - Áp dụng `.num-tabular` (`tabular-nums lining-nums`) cho toàn bộ KPI, ODO, VND và `km/L`; nâng chữ phụ đạt chuẩn WCAG AA (`text-slate-400`); chuẩn hóa vùng chạm tối thiểu `44×44px` + `aria-label` và hỗ trợ `@media (prefers-reduced-motion: reduce)`.
  - Sửa các class Tailwind không hợp lệ (`text-md`, `w-5.5`, `bg-slate-750`, `active:scale-98`), sửa chuỗi markdown thô trên banner iOS và thay thế emoji bằng icon `lucide-react` đồng bộ.

## 🚀 [1.3.5] - 2026-12-02

### Added (Tính năng mới & Bảo mật AI)

- **Nâng cấp Quét ODO sang chế độ Hybrid (Gemini Vision AI + Offline Fallback):**
  - Bổ sung endpoint `POST /ocr-odo` trên Cloudflare Worker (`cloudflare-worker/oauth-worker.js`) làm AI Proxy giấu hoàn toàn `GEMINI_API_KEY` trong Worker Secrets (không lộ key trên frontend hay Git).
  - Tích hợp nhiều lớp bảo vệ chống lạm dụng trên Worker: khóa chặt `Origin` theo `ALLOWED_ORIGINS` (`403`), giới hạn dung lượng ảnh (≤ 300KB), hardcode prompt chỉ đọc chỉ số ODO tổng và ép trả JSON (`maxOutputTokens: 40`).
  - Frontend cắt sẵn đúng vùng khung số ODO và nén JPEG nhẹ (~20–60KB) trước khi gửi, đọc chính xác cả đồng hồ LCD 7-đoạn và đồng hồ cơ bị nghiêng/chói sáng.
  - Thêm nút chuyển nhanh giữa **AI Gemini (Chuẩn)** và **Offline trên máy (`tesseract.js`)** trong `OdoScannerModal.jsx`, kèm cơ chế tự động fallback sang Offline khi mất mạng hoặc hết hạn mức miễn phí (`429`).
  - Cập nhật hướng dẫn lấy `GEMINI_API_KEY` miễn phí và cấu hình Secret trên Cloudflare trong `docs/google-drive-publish-and-worker.md`.

## 🚀 [1.3.4] - 2026-11-24

### Added (Tính năng mới & Cải tiến)

- **Tách riêng 2 nút Chụp ảnh & Chọn từ thư viện (Mục Chi phí):**
  - Tách nút tải ảnh hóa đơn trong `ExpenseForm.jsx` thành 2 nút độc lập: **Chụp ảnh** (mở thẳng camera với `capture="environment"`) và **Chọn từ thư viện** (chọn ảnh có sẵn trên thiết bị).
- **Quét & Nhận diện chỉ số ODO hoàn toàn Offline (`tesseract.js`):**
  - Tích hợp nút **Quét ODO** ngay cạnh ô `Chỉ số ODO (km)` trong cả form Đổ xăng (`RefuelingForm.jsx`) và Chi phí (`ExpenseForm.jsx`).
  - Hỗ trợ cả **Chụp đồng hồ ODO** lẫn **Chọn từ thư viện**, kèm Modal căn khung cắt vùng số, xoay 90°, chế độ đảo màu **LCD nền tối**, tiền xử lý tương phản đen/trắng (Otsu) và cho phép sửa nhanh trước khi áp dụng.
  - Lazy-load `tesseract.js` (chỉ tải bộ nhận diện lần đầu, tự cache offline trong trình duyệt).
- **Nâng cấp Đồng bộ Google Drive, Cloudflare Worker & Tài liệu Publish App:**
  - Nâng cấp `googleDrive.js` hỗ trợ OAuth Authorization Code Flow kết hợp **Cloudflare Worker** (`VITE_OAUTH_WORKER_URL`) để lưu `refresh_token` và tự động gia hạn phiên đăng nhập ngầm vĩnh viễn không cần mở lại popup.
  - Tự động thử gia hạn ngầm (`refreshTokenSilently`) trước khi mở popup ở chế độ chuẩn.
  - Bổ sung sẵn mã nguồn Cloudflare Worker (`cloudflare-worker/`), trang Chính sách quyền riêng tư (`public/privacy.html`), Điều khoản sử dụng (`public/terms.html`) và hướng dẫn Publish App & Deploy Worker (`docs/google-drive-publish-and-worker.md`).

## 🚀 [1.3.3] - 2026-09-06

### Added (Tính năng mới & Trải nghiệm Đồng bộ)

- **Cơ chế Đối soát Phương tiện 2 Chiều khi Đồng bộ Google Drive:**
  - Ngăn chặn hoàn toàn lỗi xe đã xóa bị "hồi sinh" sau khi đồng bộ với đám mây.
  - Tích hợp **Modal Đối soát Phương tiện** trực quan xuất hiện trước khi đồng bộ hoặc khôi phục nếu phát hiện chênh lệch danh sách xe giữa Thiết bị và Cloud:
    - **Chiều A (Có trên Cloud • Thiếu ở máy):** Cho phép người dùng chọn **"Xóa trên Cloud"** (xóa triệt để cả xe và lịch sử liên quan trên đám mây) hoặc **"Khôi phục về máy"** (tải lại dữ liệu từ Cloud về máy).
    - **Chiều B (Có trên máy • Thiếu trên Cloud):** Cho phép người dùng chọn **"Xóa trên máy"** (đồng bộ theo thao tác xóa từ thiết bị khác) hoặc **"Tải lên Cloud"** (giữ lại và sao lưu lên đám mây).
  - **Tự động gợi ý thông minh dựa trên mốc thời gian (Smart Suggestions):**
    - Tự động so sánh mốc xóa xe `deletedAt` trên máy với mốc thời gian bản sao lưu `cloudTimestamp` để gợi ý chính xác hành động tối ưu kèm lý do trực quan.
    - Tự động tích chọn sẵn hành động gợi ý giúp người dùng hoàn tất đối soát chỉ với 1 chạm.
    - Cung cấp các thao tác đối soát hàng loạt nhanh: *"Áp dụng gợi ý"*, *"Giữ lại tất cả xe"*, *"Đồng bộ theo máy này"*.
  - **Tương thích ngược 100% với dữ liệu cũ (Legacy Data):**
    - Tự động dò tìm và ước tính mốc thời gian từ bản ghi giao dịch (đổ xăng / chi phí) gần nhất nếu xe hoặc bản sao lưu cũ chưa có trường `timestamp`/`updatedAt`.
    - Nguyên tắc bảo toàn dữ liệu: Luôn mặc định ưu tiên *"Tải lên Cloud"* đối với các xe sẵn có từ phiên bản trước trên thiết bị, tuyệt đối không tự ý gợi ý xóa xe cũ của người dùng.
    - Tự động gán `updatedAt` khi nhập dữ liệu vào Dexie DB hoặc hợp nhất lên Cloud, nâng cấp liền mạch cơ sở dữ liệu cũ lên chuẩn mới.
  - **Định dạng thời gian an toàn:** Bổ sung các helper xử lý chuỗi ngày giờ an toàn, phòng ngừa triệt để lỗi crash hoặc hiển thị `Invalid Date`.

### Fixed (Sửa lỗi)

- Dọn dẹp triệt để các lệnh gọi `autoBackup` cũ trong `App.jsx` khi xóa xe hoặc giải quyết xung đột, ngăn ngừa lỗi runtime tiềm ẩn.

## 🚀 [1.3.2] - 2026-09-06

### Added (Tính năng mới & Trải nghiệm)

- **Mở rộng toàn diện Database 147 phương tiện phổ thông tại Việt Nam:**
  - **Xe máy phổ thông (58 mẫu):**
    - *Honda:* Winner X, Winner 150, Vision, Air Blade 125/160, Lead 125, SH 125i/150i/160i, SH Mode, SH 350i/300i, Wave Alpha, Wave RSX, Future 125 Fi, Blade 110, Dream / Super Dream, Super Cub / Cub 50 / Cub 125, Vario 125/160, Click 110/125/160, Scoopy, PCX, ADV 150/160, Spacy 125, CBR150R, CB150R / CB300R.
    - *Yamaha:* PG-1, Exciter 155/150/135, Grande, Janus, NVX 155, Sirius / Sirius Fi, Jupiter / Finn, Latte, FreeGo, Nouvo 1-6/SX/LX, Acruzo, Mio / Classico / Mio M3, YZF-R15, MT-15, FZ150i / TFX 150, XS155R.
    - *Piaggio & Vespa:* Vespa Sprint 125/150, Primavera 125, GTS 125/150/300, Vespa LX 125/150, Liberty 125, Medley 125/150, Zip 100, Fly 125.
    - *Suzuki & SYM:* Raider R150 / Satria F150, Hayate 125, Impulse 125, Burgman Street, Viva 110 / Viva Fi, Axelo 125, GSX-R150 / Bandit, SYM Attila / Elizabeth, SYM 50cc (Elegant/Shark), SYM Star SR 125/170.
  - **Ô tô các phân khúc phổ thông & bán chạy (89 mẫu):**
    - *CUV / Mini-SUV / B/C-SUV:* Mitsubishi Xforce, Outlander, Mazda CX-5, CX-3, CX-30, Toyota Yaris Cross, Corolla Cross, Raize, Hyundai Creta, Venue, Tucson, Kia Seltos, Sonet, Sportage, Ford Territory, EcoSport, Honda CR-V, HR-V, Subaru Forester, Nissan Kicks e-Power, X-Trail, Peugeot 2008, Peugeot 3008/5008, Suzuki Jimny.
    - *D-SUV & E-SUV 7 chỗ cỡ lớn:* Mitsubishi Pajero Sport (68L), Mitsubishi Pajero (88L), Ford Everest (80L), Ford Explorer (70L), Hyundai Santa Fe (67L), Hyundai Palisade (71L), Toyota Fortuner (80L), Toyota Land Cruiser Prado (87L), Toyota Land Cruiser LC200/LC300 (110L), Mazda CX-8 (72L), Kia Sorento (67L), Isuzu mu-X (80L), Nissan Terra (78L), VinFast Lux SA2.0 (85L).
    - *MPV 7 - 16 chỗ:* Mitsubishi Xpander / Xpander Cross, Toyota Veloz Cross, Avanza Premio, Innova Cross / Innova, Honda BR-V, Hyundai Stargazer, Hyundai Custin, Kia Carnival / Sedona, Kia Carens, Suzuki XL7 / Hybrid, Suzuki Ertiga / Hybrid, Ford Transit 16 chỗ (80L), Hyundai Solati 16 chỗ (75L).
    - *Bán tải & Tải nhẹ:* Ford Ranger / Raptor, Mitsubishi Triton, Toyota Hilux, Isuzu D-Max, Nissan Navara, Mazda BT-50, Suzuki Super Carry / Carry Pro / Blind Van tải cóc.
    - *Sedan & Hatchback:* Toyota Vios, Wigo, Yaris, Corolla Altis, Camry, Hyundai Accent, Grand i10, Elantra, Honda City, Brio, Civic, Accord, Mazda 2, Mazda 3, Mazda 6, Kia Morning, Soluto, K3 / Cerato, K5 / Optima, Mitsubishi Attrage, Suzuki Swift, Ciaz, Nissan Almera / Sunny, VinFast Fadil, VinFast Lux A2.0.
    - *Xe sang thông dụng tại VN:* Mercedes-Benz C-Class (C200/C300), E-Class (E200/E300), GLC (GLC 200/300), BMW 3 Series (320i/330i), BMW 5 Series (520i/530i), Lexus RX (RX350/RX300/RX500h).
- **Tối ưu hóa tìm kiếm phương tiện:** Khử dấu tiếng Việt chuẩn xác, hỗ trợ tra cứu tên mở rộng, tìm kiếm theo các từ khóa viết tắt (`pg1`, `pg-1`, `pajero`, `ex`, `ab`, `cbr`, `r15`, `cx5`, `xpander`, `ranger`...). Xử lý từ khóa ngắn (<= 2 ký tự) theo ranh giới từ để loại bỏ hoàn toàn các kết quả khớp sai (như tìm `sh` không còn dính `mitsubishi`).

### Improved (Cải tiến giao diện & Trải nghiệm Mobile)

- **Tách Modal Thêm/Sửa xe chuyên biệt tối ưu Mobile UX:**
  - **Modal 1 (Danh sách xe):** Gọn gàng, chỉ hiển thị danh sách các xe hiện có, chuyển xe active, sửa/xóa và nút bấm to nổi bật `+ Thêm phương tiện mới`.
  - **Modal 2 (Thêm/Sửa xe độc lập):** Mở riêng biệt căn trên màn hình (`items-start pt-6`), khi bàn phím ảo của smartphone bật lên không che khuất ô nhập và danh sách gợi ý.
  - Tích hợp nút quay lại `←` ở góc trên để trở về danh sách xe thuận tiện.
  - Tự động điền đồng bộ Tên, Loại xe và Dung tích bình xăng khi chọn từ gợi ý/Quick chips, người dùng vẫn có thể linh hoạt tùy chỉnh lại số lít.
  - Tự động chuyển và kích hoạt ngay phương tiện vừa tạo.

## 🚀 [1.3.1] - 2026-09-06

### Added (Tính năng mới & Trải nghiệm)

- **Cơ sở dữ liệu xe phổ thông & Gợi ý dung tích bình xăng:** Tích hợp sẵn database offline gồm hơn 35 dòng xe máy (Honda, Yamaha, Piaggio/Vespa, Suzuki) và ô tô phổ thông tại Việt Nam kèm dung tích bình xăng chuẩn hãng.
- **Phân tách biến thể xe Winner / Winner X:** Hỗ trợ nhận diện chính xác cả Honda Winner 150 và Honda Winner X (đều 4.5L) qua tên gọi và từ khóa tìm kiếm (`aliases`).
- **Gợi ý tự động & Quick Chips 1 chạm:** Hàng nút bấm chọn nhanh các mẫu xe quốc dân (Vision, Air Blade, Lead, SH, Winner X, Exciter, Wave Alpha, Vios...) và dropdown tự động gợi ý khi gõ tên xe (hỗ trợ tiếng Việt có dấu, không dấu, phím `Esc`, tự động đóng khi chuyển ô nhập và nút xóa nhanh nội dung).
- **Tự động gợi ý đơn giá từ lần đổ gần nhất:** Tự động điền đơn giá từ lần đổ xăng trước của xe & loại nhiên liệu khi mở form thêm mới, giúp người dùng chỉ cần nhập Tổng tiền là tự ra Số lít.
- **Tính toán 3 chiều linh hoạt khi nhập nhiên liệu:** Hỗ trợ nhập 2 trường bất kỳ trong bộ 3 (Số lít, Đơn giá, Tổng tiền) để tự động tính trường còn lại theo cơ chế ưu tiên: Tổng tiền > Số lít > Đơn giá; 2 trường mới nhập gần nhất luôn được bảo lưu.
- **Nhập liệu số thập phân an toàn:** Hỗ trợ nhập cả dấu phẩy `,` và dấu chấm `.` (ví dụ `4,5` hoặc `4.5`), giữ nguyên ký tự khi gõ dở không gián đoạn con trỏ chuột.
- **Chuẩn hóa làm tròn:** Làm tròn số nguyên cho tiền tệ (VND) và 1 chữ số thập phân cho Số lít (`.toFixed(1)`).
- **Gợi ý trực quan trên Form (UI Hint):** Bổ sung chỉ dẫn trực quan hướng dẫn tính năng tính toán 3 chiều ngay dưới form nhập liệu.

### Fixed (Sửa lỗi)

- **Khắc phục triệt để lỗi không tự động chuyển sang xe mới tạo:** Giải quyết race condition trong `useEffect` quản lý xe hiện hành của `App.jsx`, đảm bảo ứng dụng lập tức chuyển sang và lưu trữ xe mới tạo làm phương tiện active.
- **Đồng bộ hiển thị phiên bản:** Cập nhật nhãn phiên bản ứng dụng trong tab Đồng bộ (`SyncBackup.jsx`) và `package.json` lên phiên bản v1.3.1.

## 🚀 [1.3.0] - 2026-07-27

### Fixed (Sửa lỗi quan trọng)

- **Khắc phục triệt để lỗi tự bật popup ngầm & kẹt ứng dụng ở Tab Đồng bộ:** Loại bỏ lệnh tự động gọi `refreshTokenSilently()` (`prompt: 'none'`) khi vừa vào Tab Đồng bộ lúc token 1 giờ đã hết hạn. Chuyển sang thẻ "Phiên đăng nhập đã hết hạn" tức thì (0ms) mà không bật bất kỳ popup ngầm nào, giúp ứng dụng hoạt động 100% mượt mà không bị treo hay giật lag.

## 🚀 [1.2.9] - 2026-07-26

### Improved (Cải tiến trải nghiệm đồng bộ)

- **Tự động điều chỉnh giao diện Tab Đồng bộ theo phiên Google:** Giữ thanh Header ở trên cùng luôn sạch sẽ, gọn gàng. Khi hết phiên đăng nhập (Expired Session), thẻ chính trong Tab Đồng bộ tự động đổi sang "Phiên đăng nhập đã hết hạn" kèm nút "Đăng nhập & Hợp nhất Google Drive" giúp đăng nhập lại và đồng bộ chỉ với 1 cú nhấp.

## 🚀 [1.2.8] - 2026-07-26

### Improved (Cải tiến giao diện & trải nghiệm)

- **Giao diện Header Sync Badge 2 dòng:** Thiết kế bố cục 2 dòng gọn gàng (Dòng 1: Trạng thái Đã Sync/Chưa Sync/Syncing; Dòng 2: Mốc thời gian tương đối hoặc cảnh báo), ngăn chặn 100% hiện tượng ngắt dòng ngẫu nhiên trên màn hình di động nhỏ.
- **Hệ thống định dạng mốc thời gian đa nấc:** Hỗ trợ tính thời gian tương đối linh hoạt dưới 60s (`vừa xong`), dưới 60m (`Xp trước`), dưới 24h (`Xh trước`), từ 1 đến 7 ngày (`X ngày trước`) và trên 7 ngày (`DD/MM`).

## 🚀 [1.2.7] - 2026-07-26

### Added (Thêm mới)

- **Sao Lưu Thủ Công Theo Yêu Cầu (On-Demand Manual Sync):** Loại bỏ hoàn toàn cơ chế tự động auto-backup ngầm để tránh gây phiền hà hoặc đòi hỏi popup đăng nhập lại liên tục; mặc định lưu trữ 100% Offline-First tại Local IndexedDB.
- **Hợp Nhất Dữ Liệu Thông Minh (Smart Data Merge):** Khi bấm nút "Sao lưu & Hợp nhất lên Google Drive", ứng dụng tự động đối chiếu, khử trùng lặp và gộp toàn bộ lịch sử đổ xăng, chi phí và thông tin xe từ cả Local và Cloud.
- **Chống Trùng Lặp Xe Theo Biển Số:** Chuẩn hóa biển số xe (`normalizePlate`), cảnh báo khi thêm xe trùng biển số và tự động gộp các xe trùng biển số trên Local và Cloud thành 1 phương tiện duy nhất.
- **Hợp Nhất Xe Khi Chỉnh Sửa & Xác Minh Odometer:** Khi sửa thông tin một xe có biển số trùng với xe đã có, ứng dụng kích hoạt luồng hợp nhất dữ liệu kèm kiểm tra tính hợp lệ của Odometer tăng dần theo thời gian.
- **Bộ Đếm Last Cloud Sync & Chỉ Báo Chưa Sync Trên Header:** Hiển thị mốc thời gian đồng bộ gần nhất ("Đã Sync (15p trước)") và tự động bật nhãn vàng nhấp nháy ("Chưa Sync (Có data mới)") khi có thay đổi chưa sao lưu. Chạm trực tiếp vào nhãn để mở nhanh tab Đồng bộ.

## 🚀 [1.2.6] - 2026-07-25

### Fixed (Sửa lỗi)

- Chuyển đổi tham số gia hạn token ngầm từ `prompt: ''` thành `prompt: 'none'` chuẩn theo quy định của Google Identity Services (GIS) SDK.
- Ngăn chặn 100% tình trạng Google SDK tự ý nảy cửa sổ Pop-up đòi đăng nhập sau 1 giờ hoạt động ngầm (nguyên nhân gây kích hoạt bộ chặn Pop-ups Blocked của trình duyệt Chrome).
- Tự động nhận và cập nhật Access Token ngầm trực tiếp vào `localStorage` mà không làm gián đoạn hay ảnh hưởng tới thao tác của người dùng trên màn hình.

## 🚀 [1.2.5] - 2026-07-25

### Fixed (Sửa lỗi & Tối ưu)

- Khắc phục triệt để lỗi thời gian duy trì phiên đăng nhập Google Sign-In bị quá ngắn (< 1 ngày).
- Tích hợp hàm bất đồng bộ `waitForGoogleSDK()` hỗ trợ kiên nhẫn chờ thư viện Google Identity Services (`window.google.accounts.oauth2`) sẵn sàng trước khi kiểm tra hoặc làm mới token, giải quyết hiện tượng xung đột khởi chạy (Race Condition) báo nhầm "Hết hạn phiên".
- Bổ sung **Cơ chế gia hạn ngầm chủ động (Proactive Background Token Refresh)** tự động đặt lịch làm mới token trước khi hết hạn 15 phút (mỗi 45 phút) trong quá trình người dùng sử dụng ứng dụng.
- Tự động thực hiện Silent Refresh ngầm khi mở lại ứng dụng sau 1 ngày (hoặc nhiều ngày), giúp người dùng luôn duy trì phiên làm việc liền mạch mà không phải bấm kết nối lại.

## 🚀 [1.2.4] - 2026-07-19

### Added (Thêm mới)

- Tự động kiểm tra và đồng bộ dữ liệu mới từ Google Drive (Auto-Pull) ngay khi mở ứng dụng hoặc khi thiết bị kết nối mạng lại.
- Thiết lập cơ chế **Chống spam yêu cầu (Anti-Spam Throttling)** bằng cách kiểm tra trạng thái tiến trình hiện hành (`isSyncingRef`) và giới hạn thời gian chạy tối đa 1 lần mỗi 10 giây (`lastSyncAttemptRef`), ngăn chặn tình trạng spam request lên API Google khi mạng chập chờn hoặc tải lại trang liên tục.

## 🚀 [1.2.3] - 2026-07-19

### Fixed (Sửa lỗi)

- Khắc phục triệt để lỗi mất trạng thái đăng nhập Google (đặc biệt là trên Android PWA sau một thời gian không sử dụng).
- Không tự động đăng xuất (logout) khi silent refresh thất bại vì các chính sách cookies chặn luồng ngầm trên thiết bị di động/localhost.
- Bổ sung giao diện "Phiên kết nối hết hạn" yêu cầu người dùng kết nối lại trực quan thay vì tự động xóa sạch session và đưa về trạng thái trắng.
- Tự động gợi ý cửa sổ đăng nhập lại khi người dùng nhấn "Sao lưu" hoặc "Khôi phục" trong khi session đã hết hạn, và tiếp tục chạy tác vụ ngay sau khi đăng nhập thành công.
- Tích hợp trạng thái hiển thị "Cần kết nối lại" trên thanh trạng thái đồng bộ Header.

## 🚀 [1.2.2] - 2026-07-17

### Fixed (Sửa lỗi)

- Sửa lỗi mất session đăng nhập Google khi chuyển đổi qua lại giữa các tab (hoặc khi component mount). Chỉ kích hoạt làm mới token ngầm `refreshTokenSilently` khi token cũ thực sự hết hạn hoặc không tồn tại.

## 🚀 [1.2.1] - 2026-07-17

### Added (Thêm mới)

- Tích hợp thư viện **Google Identity Services (GIS) SDK** để nâng cấp luồng đăng nhập Google.
- Hỗ trợ popup đăng nhập Google an toàn trực tiếp trên ứng dụng, không còn chuyển hướng toàn bộ trang web.
- Thêm tính năng **Tự động làm mới token ngầm (Silent Token Refresh)** trước mỗi lần đồng bộ hoặc khi ứng dụng khởi chạy nếu người dùng đã từng kết nối thành công trước đó (thông qua cờ `google_logged_in`).

### Changed (Thay đổi)

- Cập nhật hàm `isConnected()`, `getAccessToken()`, `backup()`, `restore()`, và `autoBackup()` để phối hợp đồng bộ với cơ chế tự động gia hạn token.

## 🚀 [1.2.0] - 2026-07-17

### Add (Thêm mới)

- Tích hợp **Tính năng Tự động đồng bộ Google Drive ngầm (Background Auto Sync)**: Tự động chạy sao lưu dữ liệu lên đám mây ở chế độ ngầm sau mỗi thao tác thêm, sửa hoặc xóa dữ liệu (xe máy/ô tô, đổ xăng, chi phí khác). Tự động trích xuất token đăng nhập tức thì ở cấp cao nhất (`App.jsx`) và tự động kiểm tra/đồng bộ ngay sau khi người dùng đăng nhập thành công.
- Thêm cơ chế **Tự động thử lại (Retry) thông minh**: Khi mất kết nối hoặc lỗi API, hệ thống sẽ tự động thử lại sau mỗi 10 giây hoặc ngay khi có kết nối mạng trở lại (sự kiện `online`) hoặc khi mở lại ứng dụng.
- Tích hợp cờ trạng thái chưa đồng bộ `google_drive_unsynced_changes` giúp lưu giữ các thay đổi cục bộ và tự động đồng bộ khi online trở lại.
- Thiết kế **Chỉ báo đồng bộ động (Dynamic Sync Badge)** sinh động ngoài Header:
  - Khi bắt đầu sync ngầm, biểu tượng Wifi online đổi thành biểu tượng 2 mũi tên xoay màu vàng (`RefreshCw` animate-spin) trong tối thiểu 1 giây.
  - Khi sync thành công, hiển thị biểu tượng đám mây kèm dấu check xanh (`Check`) trong 3 giây để thông báo trực quan trước khi đưa về trạng thái bình thường.
  - Khi sync lỗi, hiển thị biểu tượng đám mây kèm dấu `X` đỏ ("Lỗi Sync").
- Thiết lập cơ chế **Giải quyết Xung đột dữ liệu (Conflict Resolution)**:
  - So sánh `timestamp` của bản sao lưu đám mây với thiết bị local trước khi đồng bộ để phát hiện xung đột nếu người dùng dùng nhiều thiết bị.
  - Tự động tải bản mới từ đám mây xuống local (Auto-Restore) nếu local không có sửa đổi nào mới (thiết bị mới đăng nhập).
  - Hiển thị Modal Popup trực quan để người dùng xác nhận lựa chọn giữ bản Đám mây (ghi đè local) hoặc giữ bản Thiết bị (ghi đè đám mây) khi xảy ra xung đột thực sự.

### Changed (Thay đổi)

- Mở rộng tab Đồng bộ (`SyncBackup.jsx`): Bổ sung dòng hiển thị thời gian đồng bộ thành công gần nhất ("Đồng bộ lần cuối: DD/MM/YYYY HH:mm:ss") được cập nhật thời gian thực.
- Sử dụng chung hàm helper `importToDB()` được đóng gói tại `src/services/googleDrive.js` giúp làm sạch mã nguồn và đồng nhất quy trình nhập dữ liệu Dexie.

## 🚀 [1.1.4] - 2026-07-13

### Fixed (Sửa lỗi)

- Khắc phục lỗi chồng lấn giao diện (overlapping) khi hiển thị PWA Install Banner và PWA Update Toast/Offline Ready Toast cùng lúc tại `fixed bottom-[74px]`. Banner cài đặt sẽ tự động ẩn đi để ưu tiên hiển thị thông báo cập nhật quan trọng hơn.
- Tắt độ mờ (opacity) nền cho cả hai banner bằng cách chuyển màu nền từ bán trong suốt (`bg-slate-900/98`) thành màu đặc hoàn toàn (`bg-slate-900`), ngăn ngừa việc lộ nội dung rối mắt ở phía dưới khi chồng xếp.
- Khắc phục lỗi PWA Desktop Icon hiển thị chữ "X" mặc định bằng cách cấu hình kích thước icons chuẩn trong Web App Manifest.

### Changed (Thay đổi)

- Tối ưu hóa hiệu năng tải logo và favicon ban đầu bằng cách tạo các asset có độ phân giải thấp và dung lượng cực nhẹ từ ảnh gốc `Icon1.png` (nặng 1.7 MB):
  - [icon-128.png](file:///d:/AI-Fuel-Tracker/public/icon-128.png): kích thước 128x128px, dung lượng ~38 KB, dùng cho logo trong ứng dụng (Header).
  - [favicon-32.png](file:///d:/AI-Fuel-Tracker/public/favicon-32.png): kích thước 32x32px, dung lượng ~3.4 KB, dùng làm favicon cho trình duyệt.
  - [icon-192.png](file:///d:/AI-Fuel-Tracker/public/icon-192.png): kích thước 192x192px, dung lượng ~81 KB, dùng làm icon chuẩn của PWA.
  - [icon-512.png](file:///d:/AI-Fuel-Tracker/public/icon-512.png): kích thước 512x512px, dung lượng ~595 KB, dùng làm icon chuẩn của PWA.
- Cập nhật cấu hình PWA `includeAssets` trong `vite.config.js` để đưa tất cả các phiên bản icon mới vào danh sách precache tải ngoại tuyến của Service Worker.
- Thay đổi nhãn tiêu đề phụ trong Header từ "Offline-First App" sang "By ĐPNE03" để ghi nhận thông tin nhóm phát triển.

## 🚀 [1.1.3] - 2026-07-13

### Changed (Thay đổi)

- Đồng bộ và cập nhật hệ thống tài liệu hướng dẫn tại thư mục `docs/`:
  - [deployment.md](file:///d:/AI-Fuel-Tracker/docs/deployment.md): Bổ sung lưu ý về cơ chế nạp Client ID mặc định tự động khi deploy qua GitHub Actions.
  - [security.md](file:///d:/AI-Fuel-Tracker/docs/security.md): Làm rõ tính an toàn và bảo mật của việc thiết lập Client ID mặc định fallback (kết hợp với cơ chế Authorized Origins và Redirect URIs khóa miền).

## 🚀 [1.1.2] - 2026-07-13

### Fixed (Sửa lỗi)

- Cấu hình giá trị Client ID mặc định làm fallback cho biến `CLIENT_ID` trong `googleDriveService`. Việc này giải quyết lỗi trống biến cấu hình khi ứng dụng được tự động build và deploy từ GitHub Actions (môi trường không lưu trữ file `.env` vì lý do bảo mật).

## 🚀 [1.1.1] - 2026-07-13

### Add (Thêm mới)

- Thêm phần thông báo hướng dẫn xin cấp quyền truy cập (Access Instruction) khi trạng thái chưa kết nối Google Drive, bao gồm hộp thông tin chi tiết và nút "Gửi Email đăng ký" thông minh qua liên kết `mailto:dpn.e103a@gmail.com`.

### Changed (Thay đổi)

- Tối ưu hóa cơ chế dọn dẹp bộ nhớ đệm xác thực: Khi token Google Drive hết hạn, hệ thống sẽ phát tín hiệu đồng bộ bằng sự kiện tùy biến (`CustomEvent` mang tên `google-drive-logout`) giúp giao diện tự động chuyển trạng thái về "Chưa kết nối đám mây" ngay lập tức.

### Fixed (Sửa lỗi)

- Khắc phục nguy cơ crash ứng dụng do lỗi phản hồi mạng bằng hàm helper an toàn `parseErrorResponse`, đọc dữ liệu thô dạng văn bản (`text()`) trước khi parse JSON từ Google Drive API.

## 🚀 [1.1.0] - 2026-07-13

### Add (Thêm mới)

- Tích hợp **Popup Thông báo cập nhật PWA chủ động** (PWA Update Prompt): Tự động phát hiện phiên bản mới nhất trên server và hiển thị Toast nổi bật hỏi người dùng nhấp cập nhật tức thì.
- Thêm trường **Dung tích bình xăng (Lít)** khi tạo xe mới và bổ sung tính năng **Chỉnh sửa thông tin xe (Sửa xe)** ngay tại Modal quản lý phương tiện để cập nhật thông số an toàn, giữ nguyên vẹn dữ liệu lịch sử liên kết.
- Tích hợp hệ thống **Cảnh báo nhập liệu thông minh thời gian thực**:
  - Cảnh báo lượng xăng đổ vượt quá dung tích bình xăng thực tế của xe.
  - Cảnh báo quãng đường di chuyển giữa 2 lần đổ quá dài, tự động tính toán ngưỡng thích ứng dựa trên loại xe và dung tích bình xăng.
  - Cảnh báo chỉ số Odometer bị đảo lộn trình tự thời gian (nhập nhầm ODO).
  - Đánh dấu **Nhãn cảnh báo màu cam ⚠️** kèm lý do cụ thể trực tiếp bên cạnh dòng lịch sử bị cảnh báo.
- Thiết lập **Floating PWA Install Banner** thông minh: Tự động nhận diện thiết bị Android/Desktop để hiện nút cài đặt trực tiếp, nhận diện iOS để hướng dẫn nút Share Safari, kiểm tra trạng thái Standalone để tránh làm phiền và hỗ trợ cơ chế Snooze ẩn banner 7 ngày nếu bị đóng.

### Changed (Thay đổi)

- **Đồng bộ hóa Xe hiện hành**: Tên xe và icon loại xe (Xe máy `Bike` / Ô tô `Car`) hiển thị linh hoạt ngoài Header và lưu trữ ghi nhớ qua `localStorage`.
- **Bộ lọc đa phương tiện**: Toàn bộ đồ thị, phân tích chi tiêu trên Dashboard và danh sách Lịch sử đổ xăng / Chi phí khác sẽ được lọc hiển thị chính xác theo xe hiện hành đang chọn.
- **Thay đổi biểu tượng tiền tệ**: Đổi toàn bộ icon Dollar (`DollarSign`) cũ sang biểu tượng xấp đồng xu xếp chồng (`Coins`) tăng tính thẩm mỹ và thân thiện với tiền tệ Việt Nam.
- **Tối ưu hóa UI cuộn trang**: Chuyển đổi nền của Header và Bottom Tabbar sang màu đặc (**Solid bg-slate-900** 100%) để triệt tiêu lỗi chồng chữ khi cuộn trang dài.
- Tự động dọn dẹp xe mẫu "Honda Vision" mặc định và các dữ liệu liên kết mẫu khi người dùng thêm chiếc xe cá nhân thật đầu tiên.

### Fixed (Sửa lỗi)

- **Khắc phục lỗ hổng bảo mật**: Gỡ bỏ tệp tin cấu hình môi trường `.env` khỏi bộ nhớ đệm Git Tracking và thêm vào `.gitignore` để tránh rò rỉ Client ID khi repository chuyển sang chế độ Public.

## 🚀 [1.0.0] - 2026-07-13

### Add (Thêm mới)

- Khởi tạo dự án quản lý chi phí nhiên liệu **Xăng Xe** PWA Offline-First sử dụng React (Vite), Tailwind CSS và Dexie.js (IndexedDB).
- Thiết lập tính năng sao lưu và khôi phục dữ liệu tự động tích hợp **Google Drive API (AppData ẩn)** bảo mật cao.
- Thêm 2 nút hành động nhanh (Quick Action Buttons) trên trang chủ Dashboard để chuyển nhanh sang form Đổ xăng / Chi phí.
- Bổ sung dropdown lựa chọn Loại xăng (E10 Ron 95, E5 Ron 92, Diesel) và lưu trữ cùng lịch sử đổ xăng.
- Hỗ trợ tải ảnh/chụp ảnh biên lai chi phí trực tiếp qua Camera điện thoại, tự động nén kích thước bằng Canvas để lưu trữ IndexedDB tối ưu.
- Thiết kế nút tùy chỉnh và Native Datepicker ẩn, định dạng hiển thị ngày tiếng Việt chuẩn `DD/MM/YYYY`.

### Changed (Thay đổi)

- Đổi tên ứng dụng thành **Xăng Xe** và tích hợp logo PWA chính thức `Icon1.png`.
- Ưu tiên hiển thị danh sách Lịch sử lên đầu trang; thiết lập Form nhập liệu ở trạng thái thu gọn (Collapsible Form) giúp giao diện di động gọn gàng.
- Thay thế biểu đồ giá xăng bằng biểu đồ hiệu suất trung bình **km/L** trực quan.
- Chuyển đổi tông màu chủ đạo của menu Chi phí sang màu đỏ/cam để phân biệt trực quan với màu xanh lá của menu Đổ xăng.
- Cấu hình độ rộng container co giãn responsive (`w-full max-w-md sm:max-w-xl md:max-w-2xl mx-auto`) để giao diện hiển thị đẹp mắt trên cả mobile, tablet và desktop.

### Fixed (Sửa lỗi)

- Sửa lỗi đè Icon (Overlap) trong các ô nhập liệu bằng cách ép lề lách đè CSS class.
- Khắc phục lỗi `400 Bad Request` khi gọi Google Drive API bằng cách mã hóa URL (URL encoded) và cấu hình chuẩn cú pháp tìm kiếm `'appDataFolder' in parents`.
- Tích hợp Terser minify loại bỏ toàn bộ `console.log` và `debugger` trong bản đóng gói phát hành.
