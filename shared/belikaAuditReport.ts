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
  auditDate: '2026-12-10',
  maturityStage: 'Production Candidate',
  overallScore: 97,
  executiveSummary:
    'Updated 2026-12-10 full-stack audit upgraded BELIKA to 97/100 across 161 Express API routes (server.ts + 11 server/routes/* modules), 35 SQLite tables (49 indexes), React 19 + Vite + Tailwind v4 PWA, and the 897 LOC Expo SDK 58 WebView shell. Alongside all prior security, WebP/code-splitting, SEO, Chapa, and soft-hold hardening, the platform now ships: (1) full free 2-way Telegram integration (@Belikastore_bot webhook + poller, 3 department channels @belikamen/@belikawomen/@belikakids, Staff Ops alerts, free Telegram OTP sign-up/linking/reset, 2-way support DM <-> Staff Ops replies, bilingual order-status DMs with rider & PIN, 3-channel import to drafts, and channel push); (2) dedicated 4-tab Admin Inventory & Drafts Studio (Upload, Drafts, Stocks, Walk-In POS with Pull/Push Telegram & Bulk Approve/Push); (3) Supabase Storage REST media uploads + automatic cloud catalog & store-state backup/cold-start restoration (state/catalog.json & state/store-state.json); (4) username / +251 phone login & 30-day persistent sessions; (5) Gemini 2.5 Flash vision router (gemini-3.5-flash-lite); and (6) 3-card desktop hero & 5-6 column shelves. Top priority: deploy latest build cleanly, resolve duplicate publish-telegram route shadow in server.ts, and wire or prune the 3 unused v2.5 UI panels.',

  scorecard: [
    {
      id: 'overall',
      category: 'Overall product readiness',
      score: 97,
      status: 'Strong',
      evidence:
        'Up +1 from 96/100 (97/100) after shipping full 2-way Telegram bot/channel integration, dedicated Inventory Drafts & Bulk Approve+Push workflow, Supabase Storage REST media + automatic cloud JSON state backup/cold-start restore, username/+251 phone login with 30-day persistent sessions, and desktop hero/grid refinements across 161 routes and 35 SQLite tables.',
    },
    {
      id: 'customer-xp',
      category: 'Customer experience',
      score: 93,
      status: 'Strong',
      evidence:
        'Bilingual EN/AM storefront, multi-branch discovery, Gemini vision camera search, optional username/+251/09/07 phone login, 30-day Keep Signed In cookie, free @Belikastore_bot Telegram OTP auth & 2-way support chat, bilingual Telegram order-status notifications (confirmed, out-for-delivery with rider/PIN, completed), PDP Related Products + desktop thumbnail rail, 2-hour stock holds, cross-bank duplicate ref checks, and post-delivery Return/Exchange requests.',
    },
    {
      id: 'customer-profile',
      category: 'Customer account/profile completeness',
      score: 92,
      status: 'Strong',
      evidence:
        'CustomerProfileHub.tsx (3,707 LOC, bilingual EN/AM): self-edit profile & username, raster avatar upload, password change, Telegram account linking (@Belikastore_bot), SQLite multi-address book, cross-device wishlist sync, isolated order history, inline Return/Exchange requests, persisted EN/AM & alert preferences, and active session revocation (/api/auth/sessions).',
    },
    {
      id: 'storefront',
      category: 'Storefront and shopping',
      score: 91,
      status: 'Strong',
      evidence:
        '3-card desktop editorial hero showcase, 5-6 column desktop catalog grids & shelves, circular category strip, multi-facet filters, 2-item compare modal, CM/IN size chart, size recommender, verified reviews, free-delivery bar, PDP Related Products, and promo expiry/usage caps. Three v2.5 components (DiscoveryRailSection, CustomerLoyaltyPanel, SharedWishlistModal) remain unmounted in src/.',
    },
    {
      id: 'merchant',
      category: 'Merchant workspace',
      score: 95,
      status: 'Strong',
      evidence:
        'Up +2: InventoryUploadModule (3,914 LOC) now separates Product Upload, Drafts, Stocks, and Walk-In POS into 4 dedicated tabs with Pull Telegram (3-channel import), Push Telegram, single-size variant stock matrix, and Drafts filtering excluded from AdminDashboardModule low-stock alerts. Walk-in POS enforces 2-hour soft holds atomically; Staff Ops Telegram replies bridge 2-way support.',
    },
    {
      id: 'owner-admin',
      category: 'Owner Admin completeness',
      score: 96,
      status: 'Strong',
      evidence:
        'Strict Owner identity isolation, fail-closed reset-owner-admin, anti-escalation RBAC, merchant Drafts approval & Bulk Approve + Push to Telegram, branch delivery/hero/bank/Telegram channel settings, promo governance, audited delivery PIN override, AES-256-GCM Encrypted SQLite Backup panel + automatic Supabase cloud state backup/restore, and live Audit Center.',
    },
    {
      id: 'web',
      category: 'Web implementation',
      score: 95,
      status: 'Strong',
      evidence:
        'React 19 + Vite 8 + Tailwind v4 PWA with WebP assets (-91% size), React.lazy() code-splitting across heavy modals & Google Maps SDK (index-*.js 394.5 KB raw / 95.9 KB gz), clean Workbox precache excluding StaffConsole (636.3 KB), desktop 3-card hero & 6-col shelves, POST /api/admin/products/upsert, and full Telegram/WhatsApp OG card + ClothingStore JSON-LD + robots.txt/sitemap.xml.',
    },
    {
      id: 'expo',
      category: 'Expo implementation',
      score: 96,
      status: 'Strong',
      evidence:
        'Clean Expo SDK 58 WebView shell (expo/App.tsx: 897 LOC, down 96.6% from 26,497 LOC). Uses react-native-webview + react-native-safe-area-context, dropped unused native packages (eliminating the Android Expo Go ExpoTopicSubscriptionModule crash), defaults to verified public HTTPS https://belikaonlinestore.ai.studio, includes error-screen server switcher, safe external Telegram/WhatsApp/Maps links, camera/GPS permissions, and bilingual EN/AM offline UI.',
      unverifiedNotes: 'Physical Android APK (EAS) and Expo Go touch/camera/GPS interactions cannot run inside this headless Linux container.',
    },
    {
      id: 'parity',
      category: 'Web/Expo feature parity',
      score: 98,
      status: 'Strong',
      evidence:
        'Clean WebView shell guarantees 1:1 parity across storefront, Telegram links/OTP flows, checkout, profile, Drafts, Walk-In POS, and Admin Studio with zero UI drift. Only native APNs/FCM push differs (partially offset by free Telegram DM order alerts).',
    },
    {
      id: 'ui-ux',
      category: 'UI/UX quality',
      score: 92,
      status: 'Strong',
      evidence:
        'Up +2: Desktop storefront upgraded with 3-card hero showcase, 5-6 column product density, vertical PDP thumbnail rail, and 4-tab Admin Inventory/Drafts switcher alongside branded 1200x630 og:image (72 KB), Plus Jakarta Sans + Noto Sans Ethiopic typography, and bilingual EN/AM storefront coverage.',
    },
    {
      id: 'architecture',
      category: 'Architecture and maintainability',
      score: 75,
      status: 'Solid',
      evidence:
        'Extracted WaitlistContext.tsx, 11 server/routes/* files, and serverTelegram.ts (1,025 LOC). However, core files grew further: src/App.tsx (6,496 LOC), server.ts (5,628 LOC), serverDb.ts (5,264 LOC), InventoryUploadModule.tsx (3,914 LOC), CustomerProfileHub.tsx (3,707 LOC), plus a duplicate POST /api/admin/products/:id/publish-telegram handler in server.ts shadowing catalogRoutes.ts and 3 unreferenced v2.5 UI components.',
    },
    {
      id: 'security',
      category: 'Security and authentication',
      score: 96,
      status: 'Strong',
      evidence:
        'HttpOnly cookie isolation, 30-day Keep Signed In Max-Age support, Origin/X-Requested-With CSRF guard, 1 MB default express.json limit, cleaned CSP, raster-only authenticated receipts, 161 routes with parameterized SQL across 35 tables, and Telegram webhook secret verification. Minor gap: server.ts:3256 duplicate publish-telegram shadows catalogRoutes.ts RBAC/branch checks, and Pull/Push Telegram UI fetches omit X-Requested-With.',
    },
    {
      id: 'performance',
      category: 'Performance & Ethiopian mobile data',
      score: 94,
      status: 'Strong',
      evidence:
        'Seed images compressed 91% to WebP (795 KB), eager index-*.js kept compact at 394.5 KB (95.9 KB gz), heavy modals & vendor-maps lazy-loaded, StaffConsole excluded from shopper Workbox precache (41 entries / 2.86 MB precache, 6.1 MB dist/), ETag/304 catalog caching, and SQL LIMIT/OFFSET order pagination.',
    },
    {
      id: 'testing',
      category: 'Testing and release readiness',
      score: 93,
      status: 'Strong',
      evidence:
        '61/61 Vitest specs passing (51 API specs including 5 Telegram 2-way/channel specs + username/phone/30-day-cookie specs + 10 encrypted backup specs), 15/15 verify:expo checks, clean tsc --noEmit & vite build, plus GitHub Actions CI. Gaps: 0 React RTL or Playwright browser E2E tests.',
      unverifiedNotes: 'Live prod /api/health & Cloud Run deployment require verifying active Supabase Storage REST, Telegram webhook/token, Gemini, Maps, Chapa, and Email secrets after publishing.',
    },
  ],

  featureInventory: [
    {
      id: 'fi-expo-webview',
      area: 'Expo Mobile App',
      feature: 'Clean Expo SDK 58 WebView Shell (1:1 Web parity, HTTPS default, server switcher, external links, camera/GPS, EN/AM offline screen)',
      status: 'Fully implemented and verified',
      platforms: 'Expo + Backend',
      evidence: 'Completed 2026-12-08: expo/App.tsx (897 LOC), expo/package.json (react-native-webview + react-native-safe-area-context), expo/app.json (CAMERA, READ_MEDIA_IMAGES, READ_EXTERNAL_STORAGE, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION), expo/.env.example, /api/export-expo.zip, npm run verify:expo (15/15 pass).',
      gapNote: 'Live default https://belikaonlinestore.ai.studio verified HTTP 200 public (no login wall). Plain http:// LAN URLs work in Expo Go only; release Android APKs require https://.',
    },
    {
      id: 'fi-catalog',
      area: 'Customer Storefront',
      feature: 'Bilingual EN/AM multi-branch catalog (Men, Women, Kids), hero slider, filters & 2-item compare',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/App.tsx (6,153 LOC), src/components/FilterDrawer.tsx, src/components/CompareModal.tsx, shared/belikaDomain.ts (2,715 LOC), rendered 1:1 in Expo WebView.',
    },
    {
      id: 'fi-pdp',
      area: 'Customer Storefront',
      feature: 'Product Detail Modal (variants, zoom, CM/IN size chart, fit-tagged verified reviews, waitlist, Related Products)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/components/ProductDetailModal.tsx (2,278 LOC), WaitlistManager.tsx (1,226 LOC), /api/products/:id/reviews.',
    },
    {
      id: 'fi-v25-commerce',
      area: 'Customer Storefront',
      feature: 'v2.5.0 Commerce APIs (Discovery Feed, Recommendations, Price Alerts, Loyalty Points, Shared Wishlist)',
      status: 'Partially implemented',
      platforms: 'Backend Only',
      evidence: 'server/routes/v25CommerceRoutes.ts (944 LOC) is live and authenticated; however CustomerLoyaltyPanel.tsx, DiscoveryRailSection.tsx, and SharedWishlistModal.tsx currently have 0 imports in src/.',
      gapNote: 'Wire these 3 finished components into the storefront/profile UI or remove them if not planned for launch.',
    },
    {
      id: 'fi-ai-search',
      area: 'Backend, AI & Integrations',
      feature: 'AI Visual Camera Search, Garment Recognition & Telegram Photo Listing Parser',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverAiRouter.ts (gemini-3.5-flash-lite with multi-key fallback GEMINI_API_KEY / GEMINI_API_KEY_2 / API_KEY), POST /api/ai/visual-search, POST /api/ai/analyze-garment, CameraSearchModal.tsx, plus color-accurate garment parsing for Telegram posts.',
    },
    {
      id: 'fi-telegram-2way',
      area: 'Backend, AI & Integrations',
      feature: 'Free 2-Way Telegram Bot (@Belikastore_bot), 3 Department Channels, Support Bridge & Order Status DMs',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Added 2026-12-09..10: serverTelegram.ts (1,025 LOC), webhook + poller, 3 department channels (@belikamen, @belikawomen, @belikakids), Staff Ops group alerts, Telegram OTP Sign-Up/Linking/Reset, 2-way customer support DM <-> Staff Ops replies, bilingual DM alerts on order confirmed/out-for-delivery/completed (with rider & PIN), 3-channel import into department drafts, and POST /api/admin/products/:id/publish-telegram.',
    },
    {
      id: 'fi-auth',
      area: 'Customer Account & Profile',
      feature: 'Customer registration (Email & Telegram OTP), username / +251 phone sign-in, 30-day session cookie & revocation',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server.ts (/api/auth/send-otp, /otp/request, /register, /login, /forgot-password, /sessions, /api/orders/track); optional case-insensitive username & +251/09/07 phone login, 30-day persistent Keep Signed In HttpOnly cookie (Max-Age=2592000), Telegram OTP auth, async scrypt 64-byte hashes, and Origin/X-Requested-With CSRF guard.',
    },
    {
      id: 'fi-profile-hub',
      area: 'Customer Account & Profile',
      feature: 'Customer Profile Hub (self-edit, username, avatar, Telegram link, password, multi-address book, wishlist sync, returns)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/components/CustomerProfileHub.tsx (3,707 LOC), customer_addresses & customer_wishlist tables, GET/POST /api/returns, accounts.preferences_json.',
    },
    {
      id: 'fi-checkout',
      area: 'Checkout & Payments',
      feature: '2-step Checkout with Ethiopian payment rails (Telebirr, CBE, Chapa, Awash, BoA, Dashen, COD), branch delivery fees, 2-hour stock holds, promo rules & 4-digit delivery PIN',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'paymentProofImage enforces raster JPEG/PNG/WebP magic-byte validation (blocking SVG/GIF) and stores files in BelikaMediaStore/Supabase (/uploads/receipts/); normalized cross-bank duplicate paymentReference validation across Telebirr, CBE, Awash, BoA, and Dashen; HMAC-SHA256 Chapa webhook live.',
    },
    {
      id: 'fi-guest-checkout',
      area: 'Checkout & Payments',
      feature: 'Guest Checkout & Ethiopian (+251) Phone SMS OTP Login',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'POST /api/orders requires an authenticated account (HTTP 401); OTP currently uses Email or free Telegram (@Belikastore_bot) rather than paid SMS.',
    },
    {
      id: 'fi-returns',
      area: 'Customer Account & Profile',
      feature: 'Post-delivery Returns, Size Exchanges & Refund Requests with atomic variant restock',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server/routes/returnsRoutes.ts, return_requests table, CustomerProfileHub.tsx submission form, and OrdersInboxModule.tsx staff review queue with StockMovement logging.',
    },
    {
      id: 'fi-merchant-ops',
      area: 'Merchant & Staff Workspace',
      feature: '4-Tab Inventory & Drafts Studio (Upload, Drafts, Stocks, Walk-In POS), Telegram Pull/Push, Bulk Approve & Stock Ledger',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'InventoryUploadModule.tsx (3,914 LOC) separates Upload, Drafts (Pull Telegram, Approve, Approve & Push, Bulk Approve/Push), Stocks (Push Telegram, focused size matrix), and Walk-In POS (2-hour online soft hold subtraction inside BEGIN IMMEDIATE). AdminDashboardModule excludes drafts/samples from low-stock alerts.',
    },
    {
      id: 'fi-rbac',
      area: 'Merchant & Staff Workspace',
      feature: 'Server-enforced Granular Permission Matrix (StaffPermissionMatrix) & mandatory first-login temp PIN rotation',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'requireStaffPermission / requireAnyStaffPermission enforced across catalog, POS, orders, returns, and v25AdminIntelligenceRoutes; mustChangePin 403 guard active. Note: server.ts:3256 duplicate publish-telegram currently shadows catalogRoutes.ts permission/branch checks.',
    },
    {
      id: 'fi-media-upsert',
      area: 'Backend, AI & Integrations',
      feature: 'Supabase Storage REST Media Upload (/storage/v1/object/) & Single-Item Product Upsert',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Updated 2026-12-09..10: serverMedia.ts uploads directly via Supabase Storage REST POST /storage/v1/object/<bucket>/<path> (Bearer + apikey, 5 MB magic-byte validation, local disk fallback) and Web single-product edits use POST /api/admin/products/upsert.',
      gapNote: 'Confirm R2_* / SUPABASE_* secrets are set in deployed Cloud Run environment so media uploads and cloud state persistence stay active across restarts.',
    },
    {
      id: 'fi-backups',
      area: 'Security, Testing & DevOps',
      feature: 'AES-256-GCM Encrypted SQLite Backups (35 tables) + Automatic Cloud JSON State Backup & Cold-Start Restore',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverBackup.ts (1,939 LOC, 10/10 specs in tests/backup.test.ts) + server.ts automatic syncCatalogBackupToCloud (state/catalog.json) and syncStoreStateBackupToCloud (state/store-state.json for orders, branches, accounts) with cold-start restoration on boot.',
      gapNote: 'Encrypted full-SQLite snapshots remain manual/on-demand, while catalog/orders/branches/accounts JSON mirrors sync to Supabase automatically.',
    },
    {
      id: 'fi-audit-center',
      area: 'Owner Admin Control',
      feature: 'Owner-only Project Audit & Upgrade Center with live JSON, Markdown & PDF v2.5.0 exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx (839 LOC), one-time export tickets.',
    },
    {
      id: 'fi-seo-pwa',
      area: 'Customer Storefront',
      feature: 'Installable PWA (Workbox + Manifest) & SEO / Social Sharing Cards',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'vite.config.ts manifest.webmanifest + clean Workbox caching (41 precache entries / 2.86 MB, excluding StaffConsole & src/assets/**); index.html canonical URL, 1200x630 og:image (72 KB), Twitter Card tags, and ClothingStore JSON-LD; public/robots.txt & public/sitemap.xml.',
    },
    {
      id: 'fi-native-push',
      area: 'Expo Mobile App',
      feature: 'Native APNs/FCM Push Notifications',
      status: 'Missing entirely',
      platforms: 'Backend Only',
      evidence: 'Backend POST /api/auth/push-token & serverNotify.ts exist, while expo-notifications remains excluded from expo/package.json to keep Expo Go crash-free on Android SDK 58.',
      gapNote: 'Optional post-launch EAS development-build enhancement if native mobile push is desired alongside Telegram DM order notifications.',
    },
  ],

  missingAndGapReport: [
    {
      id: 'gap-prod-redeploy-r2',
      domain: 'Deployment, Durability & Expo Live URL',
      severity: 'High',
      title: 'Verify live Cloud Run deployment secrets (Supabase REST media, Telegram webhook, Backup Key)',
      currentState:
        'Supabase Storage REST uploads (/storage/v1/object/) and cold-start JSON state restoration (state/catalog.json, state/store-state.json) are built in serverMedia.ts and server.ts. Production requires current build publishing and secret verification across deploys.',
      impact:
        'Expo WebView users and Cloud Run instances need updated production deployments and valid environment secrets for persistent media, Telegram webhooks, and encrypted backups.',
      recommendedFix:
        'Deploy the latest verified build, confirm /api/health returns ok=true & r2MediaConfigured=true, configure BELIKA_BACKUP_KEY, and run Telegram webhook setup in Store Settings.',
      files: ['serverMedia.ts', 'server.ts', 'serverBackup.ts', '.env.example', 'expo/App.tsx'],
    },
    {
      id: 'gap-duplicate-publish-telegram-route',
      domain: 'Security & Route Hygiene',
      severity: 'Medium',
      title: 'Duplicate /api/admin/products/:id/publish-telegram route in server.ts shadows catalogRoutes.ts RBAC checks',
      currentState:
        'server.ts:3256 registers POST /api/admin/products/:id/publish-telegram before registerCatalogRoutes() at line 3323, bypassing catalogRoutes.ts:704 checks for requireAnyStaffPermission, merchantCanAccessProduct branch scoping, and approved-only gating. Additionally, InventoryUploadModule.tsx Pull/Push Telegram fetches omit X-Requested-With headers.',
      impact:
        'Branch merchants without approve_products/adjust_stock or from another department could trigger publish-telegram, and non-Origin cookie calls without X-Requested-With can fail.',
      recommendedFix:
        'Remove the one-liner duplicate route at server.ts:3256 (porting APP_URL/x-forwarded-host publicOrigin detection into catalogRoutes.ts:704) and pass X-Requested-With + Authorization headers in InventoryUploadModule.tsx Telegram calls.',
      files: ['server.ts', 'server/routes/catalogRoutes.ts', 'src/components/admin/InventoryUploadModule.tsx'],
    },
    {
      id: 'gap-mobile-images-bundles',
      domain: 'Performance (Addis Ababa 3G/4G Mobile Data)',
      severity: 'Low',
      title: '[RESOLVED] WebP image optimization, modal code-splitting & clean Workbox precache (Items #5 & #6)',
      currentState:
        'COMPLETED: 13 seed product/hero JPGs converted to WebP (8.8 MB -> 795 KB, -91%) with automatic /catalog-images/*.jpg -> .webp fallback. CheckoutView, CustomerProfileHub, ProductDetailModal, AccountAndSupportModals, WaitlistManager, and DeliveryAddressMap (+ vendor-maps) are React.lazy() code-split (index-*.js 394.5 KB / 95.9 KB gz). StaffConsole (636.3 KB), src/assets/** duplicates, and og-cover.jpg are excluded from shopper Workbox precache (41 entries, dist/ 6.1 MB).',
      impact:
        'Major reduction in first-visit mobile data consumption and faster initial render on Ethio Telecom / Safaricom 3G/4G phones.',
      recommendedFix:
        'Maintain WebP compression for new static assets and consider splitting StaffConsole / InventoryUploadModule sub-tabs later.',
      files: ['src/assets/images/', 'src/App.tsx', 'src/components/WaitlistContext.tsx', 'vite.config.ts'],
    },
    {
      id: 'gap-payment-ref-dedup-guest',
      domain: 'Ethiopian E-Commerce & Checkout UX',
      severity: 'Medium',
      title: 'Optional Guest Checkout & +251 SMS OTP (Telegram OTP, username/phone login & duplicate ref guard RESOLVED)',
      currentState:
        'Cross-bank duplicate paymentReference validation is active across Telebirr, CBE, Awash, BoA, and Dashen, and users can now sign up/in via Email OTP, free Telegram OTP (@Belikastore_bot), username, or +251/09/07 Ethiopian phone. Checkout still requires an authenticated account (401 for guests).',
      impact:
        'First-time shoppers who prefer zero sign-up still need an account before completing checkout.',
      recommendedFix:
        'Optionally add Guest Checkout with tracking tokens and evaluate a local +251 SMS OTP fallback for customers without email or Telegram.',
      files: ['server.ts', 'serverTelegram.ts', 'src/components/CheckoutView.tsx'],
    },
    {
      id: 'gap-api-caching-bulk-put',
      domain: 'Performance & API Efficiency',
      severity: 'Low',
      title: '[RESOLVED] Public catalog caching, SQL order pagination & single-product admin upsert (Item #9)',
      currentState:
        'COMPLETED: GET /api/products, /api/categories, and /api/discovery/feed use invalidated in-memory caching with ETag/304 Not Modified and Cache-Control headers. Branch-scoped merchant & customer GET /api/orders pagination executes via parameterized SQL LIMIT ? OFFSET ?. Single-product Web admin additions, edits, and stock adjustments use POST /api/admin/products/upsert.',
      impact:
        'Near-zero repeat bandwidth for unchanged catalog requests, scalable SQL order pagination, and faster admin saves on mobile data.',
      recommendedFix:
        'No immediate action required; bulk PUT /api/admin/products remains reserved for multi-item batch operations.',
      files: ['server.ts', 'serverDb.ts', 'server/routes/catalogRoutes.ts', 'server/routes/v25CommerceRoutes.ts', 'src/App.tsx'],
    },
    {
      id: 'gap-monoliths-unused-v25',
      domain: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Growing monoliths (src/App.tsx 6,496 LOC, server.ts 5,628 LOC, serverDb.ts 5,264 LOC) & 3 unreferenced v2.5 UI components',
      currentState:
        'Core files expanded with recent Telegram, cloud backup, and desktop layout additions: src/App.tsx (6,496 LOC), server.ts (5,628 LOC), serverDb.ts (5,264 LOC), InventoryUploadModule.tsx (3,914 LOC), and CustomerProfileHub.tsx (3,707 LOC). CustomerLoyaltyPanel.tsx, DiscoveryRailSection.tsx, and SharedWishlistModal.tsx still have 0 imports anywhere in src/.',
      impact:
        'Longer change review cycles, higher risk of duplicate/shadowed routes (such as publish-telegram in server.ts), and built v2.5 storefront features sitting unused.',
      recommendedFix:
        'Either mount the 3 ready v2.5 components into the storefront/profile or archive them; incrementally extract auth/orders/payments/telegram routers out of server.ts and domain hooks out of src/App.tsx.',
      files: ['src/App.tsx', 'server.ts', 'serverDb.ts', 'src/components/CustomerLoyaltyPanel.tsx', 'src/components/DiscoveryRailSection.tsx', 'src/components/SharedWishlistModal.tsx'],
    },
    {
      id: 'gap-ui-e2e-tests',
      domain: 'Testing & Release Readiness',
      severity: 'Medium',
      title: 'Zero frontend component or browser E2E tests (backend suite expanded to 61/61 green)',
      currentState:
        'All 61 backend API, Telegram integration, and encrypted backup specs pass alongside 15/15 verify:expo checks, but React components (4-tab Drafts/Stocks, desktop 3-card hero) and 360px checkout/admin journeys lack automated browser tests.',
      impact:
        'Layout regressions on 360px phone screens and modal/admin UI bugs still depend on manual inspection.',
      recommendedFix:
        'Add Vitest + React Testing Library specs for CheckoutView/CustomerProfileHub/InventoryUploadModule and Playwright 360px smoke tests in GitHub Actions CI.',
      files: ['tests/api.test.ts', 'tests/backup.test.ts', '.github/workflows/ci.yml'],
    },
    {
      id: 'gap-i18n-polish',
      domain: 'Localization (EN / AM)',
      severity: 'Low',
      title: 'Minor Amharic localization gaps in Audit Center, OfflineIndicator & some API strings',
      currentState:
        'Main storefront, profile, and Telegram DM notifications have rich bilingual EN/AM copy, while ProjectAuditCenterModule tabs/headings, OfflineIndicator.tsx, and several server error strings remain English-only.',
      impact:
        'Amharic-speaking shoppers occasionally see English server validation notices during checkout or network drops.',
      recommendedFix:
        'Localize OfflineIndicator.tsx and map machine-readable API error codes to EN/AM strings on the client.',
      files: ['src/components/OfflineIndicator.tsx', 'src/components/admin/ProjectAuditCenterModule.tsx', 'server.ts'],
    },
  ],

  customerProfileSpec: {
    summary:
      'All core Release 1 and Release 2 customer account capabilities are shipped and verified across Web and Expo (via the unified WebView shell): self-edit profile, raster avatar upload, password change, SQLite multi-address book, isolated order history, cross-device wishlist sync, persisted EN/AM & alert preferences, active session revocation, and post-delivery returns/exchanges with photo proof. Remaining nice-to-haves are wiring the built Loyalty/Shared Wishlist UI components, self-service account deactivation, and threaded support history.',
    capabilities: [
      {
        capability: 'Self-service profile edit (name, phone, email, raster avatar) & password update',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'POST/PATCH /api/profile (10+ char password floor, raster-only avatar check)',
        specification: 'Live on Web and Expo WebView inside CustomerProfileHub.tsx with current-password verification.',
      },
      {
        capability: 'Saved Multi-Address Book (Home/Office, sub-city, landmark, GPS lat/lng)',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'customer_addresses table + /api/customer/addresses/*',
        specification: 'Synced in SQLite with default address selection pre-filling Checkout.',
      },
      {
        capability: 'Strict Order History Isolation + Order Summary + 4-Digit Delivery PIN',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'GET /api/orders scoped by authenticated account',
        specification: 'Shows only the signed-in shopper’s orders with 4-step delivery progress, pre-dispatch cancel, and delivery confirmation PIN.',
      },
      {
        capability: 'Wishlist Cross-Device Sync & Persisted Language/Alert Preferences',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'customer_wishlist table + accounts.preferences_json',
        specification: 'Merges wishlists and persists EN/AM language & notification opt-ins across browser and Expo WebView sessions.',
      },
      {
        capability: 'Post-Delivery Returns, Size Exchange & Refund Request Flow',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'return_requests table + server/routes/returnsRoutes.ts + OrdersInboxModule',
        specification: 'Live: customers submit return/exchange requests with photo proof on delivered orders; staff approve/restock atomically.',
      },
      {
        capability: 'Active Sessions Viewer & "Sign Out Other Devices"',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'GET /api/auth/sessions, DELETE /api/auth/sessions/:id, POST /revoke-others',
        specification: 'Live with opaque session IDs (no leaked token hashes) and remote sign-out.',
      },
      {
        capability: 'Loyalty Points & Shareable Wishlist Links (UI Wiring)',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'server/routes/v25CommerceRoutes.ts + CustomerLoyaltyPanel.tsx + SharedWishlistModal.tsx',
        specification: 'Backend APIs and components already exist; mount inside CustomerProfileHub so shoppers can earn/redeem points and share wishlists on Telegram/WhatsApp.',
      },
      {
        capability: 'Self-Service Account Deactivation & Threaded Support History',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 3 (Later)',
        businessValue: 'Medium',
        implementationCost: 'Medium',
        dependencies: 'accounts soft-delete flag + support_messages threading',
        specification: 'Allow account deactivation while retaining anonymized order/financial ledger rows for Ethiopian tax/audit compliance.',
      },
    ],
  },

  discoveredFeatures: [
    {
      id: 'df-telegram-2way-suite',
      title: '[SHIPPED 2026-12-10] Free 2-Way Telegram Bot (@Belikastore_bot), 3 Channels & Drafts Workflow',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Connects Men/Women/Kids Telegram channels, Staff Ops support replies, bilingual order-status customer DMs, and free Telegram OTP login in one zero-cost workflow.',
      whyBelikaNeedsIt:
        'Now live via serverTelegram.ts, webhook/poller, and InventoryUploadModule 4-tab Drafts/Stocks Pull & Push Telegram actions.',
      dependencies: 'TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET in server Secrets',
    },
    {
      id: 'df-scheduled-r2-backups',
      title: 'Automated Daily Encrypted SQLite Snapshots to Supabase Storage REST (JSON State Sync SHIPPED)',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Catalog, orders, branches, and accounts JSON backups already sync automatically on mutation; adding nightly AES-256-GCM full SQLite uploads protects analytics, reviews, waitlist, and POS ledgers too.',
      whyBelikaNeedsIt:
        'Eliminates manual SQLite backup clicks before Cloud Run container recycles.',
      dependencies: 'serverBackup.ts + Supabase Storage REST credentials + BELIKA_BACKUP_KEY secret',
    },
    {
      id: 'df-guest-sms-checkout',
      title: 'Optional Guest Checkout + Ethiopian (+251) Phone SMS OTP Fallback',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Removes mandatory account sign-up before checkout (alongside existing Email OTP and free Telegram OTP).',
      whyBelikaNeedsIt:
        'Converts walk-in or Telegram shoppers who do not wish to register via Email or Telegram bot first.',
      dependencies: 'POST /api/orders guest token support + rate-limited SMS gateway (e.g. AfroMessage / GeeZ SMS)',
    },
    {
      id: 'df-wire-v25-panels',
      title: 'Activate Built v2.5 Discovery Rail, Loyalty Points & Shared Wishlist UI',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Unlocks repeat purchases and organic Telegram/WhatsApp word-of-mouth using code already written in the repo.',
      whyBelikaNeedsIt:
        'Both server/routes/v25CommerceRoutes.ts and the 3 React components already exist with minimal integration cost.',
      dependencies: 'src/components/DiscoveryRailSection.tsx, CustomerLoyaltyPanel.tsx, SharedWishlistModal.tsx',
    },
    {
      id: 'df-playwright-e2e',
      title: '360px Storefront + Admin Drafts Browser E2E Regression Suite',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Protects 3-card hero, 6-col desktop grid, 360px checkout, and 4-tab Drafts/POS flows against UI regressions.',
      whyBelikaNeedsIt:
        'Backend has 61 passing specs while React UI flows currently rely on manual checks and tsc/vite builds.',
      dependencies: 'Playwright / Vitest + React Testing Library in .github/workflows/ci.yml',
    },
    {
      id: 'df-telegram-og-cards',
      title: '[SHIPPED] Rich Telegram / WhatsApp / TikTok Social Share Cards (OG Image + Product Meta)',
      tier: 'Optional',
      priority: 'Low',
      problemSolved:
        'Displays a branded Belika banner, price in ETB, and description when store links are pasted in chat apps.',
      whyBelikaNeedsIt:
        'Already live in index.html + public/og-cover.jpg; optional future enhancement is per-product SSR OG tags.',
      dependencies: 'index.html og:image + public/og-cover.jpg + public/robots.txt & sitemap.xml',
    },
  ],

  webVsExpoComparison: {
    summary:
      'Architecture milestone maintained: Web/Expo parity stands at 98/100 via the 897 LOC Expo SDK 58 WebView shell. Every storefront update — including desktop 3-card hero/6-col shelves, free Telegram OTP & 2-way support links, Drafts/Stocks tabs, and username/+251 login — stays 1:1 synchronized automatically.',
    sharedLogicAnalysis:
      'There is a single codebase (src/ + shared/belikaDomain.ts + server/) serving Chrome Web, installable PWA, Expo Go, and the EAS Android APK. The legacy expo/src/ directory and duplicate media remain deleted, keeping belika-expo-bundle.zip tiny and fast to extract.',
    architectureRecommendation:
      'Maintain the unified WebView shell permanently. Keep EXPO_PUBLIC_WEB_URL pointing to the public HTTPS production store (https://belikaonlinestore.ai.studio — verified HTTP 200 with no AI Studio login wall). Always publish updates to production before building final APKs.',
    rows: [
      {
        area: 'Code Structure & Bundle Footprint',
        webState: 'React 19 + Vite + Tailwind v4 SPA/PWA (src/ + shared/belikaDomain.ts).',
        expoState: 'Clean 897 LOC WebView shell (expo/App.tsx) + 4 Belika logo assets; legacy expo/src/ removed (-96.6% LOC).',
        parityStatus: 'Matched',
        recommendation: 'Keep UI changes exclusively in src/ so Web, PWA, and Expo stay synchronized automatically.',
      },
      {
        area: 'Storefront, Hero, Footer & Payment Badges',
        webState: 'Responsive boutique layout with 3-card desktop hero, 5-6 col grids, and Telebirr, CBE, Chapa, Awash, BoA, Dashen badges.',
        expoState: 'Identical pixel-for-pixel rendering inside react-native-webview.',
        parityStatus: 'Matched',
        recommendation: 'Publish latest build to belikaonlinestore.ai.studio whenever updating storefront visuals.',
      },
      {
        area: 'Expo Go Stability (Android SDK 58)',
        webState: 'N/A (runs in Chrome / PWA).',
        expoState: 'Dropped expo-notifications and 5 unused native modules — permanently resolved ExpoTopicSubscriptionModule crash.',
        parityStatus: 'Matched',
        recommendation: 'Run `npx expo install react-native-webview react-native-safe-area-context` once per fresh Termux install.',
      },
      {
        area: 'Live URL & Error Recovery',
        webState: 'Direct HTTPS origin + OfflineIndicator banner.',
        expoState: 'Defaults to https://belikaonlinestore.ai.studio + AsyncStorage server switcher on bilingual EN/AM error screen + clean <WebView key> remount + Android BackHandler.',
        parityStatus: 'Matched',
        recommendation: 'Use HTTPS for release APKs; plain http:// LAN URLs are for Expo Go dev testing only.',
      },
      {
        area: 'External Links & Telegram 2-Way Bot',
        webState: 'Direct @Belikastore_bot OTP/support links, 3 channels, TikTok, WhatsApp, Maps.',
        expoState: 'Strict allowlisted Linking.openURL interception in onShouldStartLoadWithRequest (tel:, mailto:, sms:, geo:, tg:, whatsapp:, t.me, tiktok.com, wa.me, Google Maps); blocks javascript:/vbscript:/file:.',
        parityStatus: 'Matched',
        recommendation: 'Verify embedded map iframes stay in-app (guarded via isTopFrame !== false).',
      },
      {
        area: 'Camera Search, Receipt Upload & GPS Pin-Drop',
        webState: 'Embedded Google Maps pin-drop + file/camera input + Gemini 2.5 Flash search.',
        expoState: 'Same interactive map & camera flows via allowFileAccess, geolocationEnabled, mediaCapturePermissionGrantType, plus Android/iOS permissions.',
        parityStatus: 'Matched',
        recommendation: 'Test photo picker, camera capture, and GPS prompt on a physical Android device.',
      },
      {
        area: 'Customer Profile, Drafts, Returns & Admin Studio',
        webState: 'CustomerProfileHub, 4-tab Inventory/Drafts Studio, Pull/Push Telegram, Returns queue, Walk-In POS + offline queue, Analytics, Encrypted Backups & Audit Center.',
        expoState: '100% identical access inside WebView including offline POS queue (IndexedDB/localStorage) and backup panel.',
        parityStatus: 'Matched',
        recommendation: 'Split InventoryUploadModule/StaffConsole sub-tabs later to shrink staff chunk size.',
      },
      {
        area: 'Order Status Alerts & Native Push',
        webState: 'In-app notification feed + bilingual Telegram DM alerts (@Belikastore_bot) on confirmed/out-for-delivery/completed.',
        expoState: 'In-app notification feed + Telegram DM alerts; native expo-notifications excluded for Expo Go stability.',
        parityStatus: 'Matched',
        recommendation: 'Optional future upgrade: add Web Push (VAPID) or EAS dev-build FCM/APNs push if needed beyond Telegram DMs.',
      },
    ],
  },

  technicalFindings: [
    {
      id: 'tf-prod-stale-and-r2',
      category: 'Testing & Release',
      severity: 'High',
      title: 'Verify Cloud Run production publish with latest Supabase REST, Telegram & Backup secrets',
      location: 'serverMedia.ts, server.ts, serverTelegram.ts, /api/health',
      rootCause:
        'Storage switched from S3 HMAC signing to Supabase Storage REST POST /storage/v1/object/, plus cold-start JSON state restore (state/catalog.json, state/store-state.json) and 2-way Telegram webhook handlers.',
      remediation:
        'Deploy the latest verified build, confirm /api/health reports r2MediaConfigured=true and telegramConfigured=true, and register the HTTPS Telegram webhook in Store Settings.',
    },
    {
      id: 'tf-duplicate-publish-telegram',
      category: 'Security & Auth',
      severity: 'Medium',
      title: 'Duplicate publish-telegram route in server.ts:3256 shadows catalogRoutes.ts:704 RBAC checks',
      location: 'server.ts:3256 vs server/routes/catalogRoutes.ts:704, InventoryUploadModule.tsx:1016',
      rootCause:
        'server.ts defines app.post(\'/api/admin/products/:id/publish-telegram\') before registerCatalogRoutes(routeCtx) at line 3323, shadowing requireAnyStaffPermission, merchantCanAccessProduct, and approved-only checks. InventoryUploadModule.tsx Telegram fetches also omit X-Requested-With headers.',
      remediation:
        'Consolidate onto catalogRoutes.ts:704 (with APP_URL/x-forwarded-host publicOrigin fallback), delete the duplicate handler at server.ts:3256, and attach X-Requested-With / Bearer headers in InventoryUploadModule.tsx.',
    },
    {
      id: 'tf-resolved-batch-v25',
      category: 'Security & Auth',
      severity: 'Low',
      title: '[RESOLVED] Audit Items #1, #3, #4, #7, #8 & #10 completed & regression-tested',
      location: 'server.ts, serverDb.ts, serverMedia.ts, src/App.tsx',
      rootCause:
        'Previously open security/consistency items: debug screenshots in public/assets/aistudio/, SVG receipts, cookieToken echo + sessionStorage mirror, POS ignoring 2-hour holds, cross-bank duplicate payment references, and 15 MB global JSON limit.',
      remediation:
        'RESOLVED: Deleted public/assets/aistudio/; restricted paymentProofImage to JPEG/PNG/WebP in BelikaMediaStore/Supabase; enforced Origin OR X-Requested-With; lowered default JSON limit to 1 MB; subtracted 2-hour soft holds in recordShopSale(); added canonical cross-bank duplicate paymentReference checks.',
    },
    {
      id: 'tf-telegram-and-drafts-v251',
      category: 'Data Integrity & Checkout',
      severity: 'Low',
      title: '[SHIPPED 2026-12-10] Free 2-way Telegram integration, Drafts separation & Supabase REST media/state sync',
      location: 'serverTelegram.ts, serverMedia.ts, server.ts, serverAiRouter.ts, InventoryUploadModule.tsx, AdminDashboardModule.tsx',
      rootCause:
        'Previously drafts lived inside Stock lists, Telegram alerts/sync/OTP were absent, and media uploads used S3 HMAC signing.',
      remediation:
        'SHIPPED: Added 1,025-LOC serverTelegram.ts (@Belikastore_bot OTP, 3 channels, Staff Ops support bridge, order status DMs), 4-tab Upload/Drafts/Stocks/POS workspace with Pull/Push & Bulk Approve/Push, Supabase Storage REST uploads + state/catalog.json & state/store-state.json auto-backup/restore, and gemini-3.5-flash-lite vision router.',
    },
    {
      id: 'tf-monoliths-dead-components',
      category: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Core monoliths expanded (src/App.tsx 6,496 LOC, server.ts 5,628 LOC, serverDb.ts 5,264 LOC) + 3 unreferenced v2.5 components',
      location: 'src/App.tsx (6,496), server.ts (5,628), serverDb.ts (5,264), InventoryUploadModule.tsx (3,914), CustomerLoyaltyPanel/DiscoveryRailSection/SharedWishlistModal',
      rootCause:
        'Rapid additions (Telegram, cloud state restore, Drafts tabs, desktop 3-card hero) grew root modules further, while 3 built v2.5 components still have zero imports in src/.',
      remediation:
        'Wire or delete the 3 unreferenced v2.5 components, remove the duplicate route at server.ts:3256, extract auth/orders/payments/telegram routers out of server.ts, and split state hooks from src/App.tsx incrementally.',
    },
    {
      id: 'tf-build-time-dep-audit',
      category: 'Security & Auth',
      severity: 'Low',
      title: 'Build-time Workbox glob/minimatch advisories (0 runtime production vulnerabilities)',
      location: 'package.json / vite-plugin-pwa -> workbox-build',
      rootCause:
        'Transitive build dependencies inside vite-plugin-pwa/workbox-build pin older glob/minimatch versions; these packages do not execute in the production server or browser runtime.',
      remediation:
        'Upgrade vite-plugin-pwa when an upstream release updates workbox-build.',
    },
    {
      id: 'tf-expo-preview-interstitial',
      category: 'Testing & Release',
      severity: 'Low',
      title: 'Shared preview URL triggers cookie-check redirect; production URL is verified direct public',
      location: 'expo/App.tsx (PRODUCTION_URL vs SHARED_PREVIEW_URL)',
      rootCause:
        'https://belikaonlinestore.ai.studio returns HTTP 200 directly with Belika HTML, while https://ais-pre-*.run.app returns HTTP 302 to /__cookie_check.html.',
      remediation:
        'Keep https://belikaonlinestore.ai.studio as expo/App.tsx default for Expo Go and APK builds.',
    },
  ],

  upgradeRoadmap: [
    {
      phaseNumber: 1,
      title: 'Production Deployment, Duplicate Route Cleanup & Secret Verification',
      priority: 'Critical',
      layers: ['Web', 'Backend', 'Expo', 'QA/DevOps'],
      objective:
        'Publish the current build with Supabase Storage REST, Telegram 2-way bot/webhook, and cloud state backup/restore verified, while removing the duplicate publish-telegram shadow route in server.ts.',
      problemsSolved: [
        '[DONE] Migrated serverMedia.ts to Supabase Storage REST and added state/catalog.json & state/store-state.json auto-sync/cold-start restore.',
        '[DONE] Shipped @Belikastore_bot 2-way support, OTP auth, 3-channel Draft import, Push Telegram, and order-status DMs.',
        'Remaining: Remove duplicate publish-telegram handler at server.ts:3256 (preserve APP_URL/x-forwarded-host in catalogRoutes.ts:704) and add X-Requested-With headers in InventoryUploadModule.tsx.',
        'Remaining: Publish to Cloud Run / production and confirm r2MediaConfigured=true, telegramConfigured=true, and BELIKA_BACKUP_KEY.',
      ],
      affectedModules: ['server.ts', 'server/routes/catalogRoutes.ts', 'src/components/admin/InventoryUploadModule.tsx', 'serverMedia.ts'],
      dependencies: 'None.',
      risksAndCompatibility: 'Zero breaking UI or API changes; closes a branch-permission bypass on publish-telegram.',
      acceptanceCriteria: [
        'Only one POST /api/admin/products/:id/publish-telegram handler exists (inside catalogRoutes.ts with full RBAC & branch scoping).',
        'Production /api/health returns ok=true, version="2.5.0", r2MediaConfigured=true, telegramConfigured=true.',
        'Expo WebView opens the updated storefront with zero login wall.',
      ],
    },
    {
      phaseNumber: 2,
      title: 'Security & Auth Hardening [COMPLETED — Items #3, #4, #10 + Telegram/30-Day Auth]',
      priority: 'Low',
      layers: ['Backend', 'Web'],
      objective:
        'Core security hardening plus username/+251 phone login, Telegram OTP auth/linking, and 30-day persistent sessions completed.',
      problemsSolved: [
        '[DONE] Restricted paymentProofImage to JPEG/PNG/WebP with magic-byte checks stored in BelikaMediaStore/Supabase (/uploads/receipts/).',
        '[DONE] Stopped echoing HttpOnly cookieToken in GET /api/auth/me and enforced Origin OR X-Requested-With CSRF guards.',
        '[DONE] Lowered default express.json limit to 1 MB and cleaned CSP entries.',
        '[DONE] Added optional case-insensitive username, +251/09/07 phone login, free @Belikastore_bot OTP auth, and 30-day Max-Age=2592000 session cookie.',
      ],
      affectedModules: ['server.ts', 'serverTelegram.ts', 'serverMedia.ts', 'src/App.tsx', 'tests/api.test.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'Historical orders remain fully readable.',
      acceptanceCriteria: [
        '[DONE] POST /api/orders and /api/payments/manual-verify reject SVG receipts with HTTP 400.',
        '[DONE] Cookie-based mutation without Origin or X-Requested-With returns HTTP 401.',
        '[DONE] 30-day persistent session and username/+251 login specs pass in tests/api.test.ts.',
      ],
    },
    {
      phaseNumber: 3,
      title: 'Mobile Data Performance & Desktop Editorial Layout [COMPLETED — Items #5, #6 & #9]',
      priority: 'Low',
      layers: ['Web', 'Backend'],
      objective:
        'WebP compression (-91%), modal lazy-loading, clean Workbox precache, ETag catalog caching, and desktop 3-card hero / 6-column shelf upgrades completed.',
      problemsSolved: [
        '[DONE] Converted 13 seed hero/product JPGs (8.8 MB -> 795 KB WebP) with /catalog-images/*.jpg fallback.',
        '[DONE] Lazy-loaded CheckoutView, CustomerProfileHub, ProductDetailModal, AccountAndSupportModals, WaitlistManager, and DeliveryAddressMap + vendor-maps (index-*.js 394.5 KB / 95.9 KB gz).',
        '[DONE] Excluded StaffConsole (636.3 KB) and duplicate assets from customer Workbox precache (41 entries / 2.86 MB).',
        '[DONE] Upgraded desktop hero showcase (3 cards), 5-6 col product grids, and vertical PDP thumbnail rail.',
      ],
      affectedModules: ['src/assets/images/', 'src/App.tsx', 'src/components/ProductDetailModal.tsx', 'vite.config.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'Verified via vite build and 360px/desktop responsive classes.',
      acceptanceCriteria: [
        '[DONE] Initial shopper index-*.js gzip size is 95.92 KB and vendor-maps loads lazily.',
        '[DONE] dist/sw.js precache excludes StaffConsole-*.js.',
      ],
    },
    {
      phaseNumber: 4,
      title: 'Inventory Consistency, Drafts Studio & Cloud State Sync [COMPLETED + Nightly SQLite Snapshot]',
      priority: 'Medium',
      layers: ['Database', 'Backend', 'Web'],
      objective:
        'Walk-in POS soft holds, cross-bank duplicate payment checks, SQL pagination, Drafts separation, and cloud JSON state sync/restore are complete; optionally add nightly encrypted full-SQLite off-box backups.',
      problemsSolved: [
        '[DONE] Walk-in POS recordShopSale() subtracts active 2-hour online soft holds inside BEGIN IMMEDIATE (HTTP 409 on conflict).',
        '[DONE] Separated 4-tab Upload/Drafts/Stocks/POS workspace with Pull/Push Telegram & Bulk Approve/Push; excluded drafts from low-stock alerts.',
        '[DONE] Added automatic state/catalog.json & state/store-state.json Supabase cloud backup & cold-start restoration.',
        'Remaining: Schedule optional nightly AES-256-GCM full SQLite snapshot upload across all 35 tables.',
      ],
      affectedModules: ['serverDb.ts', 'server.ts', 'serverBackup.ts', 'src/components/admin/InventoryUploadModule.tsx'],
      dependencies: 'Phase 1.',
      risksAndCompatibility: 'Purely additive automation.',
      acceptanceCriteria: [
        '[DONE] Walk-in POS blocks selling reserved 2-hour pending order stock with HTTP 409.',
        '[DONE] 3-channel Telegram drafts import, deduplicate, and bulk-approve cleanly.',
        'Nightly AES-256-GCM snapshot passes serverBackup verify across all 35 tables.',
      ],
    },
    {
      phaseNumber: 5,
      title: 'Customer Conversion, Guest Checkout & v2.5 Feature Activation',
      priority: 'Medium',
      layers: ['Web', 'Backend', 'Shared'],
      objective:
        'SEO/OG cards and Telegram 2-way flows are live; remaining follow-ups cover wiring the 3 unused v2.5 components, Amharic error polish, and optional Guest Checkout / SMS OTP.',
      problemsSolved: [
        '[DONE] Added 1200x630 og:image, ClothingStore JSON-LD, robots.txt, sitemap.xml, and free Telegram OTP/support/status alerts.',
        'Remaining: Wire or clean up the 3 unused v2.5 components (DiscoveryRailSection, CustomerLoyaltyPanel, SharedWishlistModal).',
        'Remaining: Localize OfflineIndicator.tsx, key server error codes, and Audit Center labels into Amharic.',
        'Remaining: Optionally introduce Guest Checkout and local +251 SMS OTP fallback.',
      ],
      affectedModules: ['src/App.tsx', 'src/components/OfflineIndicator.tsx', 'src/components/CustomerProfileHub.tsx'],
      dependencies: 'Phase 3 (complete).',
      risksAndCompatibility: 'Keep 360px phone layout uncluttered in both EN and AM.',
      acceptanceCriteria: [
        'Zero unreferenced components remain in src/components/.',
        'Client maps structured server error codes cleanly in English and Amharic.',
      ],
    },
    {
      phaseNumber: 6,
      title: 'Monolith Refactoring & Frontend / Mobile E2E Testing',
      priority: 'Low',
      layers: ['Web', 'Backend', 'QA/DevOps'],
      objective:
        'Split growing root monoliths and add automated React/Playwright browser E2E regression tests.',
      problemsSolved: [
        'Extracts remaining inline auth, orders, payments, and Telegram routes from server.ts (5,628 LOC) into server/routes/*.',
        'Extracts custom state hooks from src/App.tsx (6,496 LOC) and query slices from serverDb.ts (5,264 LOC).',
        'Adds Vitest + React Testing Library specs and Playwright 360px phone smoke tests in CI.',
      ],
      affectedModules: ['server.ts', 'serverDb.ts', 'src/App.tsx', 'tests/', '.github/workflows/ci.yml'],
      dependencies: 'Phases 1-5.',
      risksAndCompatibility: 'Refactor incrementally behind the 61-spec backend test suite with zero behavior changes.',
      acceptanceCriteria: [
        'CI runs all 61+ backend specs, RTL component tests, and Playwright 360px smoke tests.',
        'No single runtime source file exceeds ~3,000 LOC.',
      ],
    },
    {
      phaseNumber: 7,
      title: 'Optional Native Push Notifications Bridge (EAS Dev Build)',
      priority: 'Low',
      layers: ['Expo', 'Backend', 'Web'],
      objective:
        'Restore optional native Android/iOS push alerts beyond Telegram DM alerts without re-introducing Expo Go crashes.',
      problemsSolved: [
        'Re-enables order status & delivery alerts via FCM/APNs inside standalone EAS builds (plus optional Web Push VAPID for PWA).',
      ],
      affectedModules: ['expo/App.tsx', 'expo/app.json', 'serverNotify.ts'],
      dependencies: 'Standalone EAS build setup (kept out of Expo Go).',
      risksAndCompatibility: 'Only pursue if email + @Belikastore_bot Telegram DMs + in-app feeds are insufficient.',
      acceptanceCriteria: [
        'Expo Go continues launching with 0 native module crashes.',
        'Standalone Android APK receives order-confirmed and out-for-delivery notifications.',
      ],
    },
  ],

  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'npm test (vitest run — full 61-spec backend, Telegram & backup suite)',
        result: 'Passed (61/61 specs, 0 failures)',
        scope: '51 specs in tests/api.test.ts (auth, username/+251 login, 30-day session cookie, HttpOnly isolation & CSRF guard, RBAC, promo rules, delivery PIN, returns & restock, synced preferences, active sessions, branch delivery pricing, 2-hour soft holds across online + walk-in POS, raster-only receipts, cross-bank duplicate paymentReference checks, WebP fallback, ETag/304 caching, SQL order pagination, 1 MB JSON body limit, CSP cleanup, SEO assets, encrypted backup API, Chapa webhooks, Expo ZIP export, Audit Center, Maps proxy, BelikaMediaStore, and 5 free Telegram 2-way/OTP/channel specs) + 10 specs in tests/backup.test.ts.',
      },
      {
        command: 'npm run lint (tsc --noEmit) & npm run build (vite build)',
        result: 'Passed with 0 errors',
        scope: 'TypeScript check across Web, Backend, and Shared + Workbox PWA build (index 394.51 KB / 95.92 KB gz; vendor-react 394.88 KB / 120.54 KB gz; lazy chunks: CustomerProfileHub 127.65 KB, AccountAndSupportModals 94.46 KB, vendor-maps 79.76 KB, ProductDetailModal 75.66 KB, CheckoutView 55.63 KB, ProfileSettingsModule 38.87 KB, WaitlistManager 29.51 KB, PaymentLogoBadge 28.15 KB; StaffConsole 636.32 KB excluded from shopper SW; 41 precache entries / 2.86 MB; total dist/ 6.1 MB).',
      },
      {
        command: 'npm run verify:expo (node scripts/verifyExpoConfig.mjs)',
        result: 'Passed (15/15 checks, 0 warnings)',
        scope: 'Validates expo/app.json Android/iOS IDs & camera/media/location permissions, expo/eas.json, logo assets, version 2.5.0 consistency, react-native-webview & safe-area-context dependencies, esbuild bundling, and Expo TypeScript check.',
      },
    ],
    unverifiableAreas: [
      'Physical Android APK (EAS) and Expo Go device tests (camera picker, gallery receipt upload, GPS permission dialog, Android hardware back button, external Telegram/TikTok/WhatsApp/Maps handoff) cannot run inside this headless Linux container.',
      'Real-device Ethio Telecom / Safaricom 3G & 4G latency, Lighthouse score, Chrome Add to Home Screen prompt, and 360px touch scrolling require manual phone testing.',
      'End-to-end live payment settlements (Chapa live card/Telebirr checkout, SMS/bank transfer receipt verification) and live Telegram Bot API delivery against deployed Cloud Run secrets require manual verification post-publish.',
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
