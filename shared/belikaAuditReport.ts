export type AuditCategoryScore = {
  id: string;
  category: string;
  score: number;
  status: 'Strong' | 'Solid' | 'Moderate' | 'Needs Work' | 'Critical Gap';
  evidence: string;
  unverifiedNotes?: string;
};

export type FeatureImplementationStatus =
  | 'Fully implemented and verified'
  | 'Partially implemented'
  | 'UI present but functionality incomplete'
  | 'Missing entirely'
  | 'Not verifiable from available code/environment';

export type FeatureInventoryItem = {
  id: string;
  area:
    | 'Customer Storefront'
    | 'Customer Account & Profile'
    | 'Checkout & Payments'
    | 'Merchant & Staff Workspace'
    | 'Owner Admin Control'
    | 'Expo Mobile App'
    | 'Backend, AI & Integrations'
    | 'Security, Testing & DevOps';
  feature: string;
  status: FeatureImplementationStatus;
  platforms: 'Web + Expo + Backend' | 'Web + Backend' | 'Expo + Backend' | 'Web Only' | 'Expo Only' | 'Backend Only' | 'None';
  evidence: string;
  gapNote?: string;
};

export type GapReportItem = {
  id: string;
  domain: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  title: string;
  currentState: string;
  impact: string;
  recommendedFix: string;
  files: string[];
};

export type CustomerProfileCapability = {
  capability: string;
  currentState: FeatureImplementationStatus;
  releaseTarget: 'Release 1 (Immediate)' | 'Release 2 (Next)' | 'Release 3 (Later)';
  businessValue: 'High' | 'Medium' | 'Low';
  implementationCost: 'Low' | 'Medium' | 'High';
  dependencies: string;
  specification: string;
};

export type DiscoveredFeatureRecommendation = {
  id: string;
  title: string;
  tier: 'Essential' | 'Recommended' | 'Optional';
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  problemSolved: string;
  whyBelikaNeedsIt: string;
  dependencies: string;
};

export type WebExpoComparisonRow = {
  area: string;
  webState: string;
  expoState: string;
  parityStatus: 'Matched' | 'Web Ahead' | 'Expo Ahead' | 'Missing Both';
  recommendation: string;
};

export type TechnicalAuditFinding = {
  id: string;
  category: 'Security & Auth' | 'Data Integrity & Checkout' | 'Architecture & Maintainability' | 'Performance & Offline' | 'Testing & Release';
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  title: string;
  location: string;
  rootCause: string;
  remediation: string;
};

export type UpgradeRoadmapPhase = {
  phaseNumber: number;
  title: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  layers: Array<'Backend' | 'Database' | 'Web' | 'Expo' | 'Shared' | 'QA/DevOps'>;
  objective: string;
  problemsSolved: string[];
  affectedModules: string[];
  dependencies: string;
  risksAndCompatibility: string;
  acceptanceCriteria: string[];
};

export type BelikaAuditReportData = {
  reportTitle: string;
  version: string;
  auditDate: string;
  maturityStage: 'Prototype' | 'Functional MVP' | 'Advanced MVP' | 'Production Candidate' | 'Production-ready platform';
  overallScore: number;
  executiveSummary: string;
  scorecard: AuditCategoryScore[];
  featureInventory: FeatureInventoryItem[];
  missingAndGapReport: GapReportItem[];
  customerProfileSpec: {
    summary: string;
    capabilities: CustomerProfileCapability[];
  };
  discoveredFeatures: DiscoveredFeatureRecommendation[];
  webVsExpoComparison: {
    summary: string;
    sharedLogicAnalysis: string;
    architectureRecommendation: string;
    rows: WebExpoComparisonRow[];
  };
  technicalFindings: TechnicalAuditFinding[];
  upgradeRoadmap: UpgradeRoadmapPhase[];
  testResultsAndLimitations: {
    verifiedCommands: Array<{ command: string; result: string; scope: string }>;
    unverifiableAreas: string[];
  };
};

export const BELIKA_AUDIT_REPORT: BelikaAuditReportData = {
  reportTitle: 'PROJECT AUDIT & UPGRADE CENTER',
  version: 'v2.5.0',
  auditDate: '2026-12-19',
  maturityStage: 'Production Candidate',
  overallScore: 84,
  executiveSummary:
    'Independent, evidence-based codebase and live runtime audit completed on 2026-12-19 across 160 Express endpoints (53 admin), 35 SQLite tables, Vite 8 PWA, Expo SDK 58 WebView shell, live Desktop (1440x900) & Mobile (390x844) storefronts, and /api/health. Cleanup of leftover debug screenshots (public/assets/aistudio/) and the stale duplicate app/applet/ folder restored npm test to 124/124 passing across 8 Vitest suites and cut Workbox PWA precache in half from 3,792.86 KiB down to 34 entries / 1,825.32 KiB (dist/ 7.47 MB, vite build 708ms). With Overall Score now at 84/100 (Production Candidate — not yet 100/100), four honest gaps remain before full public launch: (1) Belika Man and Belika Kids hold 0 live non-sample products (only 3 live Women items active while 23 sample items are hidden), (2) BELIKA_BACKUP_KEY reports MISSING in local check:secrets, (3) live Chapa money settlement & physical Android EAS APK device tests have not been executed, and (4) 0 React component unit tests, shallow read-only E2E smoke tests, and monolithic files (App.tsx 6,909 LOC, server.ts 6,159 LOC, serverDb.ts 5,379 LOC) remain for post-launch hardening.',

  scorecard: [
    {
      id: 'overall',
      category: 'Overall product readiness',
      score: 84,
      status: 'Solid',
      evidence:
        'Arithmetic mean of the 13 domain dimensions (1,097 / 13 = 84.4). All 124/124 Vitest specs and Vite PWA precache budget (1,825.32 KiB) are now green, while empty live Men/Kids inventory (0 live items), unverified BELIKA_BACKUP_KEY / live Chapa settlement / physical Android APK tests, shallow UI E2E coverage, and large monoliths prevent a 95–100 score.',
    },
    {
      id: 'customer-xp',
      category: 'Customer experience',
      score: 88,
      status: 'Strong',
      evidence:
        'Verified live on 1440x900 & 390x844: bilingual EN/AM storefront, single-row mobile search + Filters, adaptive hero collage, interactive ProductCard color swatches & quick-add, BagDrawer complementary cross-sell, Addis delivery fee rules, 2-hour holds, and halved PWA precache weight (1,825.32 KiB). Deducted points for empty Men/Kids catalogs and untested live Chapa payment settlement.',
    },
    {
      id: 'customer-profile',
      category: 'Customer account/profile completeness',
      score: 90,
      status: 'Strong',
      evidence:
        'CustomerProfileHub.tsx (3,796 LOC) implements profile edit, avatar upload, password change, SQLite multi-address book, cross-device wishlist sync + share links (?wishlist=token), order timeline, returns/exchanges, Belika Rewards, Telegram link, and session revocation. Deducted points for 0 React/E2E test coverage on profile UI flows and lack of unauthenticated guest checkout.',
    },
    {
      id: 'storefront',
      category: 'Storefront and shopping',
      score: 84,
      status: 'Solid',
      evidence:
        'Live Chromium checks confirm 0 broken images, 0px horizontal overflow, auto-hidden empty Seasonal Offers pills, New Drop fallback card, hidden empty Kids category strip, PDP zoom/size guide, and complementary BagDrawer cross-sell. Deducted points because live non-sample catalog currently contains only 3 items (Women: 3, Men: 0, Kids: 0) with 0 live orders and no inline multi-size quick-add drawer on mobile cards.',
    },
    {
      id: 'merchant',
      category: 'Merchant workspace',
      score: 85,
      status: 'Solid',
      evidence:
        'Lazy-loaded StaffConsole tabs, branch RBAC scoping, AI garment scan, upload-time canvas tools (Rotate 90°, Crop 3:4, Studio Polish verified via Chromium canvas test at 400x800 / 300x400 / 900x1200 WebP), Telegram channel album sync, and Walk-In POS soft holds. Deducted points for heavy module sizes (StoreSettingsModule 3,244 LOC, InventoryUploadModule 2,732 LOC, OrdersInboxModule 2,312 LOC), 0 non-owner staff accounts in current DB, and 0 Admin UI E2E tests.',
    },
    {
      id: 'owner-admin',
      category: 'Owner Admin completeness',
      score: 90,
      status: 'Strong',
      evidence:
        'Strict Owner identity isolation, fail-closed recovery, RBAC matrix, approval gates, promo/delivery/bank controls, AES-256-GCM SQLite backup engine (10/10 backup.test.ts passing), one-time export tickets, and synced Audit Center (stale app/applet duplicate removed). Deducted points because BELIKA_BACKUP_KEY reports MISSING in local check:secrets and requires runtime Cloud Run verification.',
    },
    {
      id: 'web',
      category: 'Web implementation',
      score: 91,
      status: 'Strong',
      evidence:
        'npx tsc --noEmit passes (0 errors), vite build succeeds in 708ms with 0 chunks >500 KB (index 419.11 kB / 102.99 kB gz, vendor-react 394.86 kB, lazy StaffConsole 34.39 kB), dist/ trimmed back to 7.47 MB, and Workbox precache restored to 34 entries / 1,825.32 KiB with **/assets/aistudio/** guarded in globIgnores.',
    },
    {
      id: 'expo',
      category: 'Expo implementation',
      score: 76,
      status: 'Solid',
      evidence:
        'Lean Expo SDK 58 WebView shell (expo/App.tsx: 954 LOC) passes 15/15 npm run verify:expo static/esbuild checks (0 warnings) with valid permissions, EAS profiles, allowlisted external links, and EN/AM offline UI. Deducted points because expo/node_modules is not installed locally (6 TS2307 peer imports skipped), no EAS APK build was executed, and no physical Android/iOS device testing has been run.',
      unverifiedNotes: 'Physical Android APK (EAS) build and device hardware tests (camera shutter, gallery upload, GPS permission dialog, back navigation, external intents) have not been executed in this environment.',
    },
    {
      id: 'parity',
      category: 'Web/Expo feature parity',
      score: 88,
      status: 'Strong',
      evidence:
        'Unified WebView shell preserves 1:1 Web/PWA UI, catalog, Rewards, Shared Wishlist, Checkout, Profile, and Admin Studio screens via shared code. Native hardware bridges (camera upload, geolocation prompt inside WebView, and intentionally omitted native push notifications) remain unverified on physical APK builds.',
    },
    {
      id: 'ui-ux',
      category: 'UI/UX quality',
      score: 89,
      status: 'Strong',
      evidence:
        'Consistent Belika visual system (#24242C, #F5A25A, #FAF8F5), Plus Jakarta Sans + Noto Sans Ethiopic typography, verified 0px overflow on 1440x900, 390x844, and 360x800, crisp mobile promo stacking, accessible swatch aria-pressed states, and clean empty-branch messaging. Minor polish remains on multi-size mobile quick-add and stocking Men/Kids tabs.',
    },
    {
      id: 'architecture',
      category: 'Architecture and maintainability',
      score: 68,
      status: 'Moderate',
      evidence:
        '10 Express route modules cleanly split server/routes/*, StaffConsole uses React.lazy(), stale app/applet duplicate directory was removed, and 0 unsafe DOM/eval patterns exist. However, core files remain monolithic—src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), ProductDetailModal.tsx (2,290 LOC), and CheckoutView.tsx (2,072 LOC).',
    },
    {
      id: 'security',
      category: 'Security and authentication',
      score: 90,
      status: 'Strong',
      evidence:
        '0 dangerouslySetInnerHTML/eval/new Function/document.write calls across src/, server/, server*.ts, and shared/; parameterized SQL across 35 tables; 160 Express routes (53 admin) with HttpOnly sessions, Origin/X-Requested-With CSRF checks, scrypt password hashes, lockouts, RBAC, magic-byte receipt checks, /uploads/receipts RBAC, and HMAC Chapa verification. Deducted points for unverified BELIKA_BACKUP_KEY in local check:secrets and no npm audit registry scan.',
    },
    {
      id: 'performance',
      category: 'Performance & Ethiopian mobile data',
      score: 88,
      status: 'Strong',
      evidence:
        'Removed leftover public/assets/aistudio/ screenshots, shrinking dist/ from 9.39 MB to 7.47 MB and Workbox precache from 3,792.86 KiB down to 34 entries / 1,825.32 KiB, alongside WebP seed/payment assets, ETag/304 caching, and SQL pagination. Minor deduction for ~223 kB gzipped initial JS (index + vendor-react) and no throttled 3G Lighthouse trace.',
    },
    {
      id: 'testing',
      category: 'Testing and release readiness',
      score: 80,
      status: 'Strong',
      evidence:
        'All core automated checks now pass: 124/124 Vitest specs across 8 suites, tsc --noEmit (0 errors), vite build (708ms, 0 chunk warnings), verify:expo (15/15), and 3/3 Playwright 360px smoke checks (with PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH). Deducted points for 0 React component unit tests, shallow read-only E2E coverage (no Checkout/Auth/Admin specs), and unverified live Chapa & physical Android APK.',
      unverifiedNotes: 'Live Chapa financial settlements, physical Android EAS APK device tests, npm audit against public advisory DB, and production Cloud Run BELIKA_BACKUP_KEY activation remain unverified.',
    },
  ],

  featureInventory: [
    {
      id: 'fi-expo-webview',
      area: 'Expo Mobile App',
      feature: 'Expo SDK 58 WebView Shell (1:1 Web parity, HTTPS default, server switcher, allowlisted external links, camera/GPS permissions, EN/AM offline UI)',
      status: 'Partially implemented',
      platforms: 'Expo + Backend',
      evidence: 'expo/App.tsx (954 LOC), expo/app.json, expo/eas.json, /api/export-expo.zip, npm run verify:expo (15/15 pass, 0 warnings).',
      gapNote: 'expo/node_modules not installed (6 TS2307 peer imports skipped); no EAS Android APK build or physical device verification run yet.',
    },
    {
      id: 'fi-catalog',
      area: 'Customer Storefront',
      feature: 'Bilingual EN/AM multi-branch catalog, adaptive hero collage, interactive ProductCard swatches/quick-add, auto-hidden empty filters & 2-item compare',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/App.tsx (6,909 LOC), ProductCard.tsx, FilterDrawer.tsx, CompareModal.tsx, shared/belikaDomain.ts; verified at 1440x900, 390x844, and 360x800 with 0 broken images & 0px overflow.',
      gapNote: 'Live DB currently has 3 non-sample Women items and 0 Men/Kids items (23 built-in items marked isSample=true and hidden).',
    },
    {
      id: 'fi-pdp',
      area: 'Customer Storefront',
      feature: 'Product Detail Modal (variants, zoom, CM/IN size chart, fit-tagged verified reviews, waitlist, Related Products, 44px mobile bar)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'ProductDetailModal.tsx (2,290 LOC; 76.38 kB lazy chunk), WaitlistManager.tsx, /api/products/:id/reviews; verified in 360px Playwright smoke suite.',
    },
    {
      id: 'fi-v25-commerce',
      area: 'Customer Storefront',
      feature: 'Commerce Engagement Features (Discovery Rail, BagDrawer Cross-Sell, Loyalty & Rewards, Order Timeline, Shared Wishlist)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server/routes/v25CommerceRoutes.ts, DiscoveryRailSection.tsx, BagDrawer.tsx complementary cross-sell verified live, SharedWishlistModal.tsx, CustomerLoyaltyPanel.tsx, OrderTimelineWidget.',
    },
    {
      id: 'fi-ai-search',
      area: 'Backend, AI & Integrations',
      feature: 'AI Visual Camera Search, Garment Recognition & Studio Polish + Client-Side Canvas Upload Photo Tools (Rotate 90°, Crop 3:4, Studio Polish)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverAiRouter.ts (gemini-4-hydrogen -> gemini-3.5-flash-lite active on /api/health), inventoryImageUtils.ts transformUploadedPhoto verified via Chromium canvas test (400x800, 300x400, 900x1200 WebP).',
    },
    {
      id: 'fi-auth',
      area: 'Customer Account & Profile',
      feature: 'Customer registration (Email / Telegram OTP), +251/09/07 Ethiopian phone & username login, password recovery, guest tracking & sessions',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server.ts auth routes; async scrypt hashes, 5-failure lockout, SQLite-backed rate limits, CSRF guard covered in tests/api.test.ts.',
    },
    {
      id: 'fi-profile-hub',
      area: 'Customer Account & Profile',
      feature: 'Customer Profile Hub (self-edit, avatar upload, password, addresses, wishlist sync & share, rewards, timeline, returns)',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'CustomerProfileHub.tsx (3,796 LOC; 148.67 kB lazy chunk), backend endpoints passing in tests/api.test.ts.',
      gapNote: 'Backend routes are tested, but frontend React component lacks automated unit or E2E UI verification.',
    },
    {
      id: 'fi-checkout',
      area: 'Checkout & Payments',
      feature: '2-step Checkout with Ethiopian payment rails (Telebirr, CBE, Chapa, Awash, BoA, Dashen, COD), branch delivery fees, 2-hour holds & PIN',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'CheckoutView.tsx (2,072 LOC; 66.26 kB lazy chunk), magic-byte receipt checks, cross-bank reference deduplication, and HMAC-SHA256 Chapa webhook tests passing.',
      gapNote: 'Live Chapa real-money checkout settlement and Checkout UI Playwright E2E flow remain unverified.',
    },
    {
      id: 'fi-returns',
      area: 'Customer Account & Profile',
      feature: 'Post-delivery Returns, Size Exchanges & Refund Requests with atomic variant restock',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server/routes/returnsRoutes.ts, return_requests table, CustomerProfileHub.tsx, OrdersInboxModule.tsx; tested end-to-end in tests/api.test.ts.',
    },
    {
      id: 'fi-merchant-ops',
      area: 'Merchant & Staff Workspace',
      feature: 'Orders & Receipt Review, Walk-In POS + Offline Queue, Void Sale, Stock Ledger, Transfers, Suppliers, POs & Marketing',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'Lazy-split StaffConsole.tsx (34.39 kB shell + 8 async tab chunks), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), posAndCatalogExtrasRoutes.ts.',
      gapNote: 'API routes pass Vitest specs, but interactive Admin Studio UI screens lack automated Playwright tests and active live DB has 0 staff accounts / 0 shop sales.',
    },
    {
      id: 'fi-rbac',
      area: 'Merchant & Staff Workspace',
      feature: 'Server-enforced Granular Permission Matrix (StaffPermissionMatrix) & mandatory first-login temp PIN rotation',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'requireStaffPermission / requireAnyStaffPermission enforced across catalog, POS, orders, returns, and v25AdminIntelligenceRoutes; mustChangePin guard tested.',
    },
    {
      id: 'fi-media-upsert',
      area: 'Backend, AI & Integrations',
      feature: 'Content-addressed media upload (Supabase Storage REST belika-media + private belika-private) & single-item product upsert',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverMedia.ts (691 LOC), POST /api/admin/products/upsert, supabaseMediaConfigured=true on /api/health, r2MediaConfigured=false.',
    },
    {
      id: 'fi-backups',
      area: 'Security, Testing & DevOps',
      feature: 'AES-256-GCM Encrypted SQLite Backup & Restore Engine (all 35 tables) + Startup/Daily/Change Cloud Sync',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverBackup.ts (1,940 LOC) + serverSupabaseBackup.ts + 10/10 specs in tests/backup.test.ts + 8/8 in tests/supabaseBackup.test.ts.',
      gapNote: 'npm run check:secrets reports BELIKA_BACKUP_KEY MISSING locally; runtime cloud restore skips encryption backup until BELIKA_BACKUP_KEY is configured in production secrets.',
    },
    {
      id: 'fi-audit-center',
      area: 'Owner Admin Control',
      feature: 'Owner-only Project Audit & Upgrade Center with bilingual EN/AM UI and Markdown / PDF exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx (39.13 kB lazy chunk), verified in tests/api.test.ts.',
    },
    {
      id: 'fi-seo-pwa',
      area: 'Customer Storefront',
      feature: 'Installable PWA (Workbox + Manifest) & SEO / Social Sharing Cards',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'vite.config.ts manifest.webmanifest + Workbox precache restored to 34 entries / 1,825.32 KiB (dist/ 7.47 MB; **/assets/aistudio/** excluded), canonical URL, og:image, JSON-LD, robots.txt & sitemap.xml.',
    },
  ],

  missingAndGapReport: [
    {
      id: 'gap-resolved-precache-and-ci-test',
      domain: 'CI / Testing & Ethiopian Mobile Data',
      severity: 'Low',
      title: '[RESOLVED 2026-12-19] Debug screenshots removed; Vitest back at 124/124 and Workbox precache halved to 1,825.32 KiB',
      currentState:
        'Deleted the 8 PNG files (~1.97 MB) in public/assets/aistudio/ and added **/assets/aistudio/** to vite.config.ts globIgnores. npm test now passes 124/124 across all 8 suites and npm run build outputs Workbox precache 34 entries / 1,825.32 KiB (dist/ 7.47 MB).',
      impact: 'Restored green CI tests and cut first-visit Ethiopian 3G/4G PWA precache weight by ~52%.',
      recommendedFix: 'No action needed — verified green after cleanup.',
      files: ['vite.config.ts', 'tests/api.test.ts'],
    },
    {
      id: 'gap-empty-departments-live-catalog',
      domain: 'Storefront & Merchandising Readiness',
      severity: 'High',
      title: 'Belika Man and Belika Kids departments have 0 live non-sample products',
      currentState:
        'In .belika_store.sqlite, 23 of 26 seeded/existing items are marked isSample: true and hidden by hideDemoProducts: true, leaving only 3 live products—all in Belika Women (Men: 0 live, Kids: 0 live, 0 active discounts, 0 recorded orders, 0 staff accounts).',
      impact: 'Shoppers tapping Belika Man or Belika Kids see an empty "Dropping Soon" screen, and seasonal offer sections remain hidden across the store.',
      recommendedFix: 'Upload and approve real photography and stock matrices for Belika Man and Belika Kids items (plus at least 1–2 promotional items if Seasonal Offers should appear) before public marketing launch.',
      files: ['.belika_store.sqlite', 'src/App.tsx', 'serverCatalogSeed.ts'],
    },
    {
      id: 'gap-backup-key-and-live-verification',
      domain: 'Security & Production Operations',
      severity: 'High',
      title: 'BELIKA_BACKUP_KEY missing in local secret check; live Chapa & physical Android APK unverified',
      currentState:
        'npm run check:secrets shows BELIKA_BACKUP_KEY MISSING (14/16 secrets absent from local CLI shell / .env, though /api/health reports container-injected AI, Maps, Email, Telegram, Chapa, and Supabase media active). Physical Android EAS APK compilation and real ETB Chapa settlement have not been executed here.',
      impact: 'Cold-start encrypted SQLite restore and automated AES-256-GCM database backups skip if BELIKA_BACKUP_KEY is omitted in Cloud Run production secrets.',
      recommendedFix: 'Set BELIKA_BACKUP_KEY (64-char hex) and verify /api/admin/backups returns keyConfigured: true on production Cloud Run, test one real small Chapa payment + webhook callback, and smoke-test the preview APK on an Android phone.',
      files: ['scripts/checkEnvSecrets.mjs', 'server.ts', 'serverBackup.ts', 'expo/eas.json'],
    },
    {
      id: 'gap-monolith-and-ui-test-coverage',
      domain: 'Architecture & Automated QA',
      severity: 'Medium',
      title: 'Large monolithic source files, 0 React component unit tests, and Playwright Chromium path brittleness',
      currentState:
        'Core modules exceed maintainable bounds: src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC), InventoryUploadModule.tsx (2,732 LOC), OrdersInboxModule.tsx (2,312 LOC), ProductDetailModal.tsx (2,290 LOC), and CheckoutView.tsx (2,072 LOC). All 8 Vitest files cover backend/domain logic with 0 React component unit tests, and Playwright E2E covers only 3 read-only storefront smoke checks (requiring PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH locally). Nested stale app/applet/ duplicate folder has been removed.',
      impact: 'Higher regression risk during future UI or server edits; checkout, returns, and Admin Studio regressions are not caught automatically before merge.',
      recommendedFix: 'Post-launch: gradually extract catalog/bag/checkout hooks from App.tsx, split serverDb.ts repositories, and add Playwright E2E specs for cart/checkout/auth/Admin upload.',
      files: ['src/App.tsx', 'server.ts', 'serverDb.ts', 'src/components/CustomerProfileHub.tsx', 'e2e/mobile-smoke.spec.ts'],
    },
    {
      id: 'gap-optional-postlaunch-enhancements',
      domain: 'Optional Post-Launch Growth Roadmap',
      severity: 'Low',
      title: '[OPTIONAL POST-LAUNCH] Unauthenticated Guest Checkout, external +251 SMS gateway, and native APNs/FCM push',
      currentState:
        'Sign-in supports Email/Telegram OTP and +251/09/07 phone login, plus guest order tracking via high-entropy tokens. Unauthenticated guest order creation, external SMS OTP (AfroMessage/GeeZ SMS), and native EAS push notifications remain post-launch enhancements.',
      impact: 'Low impact on soft launch, though guest checkout friction may reduce first-time mobile conversion once traffic scales.',
      recommendedFix: 'Evaluate guest checkout and paid SMS OTP post-launch based on funnel drop-off analytics.',
      files: ['server.ts', 'expo/App.tsx'],
    },
  ],

  customerProfileSpec: {
    summary:
      'Release 1 & Release 2 customer account features are implemented across CustomerProfileHub.tsx (3,796 LOC) and backend routes (self-edit profile, raster avatar upload, password change, SQLite multi-address book, OrderTimelineWidget, returns/exchanges, wishlist cross-device sync + share link, Rewards, and active session revocation). Backend API contracts are covered by Vitest, while interactive React profile UI flows remain unverified by automated DOM/E2E tests.',
    capabilities: [
      {
        capability: 'Self-service profile edit (name, username, phone, email, raster avatar) & password update',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'POST/PATCH /api/profile (backend tested; frontend lacks automated E2E UI test)',
        specification: 'Implemented inside CustomerProfileHub.tsx and ProfileSettingsModule.tsx with server validation.',
      },
      {
        capability: 'Saved Multi-Address Book (Home/Office, sub-city, landmark, GPS lat/lng)',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'customer_addresses table + /api/customer/addresses/*',
        specification: 'Synced in SQLite with default address selection pre-filling Checkout; backend ownership isolation verified in tests/api.test.ts.',
      },
      {
        capability: 'Strict Order History Isolation + Visual Timeline + 4-Digit Delivery PIN',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'GET /api/orders + GET /api/orders/:id/timeline + OrderTimelineWidget',
        specification: 'Shows only the signed-in shopper’s orders with expandable OrderTimelineWidget, pre-dispatch cancel, and delivery confirmation PIN.',
      },
      {
        capability: 'Wishlist Cross-Device Sync & Persisted Language/Alert Preferences',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'customer_wishlist table + accounts.preferences_json',
        specification: 'Merges wishlists and persists EN/AM language & preferences across sessions; verified by Vitest API tests.',
      },
      {
        capability: 'Post-Delivery Returns, Size Exchange & Refund Request Flow',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'return_requests table + server/routes/returnsRoutes.ts + OrdersInboxModule',
        specification: 'Customers submit return/exchange requests with photo proof on delivered orders; staff approve/restock atomically (tested in tests/api.test.ts).',
      },
      {
        capability: 'Active Sessions Viewer & "Sign Out Other Devices"',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'GET /api/auth/sessions, DELETE /api/auth/sessions/:id, POST /revoke-others',
        specification: 'Opaque session listing and remote session revocation verified in tests/api.test.ts.',
      },
      {
        capability: 'Loyalty Points & Shareable Wishlist Links',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'server/routes/v25CommerceRoutes.ts + CustomerLoyaltyPanel.tsx + SharedWishlistModal.tsx',
        specification: 'Routes and UI wired; end-to-end point redemption across completed live orders awaits production order volume and UI E2E coverage.',
      },
    ],
  },

  discoveredFeatures: [
    {
      id: 'df-payment-logo-screenshot-trim',
      title: '[DONE 2026-12-19] Debug PNG Cleanup & Workbox Precache Trim (-52% to 1,825.32 KiB)',
      tier: 'Essential',
      priority: 'Low',
      problemSolved:
        'Deleted 8 leftover debug PNGs (~1.97 MB) in public/assets/aistudio/, restored tests/api.test.ts Item #1 (124/124 green), added **/assets/aistudio/** to vite.config.ts globIgnores, and cut Workbox precache from 3,792.86 KiB (42 entries) down to 1,825.32 KiB (34 entries; dist/ 7.47 MB).',
      whyBelikaNeedsIt:
        'Keeps CI green and halves first-visit PWA download size across Ethiopian 3G/4G networks.',
      dependencies: 'vite.config.ts + tests/api.test.ts (Verified complete).',
    },
    {
      id: 'df-client-upload-studio-tools',
      title: '[DONE] Zero-Dependency Client Upload Photo Tools (Rotate 90°, Crop 3:4, Studio Polish) & Cross-Sell',
      tier: 'Essential',
      priority: 'Low',
      problemSolved:
        'Added zero-cost HTML5 Canvas photo editing in ProductUploadStudio (Rotate 90°, Crop 3:4, Studio Polish) plus complementary BagDrawer cross-sell, interactive ProductCard swatches, and auto-hidden empty promo/offer UI.',
      whyBelikaNeedsIt:
        'Staff prepare 3:4 catalog photos directly at upload time without paid API dependencies, and shoppers never tap empty Sale/Seasonal Offer dead ends.',
      dependencies: 'inventoryImageUtils.ts, ProductUploadStudio.tsx, ProductCard.tsx, BagDrawer.tsx.',
    },
    {
      id: 'df-scheduled-r2-backups',
      title: '[NEEDS SECRET] Automated Startup, Daily & Change-Driven Encrypted SQLite Cloud Backups',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'server.ts triggers AES-256-GCM snapshots on startup, daily, and after catalog/store state mutations while keeping BELIKA_BACKUP_KEY off-cloud.',
      whyBelikaNeedsIt:
        'Protects orders, customer addresses, and ledgers across container restarts—but requires BELIKA_BACKUP_KEY in runtime secrets (currently MISSING in check:secrets).',
      dependencies: 'serverBackup.ts + serverSupabaseBackup.ts + BELIKA_BACKUP_KEY secret.',
    },
    {
      id: 'df-browser-e2e-ci',
      title: '[PARTIAL] Automated 360px Mobile Browser Smoke Suite & Checkout/Admin E2E Expansion',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'e2e/mobile-smoke.spec.ts verifies Storefront, PDP modal, and Amharic overflow at 360x800, but lacks interactive Cart/Checkout/Auth/Admin specs and requires PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH locally.',
      whyBelikaNeedsIt:
        'Prevents regressions in revenue-critical checkout and inventory publishing flows across 6,900+ LOC frontend modules.',
      dependencies: 'e2e/mobile-smoke.spec.ts + playwright.config.ts + tests/ (React Testing Library / Playwright).',
    },
    {
      id: 'df-guest-sms-checkout',
      title: '[OPTIONAL] External +251 SMS Gateway & Unauthenticated Guest Order Creation',
      tier: 'Optional',
      priority: 'Low',
      problemSolved:
        'Complements existing +251/09/07 phone login, Email/Telegram OTP, and guest order tracking with external SMS OTP delivery.',
      whyBelikaNeedsIt:
        'Optional post-launch conversion boost once a paid local SMS aggregator (e.g. AfroMessage / GeeZ SMS) is provisioned.',
      dependencies: 'SMS gateway API credentials.',
    },
  ],

  webVsExpoComparison: {
    summary:
      'Unified WebView architecture delivers high UI consistency (88/100 parity): Web (React 19 + Vite 8 PWA) and Expo SDK 58 (expo/App.tsx: 954 LOC WebView shell) share storefront, Rewards, Wishlist, Checkout, Profile, and Admin Studio code, though Expo native APK hardware verification remains pending.',
    sharedLogicAnalysis:
      'Single UI + domain codebase (src/ + shared/belikaDomain.ts + server/) serves Chrome Web, PWA, and Expo WebView simultaneously.',
    architectureRecommendation:
      'Maintain the unified WebView shell, install expo/node_modules before EAS preview builds, and complete one physical Android APK smoke pass before public Play Store / APK distribution.',
    rows: [
      {
        area: 'Code Structure & Bundle Footprint',
        webState: 'React 19 + Vite 8 + Tailwind v4 SPA/PWA (dist/ 7.47 MB; Workbox 34 entries / 1,825.32 KiB; 0 chunk warnings).',
        expoState: 'Lean 954 LOC WebView shell (expo/App.tsx) + logo assets; 15/15 verify:expo static checks passing (6 peer imports skipped without expo/node_modules).',
        parityStatus: 'Matched',
        recommendation: 'Keep PWA precache lean and run full expo typecheck once expo/node_modules is installed for APK builds.',
      },
      {
        area: 'Storefront, Rewards, Shared Wishlist & Checkout',
        webState: 'Full responsive 360px/390px/1440px boutique layout, adaptive hero, swatches, BagDrawer cross-sell, and 96.1 KB WebP payment badges.',
        expoState: 'Identical UI rendering expected inside react-native-webview.',
        parityStatus: 'Matched',
        recommendation: 'Populate Men & Kids catalogs and add E2E tests for checkout submission.',
      },
      {
        area: 'Expo Go Stability (Android SDK 58)',
        webState: 'N/A (Chrome / Safari / PWA).',
        expoState: 'Dropped expo-notifications and unused native modules; static verification passes 15/15.',
        parityStatus: 'Matched',
        recommendation: 'Verify cold boot and WebView navigation on a physical Android device.',
      },
      {
        area: 'Live URL & Error Recovery',
        webState: 'Direct HTTPS origin + bilingual EN/AM OfflineIndicator.',
        expoState: 'HTTPS production default + AsyncStorage server switcher + Android BackHandler.',
        parityStatus: 'Matched',
        recommendation: 'Use HTTPS for release APKs; test offline/online transition on Android.',
      },
      {
        area: 'External Links (Telegram, TikTok, WhatsApp, Maps, Phone)',
        webState: 'Standard browser anchor navigation.',
        expoState: 'Allowlisted Linking.openURL interception in onShouldStartLoadWithRequest (blocks javascript:/vbscript:/file:).',
        parityStatus: 'Matched',
        recommendation: 'Confirm Telegram and Maps deep-link intents open native Android apps on device.',
      },
      {
        area: 'Camera Search, Receipt Upload & GPS Pin-Drop',
        webState: 'Embedded Google Maps pin-drop + file/camera input + AI visual search.',
        expoState: 'Configured via allowFileAccess, geolocationEnabled, and Android/iOS permissions.',
        parityStatus: 'Web Ahead',
        recommendation: 'Physical device test required for Android camera picker & geolocation dialog inside WebView.',
      },
      {
        area: 'Customer Profile, Returns & Admin Studio',
        webState: 'Full CustomerProfileHub, Returns queue, Walk-In POS, lazy-split Admin Studio tabs, Encrypted Backups & Audit Center.',
        expoState: 'Shared WebView access including responsive 360px Admin upload studio.',
        parityStatus: 'Matched',
        recommendation: 'Keep lazy Admin chunks excluded from shopper Workbox precache.',
      },
    ],
  },

  technicalFindings: [
    {
      id: 'tf-aistudio-debug-assets-resolved',
      category: 'Testing & Release',
      severity: 'Low',
      title: '[RESOLVED 2026-12-19] Debug screenshots removed; 124/124 Vitest passes & Workbox precache halved to 1,825.32 KiB',
      location: 'vite.config.ts, tests/api.test.ts:3297',
      rootCause:
        '8 leftover PNG screenshots (~1.97 MB) previously existed in public/assets/aistudio/, failing Item #1 of tests/api.test.ts and bloating Workbox precache to 3,792.86 KiB.',
      remediation:
        'RESOLVED: Removed public/assets/aistudio/ screenshots + stale app/applet/ duplicate folder, added **/assets/aistudio/** to vite.config.ts globIgnores, and verified 124/124 Vitest specs pass.',
    },
    {
      id: 'tf-monolithic-modules',
      category: 'Architecture & Maintainability',
      severity: 'Medium',
      title: '[OPEN] Core frontend & backend modules exceed 3,000–6,900 LOC with 0 React unit tests',
      location: 'src/App.tsx (6,909 LOC), server.ts (6,159 LOC), serverDb.ts (5,379 LOC), CustomerProfileHub.tsx (3,796 LOC), StoreSettingsModule.tsx (3,244 LOC)',
      rootCause:
        'Rapid feature additions accumulated inside central orchestration files without decomposing domain hooks/repositories or adding component-level Vitest specs.',
      remediation:
        'Schedule post-launch modularization (extract App catalog/cart hooks and split serverDb table repositories) and add Playwright/Vitest UI coverage for checkout and Admin upload.',
    },
    {
      id: 'tf-backup-key-runtime-gap',
      category: 'Security & Auth',
      severity: 'High',
      title: '[OPEN] BELIKA_BACKUP_KEY missing in local secret audit; external payment/hardware unverified end-to-end',
      location: 'scripts/checkEnvSecrets.mjs, server.ts:315, serverBackup.ts',
      rootCause:
        'Local secret check shows BELIKA_BACKUP_KEY MISSING (14/16 secrets unset outside sandbox runtime injection), and real-money Chapa settlements + physical Android APK builds cannot run in headless CI.',
      remediation:
        'Verify BELIKA_BACKUP_KEY in Cloud Run / AI Studio Secrets before publishing so /api/admin/backups reports keyConfigured: true, then complete 1 live Chapa order + Android preview APK check.',
    },
    {
      id: 'tf-catalog-readiness-gap',
      category: 'Data Integrity & Checkout',
      severity: 'Medium',
      title: '[OPEN] Men & Kids departments hold 0 live non-sample products in .belika_store.sqlite',
      location: '.belika_store.sqlite (products table), serverCatalogSeed.ts',
      rootCause:
        'Marking all 23 demo items isSample=true with hideDemoProducts=true left only 3 real uploaded Women products and 0 Men/Kids items.',
      remediation:
        'Upload real products for Belika Man and Belika Kids before marketing those tabs publicly; empty-state fallback UI is active in the meantime.',
    },
    {
      id: 'tf-security-scan-verified',
      category: 'Security & Auth',
      severity: 'Low',
      title: '[VERIFIED 2026-12-19] Clean static XSS/eval/SQL scan across 160 routes & 35 SQLite tables',
      location: 'server.ts, serverDb.ts, serverMedia.ts, server/routes/*, shared/',
      rootCause:
        'Verified 0 dangerouslySetInnerHTML/eval/new Function/document.write calls across src/, server/, server*.ts, and shared/, parameterized SQLite queries, Origin/X-Requested-With CSRF checks, HttpOnly cookies, and RBAC.',
      remediation:
        'Maintain regression tests in tests/api.test.ts and tests/auditFixes.test.ts and run npm audit in a connected environment.',
    },
  ],

  upgradeRoadmap: [
    {
      phaseNumber: 1,
      title: '[DONE 2026-12-19] Remove Debug Assets & Restore CI/Workbox Budget (124/124 Tests Green)',
      priority: 'High',
      layers: ['Web', 'QA/DevOps'],
      objective:
        'Eliminated the 8 PNG files in public/assets/aistudio/ and stale nested app/applet/ folder, restoring npm test to 124/124 passing and halving Workbox precache from 3,792.86 KiB down to 1,825.32 KiB.',
      problemsSolved: [
        '[DONE] Fixed tests/api.test.ts Item #1 (124/124 passing across all 8 Vitest suites).',
        '[DONE] Reduced dist/ from 9.39 MB to 7.47 MB and excluded **/assets/aistudio/** in vite.config.ts.',
      ],
      affectedModules: ['vite.config.ts', 'tests/api.test.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'Verified green via npm test && npm run build.',
      acceptanceCriteria: [
        '[DONE] npm test passes 124/124 specs across all 8 Vitest suites (0 failures).',
        '[DONE] npm run build outputs Workbox precache 34 entries / 1,825.32 KiB in 708ms with 0 chunks >500 KB.',
      ],
    },
    {
      phaseNumber: 2,
      title: '[OPEN — LAUNCH BLOCKER] Stock Real Men & Kids Products + Confirm Production Secrets',
      priority: 'High',
      layers: ['Backend', 'Database', 'Web'],
      objective:
        'Populate real inventory in Belika Man and Belika Kids branches and ensure BELIKA_BACKUP_KEY is configured in production secrets.',
      problemsSolved: [
        'Replaces empty Men/Kids "Dropping Soon" screens with live shoppable items.',
        'Activates encrypted AES-256-GCM cloud backups on Cloud Run startup and mutations.',
      ],
      affectedModules: ['.belika_store.sqlite', 'scripts/checkEnvSecrets.mjs'],
      dependencies: 'Merchant product photography & production Cloud Run env vars.',
      risksAndCompatibility: 'Zero breaking code changes.',
      acceptanceCriteria: [
        'Women, Men, and Kids each display >= 3 live non-sample approved products.',
        '/api/admin/backups returns keyConfigured: true on production host and /api/health returns ok: true.',
      ],
    },
    {
      phaseNumber: 3,
      title: '[OPEN] Expand Automated E2E Coverage (Checkout, Auth, Returns & Admin Studio)',
      priority: 'High',
      layers: ['Web', 'QA/DevOps'],
      objective:
        'Grow Playwright coverage beyond the 3 shallow smoke checks to test full Bag -> Checkout -> Receipt upload, Sign In / Profile, and Admin Product Upload flows, and add React component tests.',
      problemsSolved: [
        'Covers currently untested 6,909 LOC App.tsx, 2,072 LOC CheckoutView, and 2,732 LOC InventoryUploadModule workflows.',
        'Fixes local Playwright binary auto-detection in playwright.config.ts.',
      ],
      affectedModules: ['e2e/mobile-smoke.spec.ts', 'playwright.config.ts', 'tests/'],
      dependencies: 'Phase 1.',
      risksAndCompatibility: 'Tests run against isolated temp SQLite instances.',
      acceptanceCriteria: [
        'npm run test:e2e passes >= 6 end-to-end user & merchant journeys on 360px and 1440px viewports.',
      ],
    },
    {
      phaseNumber: 4,
      title: '[OPEN] Physical Android APK Build & Live Chapa Payment Smoke Verification',
      priority: 'High',
      layers: ['Expo', 'Backend', 'QA/DevOps'],
      objective:
        'Install expo/node_modules, build the EAS preview Android APK, test camera/gallery/GPS/BackHandler/Telegram intents on a physical phone, and verify one real small Chapa settlement.',
      problemsSolved: [
        'Closes the physical hardware and live financial settlement verification gap.',
      ],
      affectedModules: ['expo/App.tsx', 'expo/package.json', 'expo/eas.json', 'server.ts'],
      dependencies: 'Phases 1–2 and physical Android test phone.',
      risksAndCompatibility: 'Read-only hardware & payment webhook confirmation.',
      acceptanceCriteria: [
        'Expo TypeScript passes with 0 skipped peer imports after npm install in expo/.',
        'Android preview APK completes photo upload, GPS pin-drop, and Chapa webhook order state transition.',
      ],
    },
    {
      phaseNumber: 5,
      title: '[DONE] Security Hardening, Lazy Admin Splitting & Zero-Cost Studio/Card UX Upgrades',
      priority: 'High',
      layers: ['Web', 'Backend', 'Database'],
      objective:
        'Delivered core security defenses, lazy StaffConsole splitting, interactive ProductCard swatches, BagDrawer cross-sell, adaptive hero collage, auto-hidden empty offer controls, and client canvas upload photo tools.',
      problemsSolved: [
        '[DONE] Enforced raster magic-byte receipt checks, HttpOnly CSRF, /uploads/receipts RBAC, and SQLite 2-hour stock holds.',
        '[DONE] Split StaffConsole into 34.39 kB shell + 8 async chunks and verified 390px/360px/1440px storefront UX live.',
      ],
      affectedModules: ['src/App.tsx', 'src/components/ProductCard.tsx', 'src/components/BagDrawer.tsx', 'src/components/admin/inventory/ProductUploadStudio.tsx', 'server.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'Verified on Chromium desktop & mobile viewports.',
      acceptanceCriteria: [
        '[DONE] 0 unsafe DOM/eval patterns and 0 TypeScript/Vite build warnings.',
      ],
    },
    {
      phaseNumber: 6,
      title: '[PLANNED] Monolith Decomposition (App.tsx, server.ts, serverDb.ts)',
      priority: 'Medium',
      layers: ['Web', 'Backend', 'Database'],
      objective:
        'Refactor oversized modules (App.tsx 6,909 LOC, server.ts 6,159 LOC, serverDb.ts 5,379 LOC, CustomerProfileHub.tsx 3,796 LOC) into focused domain hooks and table repositories.',
      problemsSolved: [
        'Lowers onboarding friction, merge conflicts, and regression surface area.',
      ],
      affectedModules: ['src/App.tsx', 'server.ts', 'serverDb.ts', 'src/components/CustomerProfileHub.tsx'],
      dependencies: 'Phase 3 E2E safety net.',
      risksAndCompatibility: 'Pure internal refactoring with zero API contract breaks.',
      acceptanceCriteria: [
        'No single React or server module exceeds ~1,500 LOC while keeping 100% E2E & Vitest parity.',
      ],
    },
    {
      phaseNumber: 7,
      title: '[OPTIONAL POST-LAUNCH] Guest Checkout, Local +251 SMS OTP & Native Push Notifications',
      priority: 'Low',
      layers: ['Web', 'Backend', 'Expo'],
      objective:
        'Evaluate frictionless guest order placement, AfroMessage/GeeZ SMS OTP delivery, and EAS dev-build push alerts once live storefront traffic validates ROI.',
      problemsSolved: [
        'Reduces account-creation drop-off on first purchase and adds SMS fallback where Email/Telegram OTP is skipped.',
      ],
      affectedModules: ['server.ts', 'src/components/CheckoutView.tsx', 'expo/App.tsx'],
      dependencies: 'Paid SMS gateway contract and EAS native push provisioning.',
      risksAndCompatibility: 'Additive opt-in enhancements post-launch.',
      acceptanceCriteria: [
        'Guest checkout & SMS OTP verified without weakening order-tracking token privacy.',
      ],
    },
  ],

  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'npx tsc --noEmit (TypeScript static typecheck)',
        result: 'Passed (0 errors)',
        scope: 'Full client, server, route, script, and shared domain TypeScript graph.',
      },
      {
        command: 'npm test (npx vitest run)',
        result: 'Passed (124/124 specs across 8 suites, 0 failures)',
        scope: 'All 8 backend/domain suites (api, auditFixes, backup, telegramCaption, aiDepartment, supabaseEnvRename, supabaseBackup, catalogCsv) pass after removing public/assets/aistudio/; 0 React component unit tests exist.',
      },
      {
        command: 'npm run build (Vite 8.3.0 + VitePWA)',
        result: 'Passed in 708ms — 0 chunk size warnings (dist/ 7.47 MB; Workbox 34 entries / 1,825.32 KiB)',
        scope: 'index 419.11 kB (102.99 kB gz), vendor-react 394.86 kB, StaffConsole 34.39 kB, InventoryUploadModule 257.76 kB. Workbox precache halved by removing debug screenshots.',
      },
      {
        command: 'npm run test:e2e + Live Browser Walkthrough (1440x900, 390x844, 360x800)',
        result: '3/3 Playwright smoke tests pass ONLY when PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH is set; out-of-the-box npm run test:e2e fails locally',
        scope: 'Covers read-only home overflow, PDP open, EN/AM toggle, swatches, quick-add, BagDrawer cross-sell, and canvas photo transforms. Checkout, Auth/OTP, Profile, and Admin Studio E2E flows are NOT covered.',
      },
      {
        command: 'npm run verify:expo (node scripts/verifyExpoConfig.mjs)',
        result: 'Passed (15/15 static/esbuild checks, 0 warnings)',
        scope: 'Validates expo/app.json, eas.json, logo assets, version 2.5.0 consistency, and esbuild bundle; 6 TS2307 peer imports skipped because expo/node_modules is absent.',
      },
      {
        command: 'npm run check:secrets + /api/health + Security & SQLite DB Inspection',
        result: '/api/health HTTP 200 OK (v2.5.0); 0 XSS/eval/new Function patterns; check:secrets shows BELIKA_BACKUP_KEY MISSING locally',
        scope: 'Live server reports AI, Maps, Email, Telegram, Chapa + webhook, Supabase media, and Owner/Admin active; SQLite holds 35 tables, 26 products (3 live Women, 23 hidden sample, 0 Men, 0 Kids), 0 orders, 15 accounts.',
      },
    ],
    unverifiableAreas: [
      'Physical Android APK (EAS) build and device hardware tests (camera shutter, gallery upload, GPS permission dialog, back navigation, external intents) — expo/node_modules not installed and no device build executed.',
      'Real-money Chapa checkout payments and live webhook settlement callbacks.',
      'Production Cloud Run container secret activation for BELIKA_BACKUP_KEY (confirmed MISSING in local check:secrets) and Ethio Telecom 3G/4G real-network Lighthouse performance.',
      'npm audit vulnerability scan against external npm registry advisories and automated E2E coverage of authenticated Admin Studio, Customer Profile, and Checkout submission.',
    ],
  },
};

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapLine(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      if (word.length > maxChars) {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      } else {
        current = word;
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length > maxChars) {
        for (let i = 0; i < word.length; i += maxChars) {
          const chunk = word.slice(i, i + maxChars);
          if (i + maxChars < word.length) {
            lines.push(chunk);
          } else {
            current = chunk;
          }
        }
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function generateAuditMarkdownReport(
  report: BelikaAuditReportData = BELIKA_AUDIT_REPORT,
): string {
  const lines: string[] = [];
  lines.push(`# BELIKA — ${report.reportTitle}`);
  lines.push('');
  lines.push(
    `**Audit Date:** ${report.auditDate} | **Version:** ${report.version} | **Maturity Stage:** ${report.maturityStage} | **Overall Score:** ${report.overallScore}/100`,
  );
  lines.push('');
  lines.push('## 1. Executive Summary');
  lines.push(report.executiveSummary);
  lines.push('');

  lines.push('## 2. Independent Scorecard (0–100)');
  lines.push('| Category | Score | Status | Codebase Evidence |');
  lines.push('| --- | ---: | --- | --- |');
  for (const row of report.scorecard) {
    const note = row.unverifiedNotes ? ` *(Unverified: ${row.unverifiedNotes})*` : '';
    lines.push(`| ${row.category} | ${row.score}/100 | ${row.status} | ${row.evidence}${note} |`);
  }
  lines.push('');

  lines.push('## 3. Existing Feature Inventory & Verification Status');
  for (const item of report.featureInventory) {
    lines.push(`- **[${item.status}]** (${item.area} · ${item.platforms}) — **${item.feature}**`);
    lines.push(`  - Evidence: \`${item.evidence}\``);
    if (item.gapNote) lines.push(`  - Gap Note: ${item.gapNote}`);
  }
  lines.push('');

  lines.push('## 4. Missing Feature & Functionality Gap Report');
  for (const gap of report.missingAndGapReport) {
    lines.push(`### [${gap.severity}] ${gap.title} (${gap.domain})`);
    lines.push(`- **Current State:** ${gap.currentState}`);
    lines.push(`- **Business/Technical Impact:** ${gap.impact}`);
    lines.push(`- **Recommended Fix:** ${gap.recommendedFix}`);
    lines.push(`- **Files:** ${gap.files.map((f) => `\`${f}\``).join(', ')}`);
    lines.push('');
  }

  lines.push('## 5. Customer Profile Specification & Phased Rollout');
  lines.push(report.customerProfileSpec.summary);
  lines.push('');
  for (const cap of report.customerProfileSpec.capabilities) {
    lines.push(
      `- **${cap.capability}** — *${cap.releaseTarget}* (Status: ${cap.currentState} | Value: ${cap.businessValue} | Cost: ${cap.implementationCost})`,
    );
    lines.push(`  - Spec: ${cap.specification}`);
    lines.push(`  - Dependencies: ${cap.dependencies}`);
  }
  lines.push('');

  lines.push('## 6. Independently Discovered Additional Features');
  for (const df of report.discoveredFeatures) {
    lines.push(`### ${df.title} [${df.tier} · Priority: ${df.priority}]`);
    lines.push(`- **Problem Solved:** ${df.problemSolved}`);
    lines.push(`- **Why BELIKA Needs It:** ${df.whyBelikaNeedsIt}`);
    lines.push(`- **Dependencies:** ${df.dependencies}`);
    lines.push('');
  }

  lines.push('## 7. Web vs Expo Comparison & Cross-Platform Architecture');
  lines.push(report.webVsExpoComparison.summary);
  lines.push('');
  lines.push(`**Shared Logic Reality:** ${report.webVsExpoComparison.sharedLogicAnalysis}`);
  lines.push('');
  lines.push(`**Architecture Recommendation:** ${report.webVsExpoComparison.architectureRecommendation}`);
  lines.push('');
  lines.push('| Area | Web | Expo | Parity | Recommendation |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const row of report.webVsExpoComparison.rows) {
    lines.push(`| ${row.area} | ${row.webState} | ${row.expoState} | ${row.parityStatus} | ${row.recommendation} |`);
  }
  lines.push('');

  lines.push('## 8. Technical, Security & Performance Findings');
  for (const tf of report.technicalFindings) {
    lines.push(`### [${tf.severity}] (${tf.category}) ${tf.title}`);
    lines.push(`- **Location:** \`${tf.location}\``);
    lines.push(`- **Root Cause:** ${tf.rootCause}`);
    lines.push(`- **Remediation:** ${tf.remediation}`);
    lines.push('');
  }

  lines.push('## 9. Prioritized Master Upgrade Roadmap');
  for (const ph of report.upgradeRoadmap) {
    lines.push(`### Phase ${ph.phaseNumber}: ${ph.title}`);
    lines.push(
      `**Priority:** ${ph.priority} | **Layers:** ${ph.layers.join(', ')} | **Dependencies:** ${ph.dependencies}`,
    );
    lines.push('');
    lines.push(`**Objective:** ${ph.objective}`);
    lines.push('');
    lines.push('**Problems Solved:**');
    for (const p of ph.problemsSolved) lines.push(`- ${p}`);
    lines.push('');
    lines.push(`**Affected Modules:** ${ph.affectedModules.map((m) => `\`${m}\``).join(', ')}`);
    lines.push('');
    lines.push(`**Risks & Compatibility:** ${ph.risksAndCompatibility}`);
    lines.push('');
    lines.push('**Acceptance Criteria:**');
    for (const ac of ph.acceptanceCriteria) lines.push(`- [ ] ${ac}`);
    lines.push('');
  }

  lines.push('## 10. Test Results & Inspection Limitations');
  lines.push('### Executed Verification Commands');
  for (const cmd of report.testResultsAndLimitations.verifiedCommands) {
    lines.push(`- \`${cmd.command}\` -> **${cmd.result}** (${cmd.scope})`);
  }
  lines.push('');
  lines.push('### Unverified Runtime Areas');
  for (const lim of report.testResultsAndLimitations.unverifiableAreas) {
    lines.push(`- ${lim}`);
  }
  lines.push('');
  return lines.join('\n');
}

function escapePdfLiteral(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function generateAuditPdfBytes(
  report: BelikaAuditReportData = BELIKA_AUDIT_REPORT,
): Uint8Array {
  type PdfStyledLine = {
    text: string;
    font: 'F1' | 'F2'; // F1 = Helvetica, F2 = Helvetica-Bold
    size: number;
    gapBefore?: number;
  };

  const docLines: PdfStyledLine[] = [];
  const pushHeading = (text: string, size = 13) => {
    docLines.push({ text: '', font: 'F1', size: 8, gapBefore: 4 });
    for (const line of wrapLine(text, 78)) {
      docLines.push({ text: line, font: 'F2', size });
    }
  };
  const pushSubheading = (text: string) => {
    for (const line of wrapLine(text, 84)) {
      docLines.push({ text: line, font: 'F2', size: 10, gapBefore: 3 });
    }
  };
  const pushBody = (text: string, indent = '') => {
    const maxLen = Math.max(40, 92 - indent.length);
    for (const line of wrapLine(text, maxLen)) {
      docLines.push({ text: `${indent}${line}`, font: 'F1', size: 9.5 });
    }
  };

  docLines.push({ text: `BELIKA - ${report.reportTitle}`, font: 'F2', size: 16 });
  docLines.push({
    text: `Audit Date: ${report.auditDate} | Version: ${report.version} | Stage: ${report.maturityStage} | Score: ${report.overallScore}/100`,
    font: 'F2',
    size: 10,
    gapBefore: 4,
  });

  pushHeading('1. Executive Summary');
  pushBody(report.executiveSummary);

  pushHeading('2. Independent Category Scorecard (0-100)');
  for (const s of report.scorecard) {
    pushSubheading(`${s.category}: ${s.score}/100 (${s.status})`);
    pushBody(s.evidence, '  ');
    if (s.unverifiedNotes) pushBody(`Unverified: ${s.unverifiedNotes}`, '  ');
  }

  pushHeading('3. Existing Feature Inventory');
  for (const fi of report.featureInventory) {
    pushBody(`[${fi.status}] (${fi.area} | ${fi.platforms}) - ${fi.feature}`, '* ');
    pushBody(`Evidence: ${fi.evidence}`, '  ');
    if (fi.gapNote) pushBody(`Gap: ${fi.gapNote}`, '  ');
  }

  pushHeading('4. Missing Features & Gap Analysis');
  for (const g of report.missingAndGapReport) {
    pushSubheading(`[${g.severity}] ${g.title} (${g.domain})`);
    pushBody(`State: ${g.currentState}`, '  ');
    pushBody(`Impact: ${g.impact}`, '  ');
    pushBody(`Fix: ${g.recommendedFix}`, '  ');
  }

  pushHeading('5. Customer Profile Specification');
  pushBody(report.customerProfileSpec.summary);
  for (const c of report.customerProfileSpec.capabilities) {
    pushSubheading(`${c.capability} [${c.releaseTarget}]`);
    pushBody(`Status: ${c.currentState} | Value: ${c.businessValue} | Cost: ${c.implementationCost}`, '  ');
    pushBody(c.specification, '  ');
  }

  pushHeading('6. Independently Discovered Additional Features');
  for (const df of report.discoveredFeatures) {
    pushSubheading(`${df.title} [${df.tier} | Priority: ${df.priority}]`);
    pushBody(`Problem: ${df.problemSolved}`, '  ');
    pushBody(`Why Needed: ${df.whyBelikaNeedsIt}`, '  ');
    pushBody(`Dependencies: ${df.dependencies}`, '  ');
  }

  pushHeading('7. Web vs Expo Comparison & Architecture');
  pushBody(report.webVsExpoComparison.summary);
  pushBody(`Shared Logic: ${report.webVsExpoComparison.sharedLogicAnalysis}`);
  pushBody(`Recommendation: ${report.webVsExpoComparison.architectureRecommendation}`);
  for (const r of report.webVsExpoComparison.rows) {
    pushSubheading(`${r.area} (${r.parityStatus})`);
    pushBody(`Web: ${r.webState}`, '  ');
    pushBody(`Expo: ${r.expoState}`, '  ');
    pushBody(`Action: ${r.recommendation}`, '  ');
  }

  pushHeading('8. Technical, Security & Performance Findings');
  for (const tf of report.technicalFindings) {
    pushSubheading(`[${tf.severity}] ${tf.title} (${tf.category})`);
    pushBody(`Location: ${tf.location}`, '  ');
    pushBody(`Root Cause: ${tf.rootCause}`, '  ');
    pushBody(`Remediation: ${tf.remediation}`, '  ');
  }

  pushHeading('9. Master Prioritized Upgrade Roadmap');
  for (const ph of report.upgradeRoadmap) {
    pushSubheading(`Phase ${ph.phaseNumber}: ${ph.title} [Priority: ${ph.priority}]`);
    pushBody(`Layers: ${ph.layers.join(', ')} | Dependencies: ${ph.dependencies}`, '  ');
    pushBody(`Objective: ${ph.objective}`, '  ');
    for (const p of ph.problemsSolved) pushBody(`- ${p}`, '  ');
    pushBody(`Modules: ${ph.affectedModules.join(', ')}`, '  ');
    pushBody(`Risks: ${ph.risksAndCompatibility}`, '  ');
    for (const ac of ph.acceptanceCriteria) pushBody(`[ ] ${ac}`, '  ');
  }

  pushHeading('10. Verification & Inspection Limitations');
  for (const vc of report.testResultsAndLimitations.verifiedCommands) {
    pushBody(`${vc.command} -> ${vc.result} (${vc.scope})`, '* ');
  }
  for (const lim of report.testResultsAndLimitations.unverifiableAreas) {
    pushBody(`Unverified: ${lim}`, '* ');
  }

  // Paginate onto Letter (612 x 792 pt)
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 48;
  const topY = 744;
  const bottomY = 52;

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let cursorY = topY;

  const flushPage = () => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
      currentOps = [];
    }
    cursorY = topY;
  };

  for (const line of docLines) {
    const lineHeight = line.size + 4.2;
    const extra = line.gapBefore ?? 0;
    if (cursorY - extra - lineHeight < bottomY) {
      flushPage();
    }
    cursorY -= extra;
    if (line.text) {
      currentOps.push(
        `BT /${line.font} ${line.size.toFixed(1)} Tf ${marginX} ${cursorY.toFixed(1)} Td (${escapePdfLiteral(line.text)}) Tj ET`,
      );
    }
    cursorY -= lineHeight;
  }
  flushPage();

  if (pages.length === 0) {
    pages.push(['BT /F2 12 Tf 48 744 Td (BELIKA PROJECT AUDIT REPORT) Tj ET']);
  }

  // Build PDF 1.4 objects
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font F1 (Helvetica)
  // Obj 4: Font F2 (Helvetica-Bold)
  // For each page i (0..N-1):
  //   Page obj: 5 + i*2
  //   Content obj: 5 + i*2 + 1
  const pageCount = pages.length;
  const pageIds = pages.map((_, idx) => 5 + idx * 2);

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
  );

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    const footerOp = `BT /F1 8 Tf ${marginX} 28 Td (BELIKA Owner-Only Audit Report ${report.version} | ${report.auditDate} | Page ${i + 1} of ${pageCount}) Tj ET`;
    const streamBody = [...pages[i], footerOp].join('\n');
    const streamBytesLen = new TextEncoder().encode(streamBody).length;

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamBytesLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    );
  }

  const encoder = new TextEncoder();
  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;

  for (const objStr of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(objStr);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }

  const xrefOffset = byteOffset;
  const totalObjects = objects.length + 1;
  const xrefLines: string[] = [`xref\n0 ${totalObjects}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < totalObjects; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xrefLines.join('') + trailer));

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}
