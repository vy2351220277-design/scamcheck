# SCAMCHECK

**Xây dựng trang thông tin cảnh báo lừa đảo**

Nền tảng cộng đồng cho phép người dùng tra cứu, báo cáo và bình chọn thông tin lừa đảo liên quan đến số điện thoại, tài khoản ngân hàng và email.

## Kiến trúc

| Thành phần | Công nghệ |
|---|---|
| Frontend | React 19 + Vite + TypeScript |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Auth | JWT + bcrypt (password hash) |

## Cấu trúc thư mục

```
scamcheck/
├── backend/          # API server
│   ├── prisma/       # Schema, migration, seed
│   ├── src/
│   │   ├── config/   # Database, env
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── utils/
│   │   └── validators/
│   └── uploads/      # File ảnh bằng chứng
├── frontend/         # React SPA
│   └── src/
│       ├── api/
│       ├── components/
│       ├── context/
│       └── pages/
└── README.md
```

## Yêu cầu hệ thống

- Node.js >= 18
- PostgreSQL >= 14
- npm hoặc yarn

## Cài đặt

### 1. Clone và cài dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Cấu hình database

Tạo database PostgreSQL:

```sql
CREATE DATABASE scamcheck;
```

Copy file env và chỉnh sửa:

```bash
cd backend
copy .env.example .env
```

Chỉnh `DATABASE_URL` trong `.env`:

```
DATABASE_URL="postgresql://postgres:password@localhost:5432/scamcheck?schema=public"
JWT_SECRET="your-super-secret-jwt-key-change-in-production"
```

### 3. Chạy migration và seed

```bash
cd backend
npm run db:generate
npm run db:migrate
npm run db:seed
```

Seed tạo sẵn:
- Role: `USER`, `ADMIN`

### Seed dữ liệu DEMO riêng

`seed:demo` là lệnh tường minh, độc lập với seed hiện tại; lệnh không reset hay xóa dữ liệu. Chỉ chạy ở môi trường development/demo sau khi xác nhận đúng database đích. Không chạy lệnh này trên production. Các lệnh dưới đây chạy từ thư mục `backend`.

Từ thư mục `backend`, đặt các biến sau trong shell hiện tại (không đưa thông tin xác nhận hoặc URL có mật khẩu vào log/chia sẻ):

```text
NODE_ENV=development
SCAMCHECK_DEMO_SEED_ENV=demo
SCAMCHECK_DEMO_SEED_CONFIRM=<host[:port]/database>
```

Với database không chạy trên localhost, cần thêm xác nhận thứ hai có cùng giá trị:

```text
SCAMCHECK_DEMO_SEED_REMOTE_CONFIRM=<host[:port]/database>
```

Ví dụ, định dạng xác nhận cho database local `scamcheck-demo` ở cổng PostgreSQL mặc định là `localhost:5432/scamcheck-demo`. Lệnh đối chiếu xác nhận với `DATABASE_URL`, kết nối PostgreSQL rồi kiểm tra `current_database()` trước khi ghi. Không dùng production database URL, và không xác nhận đích nếu bạn chưa kiểm tra database đó có dành riêng cho dữ liệu demo.

```bash
npm run seed:demo
npm run test:seed-demo
```

Seed demo tạo 20 user hư cấu, 30 entity (10 PHONE, 10 BANK, 10 EMAIL), report/vote/comment/reply/evidence placeholder và 5 mục AI. Mật khẩu tài khoản demo được tạo ngẫu nhiên, chỉ lưu dạng hash và không được in ra; seed không đăng nhập hay tạo session. Bản ghi được đánh dấu `[DEMO]`, tài khoản dùng `@scamcheck.test`, địa chỉ email minh họa dùng `@example.test`, số điện thoại được che một phần. Evidence là PNG placeholder ghi rõ DEMO. Ảnh chỉ được ghi local (`STORAGE_DRIVER=local`).

Để rà soát trước khi dọn dữ liệu, lọc entity theo title bắt đầu bằng `[DEMO] ` và AI data theo `source = 'DEMO'`, rồi kiểm tra ID/quan hệ trước khi xóa. Các quan hệ của entity demo sẽ được cascade theo schema. Không xóa user demo nếu họ đã tạo dữ liệu ngoài các entity demo; kiểm tra các quan hệ trước để tránh xóa hoạt động không thuộc seed. Chỉ xóa tệp `scamcheck-demo-placeholder-v1.png` sau khi xác nhận không còn evidence nào tham chiếu tệp đó.

### 4. Chạy ứng dụng

**Terminal 1 — Backend:**

```bash
cd backend
npm run dev
```

API chạy tại: http://localhost:3001

**Terminal 2 — Frontend:**

```bash
cd frontend
npm run dev
```

Frontend chạy tại: http://localhost:5173

## API Endpoints

### Auth

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/auth/register` | Đăng ký |
| POST | `/api/auth/login` | Đăng nhập |
| POST | `/api/auth/logout` | Đăng xuất |
| GET | `/api/auth/me` | Thông tin user hiện tại |

### Entities (Tìm kiếm)

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/entities/search?q=&type=` | Tìm kiếm SĐT/Bank/Email |
| GET | `/api/entities/:id` | Chi tiết entity |
| POST | `/api/entities` | Đăng entity mới |
| POST | `/api/entities/:id/vote` | Bình chọn SCAM/SAFE/UNKNOWN |

### Reports

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/reports` | Gửi báo cáo |
| POST | `/api/reports/with-entity` | Đăng cảnh báo + tạo entity |
| GET | `/api/reports/mine` | Báo cáo của tôi |

### Comments

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/comments/entity/:id` | Bình luận theo entity |
| POST | `/api/comments` | Tạo bình luận |
| POST | `/api/comments/:id/reply` | Trả lời bình luận |
| POST | `/api/comments/:id/report` | Báo cáo bình luận |

### Evidence

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/evidence` | Upload ảnh bằng chứng |
| GET | `/api/evidence/entity/:id` | Ảnh bằng chứng theo entity |

### Admin

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/admin/dashboard` | Thống kê tổng quan |
| GET | `/api/admin/analytics?days=7\|30` | Analytics AI hiện tại và collector runtime |
| GET | `/api/admin/users` | Quản lý users |
| GET | `/api/admin/entities` | Quản lý entities |
| PATCH | `/api/admin/entities/:id/status` | Duyệt/từ chối entity |
| GET | `/api/admin/reports` | Quản lý báo cáo |
| PATCH | `/api/admin/reports/:id/status` | Duyệt/từ chối báo cáo |
| GET | `/api/admin/comments` | Quản lý bình luận |
| GET | `/api/admin/evidence` | Quản lý bằng chứng |
| GET | `/api/admin/votes` | Quản lý votes |
| GET | `/api/admin/ai-data` | Dữ liệu AI chờ duyệt |
| POST | `/api/admin/ai-data/:id/approve` | Duyệt dữ liệu AI |
| POST | `/api/admin/ai-data/:id/reject` | Từ chối dữ liệu AI |

### AI Collector (giai đoạn sau)

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/ai-collector/data` | Nhận dữ liệu từ AI (header: `X-API-Key`) |

## Database Schema

Các bảng chính:

- `roles` — USER, ADMIN
- `users` — Người dùng (password hash bcrypt)
- `scam_entities` — PHONE, BANK, EMAIL
- `reports` — Báo cáo cảnh báo
- `votes` — Bình chọn (unique: user_id + entity_id)
- `comments` — Bình luận
- `comment_replies` — Trả lời bình luận
- `evidence` — Ảnh bằng chứng
- `sources` — Nguồn thông tin
- `notifications` — Thông báo
- `comment_reports` — Báo cáo bình luận
- `ai_collected_data` — Dữ liệu AI thu thập

## Bảo mật

- Password hash bằng bcrypt (12 rounds)
- JWT authentication
- Helmet (HTTP security headers)
- CORS configured
- Rate limiting theo môi trường (development auth/API: 100/1000; production: 10/300 mỗi 15 phút)
- Input validation (express-validator)
- File upload validation (chỉ ảnh, max 5MB)
- Prisma ORM (chống SQL injection)
- Admin middleware riêng biệt

## Scripts

```bash
# Backend
npm run dev          # Chạy dev server
npm run build        # Build TypeScript
npm run db:migrate   # Chạy migration
npm run db:seed      # Seed dữ liệu mẫu
npm run db:studio    # Prisma Studio (GUI database)

# Frontend
npm run dev          # Chạy dev server
npm run build        # Build production
```

## Giai đoạn tiếp theo

- [x] Tích hợp AI Collector
- [ ] Thông báo real-time
- [ ] Tìm kiếm nâng cao
- [ ] Mobile responsive cải thiện
- [ ] Unit tests & integration tests

## AI Collector

AI Collector thu thập dữ liệu từ nguồn công khai hoặc nguồn được cấu hình hợp lệ, trích xuất `PHONE`, `BANK`, `EMAIL`, chuẩn hóa giá trị, phân loại ngữ cảnh và lưu vào `ai_collected_data` với trạng thái mặc định `PENDING`.

Collector không bypass CAPTCHA, login, rate limit, security hoặc access control. Facebook/Threads hiện là adapter rỗng an toàn; chỉ dùng interface để tích hợp API hợp lệ sau này. Adapter `website` chỉ gọi các URL công khai được khai báo trong từng source adapter và tôn trọng `robots.txt`.

### Source Adapter

Module nằm tại `backend/src/ai_collector/`:

- `collectors/mock_adapter.ts`: dữ liệu test pipeline.
- `collectors/website_adapter.ts`: gom 10 adapter website công khai: SCAM_VN, AN_TOAN_THONG_TIN, VTRUST, CHECKADUYTIN, CHONG_LUA_DAO_247, TIN_NHIEM_MANG, TRA_CUU_SO, TRA_CUU_SO_LA, TRA_CUU_SDT và ONE_TOUCH.
- `collectors/facebook_adapter.ts` và `threads_adapter.ts`: placeholder an toàn, không giả lập scrape.
- `extractor`, `normalizer`, `classifier`, `deduplicator`, `scorer`, `repository`, `service`, `scheduler`: các bước xử lý độc lập.

### Environment

```env
AI_COLLECTOR_API_KEY="your-ai-collector-api-key"
AI_COLLECTOR_SCHEDULER_ENABLED=false
# mock = fixture local (MOCK); website = 10 website adapters công khai (LIVE)
AI_COLLECTOR_DEFAULT_SOURCE="website"
```

### Manual Run

```bash
cd backend
npm run ai:mock
```

Hoặc qua API:

```bash
curl -X POST http://localhost:3001/api/ai-collector/run \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-ai-collector-api-key" \
  -d "{\"source\":\"mock\"}"
```

Nếu request không truyền `source`, endpoint dùng `AI_COLLECTOR_DEFAULT_SOURCE`. Vì vậy nút “Quét dữ liệu ngay” trong Admin chạy MOCK khi giá trị là `mock`, và chạy LIVE với 10 website adapters khi giá trị là `website`. Endpoint chấp nhận JWT của ADMIN hoặc `X-API-Key`; JWT của USER thường nhận `403`.

### Scheduler

Khi `AI_COLLECTOR_SCHEDULER_ENABLED=true`, backend chạy collector khi server start và sau đó lặp lại mỗi 8 giờ. Trạng thái chạy gồm `lastRun`, `nextRun`, `collectedCount`, `duplicateCount`, `pendingCount`, `savedCount`, `skippedCount`.

Xem trạng thái:

```bash
curl http://localhost:3001/api/ai-collector/status \
  -H "X-API-Key: your-ai-collector-api-key"
```

### Admin Approval Flow

Collector chỉ tạo dữ liệu `PENDING` trong `ai_collected_data`, không ghi trực tiếp vào `scam_entities`. Admin duyệt tại `/api/admin/ai-data/:id/approve`; khi approve hệ thống tạo hoặc cập nhật `scam_entities`, tạo `sources`, đặt entity thành `VERIFIED`, sau đó entity xuất hiện trong Search và Feed. Reject chỉ đổi AI data sang `REJECTED` và không public.

## Watchlist và Notifications

User đã đăng nhập có thể theo dõi entity và nhận notification cho các thay đổi công khai quan trọng. Follow và unfollow đều idempotent; mọi truy vấn được giới hạn theo user lấy từ JWT.

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/entities/:id/follow` | Theo dõi entity |
| DELETE | `/api/entities/:id/follow` | Bỏ theo dõi entity |
| GET | `/api/watchlist` | Danh sách theo dõi của user hiện tại |
| GET | `/api/notifications` | Notification và unread count |
| PATCH | `/api/notifications/:id/read` | Đánh dấu một notification đã đọc |
| PATCH | `/api/notifications/read-all` | Đánh dấu tất cả đã đọc |

Các event cùng `userId + entityId + notificationType` được throttle trong 60 giây. Risk Score vẫn được tính động theo công thức hiện tại; notification chỉ được tạo khi độ thay đổi tuyệt đối từ 10 điểm trở lên.

Chạy integration test:

```bash
cd backend
npm run test:step5
```

## Free demo deployment (Vercel + Render + Supabase)

The frontend uses `VITE_API_URL` when it is configured and falls back to relative `/api` requests otherwise. `frontend/vercel.json` rewrites API and upload requests to the Render service and sends SPA routes (for example, `/admin/ai-data`) to `index.html`.

1. Import the repository into Vercel and set the project Root Directory to `frontend`.
2. Create the Render Blueprint from the repository root using `render.yaml`, then configure its prompted secrets and URLs in Render.
3. Check that the Render origin in `frontend/vercel.json` matches the Render service URL. If the Render hostname changes, update both rewrite destinations and the Vercel `VITE_API_URL` value (if set), then redeploy the frontend.
4. Deploy Vercel. Set Render `FRONTEND_URL` to the exact Vercel production origin, then redeploy Render if that value changes.

On Render configure `DATABASE_URL` with the connection string for the Supabase PostgreSQL project, `JWT_SECRET` (at least 32 characters; Render can generate it), `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET`. Keep the service role key in Render only. Set `STORAGE_DRIVER=supabase`; the Blueprint already selects this for production. `AI_COLLECTOR_SCHEDULER_ENABLED` defaults to false for the demo. Collector endpoints remain protected by Admin JWT; an optional `AI_COLLECTOR_API_KEY` is server-side only.

In Supabase, create a **private** Storage bucket whose name matches `SUPABASE_STORAGE_BUCKET`. The application uploads with the server-side service role key and serves gallery images through one-hour signed URLs. Never add the service role key to Vercel or a `VITE_*` variable. No Supabase project, schema, bucket, or data is created or modified by the application setup steps in this repository.

Set Vercel `VITE_MAX_FILE_SIZE=5242880` to match Render `MAX_FILE_SIZE=5242880`. Vercel Root Directory `frontend` uses `npm run build` and output directory `dist`; Render's Blueprint builds and starts from `backend`. Render runs Prisma generation, the read-only migration guard, an approval-gated migration runner, and then the backend build. The Blueprint defaults `AI_MIGRATIONS_APPROVED=false`; a build never applies migrations unless an operator explicitly enables this variable. Existing local upload files are not copied to Supabase automatically and need a separate migration if they must appear in the hosted demo.

The Render build guard emits a structured, read-only migration diagnostic (migration states, required-column presence, and AI row count) without printing `DATABASE_URL` or credentials. It also checks the `ai_collected_articles` columns. The guard stops the build when the live schema is partial, inconsistent with an applied migration, or not verified. The migration runner skips all SQL changes unless `AI_MIGRATIONS_APPROVED=true`.

For production with existing AI rows and the legacy migration `20261117045000_collector_dedup_and_articles` still pending:

1. Do not enable either approval variable yet. In Supabase SQL Editor, run the read-only queries below and save the result. Take and verify a restorable database backup from Supabase before any change.
2. Confirm that all prerequisite migrations are applied, the legacy and replacement migrations have no failed/rolled-back records, and none of the legacy migration's partial schema artifacts exist. Record the row-count/ID/content checksum query below before migration.
3. In the Render service environment, set both `AI_DATA_PRESERVE_MIGRATION_APPROVED=true` and `AI_MIGRATIONS_APPROVED=true`, then trigger a deploy. The guard rechecks production state. Only after its checks pass does it mark the unsafe legacy migration as applied; the runner then applies the row-preserving replacement. If any state is failed, rolled back, partial, or unknown, the guard stops and performs no migration.
4. Confirm Render logs show the replacement migration succeeded. Re-run the read-only row-count/checksum query and compare it with the saved pre-migration result. Verify the migration rows and required columns.
5. Test `GET /api/admin/ai-data?limit=50` with a valid admin session/JWT. Do not treat an unauthenticated `401` as success. Then set both approval variables back to `false` and redeploy.

If the legacy migration is already applied and the replacement is pending, still take a backup, inspect the read-only diagnostic, set only `AI_MIGRATIONS_APPROVED=true` for the deploy, verify the result, then set it back to `false`. Never approve failed, rolled-back, partial, or unknown migration state. If the database is new and has no AI table/rows, the same migration approval is required to initialize its schema. Do not use Render Shell, `prisma migrate reset`, or `prisma db push` against production.

The replacement assigns unique `:legacy:<id>` keys only where a dedupe key is missing or duplicated; other existing keys and all original AI record fields remain unchanged. It does not delete, merge, or truncate rows. If the legacy migration is already applied, the guard reports that state and the additive replacement can run. To inspect production status from the Supabase SQL Editor (read-only), use:

```sql
SELECT migration_name, started_at, finished_at, rolled_back_at
FROM public."_prisma_migrations"
WHERE migration_name IN (
  '20260818100000_init',
  '20260908031613_add_ai_analysis',
  '20260921100000_add_watchlist_notifications',
  '20261117045000_collector_dedup_and_articles',
  '20261117045100_preserve_ai_collector_rows'
)
ORDER BY started_at;

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'ai_collected_data'
ORDER BY ordinal_position;

SELECT COUNT(*) AS ai_collected_data_rows
FROM public.ai_collected_data;

SELECT
  COUNT(*) AS row_count,
  COUNT(DISTINCT id) AS unique_id_count,
  MIN(id) AS min_id,
  MAX(id) AS max_id,
  md5(COALESCE(string_agg(
    md5(jsonb_build_array(
      id, type::text, value, content, source, source_url,
      ai_score::text, status::text, collected_at, created_at
    )::text),
    '' ORDER BY id
  ), '')) AS preserved_rows_checksum
FROM public.ai_collected_data;
```

Save the checksum result before migration and compare it afterward. The migration only adds/backfills schema fields; the original row IDs and content are not modified. The checksum is a comparison aid, not a substitute for the backup.


The Render server binds to `0.0.0.0` and `process.env.PORT`. The rewrites support same-origin API and upload requests, while a configured `VITE_API_URL` calls Render directly; in that case, Render CORS must allow the exact Vercel origin. `VITE_API_URL` is a public service URL, not a secret. Never put credentials or the Supabase service role key in a `VITE_*` variable. Update `FRONTEND_URL` if the Vercel production domain changes. Free Render services may sleep when idle, so the first request can take longer while the service wakes.

## Local demo accounts

The Prisma seed creates one Admin account and two demo User accounts. Set these variables in `backend/.env` before running the seed:

- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`
- `SEED_DEMO_USER_EMAIL` and `SEED_DEMO_USER_PASSWORD`
- `SEED_SECOND_DEMO_USER_EMAIL` and `SEED_SECOND_DEMO_USER_PASSWORD`

The seed validates all six variables before its first database write, hashes each password with bcrypt, and stops with the missing variable names if configuration is incomplete. Password values are not included in the repository.

From `backend/`, run `npm run db:seed` only after confirming `DATABASE_URL` targets the intended local development database. Keep `backend/.env` out of Git.
