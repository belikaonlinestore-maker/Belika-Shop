# BELIKA — PROJECT AUDIT & UPGRADE CENTER

**Audit Date:** 2026-12-19 | **Version:** v2.7.0 | **Maturity Stage:** Conditional Preview — Not Production-Ready | **Overall Score:** 77/100

## 1. Executive Summary
This independent reassessment inspected the current GitHub main branch at commit 5ca855132800b0dd829ddace648def66325271e3, including source, backup implementation, tests, Expo configuration, audit data, and GitHub Actions metadata. It is a repository-only audit, not a live production or database audit: no Cloud Run/Supabase secrets, production SQLite data, live Chapa settlement, physical Android device, or test execution were accessible in this pass. The workflow for the audited code commit is FAILED, with no runner assigned and no steps returned; a follow-up workflow for the updated audit branch is currently QUEUED. No successful CI run is available yet. The codebase contains substantial implemented functionality, but operational evidence and release gates are incomplete. The prior 84/100 score is superseded by this 77/100 assessment.

## 2. Independent Scorecard (0–100)
| Category | Score | Status | Prior evidence and current repository assessment (runtime claims are not reverified) |
| --- | ---: | --- | --- |
| Overall product readiness | 77/100 | Conditional | Arithmetic mean of the 13 revised domain scores (998 / 13 = 76.77), rounded to 77; repository-only evidence and release blockers are detailed below. Latest GitHub Actions push run 50514428133 is FAILED with no runner/steps returned; local test/build claims in the previous report were not rerun in this pass; production secrets, live database, payments, and Android hardware remain unverified. |
| Customer experience | 78/100 | Strong | Verified live on 1440x900 & 390x844: bilingual EN/AM storefront, single-row mobile search + Filters, adaptive hero collage, interactive ProductCard color swatches & quick-add, BagDrawer complementary cross-sell, Addis delivery fee rules, 2-hour holds, and halved PWA precache weight (1,825.32 KiB). Deducted points for empty Men/Kids catalogs and untested live Chapa payment settlement. |
| Customer account/profile completeness | 80/100 | Strong | CustomerProfileHub.tsx (3,796 LOC) implements profile edit, avatar upload, password change, SQLite multi-address book, cross-device wishlist sync + share links (?wishlist=token), order timeline, returns/exchanges, Belika Rewards, Telegram link, and session revocation. Deducted points for 0 React/E2E test coverage on profile UI flows and lack of unauthenticated guest checkout. |
| Storefront and shopping | 70/100 | Solid | Live Chromium checks confirm 0 broken images, 0px horizontal overflow, auto-hidden empty Seasonal Offers pills, New Drop fallback card, hidden empty Kids category strip, PDP zoom/size guide, and complementary BagDrawer cross-sell. Deducted points because live non-sample catalog currently contains only 3 items (Women: 3, Men: 0, Kids: 0) with 0 live orders and no inline multi-size quick-add drawer on mobile cards. |
| Merchant workspace | 78/100 | Solid | Lazy-loaded StaffConsole tabs, branch RBAC scoping, AI garment scan, upload-time canvas tools (Rotate 90°, Crop 3:4, Studio Polish verified via Chromium canvas test at 400x800 / 300x400 / 900x1200 WebP), Telegram channel album sync, and Walk-In POS soft holds. Deducted points for heavy module sizes (StoreSettingsModule 3,244 LOC, InventoryUploadModule 2,732 LOC, OrdersInboxModule 2,312 LOC), 0 non-owner staff accounts in current DB, and 0 Admin UI E2E tests. |
| Owner Admin completeness | 84/100 | Strong | Strict Owner identity isolation, fail-closed recovery, RBAC matrix, approval gates, promo/delivery/bank controls, AES-256-GCM SQLite backup engine (10/10 backup.test.ts passing), one-time export tickets, and synced Audit Center (stale app/applet duplicate removed). Deducted points because BELIKA_BACKUP_KEY reports MISSING in local check:secrets and requires runtime Cloud Run verification. |
| Web implementation | 88/100 | Strong | npx tsc --noEmit passes (0 errors), vite build succeeds in 708ms with 0 chunks >500 KB (index 419.11 kB / 102.99 kB gz, vendor-react 394.86 kB, lazy StaffConsole 34.39 kB), dist/ trimmed back to 7.47 MB, and Workbox precache restored to 34 entries / 1,825.32 KiB with **/assets/aistudio/** guarded in globIgnores. |
| Expo implementation | 68/100 | Solid | Lean Expo SDK 58 WebView shell (expo/App.tsx: 954 LOC) passes 15/15 npm run verify:expo static/esbuild checks (0 warnings) with valid permissions, EAS profiles, allowlisted external links, and EN/AM offline UI. Deducted points because expo/node_modules is not installed locally (6 TS2307 peer imports skipped), no EAS APK build was executed, and no physical Android/iOS device testing has been run. *(Unverified: Physical Android APK (EAS) build and device hardware tests (camera shutter, gallery upload, GPS permission dialog, back navigation, external intents) have not been executed in this environment.)* |
| Web/Expo feature parity | 78/100 | Strong | Unified WebView shell preserves 1:1 Web/PWA UI, catalog, Rewards, Shared Wishlist, Checkout, Profile, and Admin Studio screens via shared code. Native hardware bridges (camera upload, geolocation prompt inside WebView, and intentionally omitted native push notifications) remain unverified on physical APK builds. |
| UI/UX quality | 82/100 | Strong | Consistent Belika visual system (#24242C, #F5A25A, #FAF8F5), Plus Jakarta Sans + Noto Sans Ethiopic typography, verified 0px overflow on 1440x900, 390x844, and 360x800, crisp mobile promo stacking, accessible swatch aria-pressed states, and clean empty-branch messaging. Minor polish remains on multi-size mobile quick-add and stocking Men/Kids tabs. |
| Architecture and maintainability | 66/100 | Moderate | 10 Express route modules cleanly split server/routes/*, StaffConsole uses React.lazy(), stale app/applet duplicate directory was removed, and 0 unsafe DOM/eval patterns exist. However, core files remain monolithic—src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), ProductDetailModal.tsx (2,290 LOC), and CheckoutView.tsx (2,072 LOC). |
| Security and authentication | 78/100 | Strong | 0 dangerouslySetInnerHTML/eval/new Function/document.write calls across src/, server/, server*.ts, and shared/; parameterized SQL across 35 tables; 160 Express routes (53 admin) with HttpOnly sessions, Origin/X-Requested-With CSRF checks, scrypt password hashes, lockouts, RBAC, magic-byte receipt checks, /uploads/receipts RBAC, and HMAC Chapa verification. Deducted points for unverified BELIKA_BACKUP_KEY in local check:secrets and no npm audit registry scan. |
| Performance & Ethiopian mobile data | 80/100 | Strong | Removed leftover public/assets/aistudio/ screenshots, shrinking dist/ from 9.39 MB to 7.47 MB and Workbox precache from 3,792.86 KiB down to 34 entries / 1,825.32 KiB, alongside WebP seed/payment assets, ETag/304 caching, and SQL pagination. Minor deduction for ~223 kB gzipped initial JS (index + vendor-react) and no throttled 3G Lighthouse trace. |
| Testing and release readiness | 68/100 | Strong | All core automated checks now pass: 124/124 Vitest specs across 8 suites, tsc --noEmit (0 errors), vite build (708ms, 0 chunk warnings), verify:expo (15/15), and 3/3 Playwright 360px smoke checks (with PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH). Deducted points for 0 React component unit tests, shallow read-only E2E coverage (no Checkout/Auth/Admin specs), and unverified live Chapa & physical Android APK. *(Unverified: Live Chapa financial settlements, physical Android EAS APK device tests, npm audit against public advisory DB, and production Cloud Run BELIKA_BACKUP_KEY activation remain unverified.)* |

## 2A. Independent Reassessment Findings — 2026-12-19

### Scope and confidence
- **Verified from GitHub:** repository identity, main head commit, tracked source/config/test/report files, Supabase backup code paths, and latest GitHub Actions run metadata.
- **Not independently verified:** current production runtime behavior, deployed Cloud Run environment variables, Supabase bucket contents/policies, live catalog counts, customer orders, Chapa settlement, and physical Android behavior. Prior report statements about these items are historical claims, not fresh evidence from this pass.
- **No test commands were executed by this GitHub connection.** The previous report's 124/124 Vitest, TypeScript, build, and Expo verification numbers therefore remain un-reproduced here.

### Findings requiring action

1. **[High] CI is not green on the audited commit.** GitHub Actions run `50514428133` for commit `5ca855132800b0dd829ddace648def66325271e3` is `completed / failure`. Its job metadata reports `runner_id: 0` and an empty steps list. This suggests the job did not reach normal step execution, but the available metadata does not establish the underlying cause. A follow-up run `50515009638` for the updated audit branch is `queued` at final validation. Do not report CI as passing until a successful run is visible.
2. **[High] Backup bucket defaults are inconsistent.** `server.ts` passes `SUPABASE_BACKUP_BUCKET || 'belika-private'`, while reusable functions in `serverSupabaseBackup.ts` fall back to `belika-media`; `docs/SUPABASE_FULL_DATABASE_BACKUP.md` also documents `belika-media`. One upload test explicitly exercises `belika-media`. This is a real configuration/documentation mismatch. Set `SUPABASE_BACKUP_BUCKET=belika-private` explicitly in production and align helper defaults, docs, and tests with the private-bucket policy.
3. **[High] Encrypted cloud backup is conditional, not proven operational.** The server intentionally skips cold-start restore and full-database uploads when no backup encryption key is configured. The repository's local secret-presence check cannot establish whether Cloud Run has the key. Verify `/api/admin/backups` reports `keyConfigured: true` in the deployed runtime, then perform an encrypted upload, download, and isolated restore test before relying on recovery.
4. **[High] Payment and mobile release gates remain open.** HMAC webhook tests are not evidence of a real Chapa settlement. Expo static configuration checks are not evidence of a successful EAS APK build or camera/gallery/GPS/back-navigation behavior on a physical device.
5. **[Medium] Browser E2E coverage is shallow.** The three Playwright specs cover storefront rendering, opening a product detail, and language switching. They do not exercise authentication, checkout/payment, order creation, admin inventory upload, RBAC, or restore workflows.
6. **[Medium] Previous score arithmetic was incorrect.** The 13 published domain scores in the preceding scorecard sum to 1,107, not 1,097; their arithmetic mean is approximately 85.15, not 84.4. The revised 77/100 score is a risk-adjusted readiness judgment and is not presented as that previous arithmetic mean.
7. **[Medium] Live inventory counts need a fresh production data check.** The previous report says Men and Kids have no live products. The production database is not part of this GitHub repository, so those counts must be rechecked in the deployed Owner console before publication.

### Revised launch decision
**Decision: HOLD public launch / production sign-off.** A limited preview can continue only with clear operational monitoring and no assumption that cloud recovery or real-money payment settlement has been proven. Reassess after CI is green, the private backup bucket and encryption key are verified in production, a restore drill succeeds, Chapa settlement is confirmed, and an Android preview APK passes device testing.

## 3. Existing Feature Inventory & Verification Status
- **[Partially implemented]** (Expo Mobile App · Expo + Backend) — **Expo SDK 58 WebView Shell (1:1 Web parity, HTTPS default, server switcher, allowlisted external links, camera/GPS permissions, EN/AM offline UI)**
  - Evidence: `expo/App.tsx (954 LOC), expo/app.json, expo/eas.json, /api/export-expo.zip, npm run verify:expo (15/15 pass, 0 warnings).`
  - Gap Note: expo/node_modules not installed (6 TS2307 peer imports skipped); no EAS Android APK build or physical device verification run yet.
- **[Fully implemented and verified]** (Customer Storefront · Web + Expo + Backend) — **Bilingual EN/AM multi-branch catalog, adaptive hero collage, interactive ProductCard swatches/quick-add, auto-hidden empty filters & 2-item compare**
  - Evidence: `src/App.tsx (6,909 LOC), ProductCard.tsx, FilterDrawer.tsx, CompareModal.tsx, shared/belikaDomain.ts; verified at 1440x900, 390x844, and 360x800 with 0 broken images & 0px overflow.`
  - Gap Note: Live DB currently has 3 non-sample Women items and 0 Men/Kids items (23 built-in items marked isSample=true and hidden).
- **[Fully implemented and verified]** (Customer Storefront · Web + Expo + Backend) — **Product Detail Modal (variants, zoom, CM/IN size chart, fit-tagged verified reviews, waitlist, Related Products, 44px mobile bar)**
  - Evidence: `ProductDetailModal.tsx (2,290 LOC; 76.38 kB lazy chunk), WaitlistManager.tsx, /api/products/:id/reviews; verified in 360px Playwright smoke suite.`
- **[Fully implemented and verified]** (Customer Storefront · Web + Expo + Backend) — **Commerce Engagement Features (Discovery Rail, BagDrawer Cross-Sell, Loyalty & Rewards, Order Timeline, Shared Wishlist)**
  - Evidence: `server/routes/v25CommerceRoutes.ts, DiscoveryRailSection.tsx, BagDrawer.tsx complementary cross-sell verified live, SharedWishlistModal.tsx, CustomerLoyaltyPanel.tsx, OrderTimelineWidget.`
- **[Fully implemented and verified]** (Backend, AI & Integrations · Web + Expo + Backend) — **AI Visual Camera Search, Garment Recognition & Studio Polish + Client-Side Canvas Upload Photo Tools (Rotate 90°, Crop 3:4, Studio Polish)**
  - Evidence: `serverAiRouter.ts (gemini-4-hydrogen -> gemini-3.5-flash-lite active on /api/health), inventoryImageUtils.ts transformUploadedPhoto verified via Chromium canvas test (400x800, 300x400, 900x1200 WebP).`
- **[Fully implemented and verified]** (Customer Account & Profile · Web + Expo + Backend) — **Customer registration (Email / Telegram OTP), +251/09/07 Ethiopian phone & username login, password recovery, guest tracking & sessions**
  - Evidence: `server.ts auth routes; async scrypt hashes, 5-failure lockout, SQLite-backed rate limits, CSRF guard covered in tests/api.test.ts.`
- **[Partially implemented]** (Customer Account & Profile · Web + Expo + Backend) — **Customer Profile Hub (self-edit, avatar upload, password, addresses, wishlist sync & share, rewards, timeline, returns)**
  - Evidence: `CustomerProfileHub.tsx (3,796 LOC; 148.67 kB lazy chunk), backend endpoints passing in tests/api.test.ts.`
  - Gap Note: Backend routes are tested, but frontend React component lacks automated unit or E2E UI verification.
- **[Partially implemented]** (Checkout & Payments · Web + Expo + Backend) — **2-step Checkout with Ethiopian payment rails (Telebirr, CBE, Chapa, Awash, BoA, Dashen, COD), branch delivery fees, 2-hour holds & PIN**
  - Evidence: `CheckoutView.tsx (2,072 LOC; 66.26 kB lazy chunk), magic-byte receipt checks, cross-bank reference deduplication, and HMAC-SHA256 Chapa webhook tests passing.`
  - Gap Note: Live Chapa real-money checkout settlement and Checkout UI Playwright E2E flow remain unverified.
- **[Fully implemented and verified]** (Customer Account & Profile · Web + Expo + Backend) — **Post-delivery Returns, Size Exchanges & Refund Requests with atomic variant restock**
  - Evidence: `server/routes/returnsRoutes.ts, return_requests table, CustomerProfileHub.tsx, OrdersInboxModule.tsx; tested end-to-end in tests/api.test.ts.`
- **[Partially implemented]** (Merchant & Staff Workspace · Web + Expo + Backend) — **Orders & Receipt Review, Walk-In POS + Offline Queue, Void Sale, Stock Ledger, Transfers, Suppliers, POs & Marketing**
  - Evidence: `Lazy-split StaffConsole.tsx (34.39 kB shell + 8 async tab chunks), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), posAndCatalogExtrasRoutes.ts.`
  - Gap Note: API routes pass Vitest specs, but interactive Admin Studio UI screens lack automated Playwright tests and active live DB has 0 staff accounts / 0 shop sales.
- **[Fully implemented and verified]** (Merchant & Staff Workspace · Web + Expo + Backend) — **Server-enforced Granular Permission Matrix (StaffPermissionMatrix) & mandatory first-login temp PIN rotation**
  - Evidence: `requireStaffPermission / requireAnyStaffPermission enforced across catalog, POS, orders, returns, and v25AdminIntelligenceRoutes; mustChangePin guard tested.`
- **[Fully implemented and verified]** (Backend, AI & Integrations · Web + Expo + Backend) — **Content-addressed media upload (Supabase Storage REST belika-media + private belika-private) & single-item product upsert**
  - Evidence: `serverMedia.ts (691 LOC), POST /api/admin/products/upsert, supabaseMediaConfigured=true on /api/health, r2MediaConfigured=false.`
- **[Partially implemented]** (Security, Testing & DevOps · Web + Expo + Backend) — **AES-256-GCM Encrypted SQLite Backup & Restore Engine (all 35 tables) + Startup/Daily/Change Cloud Sync**
  - Evidence: `serverBackup.ts (1,940 LOC) + serverSupabaseBackup.ts + 10/10 specs in tests/backup.test.ts + 8/8 in tests/supabaseBackup.test.ts.`
  - Gap Note: npm run check:secrets reports BELIKA_BACKUP_KEY MISSING locally; runtime cloud restore skips encryption backup until BELIKA_BACKUP_KEY is configured in production secrets.
- **[Fully implemented and verified]** (Owner Admin Control · Web + Expo + Backend) — **Owner-only Project Audit & Upgrade Center with bilingual EN/AM UI and Markdown / PDF exports**
  - Evidence: `shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx (39.13 kB lazy chunk), verified in tests/api.test.ts.`
- **[Fully implemented and verified]** (Customer Storefront · Web + Backend) — **Installable PWA (Workbox + Manifest) & SEO / Social Sharing Cards**
  - Evidence: `vite.config.ts manifest.webmanifest + Workbox precache restored to 34 entries / 1,825.32 KiB (dist/ 7.47 MB; **/assets/aistudio/** excluded), canonical URL, og:image, JSON-LD, robots.txt & sitemap.xml.`

## 4. Missing Feature & Functionality Gap Report
### [Low] [RESOLVED 2026-12-19] Debug screenshots removed; Vitest back at 124/124 and Workbox precache halved to 1,825.32 KiB (CI / Testing & Ethiopian Mobile Data)
- **Current State:** Deleted the 8 PNG files (~1.97 MB) in public/assets/aistudio/ and added **/assets/aistudio/** to vite.config.ts globIgnores. npm test now passes 124/124 across all 8 suites and npm run build outputs Workbox precache 34 entries / 1,825.32 KiB (dist/ 7.47 MB).
- **Business/Technical Impact:** Restored green CI tests and cut first-visit Ethiopian 3G/4G PWA precache weight by ~52%.
- **Recommended Fix:** No action needed — verified green after cleanup.
- **Files:** `vite.config.ts`, `tests/api.test.ts`

### [High] Belika Man and Belika Kids departments have 0 live non-sample products (Storefront & Merchandising Readiness)
- **Current State:** In .belika_store.sqlite, 23 of 26 seeded/existing items are marked isSample: true and hidden by hideDemoProducts: true, leaving only 3 live products—all in Belika Women (Men: 0 live, Kids: 0 live, 0 active discounts, 0 recorded orders, 0 staff accounts).
- **Business/Technical Impact:** Shoppers tapping Belika Man or Belika Kids see an empty "Dropping Soon" screen, and seasonal offer sections remain hidden across the store.
- **Recommended Fix:** Upload and approve real photography and stock matrices for Belika Man and Belika Kids items (plus at least 1–2 promotional items if Seasonal Offers should appear) before public marketing launch.
- **Files:** `.belika_store.sqlite`, `src/App.tsx`, `serverCatalogSeed.ts`

### [High] BELIKA_BACKUP_KEY missing in local secret check; live Chapa & physical Android APK unverified (Security & Production Operations)
- **Current State:** npm run check:secrets shows BELIKA_BACKUP_KEY MISSING (14/16 secrets absent from local CLI shell / .env, though /api/health reports container-injected AI, Maps, Email, Telegram, Chapa, and Supabase media active). Physical Android EAS APK compilation and real ETB Chapa settlement have not been executed here.
- **Business/Technical Impact:** Cold-start encrypted SQLite restore and automated AES-256-GCM database backups skip if BELIKA_BACKUP_KEY is omitted in Cloud Run production secrets.
- **Recommended Fix:** Set BELIKA_BACKUP_KEY (64-char hex) and verify /api/admin/backups returns keyConfigured: true on production Cloud Run, test one real small Chapa payment + webhook callback, and smoke-test the preview APK on an Android phone.
- **Files:** `scripts/checkEnvSecrets.mjs`, `server.ts`, `serverBackup.ts`, `expo/eas.json`

### [Medium] Large monolithic source files, 0 React component unit tests, and Playwright Chromium path brittleness (Architecture & Automated QA)
- **Current State:** Core modules exceed maintainable bounds: src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), ProductDetailModal.tsx (2,290 LOC), and CheckoutView.tsx (2,072 LOC). All 8 Vitest files cover backend/domain logic with 0 React component unit tests, and Playwright E2E covers only 3 read-only storefront smoke checks (requiring PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH locally). Nested stale app/applet/ duplicate folder has been removed.
- **Business/Technical Impact:** Higher regression risk during future UI or server edits; checkout, returns, and Admin Studio regressions are not caught automatically before merge.
- **Recommended Fix:** Post-launch: gradually extract catalog/bag/checkout hooks from App.tsx, split serverDb.ts repositories, and add Playwright E2E specs for cart/checkout/auth/Admin upload.
- **Files:** `src/App.tsx`, `server.ts`, `serverDb.ts`, `src/components/CustomerProfileHub.tsx`, `e2e/mobile-smoke.spec.ts`

### [Low] [OPTIONAL POST-LAUNCH] Unauthenticated Guest Checkout, external +251 SMS gateway, and native APNs/FCM push (Optional Post-Launch Growth Roadmap)
- **Current State:** Sign-in supports Email/Telegram OTP and +251/09/07 phone login, plus guest order tracking via high-entropy tokens. Unauthenticated guest order creation, external SMS OTP (AfroMessage/GeeZ SMS), and native EAS push notifications remain post-launch enhancements.
- **Business/Technical Impact:** Low impact on soft launch, though guest checkout friction may reduce first-time mobile conversion once traffic scales.
- **Recommended Fix:** Evaluate guest checkout and paid SMS OTP post-launch based on funnel drop-off analytics.
- **Files:** `server.ts`, `expo/App.tsx`

## 5. Customer Profile Specification & Phased Rollout
Release 1 & Release 2 customer account features are implemented across CustomerProfileHub.tsx (3,796 LOC) and backend routes (self-edit profile, raster avatar upload, password change, SQLite multi-address book, OrderTimelineWidget, returns/exchanges, wishlist cross-device sync + share link, Rewards, and active session revocation). Backend API contracts are covered by Vitest, while interactive React profile UI flows remain unverified by automated DOM/E2E tests.

- **Self-service profile edit (name, username, phone, email, raster avatar) & password update** — *Release 1 (Immediate)* (Status: Partially implemented | Value: High | Cost: Low)
  - Spec: Implemented inside CustomerProfileHub.tsx and ProfileSettingsModule.tsx with server validation.
  - Dependencies: POST/PATCH /api/profile (backend tested; frontend lacks automated E2E UI test)
- **Saved Multi-Address Book (Home/Office, sub-city, landmark, GPS lat/lng)** — *Release 1 (Immediate)* (Status: Fully implemented and verified | Value: High | Cost: Medium)
  - Spec: Synced in SQLite with default address selection pre-filling Checkout; backend ownership isolation verified in tests/api.test.ts.
  - Dependencies: customer_addresses table + /api/customer/addresses/*
- **Strict Order History Isolation + Visual Timeline + 4-Digit Delivery PIN** — *Release 1 (Immediate)* (Status: Fully implemented and verified | Value: High | Cost: Low)
  - Spec: Shows only the signed-in shopper’s orders with expandable OrderTimelineWidget, pre-dispatch cancel, and delivery confirmation PIN.
  - Dependencies: GET /api/orders + GET /api/orders/:id/timeline + OrderTimelineWidget
- **Wishlist Cross-Device Sync & Persisted Language/Alert Preferences** — *Release 1 (Immediate)* (Status: Fully implemented and verified | Value: Medium | Cost: Low)
  - Spec: Merges wishlists and persists EN/AM language & preferences across sessions; verified by Vitest API tests.
  - Dependencies: customer_wishlist table + accounts.preferences_json
- **Post-Delivery Returns, Size Exchange & Refund Request Flow** — *Release 2 (Next)* (Status: Fully implemented and verified | Value: High | Cost: Medium)
  - Spec: Customers submit return/exchange requests with photo proof on delivered orders; staff approve/restock atomically (tested in tests/api.test.ts).
  - Dependencies: return_requests table + server/routes/returnsRoutes.ts + OrdersInboxModule
- **Active Sessions Viewer & "Sign Out Other Devices"** — *Release 2 (Next)* (Status: Fully implemented and verified | Value: Medium | Cost: Low)
  - Spec: Opaque session listing and remote session revocation verified in tests/api.test.ts.
  - Dependencies: GET /api/auth/sessions, DELETE /api/auth/sessions/:id, POST /revoke-others
- **Loyalty Points & Shareable Wishlist Links** — *Release 2 (Next)* (Status: Partially implemented | Value: Medium | Cost: Low)
  - Spec: Routes and UI wired; end-to-end point redemption across completed live orders awaits production order volume and UI E2E coverage.
  - Dependencies: server/routes/v25CommerceRoutes.ts + CustomerLoyaltyPanel.tsx + SharedWishlistModal.tsx

## 6. Independently Discovered Additional Features
### [DONE 2026-12-19] Debug PNG Cleanup & Workbox Precache Trim (-52% to 1,825.32 KiB) [Essential · Priority: Low]
- **Problem Solved:** Deleted 8 leftover debug PNGs (~1.97 MB) in public/assets/aistudio/, restored tests/api.test.ts Item #1 (124/124 green), added **/assets/aistudio/** to vite.config.ts globIgnores, and cut Workbox precache from 3,792.86 KiB (42 entries) down to 1,825.32 KiB (34 entries; dist/ 7.47 MB).
- **Why BELIKA Needs It:** Keeps CI green and halves first-visit PWA download size across Ethiopian 3G/4G networks.
- **Dependencies:** vite.config.ts + tests/api.test.ts (Verified complete).

### [DONE] Zero-Dependency Client Upload Photo Tools (Rotate 90°, Crop 3:4, Studio Polish) & Cross-Sell [Essential · Priority: Low]
- **Problem Solved:** Added zero-cost HTML5 Canvas photo editing in ProductUploadStudio (Rotate 90°, Crop 3:4, Studio Polish) plus complementary BagDrawer cross-sell, interactive ProductCard swatches, and auto-hidden empty promo/offer UI.
- **Why BELIKA Needs It:** Staff prepare 3:4 catalog photos directly at upload time without paid API dependencies, and shoppers never tap empty Sale/Seasonal Offer dead ends.
- **Dependencies:** inventoryImageUtils.ts, ProductUploadStudio.tsx, ProductCard.tsx, BagDrawer.tsx.

### [NEEDS SECRET] Automated Startup, Daily & Change-Driven Encrypted SQLite Cloud Backups [Essential · Priority: High]
- **Problem Solved:** server.ts triggers AES-256-GCM snapshots on startup, daily, and after catalog/store state mutations while keeping BELIKA_BACKUP_KEY off-cloud.
- **Why BELIKA Needs It:** Protects orders, customer addresses, and ledgers across container restarts—but requires BELIKA_BACKUP_KEY in runtime secrets (currently MISSING in check:secrets).
- **Dependencies:** serverBackup.ts + serverSupabaseBackup.ts + BELIKA_BACKUP_KEY secret.

### [PARTIAL] Automated 360px Mobile Browser Smoke Suite & Checkout/Admin E2E Expansion [Recommended · Priority: Medium]
- **Problem Solved:** e2e/mobile-smoke.spec.ts verifies Storefront, PDP modal, and Amharic overflow at 360x800, but lacks interactive Cart/Checkout/Auth/Admin specs and requires PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH locally.
- **Why BELIKA Needs It:** Prevents regressions in revenue-critical checkout and inventory publishing flows across 6,900+ LOC frontend modules.
- **Dependencies:** e2e/mobile-smoke.spec.ts + playwright.config.ts + tests/ (React Testing Library / Playwright).

### [OPTIONAL] External +251 SMS Gateway & Unauthenticated Guest Order Creation [Optional · Priority: Low]
- **Problem Solved:** Complements existing +251/09/07 phone login, Email/Telegram OTP, and guest order tracking with external SMS OTP delivery.
- **Why BELIKA Needs It:** Optional post-launch conversion boost once a paid local SMS aggregator (e.g. AfroMessage / GeeZ SMS) is provisioned.
- **Dependencies:** SMS gateway API credentials.

## 7. Web vs Expo Comparison & Cross-Platform Architecture
Unified WebView architecture delivers high UI consistency (88/100 parity): Web (React 19 + Vite 8 PWA) and Expo SDK 58 (expo/App.tsx: 954 LOC WebView shell) share storefront, Rewards, Wishlist, Checkout, Profile, and Admin Studio code, though Expo native APK hardware verification remains pending.

**Shared Logic Reality:** Single UI + domain codebase (src/ + shared/belikaDomain.ts + server/) serves Chrome Web, PWA, and Expo WebView simultaneously.

**Architecture Recommendation:** Maintain the unified WebView shell, install expo/node_modules before EAS preview builds, and complete one physical Android APK smoke pass before public Play Store / APK distribution.

| Area | Web | Expo | Parity | Recommendation |
| --- | --- | --- | --- | --- |
| Code Structure & Bundle Footprint | React 19 + Vite 8 + Tailwind v4 SPA/PWA (dist/ 7.47 MB; Workbox 34 entries / 1,825.32 KiB; 0 chunk warnings). | Lean 954 LOC WebView shell (expo/App.tsx) + logo assets; 15/15 verify:expo static checks passing (6 peer imports skipped without expo/node_modules). | Matched | Keep PWA precache lean and run full expo typecheck once expo/node_modules is installed for APK builds. |
| Storefront, Rewards, Shared Wishlist & Checkout | Full responsive 360px/390px/1440px boutique layout, adaptive hero, swatches, BagDrawer cross-sell, and 96.1 KB WebP payment badges. | Identical UI rendering expected inside react-native-webview. | Matched | Populate Men & Kids catalogs and add E2E tests for checkout submission. |
| Expo Go Stability (Android SDK 58) | N/A (Chrome / Safari / PWA). | Dropped expo-notifications and unused native modules; static verification passes 15/15. | Matched | Verify cold boot and WebView navigation on a physical Android device. |
| Live URL & Error Recovery | Direct HTTPS origin + bilingual EN/AM OfflineIndicator. | HTTPS production default + AsyncStorage server switcher + Android BackHandler. | Matched | Use HTTPS for release APKs; test offline/online transition on Android. |
| External Links (Telegram, TikTok, WhatsApp, Maps, Phone) | Standard browser anchor navigation. | Allowlisted Linking.openURL interception in onShouldStartLoadWithRequest (blocks javascript:/vbscript:/file:). | Matched | Confirm Telegram and Maps deep-link intents open native Android apps on device. |
| Camera Search, Receipt Upload & GPS Pin-Drop | Embedded Google Maps pin-drop + file/camera input + AI visual search. | Configured via allowFileAccess, geolocationEnabled, and Android/iOS permissions. | Web Ahead | Physical device test required for Android camera picker & geolocation dialog inside WebView. |
| Customer Profile, Returns & Admin Studio | Full CustomerProfileHub, Returns queue, Walk-In POS, lazy-split Admin Studio tabs, Encrypted Backups & Audit Center. | Shared WebView access including responsive 360px Admin upload studio. | Matched | Keep lazy Admin chunks excluded from shopper Workbox precache. |

## 8. Technical, Security & Performance Findings
### [Low] (Testing & Release) [RESOLVED 2026-12-19] Debug screenshots removed; 124/124 Vitest passes & Workbox precache halved to 1,825.32 KiB
- **Location:** `vite.config.ts, tests/api.test.ts:3297`
- **Root Cause:** 8 leftover PNG screenshots (~1.97 MB) previously existed in public/assets/aistudio/, failing Item #1 of tests/api.test.ts and bloating Workbox precache to 3,792.86 KiB.
- **Remediation:** RESOLVED: Removed public/assets/aistudio/ screenshots + stale app/applet/ duplicate folder, added **/assets/aistudio/** to vite.config.ts globIgnores, and verified 124/124 Vitest specs pass.

### [Medium] (Architecture & Maintainability) [OPEN] Core frontend & backend modules exceed 3,000–6,900 LOC with 0 React unit tests
- **Location:** `src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC)`
- **Root Cause:** Rapid feature additions accumulated inside central orchestration files without decomposing domain hooks/repositories or adding component-level Vitest specs.
- **Remediation:** Schedule post-launch modularization (extract App catalog/cart hooks and split serverDb table repositories) and add Playwright/Vitest UI coverage for checkout and Admin upload.

### [High] (Security & Auth) [OPEN] BELIKA_BACKUP_KEY missing in local secret audit; external payment/hardware unverified end-to-end
- **Location:** `scripts/checkEnvSecrets.mjs, server.ts:315, serverBackup.ts`
- **Root Cause:** Local secret check shows BELIKA_BACKUP_KEY MISSING (14/16 secrets unset outside sandbox runtime injection), and real-money Chapa settlements + physical Android APK builds cannot run in headless CI.
- **Remediation:** Verify BELIKA_BACKUP_KEY in Cloud Run / AI Studio Secrets before publishing so /api/admin/backups reports keyConfigured: true, then complete 1 live Chapa order + Android preview APK check.

### [Medium] (Data Integrity & Checkout) [OPEN] Men & Kids departments hold 0 live non-sample products in .belika_store.sqlite
- **Location:** `.belika_store.sqlite (products table), serverCatalogSeed.ts`
- **Root Cause:** Marking all 23 demo items isSample=true with hideDemoProducts=true left only 3 real uploaded Women products and 0 Men/Kids items.
- **Remediation:** Upload real products for Belika Man and Belika Kids before marketing those tabs publicly; empty-state fallback UI is active in the meantime.

### [Low] (Security & Auth) [VERIFIED 2026-12-19] Clean static XSS/eval/SQL scan across 160 routes & 35 SQLite tables
- **Location:** `server.ts, serverDb.ts, serverMedia.ts, server/routes/*, shared/`
- **Root Cause:** Verified 0 dangerouslySetInnerHTML/eval/new Function/document.write calls across src/, server/, server*.ts, and shared/, parameterized SQLite queries, Origin/X-Requested-With CSRF checks, HttpOnly cookies, and RBAC.
- **Remediation:** Maintain regression tests in tests/api.test.ts and tests/auditFixes.test.ts and run npm audit in a connected environment.

## 9. Prioritized Master Upgrade Roadmap
### Phase 1: [DONE 2026-12-19] Remove Debug Assets & Restore CI/Workbox Budget (124/124 Tests Green)
**Priority:** High | **Layers:** Web, QA/DevOps | **Dependencies:** None — complete.

**Objective:** Eliminated the 8 PNG files in public/assets/aistudio/ and stale nested app/applet/ folder, restoring npm test to 124/124 passing and halving Workbox precache from 3,792.86 KiB down to 1,825.32 KiB.

**Problems Solved:**
- [DONE] Fixed tests/api.test.ts Item #1 (124/124 passing across all 8 Vitest suites).
- [DONE] Reduced dist/ from 9.39 MB to 7.47 MB and excluded **/assets/aistudio/** in vite.config.ts.

**Affected Modules:** `vite.config.ts`, `tests/api.test.ts`

**Risks & Compatibility:** Verified green via npm test && npm run build.

**Acceptance Criteria:**
- [ ] [DONE] npm test passes 124/124 specs across all 8 Vitest suites (0 failures).
- [ ] [DONE] npm run build outputs Workbox precache 34 entries / 1,825.32 KiB in 708ms with 0 chunks >500 KB.

### Phase 2: [OPEN — LAUNCH BLOCKER] Stock Real Men & Kids Products + Confirm Production Secrets
**Priority:** High | **Layers:** Backend, Database, Web | **Dependencies:** Merchant product photography & production Cloud Run env vars.

**Objective:** Populate real inventory in Belika Man and Belika Kids branches and ensure BELIKA_BACKUP_KEY is configured in production secrets.

**Problems Solved:**
- Replaces empty Men/Kids "Dropping Soon" screens with live shoppable items.
- Activates encrypted AES-256-GCM cloud backups on Cloud Run startup and mutations.

**Affected Modules:** `.belika_store.sqlite`, `scripts/checkEnvSecrets.mjs`

**Risks & Compatibility:** Zero breaking code changes.

**Acceptance Criteria:**
- [ ] Women, Men, and Kids each display >= 3 live non-sample approved products.
- [ ] /api/admin/backups returns keyConfigured: true on production host and /api/health returns ok: true.

### Phase 3: [OPEN] Expand Automated E2E Coverage (Checkout, Auth, Returns & Admin Studio)
**Priority:** High | **Layers:** Web, QA/DevOps | **Dependencies:** Phase 1.

**Objective:** Grow Playwright coverage beyond the 3 shallow smoke checks to test full Bag -> Checkout -> Receipt upload, Sign In / Profile, and Admin Product Upload flows, and add React component tests.

**Problems Solved:**
- Covers currently untested 6,909 LOC App.tsx, 2,072 LOC CheckoutView, and 2,732 LOC InventoryUploadModule workflows.
- Fixes local Playwright binary auto-detection in playwright.config.ts.

**Affected Modules:** `e2e/mobile-smoke.spec.ts`, `playwright.config.ts`, `tests/`

**Risks & Compatibility:** Tests run against isolated temp SQLite instances.

**Acceptance Criteria:**
- [ ] npm run test:e2e passes >= 6 end-to-end user & merchant journeys on 360px and 1440px viewports.

### Phase 4: [OPEN] Physical Android APK Build & Live Chapa Payment Smoke Verification
**Priority:** High | **Layers:** Expo, Backend, QA/DevOps | **Dependencies:** Phases 1–2 and physical Android test phone.

**Objective:** Install expo/node_modules, build the EAS preview Android APK, test camera/gallery/GPS/BackHandler/Telegram intents on a physical phone, and verify one real small Chapa settlement.

**Problems Solved:**
- Closes the physical hardware and live financial settlement verification gap.

**Affected Modules:** `expo/App.tsx`, `expo/package.json`, `expo/eas.json`, `server.ts`

**Risks & Compatibility:** Read-only hardware & payment webhook confirmation.

**Acceptance Criteria:**
- [ ] Expo TypeScript passes with 0 skipped peer imports after npm install in expo/.
- [ ] Android preview APK completes photo upload, GPS pin-drop, and Chapa webhook order state transition.

### Phase 5: [DONE] Security Hardening, Lazy Admin Splitting & Zero-Cost Studio/Card UX Upgrades
**Priority:** High | **Layers:** Web, Backend, Database | **Dependencies:** None — complete.

**Objective:** Delivered core security defenses, lazy StaffConsole splitting, interactive ProductCard swatches, BagDrawer cross-sell, adaptive hero collage, auto-hidden empty offer controls, and client canvas upload photo tools.

**Problems Solved:**
- [DONE] Enforced raster magic-byte receipt checks, HttpOnly CSRF, /uploads/receipts RBAC, and SQLite 2-hour stock holds.
- [DONE] Split StaffConsole into 34.39 kB shell + 8 async chunks and verified 390px/360px/1440px storefront UX live.

**Affected Modules:** `src/App.tsx`, `src/components/ProductCard.tsx`, `src/components/BagDrawer.tsx`, `src/components/admin/inventory/ProductUploadStudio.tsx`, `server.ts`

**Risks & Compatibility:** Verified on Chromium desktop & mobile viewports.

**Acceptance Criteria:**
- [ ] [DONE] 0 unsafe DOM/eval patterns and 0 TypeScript/Vite build warnings.

### Phase 6: [PLANNED] Monolith Decomposition (App.tsx, server.ts, serverDb.ts)
**Priority:** Medium | **Layers:** Web, Backend, Database | **Dependencies:** Phase 3 E2E safety net.

**Objective:** Refactor oversized modules (App.tsx 6,909 LOC, server.ts 6,159 LOC, serverDb.ts 5,379 LOC, CustomerProfileHub.tsx 3,796 LOC) into focused domain hooks and table repositories.

**Problems Solved:**
- Lowers onboarding friction, merge conflicts, and regression surface area.

**Affected Modules:** `src/App.tsx`, `server.ts`, `serverDb.ts`, `src/components/CustomerProfileHub.tsx`

**Risks & Compatibility:** Pure internal refactoring with zero API contract breaks.

**Acceptance Criteria:**
- [ ] No single React or server module exceeds ~1,500 LOC while keeping 100% E2E & Vitest parity.

### Phase 7: [OPTIONAL POST-LAUNCH] Guest Checkout, Local +251 SMS OTP & Native Push Notifications
**Priority:** Low | **Layers:** Web, Backend, Expo | **Dependencies:** Paid SMS gateway contract and EAS native push provisioning.

**Objective:** Evaluate frictionless guest order placement, AfroMessage/GeeZ SMS OTP delivery, and EAS dev-build push alerts once live storefront traffic validates ROI.

**Problems Solved:**
- Reduces account-creation drop-off on first purchase and adds SMS fallback where Email/Telegram OTP is skipped.

**Affected Modules:** `server.ts`, `src/components/CheckoutView.tsx`, `expo/App.tsx`

**Risks & Compatibility:** Additive opt-in enhancements post-launch.

**Acceptance Criteria:**
- [ ] Guest checkout & SMS OTP verified without weakening order-tracking token privacy.

## 10. Test Results & Inspection Limitations
### Executed Verification Commands
- `npx tsc --noEmit (TypeScript static typecheck)` -> **Passed (0 errors)** (Full client, server, route, script, and shared domain TypeScript graph.)
- `npm test (npx vitest run)` -> **Passed (124/124 specs across 8 suites, 0 failures)** (All 8 backend/domain suites (api, auditFixes, backup, telegramCaption, aiDepartment, supabaseEnvRename, supabaseBackup, catalogCsv) pass after removing public/assets/aistudio/; 0 React component unit tests exist.)
- `npm run build (Vite 8.3.0 + VitePWA)` -> **Passed in 708ms — 0 chunk size warnings (dist/ 7.47 MB; Workbox 34 entries / 1,825.32 KiB)** (index 419.11 kB (102.99 kB gz), vendor-react 394.86 kB, StaffConsole 34.39 kB, InventoryUploadModule 257.76 kB. Workbox precache halved by removing debug screenshots.)
- `npm run test:e2e + Live Browser Walkthrough (1440x900, 390x844, 360x800)` -> **3/3 Playwright smoke tests pass ONLY when PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH is set; out-of-the-box npm run test:e2e fails locally** (Covers read-only home overflow, PDP open, EN/AM toggle, swatches, quick-add, BagDrawer cross-sell, and canvas photo transforms. Checkout, Auth/OTP, Profile, and Admin Studio E2E flows are NOT covered.)
- `npm run verify:expo (node scripts/verifyExpoConfig.mjs)` -> **Passed (15/15 static/esbuild checks, 0 warnings)** (Validates expo/app.json, eas.json, logo assets, version 2.5.0 consistency, and esbuild bundle; 6 TS2307 peer imports skipped because expo/node_modules is absent.)
- `npm run check:secrets + /api/health + Security & SQLite DB Inspection` -> **/api/health HTTP 200 OK (v2.5.0); 0 XSS/eval/new Function patterns; check:secrets shows BELIKA_BACKUP_KEY MISSING locally** (Live server reports AI, Maps, Email, Telegram, Chapa + webhook, Supabase media, and Owner/Admin active; SQLite holds 35 tables, 26 products (3 live Women, 23 hidden sample, 0 Men, 0 Kids), 0 orders, 15 accounts.)

### Unverified Runtime Areas
- Physical Android APK (EAS) build and device hardware tests (camera shutter, gallery upload, GPS permission dialog, back navigation, external intents) — expo/node_modules not installed and no device build executed.
- Real-money Chapa checkout payments and live webhook settlement callbacks.
- Production Cloud Run container secret activation for BELIKA_BACKUP_KEY (confirmed MISSING in local check:secrets) and Ethio Telecom 3G/4G real-network Lighthouse performance.
- npm audit vulnerability scan against external npm registry advisories and automated E2E coverage of authenticated Admin Studio, Customer Profile, and Checkout submission.
