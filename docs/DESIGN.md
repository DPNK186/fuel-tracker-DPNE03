---
name: Xăng Xe (AI Fuel Tracker)
description: Dark-first, offline-first personal vehicle fuel & expense PWA with Lime Green precision accents
colors:
  bg-canvas: "#0b0f19"
  bg-surface: "#111827"
  bg-surface-elevated: "#182235"
  bg-input: "#0d1322"
  border-subtle: "#1e293b"
  border-strong: "#334155"
  text-primary: "#f8fafc"
  text-secondary: "#cbd5e1"
  text-muted: "#94a3b8"
  brand-lime: "#a3e635"
  brand-lime-hover: "#bef264"
  brand-lime-deep: "#65a30d"
  on-brand: "#020617"
  semantic-expense: "#fb7185"
  semantic-expense-bg: "#4c0519"
  semantic-info: "#38bdf8"
  semantic-warning: "#fbbf24"
  semantic-danger: "#f43f5e"
typography:
  display:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\" 1, \"lnum\" 1"
  headline:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.02em"
  numeric-kpi:
    fontFamily: "Outfit, system-ui, -apple-system, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
    fontFeature: "\"tnum\" 1, \"lnum\" 1"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  card-surface:
    backgroundColor: "{colors.bg-surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.xl}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.bg-input}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    height: "46px"
    padding: "10px 14px"
  button-primary:
    backgroundColor: "{colors.brand-lime}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "12px 18px"
  button-primary-hover:
    backgroundColor: "{colors.brand-lime-hover}"
    textColor: "{colors.on-brand}"
  button-expense:
    backgroundColor: "{colors.semantic-expense}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "12px 18px"
  button-secondary:
    backgroundColor: "{colors.bg-surface-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "10px 16px"
  icon-button:
    backgroundColor: "{colors.bg-surface-elevated}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    size: "44px"
---

# Hệ Thống Thiết Kế & Kế Hoạch Nâng Cấp UI — Xăng Xe (AI Fuel Tracker)

> Tài liệu này được xây dựng từ kết quả kiểm toán trực tiếp mã nguồn (`src/App.jsx`, `src/index.css`, `tailwind.config.js`, `Dashboard.jsx`, `RefuelingForm.jsx`, `ExpenseForm.jsx`, `SyncBackup.jsx`, `OdoScannerModal.jsx`) theo chuẩn **UI/UX Pro Max** và **Impeccable (Operate Mode)**.

---

## 1. Báo Cáo Kiểm Toán Giao Diện Hiện Tại (UI/UX Technical Audit)

### Audit Health Score

| # | Hạng mục (Dimension) | Điểm | Phát hiện cốt lõi |
| :--- | :--- | :---: | :--- |
| 1 | **Accessibility (WCAG AA)** | **2 / 4** | Nhiều chữ phụ `text-slate-500` (~3.9:1) và CTA chữ trắng trên nền `emerald-500`/`brand-500` (~2.4:1) không đạt 4.5:1; thiếu `prefers-reduced-motion`; nhiều chữ `9px–10px`. |
| 2 | **Performance** | **3 / 4** | Bundle gọn, lazy-load `tesseract.js` tốt; nhưng `backdrop-filter: blur(20px)` lặp lại trên mọi thẻ `.glass-card` gây nặng GPU trên điện thoại tầm trung. |
| 3 | **Theming & Consistency** | **2 / 4** | Lệch màu thương hiệu giữa Logo Lime (`#a3e635`) và `brand-500` (`#22c55e`), trộn 4 accent (`brand`, `emerald`, `sky`, `rose`); 4 lớp nền dark chưa quy về CSS variables. |
| 4 | **Responsive & Touch** | **3 / 4** | Bố cục mobile-first tốt; nhưng nút Sửa/Xóa (`26×26px`) và nút Đóng modal nhỏ hơn chuẩn chạm `44×44px`; có các class Tailwind không tồn tại (`text-md`, `w-5.5`, `active:scale-98`, `bg-slate-750`). |
| 5 | **Implementation Integrity** | **2.5 / 4** | Thiếu `tabular-nums` cho toàn bộ số liệu KPI/ODO/tiền; dùng `font-black` (900) khi font Outfit chỉ load tới 700 (faux-bold); dính markdown thô `**Chia sẻ**` ở banner iOS; trộn emoji với Lucide SVG. |
| **Tổng** | **Audit Health Score** | **12.5 / 20** | **Acceptable — Cần chuẩn hóa hệ thống tokens & độ tương phản WCAG AA** |

### Chi Tiết Các Lỗi Ưu Tiên (P1–P2)

- **[P1] Tương phản CTA chính không đạt WCAG AA (`2.4:1 < 4.5:1`)**
  - **Vị trí:** `Dashboard.jsx:187,244`, `RefuelingForm.jsx:558,569`, `SyncBackup.jsx:370,438` (`text-white` trên `from-brand-500`/`emerald-500`).
  - **Khắc phục:** Chuyển CTA chính sang nền **Lime `#a3e635`** + chữ tối **`#020617`** (tỷ lệ tương phản **13.5:1 — đạt chuẩn AAA**!).
- **[P1] Chữ phụ `text-slate-500` & cỡ chữ `9px–10px` khó đọc ngoài trời (khi đứng ở cây xăng)**
  - **Vị trí:** `Dashboard.jsx:269,284,299,314`, `App.jsx:499,509,520,650`, `RefuelingForm.jsx:634,641`, `ExpenseForm.jsx:346`.
  - **Khắc phục:** Nâng toàn bộ chữ phụ tối thiểu lên **`text-slate-400` (`#94a3b8`, tỷ lệ ~6.4:1 trên `#111827`)**, cấm `text-slate-500` cho văn bản cần đọc; đặt cỡ chữ sàn là **`12px` (`text-xs`)** cho nội dung/caption (chỉ cho phép `11px` ở badge viết hoa ngắn).
- **[P1] Thiếu `tabular-nums` & Faux-bold trên số liệu KPI / Tiền / ODO**
  - **Vị trí:** `Dashboard.jsx:266-313`, `RefuelingForm.jsx:595,623-625`, `ExpenseForm.jsx:338,343`.
  - **Khắc phục:** Áp dụng utility `.num-tabular` (`font-variant-numeric: tabular-nums lining-nums`) cho mọi số liệu; bổ sung weight `800` cho Google Font `Outfit` hoặc chuẩn hóa KPI dùng `font-bold` (700).
- **[P1] Vùng chạm mobile < 44×44px & lỗi tương tác A11y**
  - **Vị trí:** Nút Sửa/Xóa (`ExpenseForm.jsx:364-377`, `RefuelingForm.jsx:648-661`), nút Đóng modal, thẻ onboarding `<div onClick>` (`Dashboard.jsx:201`).
  - **Khắc phục:** Đảm bảo mọi nút tương tác đạt tối thiểu `min-h-[44px] min-w-[44px]` (hoặc `h-10 w-10` kèm khoảng cách `gap-2` đạt chuẩn SC 2.5.8), đổi `<div onClick>` thành `<button>`, bổ sung `aria-label` cho mọi nút chỉ có icon.
- **[P2] Lỗi class Tailwind không hợp lệ & chuỗi Markdown thô trong JSX**
  - **Vị trí:** `App.jsx:480` (`text-md`), `App.jsx:582` (`**Chia sẻ 📤**`), `App.jsx:635` (`hover:bg-slate-750`), `App.jsx:653` (`w-5.5 h-5.5`), `Dashboard.jsx:203` (`active:scale-98`).
  - **Khắc phục:** Thay bằng class hợp lệ (`text-base`, `w-5 h-5`, `active:scale-[0.98]`, `hover:bg-slate-700`, `<strong>Chia sẻ</strong>`).
- **[P2] Thiếu `@media (prefers-reduced-motion: reduce)` & trộn Emoji với Lucide icon**
  - **Vị trí:** `src/index.css`, `App.jsx:578,613`, `RefuelingForm.jsx:515,642`, `SyncBackup.jsx:426`.
  - **Khắc phục:** Bổ sung quy tắc giảm chuyển động trong `src/index.css`, thay emoji bằng icon `lucide-react` đồng bộ.

---

## Overview

**Xăng Xe** hoạt động ở chế độ **Operate Mode** (ứng dụng tiện ích tác vụ nhanh trên điện thoại, thường sử dụng ngay tại trạm xăng dưới ánh nắng ngoài trời hoặc trong hầm gửi xe tối). Mọi quyết định thiết kế ưu tiên:
1. **Đọc lướt siêu nhanh (High-contrast Scanability):** Số ODO, tổng tiền và hiệu suất `km/L` nổi bật ngay lập tức với `tabular-nums` và tương phản WCAG AA/AAA.
2. **Thao tác một tay (Thumb-first Ergonomics):** Nút hành động chính cao tối thiểu `48px`, vùng chạm tối thiểu `44×44px`, thanh điều hướng 4 mục gọn ở đáy màn hình.
3. **Đồng nhất bản sắc Lime Green:** Neo toàn bộ màu nhấn chính về tông **Lime `#a3e635`** khớp 100% với Logo *Fuel Gauge Drop*.

---

## Colors

### Hệ thống CSS Custom Properties (`src/index.css`)

```css
:root {
  /* Surface Hierarchy (Tonal Layering — không cần đổ bóng nặng) */
  --bg-canvas: #0b0f19;           /* Nền sâu nhất của app */
  --bg-surface: #111827;          /* Thẻ nội dung (Card), Header, Bottom Nav */
  --bg-surface-elevated: #182235; /* Nút phụ, chip, hover state, modal nổi */
  --bg-input: #0d1322;            /* Ô nhập liệu (chìm nhẹ dưới card) */

  /* Borders */
  --border-subtle: #1e293b;       /* Viền thẻ & đường phân cách mặc định */
  --border-strong: #334155;       /* Viền hover / active / input focus */

  /* Text (Tất cả đều đạt WCAG AA >= 4.5:1 trên --bg-surface #111827) */
  --text-primary: #f8fafc;        /* 16.8:1 (AAA) — Tiêu đề, số KPI, nội dung chính */
  --text-secondary: #cbd5e1;      /* 11.4:1 (AAA) — Nội dung phụ, nhãn form */
  --text-muted: #94a3b8;          /* 6.4:1  (AA+) — Ngày tháng, chú thích, tab inactive */

  /* Brand & Semantic Accents */
  --brand-primary: #a3e635;       /* Lime 400 — Màu nhận diện chính (khớp Logo) */
  --brand-primary-hover: #bef264; /* Lime 300 — Trạng thái hover */
  --brand-primary-muted: rgba(163, 230, 53, 0.14); /* Nền badge / icon box */
  --on-brand: #020617;            /* 13.5:1 (AAA) trên #a3e635 — Chữ trên nút chính */

  --semantic-expense: #fb7185;    /* Rose 400 — Nhấn riêng cho phân hệ Chi phí */
  --semantic-expense-muted: rgba(251, 113, 133, 0.14);
  --semantic-info: #38bdf8;       /* Sky 400 — AI Gemini, Đồng bộ Cloud */
  --semantic-warning: #fbbf24;    /* Amber 400 — Cảnh báo ODO, chưa đồng bộ */
  --semantic-danger: #f43f5e;     /* Rose 500 — Xóa dữ liệu, lỗi nghiêm trọng */
}
```

### Bảng Kiểm Chứng Tương Phản WCAG AA

| Cặp Màu (Chữ / Nền) | Tỷ lệ tương phản | Chuẩn WCAG | Ứng dụng |
| :--- | :---: | :---: | :--- |
| `#f8fafc` trên `#111827` | **16.8 : 1** | AAA | Tiêu đề, giá trị KPI, nội dung chính |
| `#cbd5e1` trên `#111827` | **11.4 : 1** | AAA | Label form, chi tiết bản ghi |
| `#94a3b8` trên `#111827` | **6.4 : 1** | AA+ | Chú thích, ngày tháng, tab chưa chọn |
| `#020617` trên `#a3e635` | **13.5 : 1** | AAA | Chữ trên nút CTA chính (Đổ xăng, Lưu, Quét ODO) |
| `#020617` trên `#fb7185` | **6.9 : 1** | AA+ | Chữ trên nút CTA Chi phí |
| `#a3e635` trên `#111827` | **12.1 : 1** | AAA | Tab active, nhãn hiệu suất km/L, icon nhấn |

---

## Typography

- **Font duy nhất:** `Outfit` (load đủ `400;500;600;700;800` với `display=swap`), fallback `system-ui, -apple-system, sans-serif`.
- **Quy tắc `tabular-nums` bắt buộc:**
  - Mọi con số đo lường (Tổng chi phí, ODO km, số lít, đơn giá, hiệu suất `km/L`, phần trăm `%`, ngày `DD/MM/YYYY`) **bắt buộc** dùng class `.num-tabular` (`font-variant-numeric: tabular-nums lining-nums`).
- **Thang kiểu chữ (Type Scale — không dùng chữ < 11px):**

| Vai trò | Class Tailwind | Kích thước / Line-height | Weight | Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| **KPI Hero** | `text-2xl font-bold num-tabular tracking-tight` | `24px / 28px` | 700 | Tổng chi phí, Hiệu suất trung bình |
| **KPI Card** | `text-xl font-bold num-tabular tracking-tight` | `20px / 24px` | 700 | 4 thẻ thống kê Dashboard |
| **Page / Modal Title** | `text-lg font-bold tracking-tight` | `18px / 24px` | 700 | Tiêu đề form & modal |
| **Section Title** | `text-sm font-semibold uppercase tracking-wider` | `14px / 20px` | 600 | Tiêu đề thẻ danh sách, biểu đồ |
| **Body / Input** | `text-sm leading-relaxed` | `14px / 21px` | 400–500 | Nội dung bản ghi, input (16px trên iOS để tránh auto-zoom khi focus) |
| **Label / Caption** | `text-xs font-medium` | `12px / 16px` | 500–600 | Nhãn input, ngày tháng, tab label |
| **Micro Badge** | `text-[11px] font-semibold` | `11px / 14px` | 600 | Chỉ dùng cho pill ngắn (Đầy bình, Gemini AI) |

---

## Layout

- **Khung ứng dụng (Mobile-first Shell):** `max-w-md sm:max-w-xl md:max-w-2xl mx-auto`, padding ngang thống nhất `px-4` (`16px`).
- **Nhịp khoảng cách (4px Grid):**
  - Khoảng cách giữa các Section / Card lớn: `space-y-4` (`16px`) hoặc `space-y-5` (`20px`).
  - Khoảng cách giữa các cột trong Grid 2 cột: `gap-3` (`12px`) trên mobile, `sm:gap-4` (`16px`) trên tablet.
  - Padding nội bộ Card: `p-4 sm:p-5` (`16px–20px`).
  - Vùng đệm đáy cho Bottom Tabbar: `pb-24` (`96px`) kết hợp `env(safe-area-inset-bottom)`.
- **Touch Targets:** Mọi phần tử bấm được phải có kích thước tối thiểu `44×44px` (`min-h-[44px] min-w-[44px]`).

---

## Elevation & Depth

- **Tonal Layering thay vì Heavy Glass Blur:**
  - Chuyển `.surface-card` từ `backdrop-filter: blur(20px)` nặng GPU sang **phân tầng sắc độ phẳng kết hợp viền rõ** (`bg-[var(--bg-surface)] border border-[var(--border-subtle)]`).
  - Chỉ giữ `backdrop-blur-sm` cho lớp nền phủ Modal (`bg-black/80 backdrop-blur-sm`) và Header dính (`bg-slate-950/90 backdrop-blur-md`).

---

## Shapes

- **Hệ thống Bo góc nhất quán:**
  - Card lớn & Modal: `rounded-3xl` (`24px`)
  - Button CTA chính & Input lớn: `rounded-2xl` (`16px`)
  - Input form, Nút phụ, Badge trạng thái: `rounded-xl` (`12px`)
  - Chip nhỏ / Tag: `rounded-lg` (`8px`) hoặc `rounded-full`

---

## Components

### Bộ Component Classes Đề Xuất (`src/index.css` — `@layer components`)

| Class | Mục đích | Đặc tả cốt lõi |
| :--- | :--- | :--- |
| `.surface-card` | Thay thế dần `.glass-card` | `bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl shadow-sm` |
| `.field-input` | Thay thế `.glass-input` | `bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl min-h-[46px] px-3.5 text-base sm:text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-lime-400 focus:ring-2 focus:ring-lime-400/20` |
| `.btn-primary` | CTA chính (Đổ xăng, Lưu, Đồng bộ) | `min-h-[48px] px-4 rounded-2xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-bold shadow-lg shadow-lime-400/15 active:scale-[0.98] transition` |
| `.btn-expense` | CTA phân hệ Chi phí | `min-h-[48px] px-4 rounded-2xl bg-rose-400 hover:bg-rose-300 text-slate-950 font-bold shadow-lg shadow-rose-400/15 active:scale-[0.98] transition` |
| `.btn-secondary` | Nút phụ (Hủy, Khôi phục, Xuất file) | `min-h-[44px] px-4 rounded-xl bg-[var(--bg-surface-elevated)] hover:bg-slate-700 border border-[var(--border-strong)] text-slate-100 font-semibold active:scale-[0.98] transition` |
| `.btn-icon` | Nút icon (Sửa, Xóa, Đóng, Quét ODO) | `inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:ring-2 focus-visible:ring-lime-400 transition` |
| `.num-tabular` | Mọi con số đo lường | `font-variant-numeric: tabular-nums lining-nums` |

---

## Do's and Don'ts

- **NÊN (Do):**
  - Dùng nền **Lime `#a3e635`** kết hợp chữ tối **`#020617`** cho CTA chính (tương phản 13.5:1, cực rõ khi nhìn dưới nắng ở cây xăng).
  - Bật `.num-tabular` cho tất cả KPI, tiền VND, chỉ số ODO và `km/L`.
  - Dùng `text-base` (`16px`) cho `<input>` trên mobile để ngăn Safari iOS tự phóng to trang khi focus.
  - Luôn gắn `aria-label` cho nút chỉ có icon và dùng `<button>` thật cho mọi phần tử tương tác.
  - Hỗ trợ `@media (prefers-reduced-motion: reduce)` tắt `animate-pulse` và rút ngắn transition cho người nhạy cảm chuyển động.
- **KHÔNG NÊN (Don't):**
  - Không dùng `text-slate-500` cho chữ nhỏ trên nền tối (dưới chuẩn WCAG AA 4.5:1).
  - Không dùng `text-white` trên nền sáng (`lime-400`, `emerald-500`, `brand-500`).
  - Không dùng cỡ chữ `text-[9px]` hoặc `text-[10px]` cho thông tin quan trọng.
  - Không dùng Emoji (`💡`, `⚠️`, `📲`) thay cho icon SVG Lucide trong giao diện chính.
  - Không viết class không tồn tại trong Tailwind (`text-md`, `w-5.5`, `bg-slate-750`, `active:scale-98`).

---

## 2. Lộ Trình Triển Khai Nâng Cấp Giao Diện (Implementation Roadmap)

| Pha | Phạm vi tệp tin | Mục tiêu cụ thể |
| :--- | :--- | :--- |
| **Pha 1: Nền tảng Tokens & CSS** | `tailwind.config.js`, `src/index.css` | Đồng bộ màu `brand` sang bảng Lime (`#a3e635`), định nghĩa CSS variables `:root`, thêm `.surface-card`, `.field-input`, `.btn-primary`, `.btn-expense`, `.btn-icon`, `.num-tabular`, load `Outfit` weight `800`, thêm `@media (prefers-reduced-motion: reduce)`. |
| **Pha 2: Shell, Navigation & A11y** | `src/App.jsx` | Sửa các class Tailwind lỗi (`text-md`, `w-5.5`, `bg-slate-750`), sửa markdown thô `**Chia sẻ**` ở iOS banner, nâng tương phản tabbar & header sync badge (`text-slate-400`, cỡ ≥ 11–12px), thay emoji bằng Lucide icons, chuẩn hóa vùng chạm `44px`. |
| **Pha 3: Dashboard & Data Viz** | `src/components/Dashboard.jsx` | Áp dụng `.num-tabular` cho 4 thẻ KPI & phân tích chi tiêu, chuyển CTA sang `.btn-primary` / `.btn-expense` (đạt AAA), đổi màu đường biểu đồ SVG sang Lime `#a3e635` & thanh chi phí khác sang Rose `#fb7185` cho đồng nhất, đổi onboarding `<div onClick>` thành `<button>`. |
| **Pha 4: Forms & Sync Polish** | `RefuelingForm.jsx`, `ExpenseForm.jsx`, `SyncBackup.jsx`, `OdoScannerModal.jsx` | Nâng vùng chạm nút Sửa/Xóa lên `44×44px` + `aria-label`, áp dụng `.num-tabular` cho lịch sử đổ xăng/chi phí, nâng chữ phụ từ `text-slate-500` lên `text-slate-400`, thống nhất CTA & trạng thái focus-visible. |
