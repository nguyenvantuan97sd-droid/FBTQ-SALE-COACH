# FBTQ Sales Coach — Mã nguồn & cấu hình tái triển khai

Ứng dụng web nội bộ đào tạo và luyện tư vấn Telesale của Media FBTQ.
Bản đang chạy: https://fbtq-sales-coach.pages.dev

Gói này đủ để dựng lại toàn bộ ứng dụng từ đầu trên một tài khoản Firebase + Cloudflare (hoặc Netlify) mới.
**Không chứa bất kỳ khóa bí mật nào.** OpenAI API key chỉ đặt trên máy chủ (biến môi trường), không có trong mã.

---

## 1. Kiến trúc

```
Trình duyệt (index.html — 1 file, HTML/CSS/JS thuần)
   │  Firebase Auth (email công ty @mediafbtq.com, đã xác minh)
   │  Firestore (dữ liệu: users, results, leaderboard, videos, kb, notices, phrases, duels, notes, invites, cert_cfg)
   │
   └─► Hàm máy chủ (Cloudflare Pages Functions / Netlify Functions)
         POST /api/ai          → OpenAI Chat Completions (khách ảo, chấm điểm, phân tích)
         POST /api/realtime    → cấp khóa tạm 2 phút cho gọi thoại WebRTC (OpenAI Realtime)
         POST /api/transcribe  → chuyển file ghi âm thành chữ (OpenAI Speech-to-Text)
       Mỗi hàm kiểm tra Firebase ID token (email công ty đã xác minh) trước khi gọi OpenAI.
```

## 2. Cấu trúc thư mục

| Thư mục / file | Nội dung |
|---|---|
| `site/index.original.html` | Bản gốc của app (giao diện, logic luyện tập, dữ liệu tài liệu đào tạo). |
| `site/*.js`, `site/*.css` | Các lớp nâng cấp, mỗi tính năng 1 cặp file (xem mục 6). |
| `phase2/` | Lớp giao diện & trải nghiệm giai đoạn 2. |
| `site/build.py` | Ghép bản gốc + các lớp → `site/index.html`. `spelling.py` sửa chính tả tài liệu, `darkgen.py` sinh giao diện tối. |
| `cloudflare/` | Bản triển khai Cloudflare Pages: `public/` (web tĩnh), `functions/api/` (hàm máy chủ), `lib/ai.mjs` (mã máy chủ dùng chung), `wrangler.toml`, `CAP-NHAT-WEB.bat`, kiểm thử `*.test.mjs`. |
| `netlify/` | Bản triển khai thay thế trên Netlify (cùng mã máy chủ). |
| `firestore.rules` | Luật bảo mật Firestore (phân quyền Nhân viên / Quản lý). |
| `.env.example` | Danh sách biến môi trường máy chủ. |

## 3. Yêu cầu

- Python 3.8+ (chỉ để build `index.html`).
- Node.js 18+ (chạy kiểm thử, cài `wrangler`).
- Tài khoản Firebase (gói Spark miễn phí là đủ), Cloudflare (gói miễn phí), OpenAI API key.

## 4. Triển khai lại từ đầu

### Bước 1 — Firebase
1. Tạo project tại https://console.firebase.google.com.
2. **Authentication** → Sign-in method → bật **Email/Password**. Mục *Settings → Authorized domains* thêm tên miền web (ví dụ `fbtq-sales-coach.pages.dev`).
3. **Firestore Database** → tạo database (chế độ production) → tab **Rules** → dán toàn bộ `firestore.rules` → Publish.
4. **Project settings → Your apps → Web app**: lấy `apiKey`, `authDomain`, `projectId`, `appId`.
5. Nếu dùng project mới: mở `site/index.original.html`, sửa dòng `const FIREBASE_CONFIG={...}` và `MANAGER_EMAILS` (email Quản lý đầu tiên), rồi build lại (bước 2). Đặt biến `FIREBASE_WEB_API_KEY` trên máy chủ bằng apiKey mới.
   (Web API key của Firebase là khóa công khai, được phép nằm trong trang web; bảo mật dữ liệu do Rules đảm nhiệm.)

### Bước 2 — Build trang web
```bash
python3 site/build.py
cp site/index.html cloudflare/public/index.html
```
Kết quả `site/index.html` giống hệt bản đang chạy (đã kiểm tra trùng mã băm).

### Bước 3 — Cloudflare Pages
```bash
npm install -g wrangler
wrangler login
cd cloudflare
wrangler pages project create fbtq-sales-coach   # lần đầu
wrangler pages secret put OPENAI_API_KEY --project-name fbtq-sales-coach
wrangler pages deploy --branch main
```
Trên Windows có thể bấm đúp `cloudflare/CAP-NHAT-WEB.bat` cho các lần cập nhật sau.
Biến tùy chọn đặt tại *Cloudflare → Workers & Pages → fbtq-sales-coach → Settings → Variables and Secrets* (xem `.env.example`).

### (Thay thế) Netlify
Chép `cloudflare/public/*` và thư mục `netlify/` vào cùng một thư mục, đặt `netlify/netlify.toml` ở gốc, đặt biến `OPENAI_API_KEY` trong Netlify rồi deploy. Lưu ý: Netlify giới hạn thời gian mỗi lần gọi hàm, file ghi âm dài có thể bị ngắt.

### Bước 4 — Kiểm tra sau triển khai
1. Mở web → Đăng ký bằng email `…@mediafbtq.com` → xác minh email → đăng nhập.
2. Tài khoản trong `MANAGER_EMAILS` tự có vai trò Quản lý; Quản lý cấp quyền / mời nhân viên ở mục **Quản trị → Phân quyền**.
3. Thử 1 buổi Luyện tập với AI → Kết thúc & chấm điểm (kiểm tra `/api/ai`).
4. Thử 📞 Gọi thoại (Chrome/Edge, cho phép micro) và 📁 Tải file ghi âm.

## 5. Biến môi trường máy chủ

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `OPENAI_API_KEY` | ✔ | — | Khóa OpenAI (đặt dạng Secret). |
| `OPENAI_MODEL` | | `gpt-4o` | Model chấm điểm, phân tích. |
| `OPENAI_MODEL_QUICK` | | `gpt-4o-mini` | Model khách ảo trả lời nhanh. |
| `AI_RATE_PER_MIN` | | `30` | Số lượt gọi AI / phút / tài khoản. |
| `ALLOWED_EMAIL_DOMAIN` | | `@mediafbtq.com` | Chỉ email đuôi này được dùng AI. |
| `FIREBASE_WEB_API_KEY` | | key của project hiện tại | Đổi khi dùng project Firebase khác. |
| `OPENAI_REALTIME_MODEL` | | `gpt-realtime` | Model gọi thoại. |
| `OPENAI_REALTIME_VOICE` | | `marin` | Giọng khách ảo. |
| `REALTIME_MAX_SEC` | | `600` | Thời lượng tối đa 1 cuộc gọi (60–1800 giây). |
| `REALTIME_PER_HOUR` | | `20` | Số cuộc gọi / giờ / tài khoản. |
| `REALTIME_ENABLED` | | bật | Đặt `0` để tắt gọi thoại. |
| `OPENAI_TRANSCRIBE_MODEL` | | `gpt-4o-transcribe` | Model chuyển ghi âm thành chữ (tự lùi về `whisper-1`). |
| `TRANSCRIBE_PER_HOUR` | | `40` | Số lần chuyển / giờ / tài khoản. |
| `TRANSCRIBE_ENABLED` | | bật | Đặt `0` để tắt. |

## 6. Các mô-đun tính năng (trong `site/`)

| File | Tính năng |
|---|---|
| `dashboard` | Trang chủ nhân viên, tổng quan nhóm của Quản lý (KPI, biểu đồ). |
| `library-search` | Tìm kiếm trong Thư viện đào tạo. |
| `ai-knowledge`, `kb-admin` | AI luyện theo tài liệu công ty; Kho kiến thức AI do Quản lý cập nhật. |
| `review` | Lưu và xem lại hội thoại buổi luyện. |
| `account` | Hồ sơ, ảnh đại diện, đổi mật khẩu, thông báo. |
| `cert`, `retest` | Sát hạch "Đủ điều kiện nghe máy", sát hạch lại theo từng nhân viên. |
| `trust` | Đường niềm tin của khách theo từng lượt. |
| `phrases` | Thư viện "Câu hay của đội". |
| `duel` | Đấu trường (thách đấu 1v1, Khách của tuần). |
| `voice` | Gọi thoại thời gian thực (OpenAI Realtime, WebRTC). |
| `stt` | Tải file ghi âm → chuyển thành chữ. |
| `export` | Quản lý xuất dữ liệu thử nghiệm ẩn danh từ dữ liệu đang có. |
| `auth` | Giao diện Đăng nhập / Đăng ký (bảng thương hiệu, nhãn ô nhập, độ mạnh mật khẩu); không đổi logic đăng nhập. |
| `assistant` | Trợ lý FBTQ: nút robot AI nổi, hướng dẫn dùng app và giải đáp tài liệu đào tạo qua `/api/ai`; tự trả lời từ hướng dẫn có sẵn khi AI không phản hồi. |
| `team` | Danh sách nhân viên, phân quyền, thêm/sửa/xóa tài khoản. |
| `admin-ui`, `navx`, `theme.css` | Menu, tìm nhanh (Ctrl+K), bộ lọc, chân trang, giao diện sáng/tối. |

Mỗi mô-đun được nhúng thành khối `<script id="fbtq-…-js">` / `<style id="fbtq-…-css">`; xóa khối đó (hoặc dòng tương ứng trong `build.py`) là gỡ tính năng mà không ảnh hưởng phần còn lại.

## 7. Kiểm thử máy chủ
```bash
cd cloudflare
node ai.test.mjs && node realtime.test.mjs && node transcribe.test.mjs
```
Các bài kiểm thử dùng OpenAI và Firebase giả lập, không tốn phí và không gọi dịch vụ thật.

## 8. Bảo mật & dữ liệu
- Không có khóa bí mật trong mã nguồn; OpenAI key chỉ ở biến môi trường máy chủ.
- Chỉ email công ty đã xác minh mới đăng nhập và gọi được AI.
- Firestore Rules: nhân viên chỉ ghi dữ liệu của chính mình (bảng xếp hạng, câu hay đã duyệt, thông báo là dữ liệu chung); Quản lý xem dữ liệu nhóm, phân quyền, quản lý nội dung.
- Không lưu file ghi âm; chỉ lưu bản ghi chữ để chấm điểm. Không nhập thông tin định danh hoặc hồ sơ sức khỏe của khách hàng thật.
