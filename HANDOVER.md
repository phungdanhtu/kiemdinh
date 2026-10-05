# Bàn giao kỹ thuật hệ thống KiemDinh

> **Mục đích:** system map, onboarding guide và operational reference cho developer tiếp quản dự án kiểm định chất lượng giáo dục.
>
> **Thời điểm đối chiếu:** 2026-09-20.
>
> **Phạm vi chính:** working tree tại C:\Users\Name\Desktop\kiemdinh, commit a6156aa trên nhánh master, cộng phần ghi chú riêng cho nhánh codex/auth-email-verification. Tài liệu mô tả cả thay đổi chưa commit đang hiện diện trong working tree.

## Quy ước độ tin cậy

| Nhãn | Ý nghĩa |
|---|---|
| **Đã xác minh** | Có bằng chứng trực tiếp trong source, configuration, migration, test hoặc Git history. |
| **Có implementation nhưng chưa hoàn chỉnh** | Có execution path, nhưng thiếu một phần vận hành, test hoặc cấu hình ngoài repository. |
| **Legacy** | Code/tài liệu cũ vẫn còn trong lịch sử hoặc working tree nhưng không phải đường chạy chính. |
| **Không tìm thấy execution path** | File/symbol tồn tại nhưng không tìm thấy nơi gọi trong snapshot đã phân tích. |
| **(Suy đoán)** | Kết luận hợp lý từ cấu trúc hoặc SDK defaults, chưa xác minh bằng môi trường chạy. |
| **Chưa xác định** | Repository không cung cấp đủ bằng chứng; được đưa vào Open Questions. |

## Cảnh báo trước khi tiếp quản

1. **Source đang phân kỳ.** Working tree chính ở a6156aa, bẩn và chậm hơn origin/master một commit. origin/master là 4881efa. Nhánh codex/auth-email-verification ở 6a65ac4 chứa email verification, Resend hook và migrations 076–077 nhưng các file đó chưa có trong working tree chính. Nhánh codex/deploy-school-profile-import ở 9a77cad là trạng thái release riêng.
2. **Chưa xác định canonical source và commit production.** Không merge hoặc deploy thêm trước khi đối chiếu deployed Worker, hosted Supabase migrations và ba nhánh trên.
3. **CI dùng sai tên nhánh so với repository hiện tại.** Workflow .github/workflows/ci.yml chỉ tự chạy khi push vào main, trong khi nhánh mặc định/đang dùng là master.
4. **Gói bàn giao đầy đủ chứa dữ liệu nhạy cảm.** Các file ignored có environment files, database backup, private key và dữ liệu minh chứng trường thật. Chỉ chuyển qua kênh hạn chế quyền, ưu tiên mã hóa gói và xoay secret sau bàn giao. Không có giá trị secret nào được ghi trong tài liệu này.
5. **Database là security boundary chính.** Page guards chạy phía client. RLS, grants và SECURITY DEFINER RPC mới là lớp ngăn truy cập dữ liệu.

---

## Mục lục

1. [Tóm tắt hệ thống](#1-tóm-tắt-hệ-thống)
2. [Trạng thái source và phạm vi bằng chứng](#2-trạng-thái-source-và-phạm-vi-bằng-chứng)
3. [Technology matrix](#3-technology-matrix)
4. [Cấu trúc repository và phân loại](#4-cấu-trúc-repository-và-phân-loại)
5. [Kiến trúc tổng thể](#5-kiến-trúc-tổng-thể)
6. [Các module nghiệp vụ](#6-các-module-nghiệp-vụ)
7. [Frontend, pages và routing](#7-frontend-pages-và-routing)
8. [Backend và API inventory](#8-backend-và-api-inventory)
9. [Các workflow chính](#9-các-workflow-chính)
10. [Authentication, session và RBAC](#10-authentication-session-và-rbac)
11. [Database, RLS, RPC, trigger và Storage](#11-database-rls-rpc-trigger-và-storage)
12. [External integrations](#12-external-integrations)
13. [Security review](#13-security-review)
14. [Error handling, logging và monitoring](#14-error-handling-logging-và-monitoring)
15. [Testing](#15-testing)
16. [Chạy local từ zero](#16-chạy-local-từ-zero)
17. [Build, CI/CD và deployment](#17-build-cicd-và-deployment)
18. [Operational runbook và troubleshooting](#18-operational-runbook-và-troubleshooting)
19. [Performance và scaling constraints](#19-performance-và-scaling-constraints)
20. [Technical debt, known issues và migration risks](#20-technical-debt-known-issues-và-migration-risks)
21. [Feature → Code mapping](#21-feature--code-mapping)
22. [Change impact mapping](#22-change-impact-mapping)
23. [Onboarding roadmap](#23-onboarding-roadmap)
24. [Open Questions và mức độ chắc chắn](#24-open-questions-và-mức-độ-chắc-chắn)
25. [Quick reference](#25-quick-reference)

---

## 1. Tóm tắt hệ thống

### 1.1 Project làm gì

KiemDinh là ứng dụng web đa tenant hỗ trợ cơ sở giáo dục tổ chức tự đánh giá chất lượng theo định hướng Thông tư 57/2026/TT-BGDĐT. Hệ thống biến hoạt động thường ngày thành hồ sơ kiểm định: quản lý năm học và bộ tiêu chuẩn, phân công tiêu chí, thu thập/xác minh minh chứng, đánh giá nội hàm, tính mức đạt, lập kế hoạch cải tiến, quản lý hội đồng và tạo snapshot báo cáo chính thức.

### 1.2 Đối tượng sử dụng

- **SYSTEM_ADMIN:** vận hành hệ thống xuyên trường, danh mục cơ sở, tài khoản, bộ tiêu chuẩn và sự cố minh chứng.
- **PRINCIPAL:** quản trị đơn vị, người dùng, hội đồng, duyệt tự đánh giá và báo cáo.
- **SELF_ASSESSMENT_CHAIR:** điều phối tự đánh giá, duyệt nội dung/báo cáo, quản lý hội đồng.
- **SECRETARY:** vận hành minh chứng, tự đánh giá, import và xuất báo cáo.
- **MEMBER:** tham gia tiêu chí được giao, minh chứng và tự đánh giá.
- **TEACHER:** bổ sung/đọc minh chứng theo phạm vi được cấp.
- **VIEWER:** chỉ đọc báo cáo đã phê duyệt.

### 1.3 Chức năng đã có execution path

- Đăng ký/đăng nhập email bằng Supabase Auth; chọn tỉnh và trường khi đăng ký.
- Quên mật khẩu, đổi mật khẩu và chỉnh hồ sơ cá nhân.
- Thiết lập cơ sở, năm học, role, lời mời và phân công tiêu chí.
- Kho minh chứng private: tải file/link, kiểm tra file, tái sử dụng, liên kết tiêu chí, xác minh, health check, dọn object mồ côi.
- Tự đánh giá theo tiêu chí/cấp học và phiếu nội hàm; state machine gửi duyệt/duyệt/trả lại.
- Engine tính mức 0/1/2 và mô phỏng khoảng cách.
- Kế hoạch cải tiến, nội dung Mẫu 2, hội đồng tự đánh giá và văn bản liên quan.
- Sinh Mẫu 1/Mẫu 2 DOCX, danh mục XLSX, ZIP minh chứng và JSON.
- Admin console: trường, người tham gia, minh chứng, bộ tiêu chuẩn, audit/operations.
- Import danh mục trường bằng Excel; import dữ liệu năm học theo manifest.
- AI BYOK hỗ trợ kiểm tra kết nối, tạo bản nháp và nhận xét minh chứng.
- Health endpoints, structured logging, rate limiting và Cloudflare Worker deployment.

### 1.4 Trạng thái sản phẩm

- **Development:** có local Supabase, unit tests, pgTAP và Playwright.
- **Staging:** có Worker riêng và workflow deploy/E2E.
- **Production:** wrangler cấu hình Worker kiemdinh-app và route kdclgd.io.vn.
- **Chưa xác định:** commit thực tế đang phục vụ production, migration level của hosted database, cấu hình Supabase Auth Dashboard và Resend hook hiện tại.
- **Có implementation nhưng chưa hợp nhất:** email confirmation chuyên nghiệp, popup/resend và admin cấu hình verified account nằm trên nhánh codex/auth-email-verification.

## 2. Trạng thái source và phạm vi bằng chứng

### 2.1 Snapshot Git

| Nguồn | Commit | Quan hệ | Nội dung đáng chú ý |
|---|---|---|---|
| Working tree kiemdinh | a6156aa, master | behind origin/master 1; nhiều tracked changes và untracked files | AI evidence review, province, profile, Excel import, migrations 072–075; xóa local phieu-noi-ham-demo |
| origin/master | 4881efa | remote default | Province selection, profile editing, school Excel import |
| codex/auth-email-verification | 6a65ac4 | branch/worktree riêng | Email verification UI, Resend Edge Function, migrations/tests 076–077 |
| codex/deploy-school-profile-import | 9a77cad | branch/worktree release | Release có Next.js 16.3.5 |

**Quy tắc:** mọi thay đổi dưới đây mô tả snapshot filesystem hiện tại, trừ khi ghi rõ “nhánh auth”. Git history trong gói bàn giao chứa branch objects; cần checkout branch tương ứng để lấy đúng file.

**Bố cục gói bàn giao:** archive companion chứa toàn bộ thư mục kiemdinh, bao gồm .git và mọi file ignored tại working tree chính. Để tránh nhân ba node_modules/build output giống nhau, hai worktree phụ được giữ qua Git objects/refs trong .git; archive chỉ bổ sung riêng local/ignored content không nằm trong Git của worktree auth và release. Sau khi giải nén sang máy/path khác, chạy git worktree prune trong thư mục kiemdinh nếu Git báo stale worktree metadata, rồi checkout branch cần dùng.

### 2.2 Nguồn bằng chứng đã dùng

- package.json, package-lock.json, .nvmrc và các config Next/Vitest/Playwright/Supabase/Wrangler.
- app/, components/, lib/, scripts/ và public/.
- 75 migrations, pgTAP tests, unit tests và E2E specs trong working tree; migrations 076–077 trên nhánh auth.
- Git branches/worktrees/history.
- .github/workflows và các runbook trong docs/.
- Generated output chỉ được ghi nhận để hiểu build/deploy, không phân tích sâu.

## 3. Technology matrix

| Thành phần | Công nghệ/version đã xác minh | Cách dùng thực tế |
|---|---|---|
| Language | TypeScript 5.9.x resolved; SQL/PLpgSQL; JavaScript MJS; Python scripts | App, migrations, automation và tạo tài liệu |
| Runtime | Node >=22 <25; Deno 2 cho Supabase Edge Functions | Next/OpenNext dùng Node 22; email hook dùng Deno |
| Frontend | Next.js 16.3.5 App Router; React/React DOM 19.0.0 | Server page mỏng, phần lớn workspace là client component |
| CSS/UI | Tailwind CSS 4, lucide-react, Lenis; component nội bộ | Không có framework form/schema validation bên thứ ba |
| Backend | Next route handlers + Supabase Data API/RPC | Không có backend service độc lập |
| Database | PostgreSQL 17 qua Supabase | Multi-tenant, RLS, trigger và SECURITY DEFINER RPC |
| ORM/Repository | Không có | Supabase JS gọi table/view/RPC trực tiếp |
| Auth | Supabase Auth email/password | JWT 3.600 giây local; refresh rotation bật |
| Object Storage | Supabase Storage private | Buckets evidence, reports, imports |
| File generation | docx 9.7.1, ExcelJS 4.4.0, JSZip 3.10.1, archiver 7.0.1 | DOCX/XLSX/ZIP/JSON |
| AI | OpenAI Responses, Gemini, Claude Messages, DeepSeek Responses, Qwen DashScope Responses | BYOK trong browser sessionStorage; server route chuyển request |
| Email | Resend 6 qua Supabase Send Email Hook, chỉ ở nhánh auth | HTML + plain text, webhook signature |
| Test | Vitest 4.1.11, Playwright 1.62.1, pgTAP qua Supabase CLI 2.115.0 | Unit, E2E Chromium, RLS/transaction tests |
| Cloud | Cloudflare Workers qua OpenNext 1.20.2; Wrangler 4.125.0 | Worker production/staging, assets/images/rate-limit binding |
| CI/CD | GitHub Actions | App gate, local DB replay, staging deploy/E2E, manual production |
| Cache | Không có app cache; OpenNext R2 cache không được cấu hình | API report dùng no-store |
| Queue/Cron/background job | Không tìm thấy | File/AI/report chạy đồng bộ trong request |
| Realtime/WebSocket | Supabase Realtime bật local, không tìm thấy subscription call site | Hiện không dùng trong app |
| Docker | Không có Dockerfile/compose của app | Supabase CLI cần Docker để chạy local stack |
| Reverse proxy | Không có config riêng | Cloudflare Worker/router đảm nhiệm public traffic |
| Monitoring | Cloudflare logs + structured logger + health routes | Không tìm thấy APM/tracing SDK |

## 4. Cấu trúc repository và phân loại

~~~text
kiemdinh/
├── .github/workflows/        # CI, release, pilot gates
├── app/                      # Next App Router pages + route handlers
├── components/               # Client workspaces, shells, shared UI
├── lib/                      # Domain engines, API helpers, Supabase client
├── supabase/
│   ├── migrations/           # Schema/RLS/RPC/Storage source of truth
│   ├── tests/                # pgTAP security and workflow tests
│   ├── checks/               # production post-migration checks
│   └── runbooks/             # bootstrap system admin SQL
├── scripts/                  # build/deploy/import/E2E/document automation
├── e2e/                      # Playwright staging/local journeys
├── data/                     # import manifest and normalized TT57 data
├── tt57_seed/                # source TT57 reference package
├── docs/                     # ADR, role docs, sprint results, runbooks
├── artifacts/                # generated DOCX and evidence fixtures
├── public/                   # static assets
├── phieu-noi-ham-demo/       # Legacy prototype; tracked at HEAD, deleted locally
├── .next/ .open-next/        # Generated Next/OpenNext output
├── coverage/ test-results/   # Generated test output
├── node_modules/             # Third-party dependencies
├── .wrangler/                # Generated Wrangler state
├── .tools/                   # Third-party binary/tool bundle
├── .tmp/ tmp/ .docx-qa/     # Local work and generated artifacts
├── Minh chứng trường .../    # Ignored real evidence data
├── package.json              # Commands and dependency contract
├── next.config.ts            # Next CPU/security-header config
├── wrangler.jsonc            # Worker environments and bindings
├── vitest.config.mts         # Unit coverage scope
├── playwright.config.ts      # Browser test configuration
└── HANDOVER.md               # Tài liệu này
~~~

| Path | Phân loại | Vai trò và coupling cần biết |
|---|---|---|
| app/ | Active | Entry points cho page và API. Pages thường chỉ gắn workspace; route handlers giữ Bearer auth, validation và file processing. |
| components/ | Active | Business UI. Các file workspace lớn gọi Supabase trực tiếp; khi đổi schema/RPC phải sửa type/query ở đây. |
| lib/ | Active | Pure domain engines, report builders, API validation/error/logging, AI adapters và Supabase singleton. |
| supabase/migrations/ | Active, critical | Source of truth database. Thứ tự là bắt buộc; không có down migrations. |
| supabase/tests/ | Active | Chứng minh RLS/RPC/state machine. Bất kỳ thay đổi quyền nào phải cập nhật pgTAP. |
| scripts/ | Active | Node 22 wrapper, deploy env guard, import, staging provisioning, pilot gate và asset generation. |
| e2e/ | Active | Journey theo role; dùng staging credentials từ environment. |
| data/tt57 và tt57_seed/ | Active/reference data | Test đối chiếu hai nguồn; thay một bên sẽ làm invariant test fail. |
| docs/ADR-* và runbook gần đây | Active reference | Quyết định report approval, archive, bootstrap và production operation. |
| docs/SPRINT-* | Historical | Hữu ích để hiểu quyết định theo thời điểm; có thể lệch code hiện tại. |
| phieu-noi-ham-demo/ | Legacy/pending deletion | Prototype độc lập; đường chạy hiện tại dùng components/assessment/internal-content-assessment.tsx và migration 056. |
| components/ui/card.tsx, field.tsx | Không tìm thấy execution path đáng kể trong snapshot | Kiểm tra lại trước khi xóa vì untracked code có thể đang tham chiếu. |
| .next, .open-next, .wrangler, coverage, test-results | Generated | Không sửa tay. Xóa/rebuild bằng scripts tương ứng. |
| node_modules | Third-party | Cần cho package bàn giao offline nhưng không phải source of truth. |
| .tools | Third-party/binary | Có PyMuPDF Windows bundle; không phân tích sâu. |
| artifacts, public, app/*.png/ico | Asset/binary | Tài liệu, fixtures, icon/favicon. Favicon còn được nhánh auth dùng trong email. |
| .tmp, environment files, ignored evidence folder | Sensitive local/generated | Có backup, local scripts, credentials/private key và dữ liệu thật; không commit, hạn chế quyền truy cập. |

Các root item còn lại:

| Path | Phân loại | Ghi chú |
|---|---|---|
| AGENTS.md | Active development instruction | Cảnh báo Next.js version có breaking changes; phải đọc node_modules/next/dist/docs trước khi sửa Next API/convention. |
| README.md | Active overview, có thể drift | Quick start và sprint notes; HANDOVER này là bản đồ kỹ thuật sâu hơn. |
| CHANGELOG.md | Historical/active reference | Dòng quyết định qua sprint; đối chiếu migration/source trước khi tin behavior hiện tại. |
| AUDIT_REPORT.md, REMEDIATION_PLAN.md, DESIGN.md | Historical documentation | Baseline audit/plan/design; không phải source of truth runtime. |
| .env.example, .env.staging.example | Active templates | Chỉ tên biến/placeholder; đối chiếu scripts vì chưa có production template. |
| .env.local, .env.staging.local, .env.e2e.local, .dev.vars | Sensitive ignored config | Không đọc/in giá trị trong tài liệu; archive đầy đủ sẽ chứa chúng. |
| .gitignore, .nvmrc | Active configuration | Ignore policy; Node 22. |
| eslint.config.mjs, tsconfig.json, postcss.config.mjs | Active tool config | Lint, TypeScript và Tailwind/PostCSS. |
| next.config.ts, open-next.config.ts, wrangler.jsonc | Active runtime/deploy config | Next security/build, OpenNext adapter và Cloudflare environments. |
| vitest.config.mts, playwright.config.ts | Active test config | Coverage scope và Chromium E2E. |
| next-env.d.ts, cloudflare-env.d.ts, tsconfig.tsbuildinfo | Generated | Next/Wrangler/TypeScript output; regenerate, không sửa tay. |
| package-lock.json | Active generated lock | Không phân tích dependency source; bắt buộc giữ đồng bộ với package.json cho npm ci. |
| progress.md | Temporary implementation note | Ghi trạng thái WIP AI; không phải runbook lâu dài. |
| deploy/, tmp/, .docx-qa/ | Empty/local work directories tại snapshot | Có thể được scripts/tools dùng làm scratch; không có active source được tìm thấy. |

## 5. Kiến trúc tổng thể

### 5.1 Runtime topology

~~~mermaid
flowchart LR
    U[Browser]
    CF[Cloudflare Worker<br/>OpenNext + Next.js]
    P[Next pages/client workspaces]
    API[Next Route Handlers]
    SA[Supabase Auth]
    PG[(PostgreSQL 17<br/>RLS + RPC + triggers)]
    ST[(Supabase Storage<br/>private buckets)]
    AI[AI providers<br/>BYOK]
    RS[Resend<br/>nhánh auth]
    EH[Supabase Send Email Hook<br/>nhánh auth]

    U --> CF
    CF --> P
    CF --> API
    P -->|supabase-js anon + user session| SA
    P -->|PostgREST / RPC| PG
    P -->|upload object| ST
    API -->|Bearer user JWT| SA
    API -->|PostgREST / RPC| PG
    API -->|signed URL / download / upload| ST
    API -->|provider API key từ request| AI
    SA -. email event .-> EH
    EH -. signed webhook .-> RS
~~~

### 5.2 Request flow thực tế

~~~mermaid
flowchart TD
    A[Next route page entry]
    B[ApplicationShell/AdminShell]
    C[Client workspace]
    D{Loại thao tác}
    E[Supabase JS table/view/RPC]
    F[Next API route]
    G[Validation + auth + rate limit]
    H[Domain helper / file generator]
    I[(Postgres RLS/RPC)]
    J[(Storage)]
    K[External provider]

    A --> B --> C --> D
    D -->|CRUD thông thường| E --> I
    D -->|file, AI, admin import, observability| F --> G
    G --> H
    H --> I
    H --> J
    H --> K
~~~

Không có lớp Controller → Service → Repository cổ điển. Tương đương thực tế:

1. **Page/Workspace** nhận input và giữ UI state.
2. **Supabase client hoặc route handler** là transport/controller.
3. **lib/** chứa pure domain/service helper khi logic đủ phức tạp.
4. **PostgreSQL RPC/trigger/RLS** chứa transaction, authorization và invariant.
5. **Supabase table/Storage** là persistence.

### 5.3 Architectural decisions quan trọng

- **Multi-tenant theo co_so_id.** Hầu hết bảng nghiệp vụ gắn tenant+năm học; composite FK ngăn liên kết chéo trường.
- **Database-first authorization.** UI capabilities chỉ cải thiện UX. RLS, grants và RPC kiểm tra actor/tenant.
- **Server route chỉ cho boundary nhạy cảm/nặng.** Signed URL, file finalization, report export, AI provider call và Excel import đi qua Next routes.
- **Client-side application shell.** Không có middleware.ts/proxy.ts; shell gọi auth.getUser(), tải role rồi redirect.
- **Snapshot báo cáo bất biến.** Report chính thức gắn source digest, file hash và state machine; submitted/approved artifacts bị chặn overwrite/delete.
- **Versioned standard theo năm học.** nam_hoc.bo_tieu_chuan_id cố định version; không được thay tùy ý sau khi có dữ liệu.
- **Synchronous processing.** Không có queue/worker nền; ZIP, DOCX và AI review chạy trong request.
- **BYOK AI.** Provider key ở sessionStorage, được gửi đến route cho từng request; không lưu DB.

## 6. Các module nghiệp vụ

| Module | Trách nhiệm, entry point và I/O | Dữ liệu/phụ thuộc | Rule, lỗi và impact |
|---|---|---|---|
| Auth/onboarding | Files: components/auth/login-form.tsx, school-picker.tsx, lib/auth/navigation.ts. Functions dùng signUp, signInWithPassword, fn_danh_sach_truong_dang_ky, fn_tu_dang_ky_vao_co_so. Input email/password/trường; output session + profile/role + redirect. | auth.users, co_so_giao_duc, nguoi_dung, nguoi_dung_vai_tro, vai_tro. | Trường phải active, cho tự đăng ký và có tỉnh. Verified auth user có thể chưa có app profile. Lỗi SDK/RPC được chuyển thành thông báo người dùng. |
| Profile/password | components/profile/profile-settings.tsx; fn_ho_so_cua_toi, fn_cap_nhat_ho_so_cua_toi; signInWithPassword rồi updateUser. | nguoi_dung, nguoi_dung_ho_so_rieng, auth.users. | Email chỉ đọc; DOB 1900 đến hôm nay theo múi giờ HCM. Đổi password UI yêu cầu 8 ký tự dù local Auth min 6. |
| Tenant/year/setup | components/setup/school-year-setup.tsx. Quản lý năm học, member, invitation, role, assignment và AI settings. | co_so_giao_duc, nam_hoc, lời mời, role tables, phan_cong_tieu_chi. | Kích hoạt một năm dùng fn_dat_nam_hoc_dang_hoat_dong; kế thừa dùng fn_tao_nam_hoc_ke_thua. Chuyển tenant/user có side effects lớn. |
| Standards | components/standards/standards-workspace.tsx; admin-standards.tsx. | bo_tieu_chuan, tieu_chuan, tieu_chi, muc_tieu_chi, gợi ý/chỉ số/nội hàm. | Version được gắn vào năm học; criteria phải thuộc version đó. Reference TT57 được seed bằng migration. |
| Evidence | components/evidence/evidence-workspace.tsx, evidence-detail.tsx, evidence-verification-workspace.tsx; lib/evidence.ts, lib/evidence-inspection.ts. | minh_chung, minh_chung_tieu_chi, tu_danh_gia_minh_chung, evidence bucket. | Tối đa 25 MiB, MIME/signature/OOXML/hash/path kiểm tra; finalize idempotent; signed URL 600 giây; soft delete; verified/non-demo/non-expired mới đủ điều kiện đánh giá. |
| Evidence health/admin | evidence-health.tsx, storage-orphan-maintenance.tsx, components/admin/admin-evidence.tsx. RPC fn_suc_khoe_minh_chung, orphan RPCs và fn_admin_* evidence. | Evidence metadata + Storage objects + audit. | Root hiện cho SYSTEM_ADMIN mở nội dung qua migration 072; tài liệu cũ “metadata-only” đã lỗi thời. |
| Assessment | components/assessment/assessment-workspace.tsx, internal-content-assessment.tsx, approval workspace; lib/assessment/*. | tu_danh_gia, nội hàm, evidence links, history. | Atomic save, optimistic revision, state machine. LegacyCriterionAssessmentForm còn export nhưng không thấy active call site. |
| Level/simulation | lib/assessment/level-engine.ts, simulation.ts, approval-readiness.ts. Pure functions nhận 15 criteria và trả result/reasons/gaps. | Không ghi DB. | Rule mức được mô tả tại mục 9.3; simulation không tạo record. |
| Improvement/Mẫu 2 | components/improvement/improvement-plan-workspace.tsx. | ke_hoach_cai_tien, noi_dung_mau_2, tieu_chuan/tieu_chi, users. | Soft archive, tenant owner invariant, 6 phần narrative + kế hoạch; AI draft tùy chọn. |
| Council | components/council/council-workspace.tsx. | hoi_dong_tu_danh_gia, thanh_vien_hoi_dong. | Một hội đồng/trường/năm; member phải cùng tenant/năm; Principal/Chair vào được UI và quản lý. DB cấp council.read cho Secretary/Member nhưng UI chưa expose route. |
| Reports | components/reports/*; lib/reports/data.ts, docx.ts, xlsx.ts, export.ts, routes.ts. | Hầu hết dữ liệu năm học, reports bucket, bao_cao. | Mẫu 1/2 là artifacts chính thức; readiness + source seal trước/sau generate; thiếu dữ liệu hiển thị cảnh báo đỏ. |
| Admin console | components/admin/*, app/quan-tri/*, RPC fn_admin_*. | Xuyên tenant nhưng bắt buộc SYSTEM_ADMIN. | Client shell guard + DB fn_require_system_admin. Participant transfer xóa/reset nhiều liên kết. |
| School Excel import | admin-school-import.tsx, app/api/quan-tri/co-so/import/route.ts, lib/schools/import.ts. | co_so_giao_duc qua fn_admin_nhap_danh_muc_co_so. | .xlsx, <=5 MiB, <=2.000 rows, preview trước commit, digest chống đổi file; trường mới inactive, không năm học, self-registration false. |
| Year data import | scripts/import-school-year.mjs và migrations 020/021/023/025. | dot_import, dong_import rồi tables nghiệp vụ. | Dry-run/staging/commit; hash idempotency; commit chỉ sau ready. |
| AI assistant | components/ai/ai-session-settings.tsx, lib/ai/*, three /api/ai routes. | Provider APIs; DB rate limit; evidence file khi review. | Timeout 20/30/60 giây, không retry. Full evidence content có thể gửi sang Gemini; privacy/consent Chưa xác định. |
| Observability | lib/observability/*, health và observability routes. | Cloudflare logs, fn_health_database, Storage probe. | Safe structured fields, request ID, no raw token/content. Không có external APM. |

## 7. Frontend, pages và routing

### 7.1 Layout và state

- **app/layout.tsx:** root HTML/layout, next/font/google, global CSS và AppLenis.
- **components/layout/application-shell.tsx:** authenticated school workspace; auth.getUser → nguoi_dung → fn_user_role_labels → capability/navigation. Tài khoản không role vẫn có thể vào /thiet-lap để onboarding.
- **app/quan-tri/layout.tsx + components/admin/admin-shell.tsx:** admin workspace; yêu cầu SYSTEM_ADMIN ở client và RPC admin tự kiểm tra lại.
- **components/shared/use-app-context.ts:** tải user profile, tenant và active school year.
- **components/shared/use-scoped-request.ts:** generation token loại response cũ khi context đổi.
- Không có global state library. State nằm trong React hooks/client workspaces.
- Validation chủ yếu là custom state + domain helper + database errors. Không có Zod/React Hook Form.
- Shared loading/error/empty state nằm trong components/ui/. app/error.tsx và app/global-error.tsx là error boundaries.

### 7.2 Route inventory

| Route | Entry/component | User/permission chính | Data/actions |
|---|---|---|---|
| / | app/page.tsx | Public | Landing và điều hướng login. |
| /login | app/login/page.tsx → LoginForm | Public | Sign in/sign up, school lookup, onboarding. |
| /quen-mat-khau | PasswordResetForm | Public/recovery session | Gửi reset email, verify OTP/token hash, update password. |
| /quyen-rieng-tu | app/quyen-rieng-tu/page.tsx | Public | Privacy content; cần cập nhật nếu AI/email data flow thay đổi. |
| /dashboard | DashboardWorkspace | Principal/Chair/Secretary | Tổng quan tenant/year/readiness. |
| /viec-cua-toi | MyWorkWorkspace | Management/Member/Teacher | Phân công tiêu chí của current user. |
| /bo-tieu-chuan | StandardsWorkspace | Management/Member/Teacher | Đọc standard version/criteria của năm. |
| /minh-chung | EvidenceWorkspace | Management/Member/Teacher | List/filter/page, tạo, tái sử dụng, link evidence. |
| /minh-chung/tao | EvidenceWorkspace mode tạo | Evidence create | Upload/link rồi finalize. |
| /minh-chung/[id] | EvidenceDetail | Evidence read | Metadata, signed URL, liên kết, AI review nếu có. |
| /minh-chung/suc-khoe | EvidenceHealth | Management | Health aggregation và object orphan maintenance. |
| /minh-chung/xac-minh | EvidenceVerificationWorkspace | Management | Approve/reject evidence. |
| /tu-danh-gia | AssessmentWorkspace/InternalContentAssessment | Management/Member | Phiếu nội hàm, evidence, mức và simulation. |
| /tu-danh-gia/cho-duyet | AssessmentApprovalWorkspace | Principal/Chair | Review, approve, return. |
| /ke-hoach-cai-tien | ImprovementPlanWorkspace | Management | Plan CRUD/archive, Mẫu 2 narrative, AI draft. |
| /hoi-dong-tu-danh-gia | CouncilWorkspace | Principal/Chair | Council và member CRUD. Database có council.read cho Secretary/Member, nhưng UI capability hiện không cho hai role này vào route. |
| /bao-cao | ReportExportWorkspace | Management | Readiness, notes, generate/download artifacts. |
| /bao-cao/cho-duyet | PendingReportsWorkspace | Principal/Chair | Report queue, approve/return. |
| /bao-cao/da-phe-duyet | ApprovedReportsWorkspace | Management/Viewer | List approved snapshots. |
| /bao-cao/da-phe-duyet/[id] | ApprovedReportDetail | Management/Viewer | Metadata + signed report file. |
| /van-ban-lien-quan | RelatedDocumentsWorkspace | Management | CRUD/archive related documents. |
| /nhat-ky | AuditLogWorkspace | Principal | Audit mutation log. |
| /thiet-lap | SchoolYearSetup | Principal/Chair hoặc onboarding account | Tenant/year/member/role/assignment/invitation/AI session. |
| /ho-so | ProfileSettings | Mọi authenticated account | Own profile, DOB và password. Route chưa có capability riêng. |
| /quan-tri | AdminOverview | SYSTEM_ADMIN | Cross-tenant metrics. |
| /quan-tri/co-so | AdminSchools + AdminSchoolImport | SYSTEM_ADMIN | School CRUD/options/principal + Excel import. |
| /quan-tri/nguoi-tham-gia | AdminParticipants | SYSTEM_ADMIN | Search/filter/configure participants. Root hiện profile-backed; nhánh auth thêm auth-only accounts. |
| /quan-tri/minh-chung | AdminEvidence | SYSTEM_ADMIN | Evidence grouped by school, technical flags/open. |
| /quan-tri/bo-tieu-chuan | AdminStandards | SYSTEM_ADMIN | Standard usage/metadata. |
| /quan-tri/van-hanh | AdminOperations | SYSTEM_ADMIN | Admin audit/operations. |
| /xac-thuc-email | EmailConfirmation | Nhánh auth | Chỉ tồn tại ở codex/auth-email-verification. |

### 7.3 UI authorization

Source of truth phía UI là **lib/auth/capabilities.ts** và **lib/auth/navigation.ts**. Capability guard không thay thế RLS. Khi thêm route:

1. thêm route/capability mapping;
2. cập nhật shell/navigation;
3. thêm database permission/RLS hoặc RPC guard;
4. cập nhật tests capability + pgTAP + role E2E;
5. kiểm tra deep link trực tiếp.

## 8. Backend và API inventory

Next route handler là controller/service boundary cho những thao tác cần giữ logic ở server. Các route tạo Supabase client bằng Bearer token của người dùng nên RLS vẫn áp dụng. Không có service container, DTO framework hoặc repository abstraction.

| Method + endpoint | Handler/helper | Validation và permission | DB/Storage/external side effect | Error/cache behavior |
|---|---|---|---|---|
| POST /api/ai/connection | app/api/ai/connection/route.ts; lib/ai/server.ts, provider-server.ts | Same-origin, JSON body, provider/model/key; authenticated/rate-limit theo shared helper | Gọi endpoint kiểm tra của provider | Timeout 20s; safe API error; không retry |
| POST /api/ai/draft | app/api/ai/draft/route.ts; lib/ai/server.ts | Same-origin, auth, prompt/context size, AI rate limit 12/5 phút/user | Gọi provider đã chọn; không persist draft | Timeout 30s; lỗi provider được chuẩn hóa |
| POST /api/ai/evidence-review | app/api/ai/evidence-review/route.ts; evidence-content.ts, evidence-review-data.ts, evidence-review.ts | Same-origin, Bearer auth, evidence access, request schema | Đọc evidence metadata/file, extract text hoặc base64, gọi Gemini | Timeout 60s; không retry; không persist quyết định |
| GET /api/bao-cao/danh-muc-minh-chung | route.ts → lib/reports/routes.ts và lib/reports/xlsx.ts | Bearer, UUID namHocId, capHoc, report.export, rate limit | Query report data; trả XLSX | no-store, request ID, safe response |
| GET /api/bao-cao/export-json | route.ts → report helpers | Như trên | Query full year package; trả JSON | no-store |
| GET /api/bao-cao/goi-minh-chung | route.ts → export.ts/xlsx.ts | Bearer + evidence_zip limit 2/10 phút | Tạo catalog, signed/download evidence, stream/buffer ZIP response | Concurrency 2; timeout file 30s; retry tối đa 3 cho network/5xx |
| GET /api/bao-cao/mau-1 | route.ts → data.ts/docx.ts | Bearer, report.export, readiness/source seal | Tạo và trả DOCX; ReportExportWorkspace mới là nơi upload snapshot rồi gọi fn_luu_trang_thai_bao_cao | no-store; warning trong file nếu thiếu data |
| GET /api/bao-cao/mau-2 | route.ts → data.ts/docx.ts | Như Mẫu 1 | Tạo Mẫu 2 từ narrative + plan | no-store |
| GET /api/health/live | app/api/health/live/route.ts | Public liveness | Không gọi dependency | 200 nếu process route hoạt động |
| GET /api/health | app/api/health/route.ts | Public health | Song song probe Supabase Auth, fn_health_database và Storage | Mỗi probe 2,5s; 200 healthy, 503 degraded |
| POST /api/minh-chung/[id]/signed-url | route.ts | Bearer, UUID; user read scope hoặc admin scope có kiểm tra | Storage createSignedUrl | TTL 600s; DB rate limit 60/phút |
| POST /api/minh-chung/finalize | route.ts; lib/evidence-inspection.ts | Bearer, một trong file hoặc URL, filename/date/UUID, 25 MiB, MIME/signature/OOXML/hash | Có thể đọc Storage object; gọi fn_tao_minh_chung_idempotent và liên kết tiêu chí | finalize_key chống duplicate; dọn/giữ object tùy failure path |
| GET /api/minh-chung/orphans | route.ts | Bearer, management permission, age 15 phút–7 ngày | fn_liet_ke_object_minh_chung_mo_coi | Danh sách giới hạn/batch |
| DELETE /api/minh-chung/orphans | route.ts | Như GET; body object paths | Xóa tối đa 20 object; fn_ghi_nhat_ky_don_storage_mo_coi | Audit kết quả từng batch |
| POST /api/observability/auth-failure | route.ts; lib/observability/auth-events.ts, edge-rate-limit.ts; caller trong components/auth/login-form.tsx | Same-origin, allowlisted event body, Cloudflare binding 20/phút | Structured warning/event log | Không ghi token/raw error |
| POST /api/observability/storage-failure | route.ts | Same-origin, allowlisted fields/rate-limit | Structured alert log | Không ghi URL signed/path nhạy cảm đầy đủ |
| GET /api/quan-tri/co-so/import | app/api/quan-tri/co-so/import/route.ts; lib/schools/import.ts | Bearer SYSTEM_ADMIN | Sinh Excel template | attachment response |
| POST /api/quan-tri/co-so/import | cùng handler | Same-origin, Bearer SYSTEM_ADMIN, multipart .xlsx <=5 MiB, <=2.000 rows, mode preview/commit | Parse/classify; commit gọi fn_admin_nhap_danh_muc_co_so | SHA-256 digest buộc commit đúng file đã preview |

### 8.1 Hợp đồng validation và lỗi

- **lib/api/validation.ts:** schemas/helpers cho UUID, enum, năm học, ngày và pagination.
- **lib/api/errors.ts:** ánh xạ validation/auth/forbidden/rate-limit/internal sang JSON an toàn.
- **lib/api/rate-limit.ts:** gọi fn_kiem_tra_gioi_han_api và trả thời gian retry.
- **lib/observability/request-context.ts:** kiểm tra same-origin khi caller dùng helper này; getRequestContext tạo request ID UUID mới và route gắn ID vào response.
- **lib/errors/user-message.ts:** chuyển lỗi Supabase/API thành thông báo UI.
- Route handler không được trả raw stack, JWT, provider key, signed URL lỗi hoặc nội dung minh chứng vào log.

## 9. Các workflow chính

### 9.1 Registration, email verification và login

Files chính:

- components/auth/login-form.tsx
- components/auth/school-picker.tsx
- lib/auth/navigation.ts
- lib/supabase/client.ts
- migrations 061 và 073
- Nhánh auth: components/auth/email-verification-dialog.tsx, email-confirmation.tsx, lib/auth/email-verification.ts, app/xac-thuc-email/page.tsx, supabase/functions/send-email/index.ts

~~~mermaid
sequenceDiagram
    actor User
    participant UI as LoginForm/SchoolPicker
    participant Auth as Supabase Auth
    participant DB as PostgreSQL RPC
    participant Hook as Send Email Hook
    participant Resend

    User->>UI: Chọn tỉnh/trường, nhập email/password
    UI->>DB: fn_danh_sach_truong_dang_ky
    DB-->>UI: Trường active cho tự đăng ký
    UI->>Auth: signUp(metadata: họ tên, school id/code)
    opt Hosted confirmation được bật và nhánh auth đã deploy
        Auth->>Hook: Signed email webhook
        Hook->>Hook: Verify Standard Webhooks signature
        Hook->>Resend: HTML + plain text + app URL
        Resend-->>User: Email xác thực
        User->>UI: /xac-thuc-email, bấm xác thực
        UI->>Auth: verifyOtp
    end
    User->>UI: Đăng nhập
    UI->>Auth: signInWithPassword
    Auth-->>UI: User session
    UI->>DB: fn_tu_dang_ky_vao_co_so
    DB->>DB: Check email_confirmed_at + school + tenant
    DB->>DB: Create nguoi_dung + TEACHER nếu chưa có
    UI->>DB: fn_user_role_labels
    DB-->>UI: Roles
    UI-->>User: Redirect theo role
~~~

Điểm cần giữ:

- Auth user và nguoi_dung là hai lifecycle khác nhau. “verified nhưng pending profile” là trạng thái hợp lệ.
- Hosted email confirmation có thể khác config local; config.toml hiện để enable_confirmations=false và max_frequency=1s.
- Nhánh auth dùng resend cooldown 60 giây ở sessionStorage nhưng server/Auth vẫn phải rate-limit.
- Login/logout dùng Supabase SDK. Logout gọi signOut và đưa về login.
- Không tìm thấy execution path gửi email cho loi_moi_thanh_vien; invitation hiện là DB/UI workflow.

### 9.2 Password reset và profile

1. PasswordResetForm gọi resetPasswordForEmail với redirect URL từ public app URL.
2. Callback đọc token_hash/type và gọi verifyOtp(type=recovery).
3. Người dùng nhập mật khẩu mới; UI gọi updateUser({ password }).
4. ProfileSettings gọi fn_ho_so_cua_toi.
5. Cập nhật tên/điện thoại/ngày sinh gọi fn_cap_nhat_ho_so_cua_toi; DOB nằm ở bảng riêng owner-only.
6. Đổi mật khẩu trong profile reauthenticate bằng signInWithPassword rồi mới updateUser.

Password hashing, refresh-token issuing và expiry enforcement do Supabase Auth cung cấp. Thuật toán hashing cụ thể **Chưa xác định từ repository**.

### 9.3 Evidence upload/finalize/reuse

~~~mermaid
sequenceDiagram
    actor User
    participant EW as EvidenceWorkspace
    participant ST as Supabase Storage
    participant API as /api/minh-chung/finalize
    participant Inspect as evidence-inspection
    participant DB as fn_tao_minh_chung_idempotent

    User->>EW: Chọn file hoặc URL + tiêu chí
    alt File
        EW->>ST: Upload vào evidence/{tenant}/{year}/...
        ST-->>EW: storage_path
    end
    EW->>API: Bearer + metadata + finalize_key
    API->>Inspect: Kiểm tra tên, size, MIME, magic bytes, OOXML, SHA-256
    Inspect-->>API: normalized metadata
    API->>DB: Atomic finalize/idempotent create
    DB->>DB: Sinh mã MC theo tenant + logical criterion code
    DB->>DB: Insert minh_chung + links + audit
    DB-->>API: evidence id/code
    API-->>EW: Success
~~~

Rules:

- Chỉ một source: file hoặc URL.
- File tối đa 25 MiB và thuộc MIME allowlist; extension không đủ để chấp nhận file.
- Storage path phải nằm dưới tenant/year.
- finalize_key do client sinh, unique theo tenant để retry không cấp mã mới.
- Tái sử dụng dùng fn_tim_minh_chung_de_dung_lai rồi fn_gan_minh_chung_tieu_chi.
- Signed URL chỉ do server route cấp, 600 giây.
- Evidence đủ điều kiện tự đánh giá phải đã xác minh, không demo, chưa hết giá trị tại min(hôm nay, ngày kết thúc năm học).

### 9.4 Tự đánh giá và engine tính mức

Entry UI hiện hành là InternalContentAssessment trong AssessmentWorkspace. Save gọi fn_luu_phieu_noi_ham_atomic; trạng thái gọi fn_cap_nhat_trang_thai_tu_danh_gia.

Business rule đã xác minh trong lib/assessment/level-engine.ts:

- Dataset chuẩn có đúng 15 tiêu chí: 8 bắt buộc và 7 tiêu chí còn lại.
- Một tiêu chí đạt mức >=1 phải có mô tả M1 và ít nhất một mã minh chứng hợp lệ.
- Mức 2 còn yêu cầu mô tả M2.
- Toàn trường đạt **Mức 1** khi cả 8 tiêu chí bắt buộc đạt M1 và ít nhất 5/7 tiêu chí còn lại đạt M1.
- Toàn trường đạt **Mức 2** khi cả 8 tiêu chí bắt buộc đạt M2, ít nhất 5/7 tiêu chí còn lại đạt M2 và mọi tiêu chí còn lại ít nhất đạt M1.
- Nếu bất kỳ cấp học nào không đạt M1, kết quả tổng trường là chưa đạt; tổng hợp lấy mức thấp nhất giữa các cấp.
- simulation.ts/deXuatPhuongAnToiThieu chỉ tính phương án, không ghi database.

State flow:

~~~mermaid
stateDiagram-v2
    [*] --> nhap
    nhap --> dang_ra_soat
    ke_thua_cho_cap_nhat --> nhap
    dang_ra_soat --> cho_duyet
    cho_duyet --> da_duyet
    cho_duyet --> nhap: trả lại
    da_duyet --> [*]
~~~

Database trigger chặn direct status update và thay link evidence khi record đã khóa. revision tăng mỗi update để tránh ghi đè dữ liệu đã thay đổi.

### 9.5 Report generation/approval

~~~mermaid
sequenceDiagram
    actor User
    participant UI as ReportExportWorkspace
    participant API as /api/bao-cao/*
    participant Data as lib/reports/data.ts
    participant DB as PostgreSQL RPC/RLS
    participant Gen as DOCX/XLSX/ZIP builder
    participant ST as reports/evidence Storage

    User->>UI: Chọn năm học + cấp học + loại báo cáo
    UI->>API: Bearer + scope
    API->>DB: permission + rate limit + readiness
    API->>DB: fn_lay_niem_phong_nguon_bao_cao
    API->>Data: Load tenant/year/criteria/assessment/evidence/plan/council
    Data->>DB: Concurrent scoped queries
    API->>Gen: Build artifact
    opt ZIP minh chứng
        Gen->>ST: Signed/download files, concurrency 2
    end
    API->>DB: Recheck source seal
    API-->>UI: Generated artifact
    UI->>ST: Upload official snapshot
    UI->>DB: fn_luu_trang_thai_bao_cao
    UI-->>User: Download/status
~~~

- Mẫu 1/Mẫu 2 DOCX là official artifacts; XLSX/ZIP/JSON là output hỗ trợ.
- Missing narrative/evidence trong Mẫu 1 được đánh dấu đỏ “[CHƯA CÓ DỮ LIỆU - không xuất bản chính thức]”.
- Report chỉ duyệt khi readiness đạt và file snapshot thật tồn tại.
- Source manifest/digest ngăn phê duyệt file tạo từ dữ liệu đã thay đổi.
- Submitted/approved file không được overwrite/delete; trả lại phải có lý do 5–1.000 ký tự.

### 9.6 Admin Excel school-directory import

1. AdminSchools tải template bằng GET /api/quan-tri/co-so/import.
2. POST mode=preview nhận multipart .xlsx.
3. lib/schools/import.ts đọc workbook, normalize header/value, classify create/update/unchanged/error.
4. Route giới hạn 5 MiB và 2.000 rows, tính SHA-256 và trả preview/digest.
5. UI hiển thị kết quả; commit gửi lại **cùng file** và digest.
6. Route tính lại digest; nếu khác thì từ chối.
7. fn_admin_nhap_danh_muc_co_so upsert trong database.
8. Trường mới mặc định inactive, chưa có năm học và cho_phep_tu_dang_ky=false.

Import này không dùng bucket imports. Bucket imports phục vụ batch import dữ liệu năm học ở migrations 020.

### 9.7 AI draft và evidence review

1. AiSessionSettings ghi provider/model/key vào sessionStorage với key pdt-quality:ai-session-config.
2. Client gửi key trong request body/header theo helper lib/ai/client.ts.
3. Route same-origin + auth + input validation + fn_kiem_tra_gioi_han_api.
4. provider-server.ts gọi endpoint provider.
5. Draft trả text về UI và không tự ghi nội dung chính thức.
6. Evidence review tải file mà user có quyền đọc, extract PDF/Office/text hoặc base64 image và gọi Gemini.
7. Kết quả chỉ là gợi ý, không đổi trạng thái xác minh/mức đạt.

Không có retry/backoff; timeout là 20s connection, 30s draft và 60s evidence review. Real API-key E2E chưa được chứng minh trong progress.md.

## 10. Authentication, session và RBAC

### 10.1 Session/token

- Browser singleton: lib/supabase/client.ts.
- Environment public: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_APP_URL.
- Local config: JWT expiry 3.600 giây; refresh-token rotation bật; reuse interval 10 giây.
- **(Suy đoán):** access/refresh token storage và automatic refresh dùng defaults của supabase-js vì app không override storage/persistSession.
- API routes nhận Bearer user access token và tạo scoped Supabase client. Không dùng service_role trong app runtime.
- Logout gọi Supabase signOut.
- Anonymous sign-in, SMS, OAuth, passkey và MFA đều không bật trong config local.
- CAPTCHA không được cấu hình.

### 10.2 UI capability matrix

| Capability/page group | SYSTEM_ADMIN | PRINCIPAL | CHAIR | SECRETARY | MEMBER | TEACHER | VIEWER |
|---|---:|---:|---:|---:|---:|---:|---:|
| Admin pages | ✓ | | | | | | |
| Dashboard | | ✓ | ✓ | ✓ | | | |
| Work/standards/evidence | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Evidence health/verify | | ✓ | ✓ | ✓ | | | |
| Assessment edit/read | | ✓ | ✓ | ✓ | ✓ | | |
| Assessment approval | | ✓ | ✓ | | | | |
| Improvement/report export | | ✓ | ✓ | ✓ | | | |
| Council manage | | ✓ | ✓ | | | | |
| Council page/manage | | ✓ | ✓ | | | | |
| Approved reports | | ✓ | ✓ | ✓ | | | ✓ |
| Audit | | ✓ | | | | | |
| Settings | | ✓ | ✓ | | | | |
| Own profile | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

### 10.3 Database permission summary

- PRINCIPAL: full evidence including delete/verify; assignment; audit read; assessment approve; report export/approve; import; council manage.
- SELF_ASSESSMENT_CHAIR: gần Principal nhưng không có evidence.delete.
- SECRETARY: evidence create/update/link/unlink/verify; assessment write; report export; import; council read.
- MEMBER: standards/evidence read/create/update/link; assignment read; assessment read/write; council read; không có report.read.
- TEACHER: standards/criteria/evidence read/create/update; không có assessment.read.
- VIEWER: report.read; helper chỉ trả report approved.
- SYSTEM_ADMIN: admin RPC xuyên tenant qua fn_require_system_admin.

### 10.4 Guard caveats

- fn_current_nguoi_dung_id và fn_current_co_so_id chỉ trả user trạng thái active.
- fn_has_permission kiểm tra role validity dates và tenant.
- **Rủi ro P0:** fn_has_role và fn_user_role_labels không kiểm tra valid_from/valid_until. fn_require_system_admin lại dùng fn_has_role; role hết hạn, kể cả SYSTEM_ADMIN, có thể vẫn thỏa guard.
- ApplicationShell/AdminShell là client guards; unauthorized page có thể render ngắn trước redirect, nhưng data vẫn phải bị RLS/RPC chặn.
- inactive/locked app profile làm tenant helpers trả null nhưng không chủ động revoke Supabase Auth session.
- Không tìm thấy trigger đồng bộ auth.users.email sang nguoi_dung.email sau đổi email.

### 10.5 Auth branch và verified accounts

Migrations 076–077 trên codex/auth-email-verification bổ sung:

- fn_admin_danh_sach_tai_khoan: đọc auth.users left join nguoi_dung, trả pending_verification/pending_profile/app status.
- fn_admin_cau_hinh_tai_khoan_da_xac_thuc: chỉ SYSTEM_ADMIN, bắt buộc email_confirmed_at; tạo nguoi_dung + TEACHER nếu thiếu rồi áp dụng cấu hình.

Deploy UI admin mới trước hai migrations này sẽ lỗi. Hosted Auth Site URL, redirect allowlist, email confirmation và Send Email Hook là Dashboard configuration ngoài db push.

## 11. Database, RLS, RPC, trigger và Storage

### 11.1 Nguồn schema và convention

- PostgreSQL 17, extension pgcrypto.
- Migrations hiện có trong working tree: 001–075; nhánh auth thêm 076–077.
- supabase/config.toml tắt seed file riêng; reference data được insert từ migrations.
- PK chủ yếu UUID default gen_random_uuid().
- Tenant tables dùng co_so_id; nhiều bảng thêm composite FK với nam_hoc hoặc nguoi_dung để chặn cross-tenant reference.
- created_at/updated_at là timestamptz; fn_set_updated_at + triggers duy trì updated_at.
- Soft delete/archive chỉ xuất hiện có chủ đích: minh_chung.deleted_at; ke_hoach_cai_tien và van_ban_lien_quan có archived_at/archived_by.
- Không có down migrations. Database rollback cần backup/restore và maintenance window.

### 11.2 Enum/status

| Type | Giá trị |
|---|---|
| loai_hinh_co_so | mam_non, pho_thong, gdtx |
| cap_hoc | mam_non, tieu_hoc, thcs, thpt, gdtx, khac |
| trang_thai_co_so | active, inactive |
| trang_thai_nam_hoc | chuan_bi, dang_hoat_dong, da_khoa, luu_tru |
| trang_thai_nguoi_dung | active, inactive, locked, invited |
| trang_thai_xac_minh_minh_chung | cho_xac_minh, da_xac_minh, tu_choi, het_hieu_luc |
| trang_thai_tu_danh_gia | nhap, ke_thua_cho_cap_nhat, dang_ra_soat, cho_duyet, da_duyet |
| trang_thai_ke_hoach_cai_tien | chua_thuc_hien, dang_thuc_hien, hoan_thanh, cham_tien_do, khong_thuc_hien |
| loai_bao_cao | mau_1_tu_danh_gia, mau_2_ke_hoach_cai_tien, danh_muc_minh_chung, goi_minh_chung, du_lieu_nam_hoc_json |

### 11.3 Table catalog

Kiểu bên dưới là trạng thái logic cuối sau migration 075. “FK scope” chỉ composite foreign key tenant/year; xem migrations được dẫn để có tên constraint chính xác.

#### Tenant, Auth, RBAC và audit

| Table | Columns chính và constraints | Ý nghĩa |
|---|---|---|
| co_so_giao_duc | id uuid PK; ten varchar(255) NN; ma_truong varchar(100) unique + normalized unique lower(trim); loai_hinh enum; cap_hoc enum[]; cong_lap bool; dia_chi text; co_quan_quan_ly varchar; nam_thanh_lap smallint; tinh_thanh varchar; phuong_xa varchar; loai_hinh_dao_tao/loai_hinh_truong/nguon_danh_muc varchar; cho_phep_tu_dang_ky bool default false; trang_thai enum; timestamps | Tenant trường. Self-registration chỉ khi active, có mã/tỉnh và flag bật. |
| danh_muc_tinh_thanh | ma char(2) PK; ten text NN unique, nonblank | 34 tỉnh/thành seed trong 073. co_so_giao_duc.tinh_thanh là text, không có FK. |
| nam_hoc | id uuid PK; co_so_id FK; ten varchar(20); start/end date; trang_thai enum; ke_thua_tu_nam_hoc_id self FK; bo_tieu_chuan_id FK NN; timestamps; unique tenant+ten và id+tenant; end>start | Một active year tối đa cho mỗi tenant qua partial unique index. |
| nguoi_dung | id uuid PK; auth_user_id uuid unique FK auth.users ON DELETE CASCADE; co_so_id FK; ho_ten; email; dien_thoai; trang_thai; timestamps; unique id+tenant | App profile; không đồng nhất lifecycle với Auth user. |
| nguoi_dung_ho_so_rieng | auth_user_id PK/FK auth.users; ngay_sinh date >=1900; updated_at | PII owner-only, không join vào admin list mặc định. |
| vai_tro | id PK; ma unique; ten; mo_ta; pham_vi default co_so; scope nullable; is_system default false; timestamps | Role catalog. scope/is_system có ít execution path; pham_vi là field seed chính. |
| quyen | id PK; ma unique; ten/mo_ta; resource; action; created_at | Permission catalog resource.action. |
| vai_tro_quyen | vai_tro_id + quyen_id composite PK/FKs; created_at | N:N role-permission. |
| nguoi_dung_vai_tro | user/role/co_so composite PK; valid_from/valid_until; created_by FK; created_at; composite user+tenant FK | Role assignment có hiệu lực theo ngày. |
| loi_moi_thanh_vien | id PK; tenant/email/name/role/inviter; recipient auth id; status check; expiry default 14 ngày; response/timestamps; normalized lowercase email | Invitation state; không thấy email sender. |
| nhat_ky_truy_cap | id; tenant; actor; action; object/type/id; old/new jsonb; ip inet; user_agent; thoi_diem | Mutation/admin audit. Current write paths không populate IP/user_agent. |
| gioi_han_api | auth_user_id + action + window-start PK; co_so_id; count; timestamps; action check gồm report_export/evidence_zip/evidence_signed_url/ai_generate | Atomic fixed-window counters; chưa có cleanup job. |

#### Standards và nội hàm

| Table | Columns chính và constraints | Ý nghĩa |
|---|---|---|
| bo_tieu_chuan | id; ma_van_ban; ten; effective/expiry dates; loai_hinh; version; status; timestamps; unique document+type+version | Version pháp lý của standard. |
| tieu_chuan | id; bo_id FK; so_thu_tu 1–4; ten; timestamps; unique bo+order | Nhóm tiêu chuẩn. |
| tieu_chi | id; tieu_chuan_id FK; ma regex 1.1–4.5; ten; mandatory; applicable type; order; timestamps; unique standard+code | 15 tiêu chí dùng bởi assessment engine. |
| muc_tieu_chi | id; tieu_chi_id; muc 1/2; requirement text; timestamps; unique criterion+level | Yêu cầu theo mức. |
| minh_chung_goi_y | id; tieu_chi_id; content group/description/order; timestamps | Danh mục gợi ý minh chứng. |
| chi_so_dinh_luong | id; tieu_chi_id; code/name/unit/formula/description/order; timestamps; unique criterion+code | Định nghĩa chỉ số. |
| noi_ham | id; muc_tieu_chi_id; ma; original quote; content/order/source; timestamps; unique requirement+code | Nội hàm tách từ requirement. |
| menh_de_trang_thai | id; noi_ham_id; ma; content; loai enum-check; pass/fail/evidence flags; order; timestamps; invariants đồng bộ flags với type | Các lựa chọn trạng thái nội hàm. |
| lua_chon_noi_ham | id; assessment id; nội hàm; mệnh đề composite FK; actual text; revision; created/updated by + timestamps; unique assessment+nội hàm | Lựa chọn của trường trên từng nội hàm. |
| lua_chon_noi_ham_minh_chung | lua_chon_id + minh_chung_id PK; created_by/at | N:N nội hàm selection-evidence. |

#### Evidence và self-assessment

| Table | Columns chính và constraints | Ý nghĩa |
|---|---|---|
| bo_dem_ma_minh_chung | co_so_id + ma_tieu_chi varchar(10) PK; so_tiep_theo positive; updated_at | Counter mã MC theo logical criterion code. Migration 035 xóa UUID criterion cũ và truncate/backfill. |
| minh_chung | id; tenant/year; ma unique per tenant; ten; loai_tep; external/storage path; hash_tep SHA-256; size; issue/expiry dates; uploader/verifier/timestamps/note; verification enum; deleted_at; demo flag; finalize_key; technical-review fields; timestamps; unique id+tenant+year and tenant+finalize_key partial | Metadata của file/link. FK scope với school year. |
| minh_chung_tieu_chi | evidence+criterion composite PK; level 1/2; original criterion flag; created_by/at; partial unique one original criterion/evidence | Ma trận tái sử dụng evidence giữa criteria. |
| tu_danh_gia | id; tenant/year/criterion/cap_hoc; M1/M2 descriptions + booleans; muc_dat 0/1/2; author/approver; update time/status; inherited id; demo flag; minh_chung_can_ra_soat; revision; timestamps; unique tenant+year+criterion+level | Assessment row và state machine. |
| tu_danh_gia_minh_chung | id; tenant/year/assessment/evidence; created_by/at/updated_at; unique assessment+evidence; composite scope FKs | Evidence set cụ thể cho assessment/cấp học. |
| lich_su_tu_danh_gia | id; assessment; actor; old/new level và M1/M2 flags; reason; created_at | History khi level thay đổi. |
| phan_cong_tieu_chi | id; tenant/year/user/criterion/cap_hoc; role strings; start/end dates; created_by; can_ra_soat; timestamps; unique NULLS NOT DISTINCT year+user+criterion+cap | Assignment, cấp học bắt buộc cho write mới. |
| nhan_xet_tieu_chuan | id; tenant/year/standard/cap; strengths/limitations/improvement direction; updater; demo flag; timestamps; unique scope | Narrative cho Mẫu 1. |
| ke_hoach_cai_tien | id; tenant/year; standard/criterion; content/objective/activity/result indicator; date range; owner; resources/expected evidence/status/note; demo flag; archived_at/by; timestamps | Improvement plan; owner phải cùng tenant. |
| so_lieu_dinh_luong | id; tenant/year/indicator/cap; numeric value/note/author; timestamps; unique scope | Metric values. |
| van_ban_lien_quan | id; tenant/year; name/number/issuer/dates; URL/note; archived_at/by; timestamps | Related document; HTTP(S) và date order constraints. |
| noi_dung_mau_2 | id; tenant/year/cap; sáu narrative text fields; updater; timestamps; unique scope | Phần narrative của Mẫu 2. |

#### Council, reports và imports

| Table | Columns chính và constraints | Ý nghĩa |
|---|---|---|
| hoi_dong_tu_danh_gia | id; tenant/year; name/decision/date/status; timestamps; unique tenant+year và id+scope | Một hội đồng cho mỗi school year. |
| thanh_vien_hoi_dong | id; council/user; tenant/year; title/role/order; created_at; unique council+user; composite scope FKs | Member phải thuộc cùng tenant/year. |
| bao_cao | id; tenant/year/cap; report type/version/status; storage path/file name/MIME/size/SHA-256/export metadata; source_manifest/source_digest; creator/sender/approver + timestamps; return reason; timestamps; unique scope+type+version | Versioned report snapshot và approval workflow. |
| dot_import | id; tenant/year; original filename/hash/storage path/status; total/valid/error counts; creator; committed_at/timestamps; unique tenant+year+hash | Import batch state machine. |
| dong_import | id; batch/tenant/year/row number/type/data jsonb/errors[]/timestamps; unique batch+row | Staging rows trước transaction commit. |

### 11.4 Relationships

~~~mermaid
erDiagram
    AUTH_USERS ||--o| NGUOI_DUNG : auth_user_id
    AUTH_USERS ||--o| NGUOI_DUNG_HO_SO_RIENG : auth_user_id
    CO_SO_GIAO_DUC ||--o{ NGUOI_DUNG : co_so_id
    CO_SO_GIAO_DUC ||--o{ NAM_HOC : co_so_id
    BO_TIEU_CHUAN ||--o{ NAM_HOC : bo_tieu_chuan_id
    NGUOI_DUNG ||--o{ NGUOI_DUNG_VAI_TRO : has
    VAI_TRO ||--o{ NGUOI_DUNG_VAI_TRO : assigned
    VAI_TRO ||--o{ VAI_TRO_QUYEN : grants
    QUYEN ||--o{ VAI_TRO_QUYEN : mapped
    BO_TIEU_CHUAN ||--o{ TIEU_CHUAN : contains
    TIEU_CHUAN ||--o{ TIEU_CHI : contains
    TIEU_CHI ||--o{ MUC_TIEU_CHI : defines
    MUC_TIEU_CHI ||--o{ NOI_HAM : decomposes
    NOI_HAM ||--o{ MENH_DE_TRANG_THAI : offers
    NAM_HOC ||--o{ MINH_CHUNG : scopes
    MINH_CHUNG ||--o{ MINH_CHUNG_TIEU_CHI : links
    TIEU_CHI ||--o{ MINH_CHUNG_TIEU_CHI : uses
    NAM_HOC ||--o{ TU_DANH_GIA : scopes
    TIEU_CHI ||--o{ TU_DANH_GIA : evaluates
    TU_DANH_GIA ||--o{ TU_DANH_GIA_MINH_CHUNG : cites
    MINH_CHUNG ||--o{ TU_DANH_GIA_MINH_CHUNG : cited
    TU_DANH_GIA ||--o{ LUA_CHON_NOI_HAM : answers
    LUA_CHON_NOI_HAM ||--o{ LUA_CHON_NOI_HAM_MINH_CHUNG : supports
    NAM_HOC ||--o{ PHAN_CONG_TIEU_CHI : assigns
    NGUOI_DUNG ||--o{ PHAN_CONG_TIEU_CHI : receives
    NAM_HOC ||--o{ HOI_DONG_TU_DANH_GIA : has
    HOI_DONG_TU_DANH_GIA ||--o{ THANH_VIEN_HOI_DONG : includes
    NAM_HOC ||--o{ BAO_CAO : snapshots
    NAM_HOC ||--o{ KE_HOACH_CAI_TIEN : plans
    NAM_HOC ||--o{ DOT_IMPORT : imports
    DOT_IMPORT ||--o{ DONG_IMPORT : stages
~~~

### 11.5 Views

| View | Mục đích |
|---|---|
| v_tieu_chi_nam_hoc | Chỉ criteria thuộc standard version được khóa vào school year. |
| v_minh_chung_hop_le_danh_gia | Evidence hợp lệ cho assessment; version cuối được thay ở migrations 033/055. |
| v_co_so_metadata_can_ra_soat | School metadata lịch sử chưa thỏa invariant mới. |
| v_phan_cong_can_ra_soat | Assignment thiếu/sai cấp học. |
| v_thanh_vien_hoi_dong_can_ra_soat | Council member sai tenant/year/status. |
| v_bao_cao_bo_tro_can_ra_soat | Supporting report artifacts cần review. |
| v_noi_ham_tieu_chi | Flatten standard → criterion → level requirement → nội hàm/mệnh đề. |

### 11.6 Indexes và unique constraints

Core indexes trong 001: tenant/year/user/audit lookup, standard hierarchy, evidence tenant+year/code/hash, evidence-criterion, assessment tenant+year/criterion và quantitative-data scope. Các index/constraint bổ sung có ý nghĩa vận hành:

| Nhóm | Index/constraint |
|---|---|
| Single active year | uq_nam_hoc_dang_hoat_dong |
| One original criterion/evidence | uq_minh_chung_mot_tieu_chi_goc |
| Standard version | idx_nam_hoc_bo_tieu_chuan |
| Invitations | uq_loi_moi_thanh_vien_dang_cho, idx_loi_moi_thanh_vien_email |
| Import | idx_dot_import_tenant_year, idx_dong_import_batch |
| Evidence list/search | idx_minh_chung_tenant_year_created_active, idx_minh_chung_tenant_year_status_created_active, idx_minh_chung_tieu_chi_criterion_evidence |
| Idempotent finalize | uq_minh_chung_finalize_key_tenant |
| Assessment evidence | idx_tdg_minh_chung_scope, idx_tdg_minh_chung_evidence |
| Assignment | uq_phan_cong_nam_nguoi_tieu_chi_cap, idx_phan_cong_scope |
| Council | uq_hoi_dong_co_so_nam_hoc, idx_thanh_vien_hoi_dong_scope |
| Report approval | idx_bao_cao_hang_doi_duyet |
| Operational active rows | idx_ke_hoach_active_scope, idx_van_ban_active_scope |
| Internal content | ix_noi_ham_muc_thu_tu, ix_menh_de_noi_ham_thu_tu, ix_lua_chon_noi_ham_assessment, ix_lua_chon_noi_ham_evidence |
| Directory/admin | idx_co_so_danh_muc_dang_ky, idx_co_so_admin_trang_thai_ten, uq_co_so_ma_truong_normalized |
| Admin evidence | idx_minh_chung_admin_kiem_tra |
| API/audit | idx_gioi_han_api_user_window, idx_nhat_ky_tenant_object_time |

Danh sách đầy đủ và predicates chính xác nằm ngay cạnh DDL trong migrations 001, 003, 005, 018, 020, 026, 033, 037, 040, 042, 044, 045, 048, 056, 059, 061, 064 và 075.

### 11.7 RLS và grants

- RLS bật trên toàn bộ application tables.
- Migration 052 revoke direct mutation cho public/anon/authenticated trên toàn schema.
- Direct CRUD chỉ còn cho hội đồng, kế hoạch, thành viên hội đồng và văn bản liên quan; nhận xét/Mẫu 2 cho insert/update. Các write flow khác dùng RPC.
- Migration 017 cố định search_path=pg_catalog,public cho sensitive functions, revoke execute public/anon và grant authenticated có chọn lọc.
- School directory là anonymous exception: column-level SELECT, RLS chỉ expose active+self-registration+province, RPC chạy SECURITY INVOKER.
- SECURITY DEFINER RPC mới phải: xác nhận auth.uid, current app user, tenant, permission; fixed search_path; revoke default execute; explicit grant; pgTAP cross-tenant/role tests.

### 11.8 RPC và trigger quan trọng

| Nhóm | Functions/triggers |
|---|---|
| Identity/RBAC | fn_current_nguoi_dung_id, fn_current_co_so_id, fn_has_role, fn_has_permission, fn_user_role_labels, fn_require_system_admin |
| Onboarding | fn_danh_sach_truong_dang_ky, fn_tu_dang_ky_vao_co_so, invitation RPCs, fn_cap_nhat_vai_tro_nguoi_dung |
| Year/assignment | fn_tao_nam_hoc_ke_thua, fn_dat_nam_hoc_dang_hoat_dong, fn_phan_cong_tieu_chi_cho_nguoi_dung |
| Evidence | fn_sinh_ma_minh_chung, fn_tao_minh_chung_idempotent, fn_tim_minh_chung_de_dung_lai, fn_gan_minh_chung_tieu_chi, fn_xac_minh_minh_chung, orphan/admin open RPCs |
| Assessment | fn_luu_tu_danh_gia_atomic, fn_luu_phieu_noi_ham_atomic, fn_cap_nhat_trang_thai_tu_danh_gia; revision/workflow/evidence triggers |
| Report | fn_kiem_tra_san_sang_bao_cao, fn_report_source_manifest_for_tenant, fn_lay_niem_phong_nguon_bao_cao, fn_luu_trang_thai_bao_cao; snapshot/artifact/demo guards |
| Import | fn_tao_dot_import, fn_ghi_dong_import, fn_hoan_tat_staging_import, fn_commit_dot_import, fn_admin_nhap_danh_muc_co_so |
| Audit/rate/health | fn_log_audit, fn_log_user_access, fn_kiem_tra_gioi_han_api, fn_health_database |
| Admin | fn_admin_* trong migrations 064, 066, 067, 069, 070, 072, 073, 075; nhánh auth 076/077 |

### 11.9 Storage

| Bucket | Public | Policy/contract |
|---|---:|---|
| evidence | false | 25 MiB; PDF, Word, Excel, JPEG/PNG/WebP, CSV/text; path tenant/year; RLS theo permission và metadata. |
| reports | false | Read theo report permission; VIEWER chỉ approved. Submitted/approved snapshot không overwrite/delete. |
| imports | false | Tenant-prefix; chỉ import.manage select/insert/delete. |

Excel school-directory import không dùng Storage. Config local chỉ khai báo bucket evidence; reports/imports được tạo/harden qua migrations.

## 12. External integrations

| Service | Purpose và vị trí tích hợp | Authentication/configuration | Flow, failure và rate/retry |
|---|---|---|---|
| Supabase Auth | Identity, password recovery, session. lib/supabase/client.ts, auth components, shells. | Public project URL + anon key; user access token. Hosted config ở Dashboard. | SDK errors được UI normalize. Local rate limits trong config.toml. Không có app retry. |
| Supabase PostgREST/RPC | Persistence, transaction, RBAC/RLS. Gọi từ client workspaces và server routes. | Anon key + user JWT. | RLS/SQLSTATE là error boundary. API max_rows=1000; UI list chủ yếu paginate 25. |
| Supabase Storage | Evidence/report/import objects. | User JWT và Storage policies; signed URL từ server. | Private buckets; upload/finalize là nhiều bước nên orphan recovery tồn tại. |
| Cloudflare Workers/OpenNext | Host toàn bộ Next app. wrangler.jsonc và deployment scripts. | CLOUDFLARE_ACCOUNT_ID/API_TOKEN chỉ ở deployment environment. | Worker logs bật; failed deploy không tự migrate DB. Rollback chỉ Worker. |
| Resend | Transactional Auth email, chỉ nhánh codex/auth-email-verification. | RESEND_API_KEY; AUTH_EMAIL_FROM; domain/DNS phải cấu hình ngoài repo. | Supabase signed webhook → Edge Function → Resend HTML/plain. Không retry/backoff/dedupe nội bộ; generic 500 khi fail. |
| Supabase Send Email Hook | Chuyển signup/recovery email sang Edge Function. | SEND_EMAIL_HOOK_SECRET; PUBLIC_APP_URL; SUPABASE_URL platform. | verify_jwt=false có chủ đích vì dùng Standard Webhooks signature. Hook/Dashboard state Chưa xác định. |
| OpenAI | AI connection/draft qua Responses API. | User BYOK gửi theo request, lưu sessionStorage. | Timeout; không retry; failure chỉ ảnh hưởng AI helper. |
| Google Gemini | AI draft và evidence review. | User BYOK. | Evidence review có thể gửi full content; privacy/consent Chưa xác định. |
| Anthropic Claude | AI draft qua Messages API. | User BYOK. | Không retry/backoff. |
| DeepSeek | AI draft qua Responses-compatible API. | User BYOK. | Không retry/backoff. |
| Qwen DashScope | AI draft qua Responses-compatible API. | User BYOK. | Không retry/backoff. |
| Bộ dữ liệu TT57/MOET | Seed standards và school directory. tt57_seed, data/tt57, migrations 011/062/073. | Không có runtime auth. | Data duplicated giữa source package, normalized JSON và migration; test kiểm tra drift. |

### 12.1 Environment variable inventory

Không điền giá trị thật vào source hoặc tài liệu. Những biến dưới đây đã được tìm thấy tại nơi đọc/config:

~~~env
# App runtime/build
NEXT_PUBLIC_SUPABASE_URL=<supabase-project-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>
NEXT_PUBLIC_APP_URL=<https-origin>

# Deployment
PRODUCTION_SUPABASE_URL=<production-supabase-url>
CLOUDFLARE_ACCOUNT_ID=<cloudflare-account-id>
CLOUDFLARE_API_TOKEN=<cloudflare-api-token>
NODE22_HOME=<optional-node-22-directory>
NODE_OPTIONS=<optional-node-options>

# Pilot/import
SUPABASE_IMPORT_EMAIL=<import-user-email>
SUPABASE_IMPORT_PASSWORD=<import-user-password>
PILOT_AUDIT_EMAIL=<pilot-user-email>
PILOT_AUDIT_PASSWORD=<pilot-user-password>

# Staging/E2E
STAGING_SUPABASE_URL=<staging-url>
STAGING_SUPABASE_ANON_KEY=<staging-anon-key>
STAGING_SUPABASE_SERVICE_ROLE_KEY=<staging-service-role-key>
STAGING_DATABASE_URL=<staging-postgres-url>
E2E_BASE_URL=<staging-or-local-app-url>
E2E_ALLOW_STAGING_PROVISION=<true-only-in-authorized-staging>
E2E_RELEASE_GATE=<true-for-full-role-gate>
E2E_YEAR_ID=<school-year-uuid>
E2E_CAP_HOC=<cap-hoc>
E2E_SYSTEM_ADMIN_EMAIL=<test-account>
E2E_SYSTEM_ADMIN_PASSWORD=<test-password>
E2E_PRINCIPAL_EMAIL=<test-account>
E2E_PRINCIPAL_PASSWORD=<test-password>
E2E_SELF_ASSESSMENT_CHAIR_EMAIL=<test-account>
E2E_SELF_ASSESSMENT_CHAIR_PASSWORD=<test-password>
E2E_SECRETARY_EMAIL=<test-account>
E2E_SECRETARY_PASSWORD=<test-password>
E2E_MEMBER_EMAIL=<test-account>
E2E_MEMBER_PASSWORD=<test-password>
E2E_TEACHER_EMAIL=<test-account>
E2E_TEACHER_PASSWORD=<test-password>
E2E_VIEWER_EMAIL=<test-account>
E2E_VIEWER_PASSWORD=<test-password>

# Auth-email branch / Supabase Edge Function
RESEND_API_KEY=<resend-api-key>
SEND_EMAIL_HOOK_SECRET=<standard-webhooks-secret>
AUTH_EMAIL_FROM=<verified-sender>
PUBLIC_APP_URL=<https-origin>
SUPABASE_URL=<injected-platform-url>
~~~

Các file mẫu hiện có phải được kiểm tra trực tiếp trước khi copy. Không có .env.production.example được xác minh; deploy wrapper có thể đọc environment-specific file và cần tránh fallback nhầm .env.local.

## 13. Security review

### 13.1 Implemented

| Control | Evidence/behavior |
|---|---|
| Authentication | Supabase Auth email/password; getUser dùng ở shells/server routes. |
| Password hashing | Delegated hoàn toàn cho Supabase Auth. |
| Authorization | UI capabilities + PostgreSQL RLS/grants/RPC tenant checks. |
| Tenant isolation | co_so_id filters, composite scope FKs, RLS and pgTAP cross-tenant tests. |
| SQL injection | App dùng Supabase query/RPC parameterization; không nhận raw SQL từ request. |
| Input validation | UUID/status/body/file/date/size/MIME checks; database check constraints. |
| XSS reduction | React escaping; CSP headers; output builders không render arbitrary HTML in UI path đã thấy. |
| CSRF-like control | Same-origin checks trên AI/import/observability; Bearer header trên protected routes. |
| Security headers | next.config.ts gọi buildSecurityHeaders: CSP, HSTS, X-Content-Type-Options, Referrer-Policy, frame/permissions controls. |
| Rate limiting | DB fixed-window cho reports/evidence/AI; Cloudflare binding cho observability. |
| Upload security | Private bucket; 25 MiB; MIME allowlist; signature/OOXML/hash/path validation; finalize idempotency. |
| Secret management | Runtime env/GitHub secrets; deploy validator cấm service_role trong app environment. |
| Sensitive logging | Structured allowlist, request ID; không log raw key/JWT/file content. |
| Report integrity | File hash, source manifest/digest, readiness and immutable snapshot triggers. |
| Audit | Mutation/admin actions vào nhat_ky_truy_cap; payload evidence/assessment được rút gọn. |

### 13.2 Missing / not found

| Gap | Risk/next direction |
|---|---|
| Không có Next middleware/server page guard | Dữ liệu vẫn được DB bảo vệ nhưng UI guard chạy muộn. Cân nhắc server auth boundary nếu cần chống page flash/metadata exposure. |
| fn_has_role bỏ qua role validity | Có thể giữ quyền hết hạn, đặc biệt SYSTEM_ADMIN. Sửa helper + pgTAP trước mọi release. |
| CAPTCHA/MFA không bật | Signup/sign-in abuse và privileged account takeover risk. Xác nhận policy trước pilot lớn. |
| Không có SAST/dependency/secret scan trong CI | Thêm phù hợp với quy trình release; không dựa vào package archive để quản lý secret. |
| Same-origin không đồng nhất trên mọi protected POST | Bearer auth vẫn bắt buộc; audit từng route nếu browser threat model thay đổi. |
| Không có app-level CORS config | (Suy đoán) dùng same-origin Worker và Supabase CORS Dashboard; hosted configuration Chưa xác định. |
| Không có retry/idempotency cho email/AI | Transient provider failure hiện trả lỗi; email hook cần quan sát/retry strategy. |
| Không có retention cho audit/rate counters | Bảng tăng không giới hạn và chứa PII email ở một auth migration. |
| BYOK evidence data sharing policy chưa thấy | Full evidence có thể rời hệ thống sang Gemini; cần consent/data classification/retention policy. |
| App lock không revoke Auth session ngay | RLS chặn data nhờ active profile, nhưng session còn sống. Xác định yêu cầu logout/revoke. |

## 14. Error handling, logging và monitoring

### 14.1 Error path

| Layer | Cách xử lý |
|---|---|
| Frontend | try/catch trong workspaces, loading/error/empty state components, lib/errors/user-message.ts; app/error.tsx và global-error.tsx cho render errors. |
| API | lib/api/errors.ts trả status/code/message an toàn; x-request-id để correlate. |
| Validation | lib/api/validation.ts + domain validators; DB SQLSTATE/constraint là lớp cuối. |
| Database | RPC raise exception với SQLSTATE; transaction rollback; triggers chặn invariant. |
| Storage | Upload/finalize split có orphan flow; signed URL route; storage-failure alert. |
| External AI/email | Timeout + generic/safe message; không retry. |
| Report ZIP | Từng file timeout 30 giây, retry network/5xx tối đa 3; response fail nếu package không hoàn tất theo handler. |

### 14.2 Logs/alerts

- lib/observability/logger.ts phát structured JSON với allowlisted context.
- request-context.ts tạo request ID mới cho mỗi request được instrument và route trả ID trong response.
- Alert catalog gồm LOGIN_FAILURE, REPORT_EXPORT_FAILURE và STORAGE_FAILURE.
- Observability POST routes chịu Cloudflare rate limiter 20/phút.
- wrangler.jsonc bật logs, head_sampling_rate=1.0 và tắt invocation_logs.
- Docs cũ đề cập sampling 20%; config hiện tại là 100%.
- Không tìm thấy external APM, traces, metrics dashboard-as-code hoặc paging integration.

### 14.3 Health

- GET /api/health/live: chỉ liveness.
- GET /api/health: probe song song Auth, database fn_health_database và Storage, timeout 2,5 giây/probe; 503 khi dependency degraded.
- Health route tạo ba outbound calls mỗi lần; cấu hình monitor quá dày có thể tự tạo tải.

## 15. Testing

### 15.1 Test layers

| Layer | Config/path | Scope thực tế |
|---|---|---|
| Unit/component-helper | Vitest, *.test.ts/tsx | 45 test files trong current filesystem; engines, reports, API helpers, AI adapters, evidence, auth capability, school import, observability. |
| Coverage gate | vitest.config.mts | Chỉ 6 source files: level-engine và reports docx/export/format/routes/xlsx. Global trong scope 75%; level-engine/routes 90%. Không đại diện coverage toàn app. |
| DB/RLS/integration | supabase/tests/*.sql | 48 pgTAP files ở root; auth branch thêm tests 076/077. Cross-tenant, roles, state machine, storage and admin RPC. |
| E2E | e2e/*.spec.ts, playwright.config.ts | 6 specs; Chromium, serial; CI retry 2, worker 1, trace first retry, screenshot/video on failure. |
| Manual/ops | docs/SPRINT-*-OPERATIONS/TESTING, README checklists | Rollout, report visual/file checks, restore drill and role matrix. |

### 15.2 Commands

~~~bash
npm run lint
npm run typecheck
npm run test
npm run test:coverage
npm run test:rls
npm run test:e2e
npm run test:e2e:ui
npm run build
~~~

### 15.3 Test data/fixtures

- supabase/config.toml đặt db.seed.enabled=false.
- Reference data và demo/test helpers nằm trong migrations; pgTAP tự bootstrap fixtures.
- data/tt57 phải khớp tt57_seed.
- E2E staging dùng 7 role accounts và provision script; credentials chỉ qua environment.
- artifacts có DOCX/evidence fixtures; không mặc định là source production.

### 15.4 Gaps

- Không có coverage gate toàn component/auth/profile/admin/import/AI/scripts.
- Không có Edge Function integration test trong npm scripts; email template có test Node riêng trên auth branch.
- Không có browser matrix ngoài Chromium.
- Real AI provider call chưa được chứng minh.
- Không được hiểu “test files tồn tại” là “snapshot hiện tại đã pass”. Kết quả cuối cần ghi command, commit, environment và timestamp.

## 16. Chạy local từ zero

### 16.1 Prerequisites

1. Git.
2. Node.js 22; .nvmrc và package engines yêu cầu >=22 <25.
3. npm.
4. Docker Desktop/runtime để Supabase CLI chạy local.
5. Dung lượng cho node_modules, Docker images, generated files và evidence fixtures.
6. Python + python-docx chỉ khi chạy document generator; dependency này không có manifest Python.

### 16.2 Clone/install

~~~bash
git clone <repository-url>
cd kiemdinh
npm ci
~~~

README dùng npm install; CI dùng npm ci. Với handover/reproducible build nên dùng npm ci khi package-lock khớp.

### 16.3 Configure app environment

~~~powershell
Copy-Item .env.example .env.local
~~~

Trên shell Unix dùng cp .env.example .env.local. Điền ba public variables ở mục 12.1 bằng local Supabase values và NEXT_PUBLIC_APP_URL=http://localhost:3000. Không dùng service_role trong app runtime.

### 16.4 Start/reset database

Các command này được CI dùng trực tiếp:

~~~bash
npx supabase start
npx supabase db reset
npm run test:rls
~~~

db reset replay migrations theo thứ tự và xóa local data. Seed file riêng đang tắt; dữ liệu tham chiếu đến từ migration.

Local services theo config:

- API: 54321
- PostgreSQL: 54322
- Studio: 54323
- Mail UI: 54324

### 16.5 Start app

~~~bash
npm run dev
~~~

Mở http://localhost:3000. Đăng nhập ở /login; dùng /thiet-lap để hoàn tất tenant/year nếu fixture chưa có.

### 16.6 Verify

~~~bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
~~~

Playwright tự chạy npm run dev nếu E2E_BASE_URL không được đặt. Với staging, đặt E2E_BASE_URL và role credentials; không provision vào production.

### 16.7 Optional workflows

~~~bash
npm run preview
npm run check:pilot -- --year=<uuid> --cap-hoc=<cap_hoc>
npm run verify:mau1 -- --docx=<path.docx> --json=<path.json>
npm run import:school-year -- --manifest=data/import-manifest.example.csv --dry-run=true
npm run import:school-year -- --manifest=data/import-manifest.example.csv
npm run import:school-year -- --manifest=data/import-manifest.example.csv --commit=true
~~~

Import command thứ hai chỉ staging/validate batch. Chỉ commit khi output ready=true.

### 16.8 Stop local dependencies

~~~bash
npx supabase stop --no-backup
~~~

## 17. Build, CI/CD và deployment

### 17.1 Build

- npm run build gọi scripts/run-with-node22.mjs next build.
- Wrapper tìm Node 22 hoặc NODE22_HOME và cấp heap 8 GiB.
- next.config.ts đặt experimental.cpus=1 để giảm peak memory.
- npm run preview/deploy gọi clean-cloudflare rồi OpenNext build/preview/deploy.
- Build favicon script import sharp nhưng sharp không phải direct dependency: hidden dependency risk.
- next/font/google có thể cần network trong build.

### 17.2 Cloudflare topology

~~~mermaid
flowchart TD
    GH[GitHub Actions hoặc operator]
    GATE[lint + typecheck + tests + build]
    ON[OpenNext build]
    WST[Worker kiemdinh-app-staging]
    WPR[Worker kiemdinh-app]
    DOM[kdclgd.io.vn]
    SUPS[(Staging Supabase)]
    SUPP[(Production Supabase)]

    GH --> GATE --> ON
    ON -->|--env staging| WST --> SUPS
    ON -->|--env production| WPR --> DOM
    WPR --> SUPP
~~~

wrangler bindings:

- ASSETS từ .open-next/assets.
- WORKER_SELF_REFERENCE trỏ đúng Worker mỗi environment.
- IMAGES.
- OBSERVABILITY_RATE_LIMITER: namespace riêng staging/default/production, 20 requests/60s.
- production workers_dev=true và route kdclgd.io.vn/*.
- OpenNext R2 cache chưa được cấu hình.

### 17.3 CI workflow

**.github/workflows/ci.yml**

- Trigger: pull_request, push branches [main], manual.
- Application: npm ci → lint → typecheck → coverage → build.
- Database: Supabase start → db reset → pgTAP → stop.
- Non-PR: deploy staging after both gates.
- PR: không deploy, dùng stable staging.
- E2E: chạy Chromium trên staging, upload report 7 ngày khi fail.

**Vấn đề:** push master không match branches [main], nên không tự chạy.

**.github/workflows/production.yml**

- Manual input action deploy/rollback, backup_confirmed, reason.
- Deploy chỉ khi backup_confirmed=true.
- Validate: lint → typecheck → test → build.
- Deploy Worker bằng npm run deploy:production.
- Rollback Worker bằng npm run rollback:production.
- Không có remote DB migration, Edge Function deploy, health check/smoke test hoặc use thực tế của input reason.

**.github/workflows/sprint12-release-gate.yml**

- Manual + authorized staging backup/restore.
- Local migration replay + pgTAP.
- Pilot data check qua RLS.
- pg_dump staging, restore local, compare record counts, run production_post_migration_check.
- Provision 7 roles và chạy full Playwright role gate.

### 17.4 Correct release order

Repository không tự động hóa toàn bộ chuỗi dưới đây; đây là thứ tự bắt buộc suy ra từ dependencies, không phải một command đơn:

~~~mermaid
flowchart LR
    A[Chọn canonical commit] --> B[Backup + restore verification]
    B --> C[Replay migrations + pgTAP]
    C --> D[Apply remote DB migrations]
    D --> E[Deploy Edge Function/Auth hook nếu có]
    E --> F[Deploy Worker]
    F --> G[Health + role smoke]
    G --> H[Verify reports/email/storage]
~~~

Các bước D/E/G chưa có trong production workflow. Không deploy UI phụ thuộc RPC mới trước migration. Với nhánh auth, apply 076/077 và deploy send-email function/config hook trước khi bật UX verified-account.

### 17.5 Rollback

- npm run rollback:production chỉ rollback Cloudflare Worker.
- Không rollback schema bằng reverse migration vì không có down scripts.
- Khi schema migration gây lỗi, dùng verified database backup/restore trong maintenance window theo docs/SPRINT-17-OPERATIONS.md và release runbook.
- Email change rollback riêng: disable Send Email Hook hoặc quay function/config về trạng thái đã xác minh.
- Sau rollback phải kiểm tra /api/health, login, signed evidence URL và report download.

## 18. Operational runbook và troubleshooting

### 18.1 Routine operations

| Operation | Command/path | Notes |
|---|---|---|
| Start app dev | npm run dev | Next local, cần Supabase/environment. |
| Start dependencies | npx supabase start | Cần Docker. |
| Stop dependencies | npx supabase stop --no-backup | Xóa local runtime, không tạo backup. |
| Replay migrations | npx supabase db reset | Destructive cho local DB. |
| DB lint linked | npx supabase db lint --linked --level warning | README pre-deploy command. |
| View local email | local mail UI port 54324 | Chỉ local; email không gửi Internet. |
| Worker preview | npm run preview | OpenNext preview với Node 22 wrapper. |
| Staging deploy | npm run deploy:staging | Env validator + keep-vars. |
| Production deploy | npm run deploy:production | Phải qua backup/release gate. |
| Worker rollback | npm run rollback:production | Không rollback DB/Edge Function. |
| Health | GET /api/health/live và /api/health | Liveness vs dependencies. |
| Pilot readiness | npm run check:pilot -- --year=... --cap-hoc=... | Dùng authorized audit account. |
| Bootstrap first admin | docs/RUNBOOK-BOOTSTRAP-SYSTEM-ADMIN.md + supabase/runbooks/bootstrap_first_system_admin.sql | One-time, DB owner, dry-run và two-person check. |
| Orphan evidence | /minh-chung/suc-khoe | Management only; delete batch max 20 và audit. |

Không tìm thấy command riêng cho “clear cache” vì application cache/R2 cache không cấu hình. Xóa .next/.open-next bằng build clean script khi output lỗi; không xóa dữ liệu Supabase để xử lý cache.

### 18.2 Troubleshooting matrix

| Symptom | Kiểm tra theo thứ tự | Nguyên nhân thường gặp/evidence |
|---|---|---|
| Login thành công rồi quay lại login | Auth getUser; nguoi_dung tồn tại/active; fn_user_role_labels; browser network RPC | Verified Auth account chưa có profile; account locked/inactive; RLS/role scope. |
| Không nhận email xác thực | Hosted confirmation + hook enabled; Edge Function logs; webhook signature; sender domain/DNS; PUBLIC_APP_URL | Root branch chưa có email implementation; Resend/hook config ngoài repo; no retry. |
| Link email về localhost | Supabase Site URL/redirect allowlist và PUBLIC_APP_URL của Edge Function | config local dùng localhost; hosted Dashboard chưa cập nhật. |
| Admin không cài đặt được verified account | Kiểm tra code/UI branch và migrations 076/077 | Root thiếu RPC auth-account; UI/RPC version mismatch. |
| Trang trống/redirect sai role | ApplicationShell/AdminShell console/network; capability mapping; fn_user_role_labels | Client guard, expired role bug, missing profile/year. |
| Evidence upload có object nhưng không có record | finalize response/request ID; Storage path; /orphans | Upload và finalize là hai bước; inspect/RPC failure tạo orphan. |
| Signed URL 403/404 | Evidence metadata, tenant/year path, verification/read policy, rate limit | RLS scope hoặc object path lệch metadata. |
| Không thể lưu tự đánh giá | Evidence eligibility, description, assignment, record revision/status | Trigger/RPC invariant; stale revision; locked state. |
| Report không duyệt | fn_kiem_tra_san_sang_bao_cao, demo flag, source digest, file metadata | Thiếu criteria/evidence/narrative, data changed after generation, snapshot missing. |
| ZIP chậm/hết memory | Tổng size/count evidence, Worker logs, signed-download failures | Whole-file buffering, concurrency 2, synchronous Worker request. |
| Excel import commit bị từ chối | Dùng lại đúng file preview + digest; header/row errors; duplicate normalized code | Digest mismatch hoặc migration 075 unique normalized index. |
| Health 503 | Response component statuses + Worker logs + Supabase status | Auth/DB/Storage probe timeout 2,5s. |
| Build fail trên máy mới | node --version, NODE22_HOME, memory, font network, sharp availability | Node ngoài >=22<25; hidden sharp; next/font network. |
| Push master không chạy CI | GitHub Actions trigger | ci.yml chỉ liệt kê main. |
| Deploy Worker xong nhưng UI lỗi RPC | Remote migration level | Production workflow không chạy database migrations. |

### 18.3 Backup/restore

- Sprint 12 gate chứng minh quy trình pg_dump custom → pg_restore local → count compare → post-migration check.
- Production workflow chỉ yêu cầu checkbox backup_confirmed; không tạo backup.
- RPO, RTO, PITR status, retention, encryption và người chịu trách nhiệm **Chưa xác định**.
- Backup trong ignored .tmp phải coi là sensitive production-like data; không dùng làm “latest backup” nếu chưa xác minh timestamp/integrity.

## 19. Performance và scaling constraints

| Area | Evidence | Potential risk/direction |
|---|---|---|
| Evidence ZIP | Whole file Uint8Array, concurrency 2, file timeout/retry; individual evidence tới 25 MiB | Worker memory/time; chuyển sang streaming/background job nếu volume tăng. |
| AI evidence review | Download/extract/unzip hoặc base64 full file, timeout 60s | Memory, provider payload and privacy; add size/type-specific cap and async processing. |
| No queue | Report/ZIP/AI all synchronous | Long request failure cannot resume; workflow/queue candidate. |
| No cache | R2 cache commented, APIs no-store | Repeated large report queries/generation. Preserve correctness seals if adding cache. |
| Health probes | 3 outbound calls per request | High-frequency external monitor can create noise/load. |
| PostgREST max rows | api.max_rows=1000 | Unpaginated hidden queries truncate silently; main lists paginate 25. |
| Audit/rate tables | No cleanup/partition/retention | Unbounded growth affects indexes/vacuum. |
| Frontend workspaces | Several large client components reload context independently | Extra requests/render; useScopedRequest only prevents stale commits. |
| Report data loading | Concurrent multi-table fetches | Good latency now, but payload grows with all evidence/criteria; profile with real tenant sizes. |
| Build | cpus=1, Node heap 8 GiB | Slow build and hidden memory pressure; Node version must stay supported. |

Không thấy N+1 cụ thể được chứng minh là production bottleneck; đo query/Worker traces trước khi tối ưu.

## 20. Technical debt, known issues và migration risks

### 20.1 Known issues

| Priority | Location/evidence | Current behavior | Risk | Suggested direction |
|---|---|---|---|---|
| P0 | Git worktrees/branches | Root thiếu auth-email implementation 076/077; production commit unknown | Mất feature hoặc deploy UI/schema lệch nhau | Chọn canonical branch, compare deployed artifacts, merge/rebase có kiểm soát. |
| P0 | fn_has_role, fn_user_role_labels | Không xét valid_from/valid_until | Expired SYSTEM_ADMIN/role vẫn được chấp nhận ở một số guard | Đồng bộ với fn_has_permission + pgTAP regression. |
| P0 | .github/workflows/ci.yml | Push trigger main trong repo dùng master | Changes có thể không qua CI | Chọn tên branch chuẩn rồi sửa trigger/protection. |
| P0 | production.yml | Chỉ deploy/rollback Worker | DB/Edge Function/config có thể lệch app | Thêm explicit migration/Edge/health/smoke gates. |
| P1 | Hosted Supabase Auth | Site URL, redirects, confirmations, hook không ở migrations | Local/source pass nhưng email prod sai | Export/document dashboard config and verify per environment. |
| P1 | Auth/profile split | Verified auth-only user không có nguoi_dung | Admin list/root flow có thể bỏ sót user | Hợp nhất branch auth; giữ pending_profile state. |
| P1 | Admin participant RPC | Chuyển trường xóa assignment/council, bỏ plan owner, reset roles/principal | Thao tác nhìn đơn giản nhưng destructive | Preview impact + explicit audit/confirmation in UI; test data preservation. |
| P1 | Migration 075 | Unique lower(trim(ma_truong)) sau preflight | Deploy dừng nếu historical duplicates | Chạy preflight query/cleanup trong maintenance. |
| P1 | AI evidence review/privacy | Full content gửi provider BYOK | Data governance/legal exposure | Consent, classification, provider policy và redaction. |
| P1 | Ignored handover files | Private key, env, backup, real school evidence | Credential/data disclosure | Encrypt/restrict transfer; rotate/revoke secrets after acceptance. |
| P2 | Password policy | Supabase local min 6, profile UI min 8 | Inconsistent UX/security | Chọn một policy và enforce server/Auth config + UI. |
| P2 | Email sync | Không thấy auth email → nguoi_dung.email trigger | Admin/profile email stale | Define canonical field and sync path. |
| P2 | Audit | IP/user_agent unused; no retention; read logs intentionally disabled | Forensics/PII growth limitations | Establish retention and populate only necessary fields. |
| P2 | docs/config drift | Docs nói middleware, 20% sampling, metadata-only admin evidence; code khác | Operator hiểu sai | Update runbooks after canonical merge. |
| P2 | Hidden dependencies | build-favicon uses sharp; Python scripts need python-docx | Clean machine failure | Declare dependencies/tool requirements. |
| P2 | Narrow coverage | Coverage excludes most app | Green gate overstates safety | Expand based on critical flows, not raw percentage. |
| P3 | vai_tro schema | pham_vi, scope, is_system overlap | Confusion/dead columns | Decide canonical columns and migrate after usage audit. |
| P3 | Legacy files | phieu-noi-ham-demo deleted locally, old docs, LegacyCriterionAssessmentForm | Maintenance noise | Remove only after confirming no consumer/branch dependency. |

### 20.2 Dangerous migrations/order dependencies

| Migration | Why dangerous |
|---|---|
| 017_security_p0 | Replaces/revokes RPC permissions and fixes search_path; wrong order can lock or expose functions. |
| 018_standard_versioning | Backfills then makes year standard NN; aborts if no safe version; locks version changes after data. |
| 031_mutation_only_audit | Changes audit semantics: read/export events no longer inserted. |
| 032_align_rls_table_grants | Removes role permissions including viewer assessment. |
| 035_sprint14_evidence_code_versioning | Drops old counter PK/column, truncates and rebuilds counters. Backup and reconcile evidence codes. |
| 036/041/044/048/054 | Introduce/validate data invariants and scope constraints; historical dirty data can stop rollout. |
| 052_normalize_application_table_grants | Revokes mutation across public schema; new table must explicitly opt in via RLS/RPC/grant. |
| 059–060 | Strict report state machine and pending/approved snapshot immutability. |
| 062_seed_quang_ninh_moet_schools | Large production directory seed. |
| 071_remove_malformed_demo_accounts | Deletes four auth.users and cascading app rows after nulling audit actor. |
| 073_school_provinces | Drops/recreates RPC signatures and changes registration directory from one province to national. |
| 075_admin_school_directory_import | Fails on normalized duplicate school codes, then creates unique index. |
| 076–077, auth branch | UI depends on new admin Auth RPCs; must migrate before deploy. |

### 20.3 “Trông có thể sửa trực tiếp nhưng không nên”

- Không update assessment status trực tiếp; dùng fn_cap_nhat_trang_thai_tu_danh_gia.
- Không insert evidence metadata trước/ngoài finalize RPC; sẽ phá hash/path/code/idempotency invariant.
- Không đổi nam_hoc.bo_tieu_chuan_id sau khi có operational data.
- Không overwrite/delete submitted/approved report object.
- Không cấp role bằng insert tùy ý mà bỏ qua tenant/validity/audit workflows.
- Không đổi người tham gia sang trường khác mà chưa preview assignment/council/plan/principal effects.
- Không sửa generated .next/.open-next/cloudflare types.
- Không chạy db reset trên remote/production.
- Không coi .env ignored hoặc .tmp backup là cơ chế secret/backup chính thức.
- Không deploy riêng Worker khi UI gọi RPC/Edge Function mới.

## 21. Feature → Code mapping

| Feature | Frontend/page | Domain/API | Database/storage/tests |
|---|---|---|---|
| Login/register | app/login, components/auth/* | lib/auth/navigation.ts, lib/supabase/client.ts | migrations 061/073; tests school directory/capability |
| Email verification | Nhánh auth: dialog, confirmation, /xac-thuc-email | Edge Function send-email + template | migrations/tests 076/077; hosted hook |
| Password reset | app/quen-mat-khau, PasswordResetForm | Supabase Auth SDK | Hosted redirect/template config |
| Profile/password | app/ho-so, ProfileSettings | Auth SDK + profile RPCs | migration/test 074 |
| Role/navigation | shells, CurrentUserRoles | lib/auth/capabilities.ts, navigation.ts | role/permission migrations + pgTAP |
| School/year setup | /thiet-lap, SchoolYearSetup | Direct RPC/table calls | nam_hoc/user/role/invitation/assignment migrations |
| Province/school directory | SchoolPicker, admin schools | lib/localities/provinces.ts, lib/schools/directory.ts | migrations 061–063, 073, 075 |
| Admin Excel school import | AdminSchoolImport | import route + lib/schools/import.ts | fn_admin_nhap_danh_muc_co_so; test 075 |
| Standards | StandardsWorkspace/AdminStandards | Supabase queries | migrations 011/018/056/067; data/tt57 |
| Evidence | EvidenceWorkspace/Detail/Verification/Health | evidence.ts, inspection.ts; finalize/signed-url/orphans APIs | evidence tables/bucket; migrations 002/035/036/040/045/049/055/058 |
| AI evidence review | EvidenceAIReview | /api/ai/evidence-review; lib/ai/evidence-* | AI rate limit 068; no persisted result |
| Assessment | AssessmentWorkspace/InternalContentAssessment/Approval | lib/assessment/service.ts cùng lib/assessment/level-engine.ts và internal-content-engine.ts | migrations 004/040/043/055/056/058/060; pgTAP |
| Improvement/Mẫu 2 | ImprovementPlanWorkspace | direct table/RPC + /api/ai/draft | ke_hoach_cai_tien, noi_dung_mau_2 |
| Council | CouncilWorkspace | Supabase direct CRUD | migrations 015/038/044/047/054 |
| Reports | components/reports/* | /api/bao-cao/*; lib/reports/* | bao_cao/reports bucket; migrations 005/020/022/027/039/046/047/050/055/059/060 |
| Related docs | RelatedDocumentsWorkspace | Supabase direct CRUD | van_ban_lien_quan; migrations 003/048/054 |
| Audit/admin ops | AuditLogWorkspace/AdminOperations | admin audit RPC/observability | nhat_ky_truy_cap; migrations 017/031/064 |
| Health | none/direct endpoint | /api/health, /api/health/live | fn_health_database migration 065 |
| Year data import | no general UI | scripts/import-school-year.mjs | dot_import/dong_import migrations 020/021/023/025 |

## 22. Change impact mapping

| Muốn thay đổi | Phải kiểm tra cùng lúc | Tests/gates tối thiểu |
|---|---|---|
| Authentication/registration | LoginForm, SchoolPicker, navigation, Supabase hosted Auth, fn_tu_dang_ky_vao_co_so, auth/profile split, redirects, privacy page | Auth UI tests, pgTAP directory/onboarding, Playwright login, email smoke |
| Email template/link | Edge Function/template, PUBLIC_APP_URL, Site URL/redirect allowlist, Resend sender/DNS, recovery flow, scanner-safe verify page | Template tests, signed hook request, signup/recovery on staging clients |
| Role/permission | capabilities.ts, navigation/shells, role seed/mapping, fn_has_role/permission, RLS/grants, admin routes | Capability unit + full pgTAP + 7-role E2E |
| Add protected page | app route, shell/nav capability, DB permission/policy, deep-link behavior | Unauthorized/authorized unit/E2E + RLS |
| School metadata/province | AdminSchools, SchoolPicker, directory/import libs, 061/073/075 RPCs, normalized code index | Directory/import unit + pgTAP + migration preflight |
| User transfer/config | AdminParticipants, fn_admin_cap_nhat_nguoi_tham_gia, assignment/council/plan/principal effects | 066/067 tests plus explicit data-preservation cases |
| Evidence upload/type/size | UI accept, config bucket allowlist, evidence-inspection, finalize route, Storage policy, report ZIP/view | Inspection/finalize tests + pgTAP storage + real file fixtures |
| Evidence eligibility | evidence-eligibility.ts, SQL views/functions, assessment readiness, report readiness | Unit engine + pgTAP + report tests |
| Assessment rule | level/internal-content/simulation/readiness, UI messages, DB constraints/RPC, report output | Engine high coverage + pgTAP workflow + report regression |
| Standard version/data | tt57_seed, data/tt57, migrations, year binding, criteria/nội hàm views | Reference drift tests + clean migration replay |
| Report format/content | data.ts, docx/xlsx/export/format/routes, readiness/seals, bao_cao workflow, user guides | Unit snapshots/assertions, DOCX manual QA, pgTAP approval, download E2E |
| Report status | Pending/approved UI, fn_luu_trang_thai_bao_cao, Storage immutability, viewer access | 047/059/060 pgTAP + role E2E |
| AI provider | provider catalog/types/client/server, settings UI, CSP/connect-src, timeout/error/redaction/privacy | Provider adapter unit + staging BYOK smoke |
| Database table/RPC | Migration, grants, RLS, fixed search_path, function callers/types, post-migration checks | db reset + pgTAP cross-tenant + app typecheck |
| Cloudflare binding/config | wrangler, CloudflareEnv types, deployment validator/scripts, health/logs | cf-typegen, preview, staging deploy/smoke |
| Large synchronous work | Worker limits, API timeout, logging, idempotency, UI progress | Realistic-size staging load test and recovery test |

## 23. Onboarding roadmap

1. **Source state trước tiên**
   - Đọc Git status/worktree/branch table ở mục 2.
   - Mở package.json, wrangler.jsonc và supabase/config.toml.
   - Mục tiêu: biết snapshot nào đang phân tích và không vô tình mất uncommitted work.

2. **Architecture/runtime**
   - Đọc app/layout.tsx, components/layout/application-shell.tsx, admin-shell.tsx, lib/supabase/client.ts.
   - Mục tiêu: hiểu client-heavy Next app và database security boundary.

3. **Database/RBAC**
   - Đọc migrations 001, 017, 018, 035, 040, 043, 052, 056, 059, 064 rồi 072–075.
   - Đọc lib/auth/capabilities.ts và pgTAP role tests.
   - Mục tiêu: hiểu tenant, standard version, permissions và invariant trước khi sửa feature.

4. **Auth/onboarding**
   - Đọc LoginForm, SchoolPicker, navigation, migrations 061/073/074.
   - Checkout/compare auth branch files 076/077 và Edge Function.
   - Mục tiêu: phân biệt auth.users, nguoi_dung và pending_profile.

5. **Evidence**
   - Đọc EvidenceWorkspace, finalize route, evidence-inspection, migrations 035/036/045 và Storage policies.
   - Mục tiêu: hiểu two-phase upload, code generation, idempotency và reuse.

6. **Assessment**
   - Đọc internal-content-assessment.tsx, level-engine.ts, service.ts, migrations 040/043/056/058.
   - Mục tiêu: hiểu 15 criteria, evidence scope và state machine.

7. **Reports**
   - Đọc ReportExportWorkspace, lib/reports/data.ts, lib/reports/docx.ts, lib/reports/routes.ts và migrations 046/059/060.
   - Mục tiêu: hiểu readiness, source seal và immutable artifact.

8. **Admin/import/operations**
   - Đọc components/admin/*, import route/lib, migrations 064–075, docs/import-danh-muc-co-so.md.
   - Mục tiêu: hiểu cross-tenant guard và destructive participant/school operations.

9. **Deployment/tests**
   - Đọc workflows, deployment scripts, docs/SPRINT-17-OPERATIONS.md.
   - Chạy local gates ở mục 16.
   - Mục tiêu: chứng minh clean replay trước khi thay đổi.

10. **Known risks/open questions**
    - Giải quyết canonical branch, production schema/config và secret rotation với người bàn giao.
    - Chỉ sau đó bắt đầu feature work/release.

## 24. Open Questions và mức độ chắc chắn

### 24.1 Confirmed

- Kiến trúc Next/OpenNext + Supabase direct/RPC/RLS.
- Route/page/API inventory, module entry points và business rules được nêu.
- Schema/migrations đến 075 trong root và 076/077 trên auth branch.
- Cloudflare Worker configs, CI workflows, local test commands và Storage buckets.
- Source drift, main/master mismatch, client-only guards và role-validity bug.
- Không có queue/cache/background job/middleware/ORM/repository layer.

### 24.2 Inferred

- **(Suy đoán):** supabase-js dùng default browser session persistence/refresh vì không override.
- **(Suy đoán):** production có thể đang gần nhánh auth/release dựa trên worktree history, nhưng chưa có deployment artifact để chứng minh.
- **(Suy đoán):** audit ip/user_agent hiện thường null vì không thấy writer populate.

### 24.3 Unknown / Open Questions

1. Branch/commit nào là canonical source và commit nào đang chạy trên production/staging?
2. Hosted Supabase đã apply migration tới số nào; migrations 076/077 đã có chưa?
3. Hosted Auth: Site URL, redirect allowlist, email confirmation, password policy, Send Email Hook và rate limit thực tế là gì?
4. Resend domain/sender/DNS đã verified và Edge Function version nào đang deploy?
5. RPO/RTO/PITR, backup schedule/retention/encryption và rollback owner là gì?
6. Cloudflare/GitHub environment protections, branch protection và người duyệt production là ai?
7. Chính sách gửi dữ liệu minh chứng đến AI provider, consent, retention và loại dữ liệu cấm là gì?
8. Invitation member có cần gửi email thật hay chỉ xuất hiện trong app?
9. Audit/rate-limit data retention và PII access policy là gì?
10. Các file ignored chứa private key/backup/evidence có được phép chuyển cho developer mới theo chính sách dữ liệu không?
11. phieu-noi-ham-demo có được xóa chính thức và docs sprint nào còn authoritative?
12. Có SLA/traffic/file-volume thực tế để quyết định queue/streaming/cache không?

## 25. Quick reference

### 25.1 Critical files

| Concern | Path |
|---|---|
| Commands/dependencies | package.json |
| Root runtime config | next.config.ts, wrangler.jsonc, supabase/config.toml |
| Supabase client | lib/supabase/client.ts |
| UI auth guards | components/layout/application-shell.tsx, components/admin/admin-shell.tsx |
| Capability source | lib/auth/capabilities.ts, lib/auth/navigation.ts |
| API error/validation | lib/api/errors.ts, validation.ts, rate-limit.ts |
| Evidence safety | app/api/minh-chung/finalize/route.ts, lib/evidence-inspection.ts |
| Assessment rules | lib/assessment/level-engine.ts, internal-content-engine.ts |
| Report pipeline | lib/reports/data.ts, docx.ts, export.ts, routes.ts |
| DB source | supabase/migrations/ |
| DB security tests | supabase/tests/ |
| CI/release | .github/workflows/ |
| Operations | docs/SPRINT-17-OPERATIONS.md, docs/SPRINT-17-PRODUCTION-ROLLOUT.md |
| First admin | docs/RUNBOOK-BOOTSTRAP-SYSTEM-ADMIN.md |

### 25.2 Commands

~~~bash
npm ci
npx supabase start
npx supabase db reset
npm run dev
npm run lint
npm run typecheck
npm run test
npm run test:coverage
npm run test:rls
npm run test:e2e
npm run build
npm run preview
npm run deploy:staging
npm run deploy:production
npm run rollback:production
~~~

### 25.3 Handover checklist

- [x] Repository top-level, entry points, modules và classifications đã được scan.
- [x] Frontend, API, database, Auth/RBAC, Storage và integrations đã được trace.
- [x] Major workflows, business rules, error paths và permissions đã được ghi theo code.
- [x] Tables, relationships, enums, key constraints/indexes, views, RPC/triggers và migrations đã được lập bản đồ.
- [x] CI/CD, deploy, rollback, backup/restore evidence và operations đã được ghi.
- [x] Test layers, coverage scope và gaps đã được phân biệt.
- [x] Security controls được tách Implemented và Missing/Not found.
- [x] Feature → Code, Change Impact, troubleshooting, onboarding và quick reference đã có.
- [x] Suy đoán và thông tin chưa xác định được gắn nhãn.
- [x] Không ghi password, API key, JWT secret, private key, token hoặc credential value.

### 25.4 Kết luận bàn giao

KiemDinh là một Next.js application trên Cloudflare Worker, dùng Supabase làm Auth, PostgreSQL/RLS/RPC và private object storage. Logic nghiệp vụ quan trọng nằm ở hai nơi: pure helpers trong lib/ cho assessment/report/file processing, và migrations/RPC/triggers cho transaction, authorization và invariant. Developer mới nên bắt đầu bằng việc xác định canonical Git/deployment state, sau đó đọc capability/RLS, evidence finalize, assessment engine và report state machine theo onboarding roadmap.

Điểm dễ gây sự cố nhất là deploy lệch Worker, database schema và Auth hook, role hết hạn vẫn qua fn_has_role, xử lý file lớn đồng bộ, thay đổi dữ liệu participant có side effects và chuyển gói ignored files có secret/dữ liệu thật. Không release tiếp cho đến khi người bàn giao trả lời các Open Questions về canonical source, production schema/config và quyền chuyển dữ liệu nhạy cảm.
