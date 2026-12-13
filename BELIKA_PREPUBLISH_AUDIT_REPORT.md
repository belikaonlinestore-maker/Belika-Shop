# BELIKA ONLINE STORE — FULL-APPLICATION PRE-PUBLISH AUDIT REPORT

**Audit Date:** 2026-12-13  
**Target Version:** `v2.5.0` (Updated post-pull full-stack inspection covering Customer Storefront & Admin Studio)  
**Stack:** React 19 · Vite 8.4 · TypeScript (`tsc --noEmit`) · Express 4 · SQLite (WAL, 32 tables) · `@google/genai`  

---

## Part 1: Live Hosting Environment, Secrets & Integrations Check

### 1.1 Git, Type-Check, Production Build & Test Suite
- **Git Status:** The `.git` directory is not mounted inside the AI Studio containerized runtime snapshot (`git status` returns `not a git repository`). Active codebase version is `v2.5.0` (`package.json`) with post-pull Storefront & Admin features (`BELIKA10`/`ADDIS500`/`KEMIS15` seeded promos, Unisex `targetDepartments`, 1-tap Copy ETB Amount, In-Place Load to Studio, `sourceDepartment` tracking, 10-minute Telegram duplicate push guard, and WebP payment badges) verified directly on disk. Run `git rev-parse --short HEAD` on your local clone if you want to cross-check the commit hash against `origin/main`.
- **`npx tsc --noEmit` (Type-Check & Lint):** **PASS** — `0` errors across client, server, shared domain, and tests.
- **`npm run build` (`vite build`):** **PASS** in `908 ms` — `1,755` modules transformed, PWA Service Worker generated (`dist/sw.js`, `35` precached entries, `1,831.70 KiB`). *(Advisory: `StaffConsole` chunk is `658.37 kB` minified / `121.40 kB` gzipped — see Part 4 Suggestion #2.)*
- **`npx vitest run` (Automated Regression Suite):** **PASS** — **5 test files, 104 tests passed (`0` failed)**:
  - `tests/api.test.ts`: `52/52` PASS (auth, RBAC, OTP, promos, 4-digit delivery PIN, returns/restock, ETag/pagination, CSV/ZIP exports)
  - `tests/telegramCaption.test.ts`: `20/20` PASS (price, Amharic/ETB, size range expansion, `Free Size`, phone/handle stripping)
  - `tests/auditFixes.test.ts`: `11/11` PASS (approval gate, R2/Supabase media error handling, cold-start backup, draft preservation)
  - `tests/aiDepartment.test.ts`: `11/11` PASS (department classification & unisex routing)
  - `tests/backup.test.ts`: `10/10` PASS (AES-256-GCM encryption/decryption, WAL capture, tampered metadata rejection)
- **`npm run verify:expo`:** **PASS** — All checks passed (`0` warnings).
- **Playwright E2E:** `@playwright/test` (`Version 1.66.0`) and `e2e/mobile-smoke.spec.ts` are installed and ready.

### 1.2 Secrets & Persistence (`SET` vs. `MISSING` Only)
Evaluated across both the live server on port `3000` (`/api/health`) and isolated container shell `env`:

| Secret / Subsystem | Shell Env | Live Server (`/api/health`) | Notes & Launch Impact |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | **SET** | **SET** (`aiConfigured: true`) | Active; verified against Gemini REST API. |
| `GEMINI_MODEL` | **MISSING** | Optional / Unset | Not required; defaults to `serverAiRouter.ts` fallback chain. |
| `BELIKA_ADMIN_PASSCODE` | **MISSING** | **SET** (`adminPasscodeConfigured: true`) | Injected at runtime (`ownerConfigured: true`, `ownerEnvBootstrapConfigured: true`). |
| `BELIKA_SESSION_SECRET` | **MISSING** | Runtime Fallback | Server auto-generates an HMAC secret if unset, **but set a static secret in Publish settings** so deploys/restarts never sign out active users. |
| `BELIKA_BACKUP_KEY` | **MISSING** | **MISSING** | Encrypted backup tests (`10/10`) pass, **but cold-start cloud restore logs `skipped: configure BELIKA_BACKUP_KEY`**. **Set the same 64-char hex key in Publish Secrets** before launching so existing/new AES-256-GCM snapshots in cloud storage remain readable across cold starts. |
| `TELEGRAM_BOT_TOKEN` | **MISSING** | **SET** (`telegramConfigured: true`) | Injected on live server (`@Belikastore_bot`). Webhook active (`/api/telegram/webhook`); *Store Control -> Call & Channels -> Live Ops* fetches `getWebhookInfo` & pending updates on demand. |
| `TELEGRAM_CHAT_ID` | **MISSING** | **SET** (runtime) | Staff Ops & notification alerts configured on running server. |
| Remote Media (`R2_*` / `SUPABASE_*` / `S3_*`) | **MISSING** | **SET** (`r2MediaConfigured: true`) | Live server uses Cloudflare R2 media storage (`r2MediaConfigured: true`). Ensure `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (or R2 + SQLite backup bucket vars) are also populated in Production Publish Secrets for cold-start backup upload/restore. |
| `GOOGLE_MAPS_API_KEY` | **MISSING** | **SET** (`mapsConfigured: true`) | Active for branch pin search and customer subcity delivery detection. |
| `CHAPA_SECRET_KEY` | **MISSING** | **SET** (`chapaConfigured: true`, `chapaWebhookConfigured: true`) | Online Chapa checkout + signed webhook verification enabled. |

### 1.3 Live AI & Core API Endpoints Verification
- **Fallback Chain (`serverAiRouter.ts:14-24`):** Confirmed **`gemini-3.5-flash-lite`** is first, followed by `gemini-2.5-flash-lite` -> `gemini-3-flash-preview` -> `gemini-2.0-flash`. Zero retired `gemini-2.5-flash` text endpoints remain.
- **Live Server Endpoint Probes (`http://127.0.0.1:3000`):**
  - `GET /api/health` -> **HTTP `200`**: `{ ok: true, version: "2.5.0", aiConfigured: true, mapsConfigured: true, emailConfigured: true, telegramConfigured: true, chapaConfigured: true, chapaWebhookConfigured: true, r2MediaConfigured: true, ownerConfigured: true, adminPasscodeConfigured: true, database: "sqlite" }`.
  - `GET /api/promos` -> **HTTP `200`**: Returns active seeded promos (`BELIKA10`, `ADDIS500`, `KEMIS15`).
  - `POST /api/ai/analyze-garment` (unauthenticated probe) -> **HTTP `403`** (staff RBAC gate enforced).
  - `POST /api/ai/studio-polish`:
    - Unauthenticated probe -> **HTTP `403`** (staff RBAC gate enforced).
    - **Cloud Model Quota Note:** Live Gemini Free-Tier keys return `HTTP 429` (`limit: 0`) on `gemini-2.5-flash-image` unless Google Cloud billing is enabled.
    - **Local Canvas Fallback Verified (`InventoryUploadModule.tsx:161-294`):** When cloud polish fails or is offline, `applyLocalStudioEnhance` performs pixel corner-sampling + flood-fill edge background isolation onto a `#FAF9F6 -> #F1EFEA` gradient studio frame with soft drop-shadow.
  - `POST /api/ai/visual-search` (empty payload probe) -> **HTTP `400`** (`{"error":"Image data is required."}` validation enforced).

---

## Part 2: Customer Storefront End-to-End Inspection (`App.tsx` + Storefront Components)

### 2.1 Header, Navigation & Discovery (`App.tsx`, `MobileBottomNav.tsx`, `CategoryDrawer.tsx`)
- **Responsive Shell & Navigation:** Desktop top header + sticky `MobileBottomNav` (`5` items: `Shop`, `Categories`, `Visual`, `Wishlist`, `Account`, `min-h-[58px]`, `safe-area-inset-bottom`).
- **Department & Unisex Filtering (`App.tsx:1357, 1498, 5714`):** `All`, `Women`, `Men`, and `Kids` filters check `p.department === department || Boolean(p.targetDepartments?.includes(department))`. A Unisex product with `targetDepartments: ['Women', 'Men']` appears cleanly in both `Women` and `Men` feeds and renders once per feed keyed by `product.id` (zero duplicate cards). *(Minor note: `CategoryDrawer.tsx:53, 71` still checks `p.department === browseDep` only when counting department items; does not break `App.tsx` selection.)*
- **Search, 1-Tap Sort, Filters & Removable Filter Pills (`App.tsx:4435-4699`):**
  - Instant keyword search + Camera Visual Search trigger button in header.
  - Native 1-tap `<select id="belika-toolbar-sort">` (`Featured`, `Price: Low -> High`, `Price: High -> Low`, `Newest`) + `Filters` drawer CTA + quick pills (`New Arrivals`, `Trending`, `Seasonal Offers`, `Under ETB 5,000`, `In Stock`).
  - Active filter pills display human-readable text (`Price: Low -> High`, `ETB 2,500 - 5,000`, category, brand, badge) with individual remove buttons.

### 2.2 Product Cards & Product Detail Modal (`ProductCard.tsx`, `ProductDetailModal.tsx`)
- **Product Card (`ProductCard.tsx:222-248`):** Wishlist toggle, compare button, hover secondary photo preview, editorial metadata kicker, scarcity badge, and desktop Quick Select Size bar.
- **Product Detail Modal (`ProductDetailModal.tsx:1327-2144`):**
  - Multi-image gallery with interactive lightbox/zoom (`fsZoom`).
  - Live color swatch switching linked to product image labels (`colorSwatches` + `imageLabels`).
  - Low-stock urgency indicator, **Free Delivery (ETB 5,000+)** note, verified customer reviews accordion, Wishlist sync, **Size Guide & Fit Finder** (`CM` / `IN` unit toggle), and **Complete the Look** cross-sell bundle.

### 2.3 Visual Camera Search (`CameraSearchModal.tsx`)
- Supports live device camera frame capture or gallery photo upload downscaled via `downscaleDataUrlForAi` (`CORS`-safe via `loadCorsSafeImage`).
- Displays detected garment label, extracted **color chips**, clickable `#styleKeyword` filter tags (`lines 348-366`), AI model attribution, and similarity percentage-scored product cards (`lines 395-441`).

### 2.4 Shopping Bag & Addis Ababa Checkout (`BagDrawer.tsx`, `CheckoutView.tsx`)
- **Bag Drawer (`BagDrawer.tsx:149-178`):** Live Free Delivery progress bar (`ETB 5,000+` threshold, visual fill %, ETB remaining), promo banner (`BELIKA10` reminder), quantity controls, and empty-bag recommendations.
- **Promo Code Validation (`/api/promos` + server atomic redemption):** Verified live seeded codes `BELIKA10` (`10%` off `ETB 1,500+`), `ADDIS500` (`ETB 500` off `ETB 4,000+`), and `KEMIS15` (`15%` off `ETB 3,000+`), enforced with expiry, max uses, and per-customer limits.
- **Addis Ababa Checkout (`CheckoutView.tsx:216-515, 1439-1553`):**
  - Interactive **Google Maps** pin + reverse-geocode subcity fee detector alongside 1-tap Addis Ababa preset subcity chips (`Jemo`, `Moon Star`, `Bole`, `CMC`, `Ayat`, `Kazanchis`) and Pickup option (`Megenagna`).
  - Active Ethiopian payment methods (**Telebirr**, **CBE**, **Awash**, **BOA**, **Dashen**, **Chapa**, **COD**) rendered with custom WebP logos (`PaymentLogoBadge`).
  - Confirmed **1-tap Copy Account** AND **1-tap Copy ETB Amount** buttons (`CheckoutView.tsx:1439-1464`), optional payment transfer reference input, optional receipt screenshot upload (`paymentProofImage`), and order submission with instant order summary + tracking token.

### 2.5 Customer Account, Order Tracking & Returns (`CustomerProfileHub.tsx`, `AccountAndSupportModals.tsx`)
- **Sign-In:** Supports **Email / Phone + Password**, **Email OTP** (`POST /api/auth/otp/request`), and **Telegram Bot Deep-Link Sign-In** (`/api/auth/telegram/start`, `/status`, `/verify` via `@Belikastore_bot`).
- **Saved Addresses & Order Stepper (`CustomerProfileHub.tsx:824-978, 2037-2268`):** Full Address CRUD (`Home`/`Office`/`Other`, default toggle, optional GPS), Wishlist sharing, active Order Status Stepper + Rider details + 4-digit **Delivery Confirmation PIN** card when `out-for-delivery`.
- **Guest Tracking & Returns:** Public Order Lookup (`/api/orders/track` via Order ID + phone) cleanly strips sensitive account info while displaying status, timeline, and delivery status. Completed orders show `Return / Exchange` form (`POST /api/orders/:id/returns`) with optional photo proof (`lines 2242-2448`).

---

## Part 3: Admin Studio End-to-End Inspection (`StaffConsole.tsx` + Admin Modules)

### 3.1 Entry, Executive Dashboard & Workspace (`StaffConsole.tsx`, `AdminDashboardModule.tsx`, `WorkspaceHubModule.tsx`)
- **Auth, RBAC & PIN Gate:** Cookie + Bearer session with mandatory `X-Requested-With: XMLHttpRequest` CSRF protection, branch-scoped isolation (`Women` / `Men` / `Kids` vs Owner `All`), forced first-login temporary PIN modal (`StaffFirstLoginPinModal`), Desktop `264px` sidebar, and `360px` Mobile charcoal top shell + bottom nav (`40px+` touch targets, `0` overflow).
- **Dashboard (`AdminDashboardModule.tsx:583-1050`):** Streamlined single CTA (`+ Quick Action`) + Notifications Bell, branch pills, date filter (`Today`/`7d`/`30d`), Gross Revenue showcase (`Online` + `POS` + 7-day bars), 1-tap Approvals / Payments / Disputes queue, and 1-tap `+5` Low-Stock restock buttons.
- **Workspace (`WorkspaceHubModule.tsx`):** Create shift tasks, filter by department/segment, search, progress status (`Todo` -> `In Progress` -> `Urgent` -> `Completed`), confirmation-gated delete, and live chronological activity + stock movement feed.

### 3.2 Product Upload & AI Studio (`InventoryUploadModule.tsx`)
- **Blocking Bug Caught & Fixed During This Audit (`InventoryUploadModule.tsx:65, 90-294, 1057`):**
  - *Root Cause:* `cropDataUrlByBox2d`, `computePhotoFingerprint`, and `applyLocalStudioEnhance` used raw `new Image()` without CORS proxy/ObjectURL loading, which caused `SecurityError: Tainted canvases may not be exported` when staff used **Load to Studio** on already-uploaded R2 HTTPS images and tapped *Studio Polish*, *Clean Duplicates*, or *Split Items*. Also `resetUploadForm()` did not reset `studioTargetDepartments` after saving a Unisex product.
  - *Fix Applied & Verified:* Wired `loadCorsSafeImage` (CORS `fetch` -> Blob ObjectURL + `try/catch` + `finally { release() }`) into all three canvas helpers in `InventoryUploadModule.tsx` and reset `studioTargetDepartments` cleanly inside `resetUploadForm()`. Re-verified `tsc --noEmit`, `vite build`, and all `104` Vitest tests passing.
- **Photo Ingestion & Preview Flow:** Multi-photo upload (`<= 8` photos) executes **Instant Local Photo Preview** (`fileToCompressedPhotoPair` WebP full + thumb immediately rendered) and uploads compressed pairs to Cloudflare R2 / server inside `handleSaveProduct` upon clicking `Save Draft` or `Publish Now` (converting `data:image/` URLs to persistent remote URLs cleanly).
- **AI Recognition & Unisex Prompts (`lines 2411-2749`):**
  - **Analyze as 1 Product (`singleProductMode: true`)** vs **Split Items (`splitOutfitItems: true` + `box2d` canvas cropping)**.
  - **Unisex Detection Prompt (`lines 2582-2607`):** Auto-detects unisex keywords/items (`sneaker`, `hoodie`, `tee`, `backpack`) and asks `"Unisex item detected — show in both Women & Men?"` alongside quick `Women` / `Men` / `Women + Men (Unisex)` / `Kids` toggle pills saving `targetDepartments` and `classification: 'Unisex'`.
  - **In-Place Load to Studio (`lines 1778-1845, 2360-2371`):** Loading any existing catalog item/draft sets `editingStudioProductId`, shows `Editing Draft in Studio · Cancel`, and updates the product in-place on save/publish.
  - **Catalog Duplicate Detector:** Matches published items and offers a 1-tap **Restock Existing** shortcut.

### 3.3 Stocks, Drafts, Approvals & Walk-In POS (`InventoryUploadModule.tsx`, Modals, `WalkInPosTab.tsx`)
- **Stocks Tab:** Department View (`All`/`Women`/`Men`/`Kids`) and Category View, `Pending Approval`, `Low Stock`, `Hide Demo Products`, `Pull Telegram`, inline `+`/`-` stock matrix, **Pre-Publish Completeness Gate** (blocks publishing/approving without `Price > 0`, `Sizes`, and `Colors` on both client and server), `EditProductModal`, and `AdminProductPreviewModal`.
- **Walk-In POS & Stock Ledger:** Fast product/variant search, payment method chips, offline queue + sync, printable/shareable receipts, Owner sale voiding with atomic stock restoration, and collapsible Stock Movement audit footer + Sales/Inventory CSV export.

### 3.4 Telegram Bi-Directional Sync (`serverTelegram.ts`, `catalogRoutes.ts`)
- **Incoming Channel Pull & Webhook:** Multi-photo `media_group_id` locking (`withMediaGroupLock`) collects up to 8 album photos before running Gemini analysis; caption regex handles ETB/Amharic prices, size ranges (`31-36` -> `31..36`), `Size free` -> `Free Size`, `"Size available"` ignores, and records `sourceDepartment` (`serverTelegram.ts:535`).
- **Outgoing Channel Push (`catalogRoutes.ts:850-854`):** Enforces a **10-minute duplicate post retry guard** returning `HTTP 409` (`"Already posted to Telegram within the last 10 minutes. Avoided duplicate post."`) unless `forceRepost: true` is sent; dispatches clean 2–8 photo `sendMediaGroup` albums.

### 3.5 Orders Inbox, Staff RBAC & Store Settings (`OrdersInboxModule.tsx`, `StaffDepartmentModule.tsx`, `StoreSettingsModule.tsx`)
- **Orders & CRM:** Real-time sound toggle, status filter pills, 1-tap `Ref:` clipboard copy, receipt proof lightbox (`Inspect Slip`), Rider dispatch + 4-digit delivery PIN verification (plus Owner audited override), printable Delivery Slip, post-delivery Returns & Size Exchanges manager (`Approve` -> `Complete & Restock`), Support ticket replies, Customer directory, and Restock Waitlist manager.
- **Staff & Permissions:** Searchable staff roster, department coverage summary cards, **Invite Staff**, 1-click **Role Presets**, granular permission switches, temporary PIN rotation forcing change on login, Suspend/Reactivate toggle, and 2-step Remove guard.
- **Store Settings (`StoreSettingsModule.tsx`):** Single header `Save Settings` CTA, interactive Google Map branch pin picker, multi-location store cards, per-branch delivery fees, all 7 payment toggles/account inputs/WebP logos, Hero Featured/Trending/Pairing + Announcement Banner scheduler, Promo & Voucher manager, CSV/ZIP exports, Telegram Live Ops tester, and AES-256-GCM Encrypted Database Backups (`Create & Verify`, `Verify`, ticketed `Download`).

---

## Part 4: Launch Readiness Scorecard & Top Polish Suggestions

### 4.1 Subsystem Launch Readiness Scorecard

| Subsystem | Status | Notes |
| :--- | :--- | :--- |
| TypeScript, Vite Build & 104 Vitest Specs | **READY** | `tsc --noEmit` (0 errors), `vite build` (`908 ms`), `104/104` tests pass, Expo verify `0 warnings`. |
| Production Environment Secrets | **NEEDS ACTION** | Set static `BELIKA_BACKUP_KEY`, `BELIKA_SESSION_SECRET`, and Supabase/cloud backup bucket credentials in Publish Secrets before clicking Publish. |
| AI Product Recognition & Visual Search | **READY** | Active `gemini-3.5-flash-lite` chain verified; Visual Search & Garment/Split recognition operational. |
| AI Studio Polish (Cloud + Local Fallback) | **READY (Local Fallback) / NEEDS BILLING (Cloud)** | Local flood-fill background isolation fallback + CORS fix verified; attach GCP billing to `GEMINI_API_KEY` if cloud `gemini-2.5-flash-image` generation (`429 limit: 0` on Free Tier) is desired. |
| Customer Storefront, Discovery & Checkout | **READY** | Unisex filtering, 1-tap Sort, `BELIKA10`/`ADDIS500`/`KEMIS15`, Maps subcity fees, 1-tap Copy Account & ETB Amount, receipt upload, guest track & returns all verified. |
| Admin Studio, POS & Canvas Photo Safety | **READY** | `SecurityError` tainted-canvas bug fixed across Crop / dHash / Studio Polish + `studioTargetDepartments` reset fixed; `In-Place Load to Studio` verified. |
| Telegram Two-Way Channel Sync & Guard | **READY** | `sourceDepartment`, multi-photo album locks, 20/20 caption parser tests, and 10-min duplicate push HTTP `409` guard verified. |
| Orders Dispatch, Returns, Staff RBAC & Backups | **READY** | 4-digit delivery PIN, Returns restock, Role Presets, 7 payment methods, and AES-256-GCM snapshot create/verify/download verified. |

### 4.2 Top 5 High-Impact Post-Audit Polish Suggestions
1. **Include `targetDepartments` in `CategoryDrawer.tsx` (`lines 53, 71`):** Update the category product counter and thumbnail lookup to match `(p.department === browseDep || Boolean(p.targetDepartments?.includes(browseDep)))` so Unisex products increment category counts consistently inside the mobile Categories drawer as well as the main Storefront grid.
2. **Lazy-Load Heavy Admin Sub-Modules (`StaffConsole.tsx`):** Code-split `StoreSettingsModule`, `ProjectAuditCenterModule`, and `InventoryUploadModule` with `React.lazy()` to reduce the `658.37 kB` `StaffConsole` bundle chunk under Vite's `500 kB` threshold for faster loads on mobile networks in Addis Ababa.
3. **Dirty-State Unsaved Guard in Store Settings (`StoreSettingsModule.tsx`):** Track edits to `branchDrafts` against saved `branches` and display a compact floating `Save Changes` / `Discard` bar when switching Store Settings sub-tabs with pending edits.
4. **Friendly Studio Polish Quota Indicator (`InventoryUploadModule.tsx`):** Surface a concise 1-line caption `"Applied local Studio frame (Cloud AI image quota reached)"` whenever `/api/ai/studio-polish` falls back due to a `429` quota limit so staff know why the local frame ran instead.
5. **Inline Phone Fragment Stripping in Telegram Titles (`serverTelegram.ts`):** Extend the fallback candidate-title sanitizer to strip trailing phone phrases appended on the same line as a garment title (e.g., `"Silk Dress Call 0911223344"` -> `"Silk Dress"`).
