# BELIKA STORE — EXHAUSTIVE PRE-PUBLISH ADMIN STUDIO AUDIT REPORT

**Audit Date:** 2026-12-13  
**Target Version:** `v2.5.0` (Snapshot derived from `main` commit `a441389` + pre-publish audit fixes)  
**Runtime Stack:** React 19 + Vite 8.4 + TypeScript 7 (`tsc --noEmit`) + Express 4 + SQLite (WAL mode, 32 tables) + `@google/genai` (`^2.32.0`)  
**Mobile Target Verified:** 360px viewport smoke suite + 40px+ touch-target audit  

---

## 0. Live Environment, Secrets & Active AI Models (Pre-Flight)

### 0.1 Build, Type-Check & Automated Test Verification
- **Git / Source Snapshot:** `.git` directory is omitted in the containerized workspace snapshot; active codebase is verified at `package.json` `version: "2.5.0"` with `e2e/mobile-smoke.spec.ts`, `vitest.config.ts`, WebP payment badges, and all post-`a441389` Admin Studio modules intact.
- **TypeScript Lint (`npm run lint` / `tsc --noEmit`):** **PASS** (0 errors across client, server, shared, and tests).
- **Production Bundle (`npm run build` / `vite build`):** **PASS** in `997 ms` — `1,755` modules transformed, PWA Service Worker generated (`dist/sw.js`, 35 precached entries, `1,828.83 KiB`). Zero TypeScript or Vite build errors. *(Advisory: `StaffConsole` bundle chunk is `652.79 kB` minified / `119.65 kB` gzipped; consider lazy-splitting heavy admin sub-modules post-launch.)*
- **Automated Regression Suite (`npx vitest run`):** **PASS** — **5 test files, 104 tests passed (0 failed)** including `tests/auditFixes.test.ts` (11 tests), `tests/telegramCaption.test.ts` (20 tests), `tests/aiDepartment.test.ts` (11 tests), `tests/backup.test.ts` (10 tests), and core API/security specs.
- **Expo Mobile Wrapper Check (`npm run verify:expo`):** **PASS** — All checks passed (`0 warnings`).

### 0.2 Secrets & Persistence Status (`SET` vs. `MISSING` Only)
Evaluated against the live running server (`/api/health` on port `3000`) and runtime environment configuration:

| Variable / Subsystem | Status | Notes & Production Impact |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | **SET** | Verified via live API call & `/api/health` (`aiConfigured: true`). |
| `GEMINI_MODEL` | **MISSING** | Optional override unset; uses `serverAiRouter.ts` active multi-model fallback chain cleanly. |
| `BELIKA_ADMIN_PASSCODE` | **SET** | Verified on live server (`/api/health`: `adminPasscodeConfigured: true`, `ownerConfigured: true`). |
| `BELIKA_SESSION_SECRET` | **MISSING** | Runtime generates/persists HMAC session signing key automatically, **but** set an explicit static `BELIKA_SESSION_SECRET` in Publish Secrets so multi-instance / zero-downtime restarts never invalidate active sessions. |
| `TELEGRAM_BOT_TOKEN` | **SET** | Verified on live server (`telegramConfigured: true`). Bot `@Belikastore_bot`; webhook active at `/api/telegram/webhook`, `pending_update_count: 0`. |
| `BELIKA_BACKUP_KEY` | **MISSING** | Cold-start encrypted database backup/restore logs skipped (`configure BELIKA_BACKUP_KEY`). **Set a 64-char hex key before Publish** to activate AES-256-GCM cloud backups in *Store Control -> System & Exports*. |
| Remote Media Storage (`R2_*` / `SUPABASE_URL` / `S3_*`) | **SET (R2 on live server)** | Live `/api/health` reports `r2MediaConfigured: true`; isolated shell sub-env reports `SUPABASE_URL` / `S3_*` **MISSING**. `serverMedia.ts` cleanly guards against Cloudflare R2 TLS/Supabase JWT mismatches (`tests/auditFixes.test.ts` #9–#10). |
| `GOOGLE_MAPS_API_KEY` / `CHAPA_*` / Email | **SET** | Live `/api/health`: `mapsConfigured: true`, `chapaConfigured: true`, `chapaWebhookConfigured: true`, `emailConfigured: true`. |

### 0.3 Live Gemini Model Verification (`serverAiRouter.ts`)
- **Retired Model Check:** Confirmed zero references to retired `gemini-2.5-flash` text endpoints remain in `serverAiRouter.ts`.
- **Critical Finding Fixed During Audit:** Live probing with `GEMINI_API_KEY` revealed Google has deprecated `gemini-2.5-flash-lite` for new/current projects (returning HTTP `404`: `"This model models/gemini-2.5-flash-lite is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite"`).
- **Updated Fallback Chain (`serverAiRouter.ts:16-21`):** Placed `gemini-3.5-flash-lite` at position #1 ahead of `gemini-2.5-flash-lite` -> `gemini-3-flash-preview` -> `gemini-2.0-flash`.
- **Live Probe Results (`2026-12-13T18:23Z`):**
  - `gemini-3.5-flash-lite`: **PASS** (`OK` in `383 ms`).
  - `gemini-3-flash-preview`: **PASS** (`OK` in `599 ms`).
  - `gemini-2.5-flash-lite`: **HTTP 404** (safely bypassed by fallback chain).
  - `gemini-2.5-flash-image` (Studio Polish `/api/ai/studio-polish`): **HTTP 429 Quota Exceeded** (`limit: 0` for image generation on Free Tier API key). **Action needed for Studio Polish:** Upgrade the `GEMINI_API_KEY` Google Cloud project to Pay-as-you-go billing if staff will use AI Studio Polish in production; product recognition/splitting works cleanly on the current key.

---

## 1. Admin Entry, Authentication, PIN Gate & Executive Profile (`StaffConsole.tsx`, `ProfileSettingsModule.tsx`)

- **Sign-In, Session & CSRF:** Cookie-based HMAC session (`credentials: 'include'`) paired with `Bearer` token support and mandatory `X-Requested-With: XMLHttpRequest` CSRF header on state-changing requests (`StaffConsole.tsx:249,273,295`). Login lockout & SQLite-persisted rate limits pass automated verification.
- **Role & Branch Scoping (`StaffConsole.tsx:193-210`):**
  - `owner`: Full access to all branches (`All`, `Women`, `Men`, `Kids`), `Audit & Upgrades` tab, `Staff & Teams`, and full `Store & Promos`.
  - Branch-Scoped `merchant` (`assignedBranch === 'Women' | 'Men' | 'Kids'`): Locked to assigned `scopedBranch`; Owner branch switcher is hidden, notifications & KPIs auto-scope to their branch.
- **Forced First-Login Temporary PIN Gate (`StaffConsole.tsx:1056-1228`):** When `mustChangePassword` / temporary PIN flag is active, `StaffFirstLoginPinModal` blocks studio access (`z-[100]`), validates current PIN, enforces `>= 6` characters, blocks reusing the temporary PIN, confirms match, calls `POST /api/auth/change-pin`, and provides an escape `Sign out` button.
- **Top Shell & Responsive Navigation (`StaffConsole.tsx:437-645`):**
  - **Desktop (`lg:`):** `264px` sticky left sidebar (`lg:w-64`) displaying Belika logo, compact avatar/branch card, 8 Owner nav items (`Dashboard`, `Workspace Hub`, `Orders & CRM`, `Inventory & POS`, `Staff & Teams`, `Store & Promos`, `Audit & Upgrades`, `My Profile`), and footer `Back to Shop` + `Sign out` buttons. Every nav button meets `min-h-[40px]`.
  - **Mobile (`360px`):** Single compact `54px` sticky charcoal header (`Back to Shop`, `Belika` logo, `Notifications Bell` `40x40px`, `My Profile` avatar `40x40px`) + `58px` 5-item bottom tab bar with zero horizontal overflow (`min-w-0`) and zero duplicate controls.
- **Executive Profile Tab (`ProfileSettingsModule.tsx:76-740`):**
  - Displays avatar upload/remove (`320px` optimized WebP/JPEG via `fileToOptimizedDataUrl`), Display Name, Job Title, Email (+ non-blocking Email Verification modal flow), Phone, collapsible Executive Details & Capabilities summary, and Security Password/PIN updater (`minLength`: `6` for merchant PIN, `10` for Owner password), plus `Back to Shop` and `Sign out`.

---

## 2. Executive Dashboard (`AdminDashboardModule.tsx`)

- **Streamlined Header & Filters (`AdminDashboardModule.tsx:620-715`):**
  - Single-row streamlined header containing the **Notifications Bell** (with unread counter badge) and a single **Quick Action CTA** (`+ Action` on mobile, `+ Quick Action` on desktop, `min-h-[42px]`) opening the `Quick Action` bottom sheet (`AdminDashboardModule.tsx:2046`). Duplicate header action buttons are cleanly absent.
  - **Branch Filter Pills (`All` / `Men` / `Women` / `Kids`):** Responsive 4-column grid (`min-h-[38px]`) visible for Owner; hidden for branch-scoped merchants.
  - **KPI Date Range Selector (`Today` / `7 days` / `30 days`):** `min-h-[36px]` segmented selector updating Gross Revenue hero card, Online vs. POS split, and 7-day trend bar chart (`AdminDashboardModule.tsx:681-775`).
- **Action Queues & 1-Tap Controls (`AdminDashboardModule.tsx:1060-1710`):**
  - **Low Stock Banner & Queue:** Shows remaining variant count + 1-tap `+5` Quick Restock button (`handleOneTapQuickRestock`).
  - **Unified Action Queue (`All` | `Approvals` | `Payments` | `Disputes` | `Low Stock`):** Supports 1-tap `Approve`, `Reject` (with inline note box), `Preview`, payment transfer verification, dispute jump-links, and fulfillment status pipeline summary linking into `Orders & CRM`.

---

## 3. Workspace & Shift Tasks (`WorkspaceHubModule.tsx`)

- **Task Lifecycle & Filtering (`WorkspaceHubModule.tsx:110-420`):**
  - Fetches tasks, live audit feed, and active team presence from `/api/workspace/overview`.
  - **Search & Filters:** Expandable keyword search across title/description/assignee/department, segment tabs (`All`, `Urgent`, `In Progress`, `Completed`) with live counters, and department filter pills (`All`, `Women`, `Men`, `Kids`, `Operations`, `Inventory`, `Fulfillment`, `Support`).
  - **Status Transitions (`PATCH /api/workspace/tasks/:id`):** Clean one-tap progression (`Todo / Pending` -> `In Progress` -> `Urgent` -> `Completed` + reopen).
  - **Task Creation & Safe Deletion:** Bottom-sheet creator (`title`, `description`, `department`, `priority`, `assignee`, `branch`, `dueAt`) and inline confirmation-gated deletion (`confirmDeleteTaskId`) preventing accidental single-tap task loss.
  - **Chronological Activity Feed:** Combines workspace audit events with recent `StockMovement` logs (`Chronological Feed`, toggleable accordion).

---

## 4. Catalog, AI Studio, Upload & Inventory (`InventoryUploadModule.tsx` + Modals)

### 4.1 Upload & AI Studio Sub-Tab
- **Photo Ingestion & Cleanup (`InventoryUploadModule.tsx:2340-2359`):**
  - Multi-photo upload (up to 8 images), active preview selector, individual remove button, **Clean Duplicate Photos** (`dHash` perceptual fingerprint filter), and **Studio Polish Photo #N** (`POST /api/ai/studio-polish` with non-destructive `Toggle Original / Studio` backup restore). *(See §0.3 regarding billing requirement for `gemini-2.5-flash-image`.)*
- **Dual AI Recognition Hierarchy (`InventoryUploadModule.tsx:2411-2494`):**
  - **Analyze as 1 Product (`singleProductMode: true`):** Groups all uploaded photos into one unified garment (`name`, `nameAm`, bilingual description, live department-scoped `category`/`subcategory`, and distinct `colorSwatches` per colorway photo).
  - **Split Items / Colorways (`splitOutfitItems: true` + `box2d` canvas cropper at lines 92–115, 585, 803–804):** Isolates individual shoes, colorways, or outfit pieces into cropped product drafts, loads the first into the studio form, and saves remaining items as Drafts inheriting `Price (ETB)` and `Sizes`.
- **Duplicate Product / Restock Detector (`InventoryUploadModule.tsx:2361-2396`):**
  - Real-time token matching against `published` products in the selected department triggers the amber `Already in Catalog: "<Name>" (N in stock)` banner with a 1-click **Restock Existing** CTA jumping directly into `EditProductModal` on the `Stocks` tab.
- **Form Inputs & Mobile Action Layout (`InventoryUploadModule.tsx:2500-3097`):**
  - Full bilingual fields (`name`, `nameAm`), brand, department (locked when branch-scoped), live category & subcategory selectors, ETB price, compare-at price, quick size chips + custom size input (`Free size` normalization verified), per-size/per-color stock matrix, description, and custom tailoring checkbox.
  - *Note on Action Buttons (`lines 3077-3096`):* `Save Draft` and `Publish Now` / `Verify & Publish` render cleanly as full-width flex buttons at the bottom of the upload form (`pb-24` container clearance above mobile bottom nav) rather than a floating/sticky duplicate bar.

### 4.2 Stocks, Drafts & Approvals Sub-Tab
- **Views & Filters (`InventoryUploadModule.tsx:3104-3920`):**
  - Supports **Department View** (`All`, `Women`, `Men`, `Kids` with counts) and **Category View** (per-department category cards, empty-category toggle, plus category create/delete).
  - Filters for `Pending Approval`, `Low Stock`, `Hide Demo Products`, `Pull Telegram` sync CTA, and bulk draft approval.
  - Streamlined card action bar: `Stock (+/-)` inline matrix adjuster, `Edit`, `Delete` (inline confirm banner, duplicate Delete removed from `...` overflow), Owner `Approve` / `Approve & Push` (Telegram), `Publish` for drafts, and `...` overflow drawer (`Preview`, `Push Telegram`, `Load to Studio`, `Reject` with reason input).
- **Pre-Publish Completeness Gate (Bug Found & Fixed During Audit):**
  - **Finding:** Server route `POST /api/admin/products/:id/approval` (`server/routes/catalogRoutes.ts:728`) previously allowed approving/publishing drafts missing `Sizes` or `Colors` (and allowed API bypass of `Price <= 0`), while the client `handleApproveAndPushProduct` only checked `price <= 0`.
  - **Fix Applied & Verified:** Enforced strict completeness checks (`Price (ETB) > 0`, non-empty `Sizes`/`variants[].size`, and non-empty `colorSwatches`/`variants[].color`) on **both** `server/routes/catalogRoutes.ts:732-757` (returns HTTP `400` listing missing fields) and `src/components/admin/InventoryUploadModule.tsx:1199-1217` (opens `EditProductModal` and toasts missing fields). Covered by new regression test #11 in `tests/auditFixes.test.ts:896-955` (PASS).

### 4.3 Walk-In POS, Categories & Stock Ledger Sub-Tabs
- **Walk-In POS (`src/components/admin/inventory/WalkInPosTab.tsx`):** Searchable product picker, variant selector, quantity input, active payment method chips, offline queue & sync simulator, receipt modal with print/copy/share, and owner sale voiding with automatic stock restoration.
- **Stock Movement Ledger (`src/components/admin/inventory/InventoryMovementFooter.tsx`):** Collapsible chronological stock movement audit log (`restock`, `sale`, `return`, `reserve`) + 1-click Sales & Inventory CSV export buttons.

### 4.4 Modals (`EditProductModal.tsx` & `AdminProductPreviewModal.tsx`)
- **`EditProductModal.tsx`:** Edit up to 8 photos (upload/remove), bilingual titles/descriptions, department/category/subcategory, ETB prices, badge, pattern, style tags, size guidance, custom tailoring flag, size chips + custom size add, color swatches + fill-all matrix quantities, `Load to Studio`, and 2-step delete confirmation.
- **`AdminProductPreviewModal.tsx`:** Full customer-style card preview showing rejection notes, `Approve & Publish`, `Reject` with reason note, and `Publish to Telegram` button (`POST /api/admin/products/:id/publish-telegram`).

---

## 5. Telegram Bi-Directional Sync (`serverTelegram.ts`)

- **Incoming Channel Pull (`Pull Telegram` + Webhook `POST /api/telegram/webhook`):**
  - **Multi-Photo Albums (`serverTelegram.ts:317-455`):** Serialized per `media_group_id` via `withMediaGroupLock`. Appends arriving photos (up to 8) to the existing draft without duplicating products, collects previous + newly downloaded album images, sends all collected album images + caption together to `parseTelegramChannelPostWithGemini(...)`, and merges color swatches, `imageLabels`, variants, price, and sizes cleanly.
  - **Caption Parsing (`serverTelegram.ts:209-245`, 20/20 `tests/telegramCaption.test.ts` PASS):**
    - Explicit prices parsed reliably (`Price 3500`, `ዋጋ: 4,500`, `1,200 ETB`); visual AI never hallucinates price (`priceRequired = true` if missing).
    - Titleless posts (e.g., `"Price 1200"`) receive clean garment title from Gemini AI vision instead of raw caption strings.
    - Numeric size ranges expand automatically (`Size 31-36` -> `31, 32, 33, 34, 35, 36`).
    - `"Size available"` / `"Size yes"` / `"Size all"` ignored cleanly without generating fake size chips.
    - `"size free"` normalizes to `"Free Size"`.
    - Phone-number lines (`Tell 09...`, `09...`, `+251...`) and `@handle` / `#hashtag` tokens are stripped from candidate titles. *(Minor edge case: an inline phone fragment appended to the same line as a title, e.g., `Linen Dress Tell 0911...`, stays on the title line unless put on its own line.)*
- **Outgoing Channel Push (`publishProductToTelegramChannel` at `serverTelegram.ts:970-1085`):**
  - Formats HTML caption (name, Amharic name, ETB price, sizes, brand, department, description, bot CTA) and inline order button.
  - Dedupes 2–8 images (`https://`, `/uploads/...`, and `data:image/...` buffers) and transmits them as a multi-photo `sendMediaGroup` album (JSON URLs when all `https://`, or `multipart/form-data` `attach://photoN` blobs for mixed/local buffers) with safe single-photo fallback.

---

## 6. Orders, Returns, Support & CRM (`OrdersInboxModule.tsx`)

- **Orders Sub-Tab (`OrdersInboxModule.tsx:497-1510`):**
  - **Sound Alert Toggle:** Accessible top-right `Sound On` / `Sound Off` button (`aria-pressed`).
  - **Status Filters:** Horizontal scroll-safe filter pills (`All`, `Requested`, `Confirmed`, `Out for Delivery`, `Completed`, `Cancelled`).
  - **Payment & Receipt Tools:** Branded `PaymentLogoBadge`, 1-click `Ref: <txId>` clipboard copy button (`lines 1024-1039`), status badge (`Verified` / `Pending Review` / `Rejected`), and receipt image lightbox modal (`proofModalOrder`, `Inspect Slip`, `lines 2005-2065`).
  - **Streamlined Card Action Bar (`lines 1400-1502`):** Clean next lifecycle CTA progression (`Confirm Payment` -> `Confirm Order` -> `Dispatch` with rider name/phone + optional 4-digit delivery PIN toggle -> `Complete` verifying customer 4-digit delivery PIN or Owner audited override) + `Cancel` + `Details & Slip`.
  - **Details & Slip Modal (`lines 1765-2330`):** Full item breakdown, clickable preview, delivery GPS pin/address, printable thermal/sheet `Delivery Slip` (`Print Slip` + `Copy Summary` / `Copy Text`).
- **Returns & Exchanges, Support Inbox & CRM Sub-Tabs:**
  - **Returns:** Approve/reject post-delivery size exchanges and trigger `Complete & Restock` vs `Complete (No Restock)`.
  - **Support Inbox:** Filter open/resolved tickets, send bilingual replies (`onReplySupport`), mark resolved.
  - **Customers & Waitlist CRM:** Searchable registered customer table (active/suspended state, order stats) + live waitlist count & back-in-stock notifications.

---

## 7. Staff & Permissions (`StaffDepartmentModule.tsx`)

- **Directory & Department Filters:** Clean staff roster segmented by department/branch with active/suspended status indicators and `min-h-[40px]` action targets.
- **Invite Staff Modal & 1-Click Role Presets (`StaffDepartmentModule.tsx:294,515,982,1185,1389`):** Applies `STAFF_ROLE_PRESETS` (e.g., Branch Merchant, Inventory Clerk, Order Dispatcher, Support Agent) auto-populating granular boolean permissions (`manage_products`, `manage_orders`, `verify_payments`, `manage_promos`, `pos_sales`, `manage_staff`, etc.) which remain individually toggleable.
- **Account Lifecycle Controls:**
  - **PIN Reset:** Sets temporary `6+` character PIN and forces `mustChangePassword` on next login (`StaffDepartmentModule.tsx:350`).
  - **Suspend / Activate (`handleToggleSuspend`, `lines 360,885`):** Instant studio access lock/unlock.
  - **Confirmation-Gated Deletion (`confirmDeleteMemberId`, `lines 905-912`):** Inline `Confirm Remove` / `Cancel` guard protects against accidental deletion; Owner accounts cannot be deleted.

---

## 8. Store Control, Payments, Promos & System (`StoreSettingsModule.tsx`)

- **Header & Save Guard (`StoreSettingsModule.tsx:1023-1041`):** Streamlined single `Save Settings` button in the header for all branch-edited tabs (`Locations & Map`, `Delivery Pricing`, `Banks & Payments`, `Call & Channels`, `Hero & Pairings`); duplicate inner save buttons have been removed. *(Note: No floating unsaved-changes `Save Changes / Discard` banner currently tracks dirty state across sub-tabs.)*
- **Locations & Map (`lines 1400-1560`):** Multi-location branch editor with lazy-loaded interactive `DeliveryAddressMap` pin picker, `Copy Active Map Pin` shortcut, department tags (`Women`/`Men`/`Kids`), and live dark-theme `Footer Card Preview`.
- **Delivery Pricing & Payments (`lines 1818-1935`):** Per-branch delivery fee tiers and toggles + account number fields for **Telebirr**, **CBE**, **Awash Bank**, **Bank of Abyssinia (BOA)**, **Dashen Bank**, **Chapa**, and **Cash on Delivery (COD)** with WebP payment logos.
- **Promo Codes (`lines 901-958, 2841-2995`):** Percent or ETB fixed discounts, minimum subtotal, expiry date, max uses, per-customer usage limit, active toggle, and delete.
- **Hero & Pairings:** Storefront announcement bar, hero promo cards, and outfit pairing schedules (`isWithinScheduleWindow`).
- **System & Exports (`lines 165-295, 3150-3227`):** Live SQLite table & byte telemetry, Sales/Inventory CSV exports, Telegram Live Ops tester (`@Belikastore_bot`), and AES-256-GCM **Encrypted Backups** (`Create & Verify Backup`, `Verify`, and ticket-secured `Download`).

---

## 9. Final Verdict & Concrete Improvement Suggestions

### 1. Verified Working (Ready for Production)
- **Build & Automated Regression:** `vite build` (`997ms`, 0 errors), `tsc --noEmit` (0 errors), `vitest` (**104/104 passing**), and `verify:expo` (15/15 passing).
- **Pre-Flight Health & AI Recognition:** Live server `/api/health` is green across AI, Maps, Telegram, Chapa, R2 Media, and SQLite. Active fallback chain with `gemini-3.5-flash-lite` + `gemini-3-flash-preview` verified live (`~380-600ms` latency).
- **Admin Navigation & Scoping:** Desktop sidebar + 54px mobile header + 58px 5-tab mobile bar (`40px+` touch targets, 0 overflow), forced PIN rotation on first staff login, and strict branch scoping.
- **Executive Dashboard & Workspace Hub:** Streamlined 1-CTA header, branch/date filters, 1-tap approvals/restock/payment queues, shift task lifecycle, and live chronological audit feed.
- **Inventory, AI Studio & Pre-Publish Gate:** Multi-photo upload, `dHash` duplicate cleanup, single-product vs `box2d` split-item AI modes, live catalog duplicate detector, Walk-In POS, Stock Ledger, `EditProductModal`, `AdminProductPreviewModal`, and server+client completeness gate (blocking incomplete Price/Size/Color publishing).
- **Telegram Bi-Directional Sync:** Serialized multi-photo album recognition, Amharic/ETB price & size range parsing, `"Size available"` ignore / `"Free Size"` normalization, and multi-photo `sendMediaGroup` publishing.
- **Orders, CRM, Staff & Store Control:** Sound alerts, 1-click reference copy, receipt slip lightbox, 4-digit delivery PIN handoff, printable delivery slips, role presets + granular permission matrix, interactive map pins, all 7 Ethiopian payment methods, promos, CSV exports, and AES-256-GCM snapshot verification/download.

### 2. Bugs or Edge Cases Found
1. **[FIXED DURING AUDIT] Retired `gemini-2.5-flash-lite` Default (`serverAiRouter.ts:16-21`):** Live API call failed with HTTP `404` because Google deprecated `gemini-2.5-flash-lite` for new/current environments. **Fix applied:** Prepended `gemini-3.5-flash-lite` to `getGeminiVisionModels()` and verified live response (`383 ms`).
2. **[FIXED DURING AUDIT] Incomplete Product Approval Bypass (`server/routes/catalogRoutes.ts:732-757`, `src/components/admin/InventoryUploadModule.tsx:1199-1217`):** Drafts or Telegram imports missing `Sizes` or `Colors` (or `Price <= 0` via direct API call) could previously be marked `approved` / `published`. **Fix applied:** Added server-side HTTP `400` completeness validation + matching client completeness guard + regression test #11 (`tests/auditFixes.test.ts:896-955`).
3. **[ENVIRONMENT / BILLING BLOCKER] Studio Polish Image Quota (`gemini-2.5-flash-image` -> HTTP 429):** Live probe confirmed the current `GEMINI_API_KEY` has `limit: 0` for `gemini-2.5-flash-image` (Free Tier restriction). **Action before Publish:** Attach billing to the Gemini API project if staff will use **Studio Polish Photo #N**, otherwise that button will surface a quota toast.
4. **[PUBLISH SECRETS CHECKLIST]:** Before clicking Publish, set explicit static secrets in deployment Secrets for **`BELIKA_BACKUP_KEY`** (64-char hex, required for encrypted backups & cold-start restore) and **`BELIKA_SESSION_SECRET`** (prevents session sign-outs across server restarts).
5. **[MINOR REGEX EDGE CASE] Inline Phone Fragment in Telegram Title (`serverTelegram.ts:242-243`):** Full lines starting with `Tell 09...` or `@handle` are stripped cleanly, but a phone number appended inline at the end of a title sentence (e.g., `"Silk Dress Call 0911223344"`) is not stripped inline when AI fallback triggers.

### 3. Top UI/UX Polish Suggestions
1. **Dirty-State Unsaved Guard in Store Settings (`StoreSettingsModule.tsx`):** Track a `hasUnsavedBranchChanges` diff against `branches` and render a compact floating **`Save Changes` / `Discard`** bar above the mobile bottom nav whenever edits are pending across Locations, Delivery, Payments, or Hero tabs.
2. **Sticky Contextual Action Bar in Upload Studio (`InventoryUploadModule.tsx`):** Surface a lightweight floating **`Save Draft` / `Publish`** footer bar (sits just above the 58px mobile nav) once at least 1 photo + product name are entered so staff do not have to scroll back down long size matrices after editing photo swatches.
3. **Inline Code-Splitting for `StaffConsole` (`vite.config.ts` / `StaffConsole.tsx`):** Lazy-load `StoreSettingsModule`, `ProjectAuditCenterModule`, and `InventoryUploadModule` tabs (`React.lazy`) to shrink the `652.79 kB` `StaffConsole` chunk under Vite's `500 kB` threshold and speed up initial Admin Portal load on 3G/4G mobile connections in Addis Ababa.
4. **Friendly Studio Polish Quota State (`InventoryUploadModule.tsx`):** When `/api/ai/studio-polish` returns a billing/429 error, show a concise 1-line inline banner noting `"Studio Polish paused (image quota reached)"` with a quick link to upload without polish so staff do not retry repeatedly.
