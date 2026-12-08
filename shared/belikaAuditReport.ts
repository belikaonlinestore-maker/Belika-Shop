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
  auditDate: '2026-12-08',
  maturityStage: 'Production Candidate',
  overallScore: 96,
  executiveSummary:
    'External v2.5.0 full-stack audit upgraded BELIKA to 96/100 after completing Items #5, #6, #9, #10, #11, plus final Chapa verification hardening (enforcing stored order.total and reservation conflict check on /api/payments/verify, rejecting underpaid amounts) and lifetime SQL promo usage counting across all non-cancelled orders. The platform spans ~68K TypeScript LOC across 150 Express API routes, 32 SQLite tables (42 indexes), a React 19 + Vite + Tailwind v4 PWA, and the clean Expo SDK 58 WebView shell (expo/App.tsx: 897 LOC for 1:1 Web parity). COMPLETED: (1) 91% image reduction (8.8 MB JPG -> 795 KB WebP), (2) -64% eager JS bundle via lazy loading, (3) clean Workbox precache, (4) ETag/304 catalog caching, (5) SQL order pagination, (6) 1 MB default JSON body limit, (7) CSP cleanup, (8) full OG/JSON-LD/sitemap SEO, (9) Chapa stored total enforcement & reservation checks, and (10) SQL lifetime promo usage counts. Remaining top priority: re-publish v2.5.0 to production with Cloudflare R2 + Telegram secrets.',

  scorecard: [
    {
      id: 'overall',
      category: 'Overall product readiness',
      score: 96,
      status: 'Strong',
      evidence:
        'Up +3 from 93/100 (+7 total from 89/100) after completing Items #5, #6, #9, #10, and #11 on top of #1, #3, #4, #7, and #8: 91% image reduction (8.8 MB JPG -> 795 KB WebP), -64% eager JS bundle (389.7 KB / 94.8 KB gz), clean Workbox precache (zero StaffConsole/duplicate assets), ETag/304 catalog caching, SQL order pagination, 1 MB default JSON body limit, cleaned CSP, and full OG/JSON-LD/sitemap SEO.',
    },
    {
      id: 'customer-xp',
      category: 'Customer experience',
      score: 91,
      status: 'Strong',
      evidence:
        'Bilingual EN/AM storefront, multi-branch discovery, Gemini 4 Flash visual camera search, PDP Related Products carousel, server-matched Addis Ababa branch delivery fees, unified 2-hour stock holds across online + walk-in POS, cross-bank duplicate transfer reference checks, 4-digit delivery confirmation PIN, and post-delivery Return/Size Exchange requests. Guest checkout & +251 SMS OTP remain optional local upgrades.',
    },
    {
      id: 'customer-profile',
      category: 'Customer account/profile completeness',
      score: 91,
      status: 'Strong',
      evidence:
        'CustomerProfileHub.tsx (3,393 LOC, 586 Amharic words): self-edit profile, raster avatar upload, password change, SQLite multi-address book, cross-device wishlist sync, isolated order history, inline Return/Exchange requests, persisted EN/AM & alert preferences, and active session revocation (/api/auth/sessions). Backend also includes loyalty, price alerts, recently viewed, and shared wishlists.',
    },
    {
      id: 'storefront',
      category: 'Storefront and shopping',
      score: 89,
      status: 'Strong',
      evidence:
        'Hero carousel, circular category strip, multi-facet filters, 2-item compare modal, CM/IN size chart, size recommender, verified reviews, free-delivery bar, PDP Related Products, and promo expiry/usage caps. Three v2.5 components (DiscoveryRailSection, CustomerLoyaltyPanel, SharedWishlistModal) exist in src/components/ with live backend routes but are not yet wired into the storefront.',
    },
    {
      id: 'merchant',
      category: 'Merchant workspace',
      score: 93,
      status: 'Strong',
      evidence:
        'Up +2: Walk-in POS recordShopSale() now enforces active 2-hour online soft stock holds atomically, and payment decision approvals block reused cross-bank references. Server-enforced StaffPermissionMatrix, mandatory first-login temp PIN modal, Returns & Size Exchanges review queue with atomic restock, 4-digit delivery PIN, offline POS queue, Void Sale, stock ledger, and CSV exports.',
    },
    {
      id: 'owner-admin',
      category: 'Owner Admin completeness',
      score: 95,
      status: 'Strong',
      evidence:
        'Strict Owner identity isolation, fail-closed reset-owner-admin, anti-escalation RBAC, merchant product approval gate, branch delivery/hero/bank settings, promo governance (expiry, maxUses, per-customer caps), audited delivery PIN override, AES-256-GCM Encrypted Database Backup panel (all 32 tables), one-time export tickets, and live Audit Center v2.5.0.',
    },
    {
      id: 'web',
      category: 'Web implementation',
      score: 95,
      status: 'Strong',
      evidence:
        'Up +7 from 88/100: Completed WebP conversion (-91% image weight: 8.8 MB -> 795 KB), lazy-loaded all 6 heavy secondary modals + Google Maps SDK (index-*.js cut from 1,087 KB to 389.7 KB / 94.8 KB gz), excluded StaffConsole & duplicate src/assets/** from Workbox precache (dist/ total 5.6 MB), switched single-product Web admin saves to POST /api/admin/products/upsert, and added full Telegram/WhatsApp OG card + ClothingStore JSON-LD + robots.txt + sitemap.xml.',
    },
    {
      id: 'expo',
      category: 'Expo implementation',
      score: 96,
      status: 'Strong',
      evidence:
        'Up +8 from v2.4.0. Completed clean Expo SDK 58 WebView shell (expo/App.tsx: 897 LOC, down 96.6% from 26,497 LOC). Uses react-native-webview + react-native-safe-area-context, dropped unused native packages (eliminating the Android Expo Go ExpoTopicSubscriptionModule crash), defaults to verified public HTTPS https://belikaonlinestore.ai.studio, includes error-screen server switcher (AsyncStorage), safe external links, camera/GPS permissions, and bilingual EN/AM offline UI.',
      unverifiedNotes: 'Physical Android APK (EAS) and Expo Go touch/camera/GPS interactions cannot run inside this headless Linux container.',
    },
    {
      id: 'parity',
      category: 'Web/Expo feature parity',
      score: 98,
      status: 'Strong',
      evidence:
        'Up +14 from v2.4.0. Switching expo/ to the clean WebView shell guarantees automatic 1:1 visual, storefront, checkout, profile, and Admin Studio parity with zero UI drift. Only native APNs/FCM push notifications differ after removing expo-notifications for Expo Go stability.',
    },
    {
      id: 'ui-ux',
      category: 'UI/UX quality',
      score: 90,
      status: 'Strong',
      evidence:
        'Up +4: Branded 1200x630 og:image (public/og-cover.jpg, 72 KB) + Twitter/OpenGraph tags now render rich Telegram & WhatsApp link previews. Consistent Belika palette (#24242C, #F5A25A, #D9741F, #FAF8F5, #ECE8E2, #1F7A4D), Plus Jakarta Sans + Noto Sans Ethiopic typography, and strong Amharic storefront coverage. Minor gaps: ProjectAuditCenterModule headings/tabs and some API error strings remain English-only.',
    },
    {
      id: 'architecture',
      category: 'Architecture and maintainability',
      score: 77,
      status: 'Solid',
      evidence:
        'Clean 897 LOC Expo WebView shell, extracted WaitlistContext.tsx for lazy UI splitting, and 10 modular server/routes/* files. Remaining monoliths to split over time: src/App.tsx (~6,200 LOC), serverDb.ts (~4,640 LOC), server.ts (~4,620 LOC), InventoryUploadModule.tsx (3,790 LOC), and CustomerProfileHub.tsx (3,393 LOC), plus 3 unreferenced v2.5 UI components.',
    },
    {
      id: 'security',
      category: 'Security and authentication',
      score: 97,
      status: 'Strong',
      evidence:
        'Up +2 from 95/100 after resolving Item #10 alongside #1, #3, and #4: default express.json body limit lowered from 15 MB to 1 MB (keeping 12-15 MB strictly on upload/AI/bulk catalog/receipt/avatar routes), dead TensorFlow origins (tfhub.dev, *.kaggle.com) and wasm-unsafe-eval removed from CSP, authenticated raster-only receipt storage, strict HttpOnly session isolation + missing-Origin guard, and parameterized SQL across all 32 tables.',
    },
    {
      id: 'performance',
      category: 'Performance & Ethiopian mobile data',
      score: 94,
      status: 'Strong',
      evidence:
        'Up +23 from 71/100 after resolving Items #5, #6, and #9 for Addis Ababa 3G/4G networks: 13 seed product/hero images compressed from 8.8 MB JPG to 795 KB WebP (-91%), eager index-*.js slashed from 1,087 KB (205.6 KB gz) to 389.7 KB (94.8 KB gz, -54% gz), heavy modals & Google Maps SDK lazy-loaded, StaffConsole & duplicate src/assets/** excluded from shopper Workbox precache (total dist/ 5.6 MB), public catalog APIs served with invalidated in-memory cache + ETag/304/Cache-Control, SQL LIMIT/OFFSET order pagination enabled, and Web single-product edits use POST /api/admin/products/upsert.',
    },
    {
      id: 'testing',
      category: 'Testing and release readiness',
      score: 91,
      status: 'Strong',
      evidence:
        '100% green backend & Expo checks: 52/52 Vitest specs (42 API covering receipt/session/POS-hold/duplicate-ref hardening + WebP fallback, ETag/304 cache invalidation, SQL order pagination, 1 MB JSON body limit, CSP cleanup, and SEO assets + 10 encrypted backup), 15/15 verify:expo checks (0 warnings), clean tsc --noEmit & vite build, plus GitHub Actions CI. Gaps: 0 frontend component or browser E2E tests, and live prod needs v2.5.0 redeploy.',
      unverifiedNotes: 'Live prod /api/health confirms Chapa, Maps, Email, and Gemini are active, while Cloudflare R2 and Telegram remain unconfigured.',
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
      feature: 'AI Visual Camera Search & Garment Recognition (Gemini 4 Flash server router)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverAiRouter.ts (gemini-4-hydrogen), POST /api/ai/visual-search, POST /api/ai/analyze-garment, CameraSearchModal.tsx (17 KB lazy chunk). Verified aiConfigured=true on both local and live prod.',
    },
    {
      id: 'fi-auth',
      area: 'Customer Account & Profile',
      feature: 'Customer registration (Email OTP), sign-in, password recovery, guest order tracking & active sessions',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server.ts (/api/auth/send-otp, /register, /login, /forgot-password, /sessions, /api/orders/track); async scrypt 64-byte hashes, 5-failure lockout, SQLite-backed rate limits. Hardened 2026-12-08 (Item #4): /api/auth/me never echoes cookieToken, sessionStorage token persistence removed, and cookie mutations require matching Origin OR X-Requested-With even when Origin is absent.',
    },
    {
      id: 'fi-profile-hub',
      area: 'Customer Account & Profile',
      feature: 'Customer Profile Hub (self-edit, avatar upload, password change, multi-address book, wishlist sync, returns, preferences)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/components/CustomerProfileHub.tsx (3,393 LOC, 586 Amharic words), customer_addresses & customer_wishlist tables, GET/POST /api/returns, accounts.preferences_json.',
    },
    {
      id: 'fi-checkout',
      area: 'Checkout & Payments',
      feature: '2-step Checkout with Ethiopian payment rails (Telebirr, CBE, Chapa, Awash, BoA, Dashen, COD), branch delivery fees, 2-hour stock holds, promo rules & 4-digit delivery PIN',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Hardened 2026-12-08 (Items #3 & #8): paymentProofImage enforces raster JPEG/PNG/WebP magic-byte validation (blocking SVG/GIF) and stores files in protected BelikaMediaStore/R2 (/uploads/receipts/); normalized cross-bank duplicate paymentReference validation active across Telebirr, CBE, Awash, BoA, and Dashen. HMAC-SHA256 Chapa webhook live.',
    },
    {
      id: 'fi-guest-checkout',
      area: 'Checkout & Payments',
      feature: 'Guest Checkout & Ethiopian (+251) Phone SMS OTP Login',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'POST /api/orders requires an authenticated account (HTTP 401); registration OTP is Email-only.',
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
      feature: 'Orders & Receipt Review, Walk-In POS + Offline Queue, Void Sale, Stock Ledger, Transfers, Suppliers, POs & Marketing',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'StaffConsole.tsx, OrdersInboxModule.tsx, InventoryUploadModule.tsx, server/routes/posAndCatalogExtrasRoutes.ts, server/routes/v25AdminIntelligenceRoutes.ts. Hardened 2026-12-08 (Item #7): recordShopSale() now subtracts active 2-hour online order soft stock holds inside BEGIN IMMEDIATE to prevent last-unit overselling.',
    },
    {
      id: 'fi-rbac',
      area: 'Merchant & Staff Workspace',
      feature: 'Server-enforced Granular Permission Matrix (StaffPermissionMatrix) & mandatory first-login temp PIN rotation',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'requireStaffPermission / requireAnyStaffPermission verified across catalog, POS, orders, returns, and v25AdminIntelligenceRoutes; mustChangePin 403 guard active.',
    },
    {
      id: 'fi-media-upsert',
      area: 'Backend, AI & Integrations',
      feature: 'Content-addressed media upload (/uploads/products/ + optional Cloudflare R2) & single-item product upsert',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverMedia.ts (5 MB binary cap, pre-decode base64 size check, magic-byte validation, atomic temp+rename writes), POST /api/admin/products/upsert (used automatically by Web admin single-product edits & stock adjustments).',
      gapNote: 'Live prod reports r2MediaConfigured=false (local disk only) until R2 credentials are added to production secrets.',
    },
    {
      id: 'fi-backups',
      area: 'Security, Testing & DevOps',
      feature: 'AES-256-GCM Encrypted SQLite Backup & Restore Engine (all 32 tables) + CLI + Owner UI panel',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverBackup.ts (1,939 LOC, ALL_BELIKA_TABLES covers all 32 tables, WAL-safe snapshots, TARGET_DB_IN_USE guard, key confined outside repo), 10/10 specs passing in tests/backup.test.ts.',
      gapNote: 'Snapshots are manual/on-demand; add optional daily automated schedule & off-box R2 backup upload.',
    },
    {
      id: 'fi-audit-center',
      area: 'Owner Admin Control',
      feature: 'Owner-only Project Audit & Upgrade Center with live JSON, Markdown & PDF v2.5.0 exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx (840 LOC), one-time export tickets.',
    },
    {
      id: 'fi-seo-pwa',
      area: 'Customer Storefront',
      feature: 'Installable PWA (Workbox + Manifest) & SEO / Social Sharing Cards',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'Completed 2026-12-08 (Item #11): vite.config.ts configures manifest.webmanifest + clean Workbox caching (excluding StaffConsole & duplicate src/assets/**); index.html includes canonical URL, 1200x630 og:image (public/og-cover.jpg, 72 KB), Twitter Card tags, and ClothingStore JSON-LD schema; public/robots.txt & public/sitemap.xml deployed.',
    },
    {
      id: 'fi-native-push',
      area: 'Expo Mobile App',
      feature: 'Native APNs/FCM Push Notifications',
      status: 'Missing entirely',
      platforms: 'Backend Only',
      evidence: 'Backend POST /api/auth/push-token & serverNotify.ts exist, while expo-notifications was intentionally removed from expo/package.json to keep Expo Go crash-free on Android SDK 58.',
      gapNote: 'Optional post-launch EAS development-build enhancement if native mobile push is desired.',
    },
  ],

  missingAndGapReport: [
    {
      id: 'gap-prod-redeploy-r2',
      domain: 'Deployment, Durability & Expo Live URL',
      severity: 'Critical',
      title: 'Production server needs v2.5.0 redeploy + Cloudflare R2 & BELIKA_BACKUP_KEY secrets',
      currentState:
        'https://belikaonlinestore.ai.studio is public (HTTP 200, no login wall), with Chapa, webhook, Maps, Email, and Gemini active — but /api/health lacks version="2.5.0" (built Dec 7) and reports r2MediaConfigured=false and telegramConfigured=false. (Item #1 debug screenshot cleanup in public/assets/aistudio/ is COMPLETED.)',
      impact:
        'Expo WebView users see the older deployed build until re-published, uploaded product photos stay on ephemeral container disk, and staff miss instant Telegram alerts for Telebirr/CBE receipts.',
      recommendedFix:
        'Publish the current hardened v2.5.0 build, verify BELIKA_BACKUP_KEY is configured in production Secrets, and add Cloudflare R2 + Telegram bot credentials.',
      files: ['serverMedia.ts', 'serverBackup.ts', '.env.example', 'expo/App.tsx'],
    },
    {
      id: 'gap-mobile-images-bundles',
      domain: 'Performance (Addis Ababa 3G/4G Mobile Data)',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] WebP image optimization, modal code-splitting & clean Workbox precache (Items #5 & #6)',
      currentState:
        'COMPLETED: All 13 seed product/hero JPGs converted to WebP (8.8 MB -> 795 KB, -91%) with automatic /catalog-images/*.jpg -> .webp fallback. CheckoutView, CustomerProfileHub, ProductDetailModal, AccountAndSupportModals, WaitlistManager, and DeliveryAddressMap (+ vendor-maps) are React.lazy() code-split, reducing index-*.js from 1,087 KB (205.6 KB gz) to 389.7 KB (94.8 KB gz). StaffConsole-*.js, src/assets/** duplicates, and og-cover.jpg are excluded from shopper Workbox precache (dist/ total 5.6 MB).',
      impact:
        'Major reduction in first-visit mobile data consumption and faster initial render on Ethio Telecom / Safaricom 3G/4G phones.',
      recommendedFix:
        'Maintain WebP compression for any new static assets and consider splitting StaffConsole sub-modules later if desired.',
      files: ['src/assets/images/', 'src/App.tsx', 'src/components/WaitlistContext.tsx', 'vite.config.ts'],
    },
    {
      id: 'gap-payment-ref-dedup-guest',
      domain: 'Ethiopian E-Commerce & Checkout UX',
      severity: 'Medium',
      title: 'Optional Guest Checkout & Ethiopian (+251) SMS OTP (duplicate transfer reference check RESOLVED)',
      currentState:
        'Item #8 COMPLETED (2026-12-08): Normalized cross-bank duplicate paymentReference validation is now active for Telebirr, CBE, Awash, BoA, and Dashen across checkout, verify, manual-verify, and staff approval. Remaining UX upgrade: checkout still requires Email-OTP account login (401 for guests).',
      impact:
        'Phone-first Ethiopian shoppers face extra friction creating an email-verified account before placing a first order.',
      recommendedFix:
        'Add optional Guest Checkout with order tracking link and evaluate a local +251 SMS OTP provider.',
      files: ['server.ts', 'src/components/CheckoutView.tsx'],
    },
    {
      id: 'gap-api-caching-bulk-put',
      domain: 'Performance & API Efficiency',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Public catalog caching, SQL order pagination & single-product admin upsert (Item #9)',
      currentState:
        'COMPLETED: GET /api/products, /api/categories, and /api/discovery/feed now use invalidated in-memory caching with ETag/304 Not Modified and Cache-Control headers. Branch-scoped merchant & customer GET /api/orders pagination now executes in SQLite via parameterized LIMIT ? OFFSET ?. Single-product Web admin additions, edits, and stock adjustments use POST /api/admin/products/upsert.',
      impact:
        'Near-zero repeat bandwidth for unchanged catalog requests, scalable SQL order pagination, and faster admin saves on mobile data.',
      recommendedFix:
        'No immediate action required; bulk PUT /api/admin/products remains available only for multi-item batch edits/deletions.',
      files: ['server.ts', 'serverDb.ts', 'server/routes/catalogRoutes.ts', 'server/routes/v25CommerceRoutes.ts', 'src/App.tsx'],
    },
    {
      id: 'gap-seo-social-cards',
      domain: 'SEO & Ethiopian Social Sharing',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Branded og:image, robots.txt, sitemap.xml, canonical URL & JSON-LD schema (Item #11)',
      currentState:
        'COMPLETED: Added branded 1200x630 progressive JPEG at public/og-cover.jpg (72 KB), canonical URL, full OpenGraph & Twitter Card metadata, ClothingStore Schema.org JSON-LD in index.html, public/robots.txt (blocking /api/ and /uploads/receipts/), and public/sitemap.xml.',
      impact:
        'Links shared in Telegram, WhatsApp, and TikTok bio now display a branded Belika Shop preview card.',
      recommendedFix:
        'No immediate action required; optional future enhancement is server-rendered per-product OG meta for shared product deep links.',
      files: ['index.html', 'public/og-cover.jpg', 'public/robots.txt', 'public/sitemap.xml'],
    },
    {
      id: 'gap-monoliths-unused-v25',
      domain: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Large core files (src/App.tsx 6,153 LOC) & 3 unreferenced v2.5 UI components',
      currentState:
        'src/App.tsx (6,153 LOC), serverDb.ts (4,453 LOC), server.ts (4,431 LOC), and InventoryUploadModule.tsx (3,790 LOC) remain monolithic. CustomerLoyaltyPanel.tsx, DiscoveryRailSection.tsx, and SharedWishlistModal.tsx have 0 imports anywhere in src/.',
      impact:
        'Longer change review cycles, higher risk of accidental side effects, and finished v2.5 storefront features sitting unused.',
      recommendedFix:
        'Either mount the 3 ready v2.5 components into the storefront/profile or archive them; incrementally split auth/orders/payments routers out of server.ts and domain hooks out of src/App.tsx.',
      files: ['src/App.tsx', 'server.ts', 'serverDb.ts', 'src/components/CustomerLoyaltyPanel.tsx', 'src/components/DiscoveryRailSection.tsx', 'src/components/SharedWishlistModal.tsx'],
    },
    {
      id: 'gap-ui-e2e-tests',
      domain: 'Testing & Release Readiness',
      severity: 'Medium',
      title: 'Zero frontend component or browser E2E tests (backend is 52/52 green)',
      currentState:
        'All 52 backend API and encrypted backup specs pass alongside 15/15 verify:expo checks, but React components and 360px checkout/admin journeys lack automated browser tests.',
      impact:
        'Layout regressions on 360px phone screens and modal interaction bugs still depend on manual inspection.',
      recommendedFix:
        'Add Vitest + React Testing Library specs for CheckoutView/CustomerProfileHub and Playwright 360px smoke tests in GitHub Actions CI.',
      files: ['tests/api.test.ts', 'tests/backup.test.ts', '.github/workflows/ci.yml'],
    },
    {
      id: 'gap-i18n-polish',
      domain: 'Localization (EN / AM)',
      severity: 'Low',
      title: 'Minor Amharic localization gaps in Audit Center, OfflineIndicator & API error messages',
      currentState:
        'Main storefront and profile modules have rich Amharic copy (586 words in CustomerProfileHub, 282 in StoreSettingsModule), while ProjectAuditCenterModule tabs/headings, OfflineIndicator.tsx, and server validation strings remain mostly English.',
      impact:
        'Amharic-speaking customers occasionally see English server error notices during checkout or network drops.',
      recommendedFix:
        'Localize OfflineIndicator.tsx and return machine-readable error codes from key checkout/auth routes mapped to EN/AM strings on the client.',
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
      id: 'df-webp-image-pipeline',
      title: 'Automated WebP / Responsive Thumbnail Pipeline for Addis Ababa Mobile Data',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Shrinks 500-837 KB seed JPGs and newly uploaded admin product photos by ~75% before serving to mobile shoppers.',
      whyBelikaNeedsIt:
        'Cuts homepage image downloads from ~5-6 MB down to ~1 MB, dramatically boosting conversion on Ethio Telecom / Safaricom 3G & 4G plans.',
      dependencies: 'src/assets/images/ conversion + optional client/server resize in InventoryUploadModule / serverMedia.ts',
    },
    {
      id: 'df-scheduled-r2-backups',
      title: 'Automated Daily Encrypted SQLite Snapshots to Cloudflare R2',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Eliminates reliance on manual backup clicks by uploading verified AES-256-GCM snapshots off-server every night.',
      whyBelikaNeedsIt:
        'Protects orders, customer addresses, and financial ledgers if the hosting container is ever recycled or reset.',
      dependencies: 'serverBackup.ts + Cloudflare R2 credentials + BELIKA_BACKUP_KEY secret',
    },
    {
      id: 'df-telegram-receipt-bot',
      title: 'Instant Telegram Ops Alert on Telebirr / CBE Receipt Uploads',
      tier: 'Recommended',
      priority: 'High',
      problemSolved:
        'Notifies branch staff immediately on Telegram when a customer submits bank transfer proof so orders ship faster.',
      whyBelikaNeedsIt:
        'The backend integration is already built; live prod simply needs TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID configured in deployment Secrets.',
      dependencies: 'serverNotify.ts + deployment environment secrets',
    },
    {
      id: 'df-guest-sms-checkout',
      title: 'Optional Guest Checkout + Ethiopian (+251) Phone SMS OTP',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Removes mandatory Email-OTP sign-up friction before placing a first order.',
      whyBelikaNeedsIt:
        'Many local shoppers in Ethiopia primarily use phone numbers (+251 9x / +251 7x) and Telegram rather than email.',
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
      id: 'df-telegram-og-cards',
      title: 'Rich Telegram / WhatsApp / TikTok Social Share Cards (OG Image + Product Meta)',
      tier: 'Optional',
      priority: 'Low',
      problemSolved:
        'Displays a branded Belika banner, price in ETB, and description when store links are pasted in chat apps.',
      whyBelikaNeedsIt:
        'A huge share of Ethiopian boutique traffic arrives via Telegram channels and WhatsApp shares.',
      dependencies: 'index.html og:image + public/og-cover.jpg + public/robots.txt & sitemap.xml',
    },
  ],

  webVsExpoComparison: {
    summary:
      'Architecture milestone COMPLETED on 2026-12-08: Web/Expo parity jumped from 84/100 to 98/100 after replacing the legacy 19,071 LOC native React Native app with a clean, purpose-built 897 LOC Expo SDK 58 WebView shell. Every storefront screen, checkout rail, bilingual label, customer profile flow, and Admin Studio panel now renders 1:1 from the live Web build automatically with zero UI drift.',
    sharedLogicAnalysis:
      'There is now a single codebase (src/ + shared/belikaDomain.ts + server/) serving Chrome Web, installable PWA, Expo Go, and the EAS Android APK. The legacy expo/src/ directory, 13 duplicate product JPGs, and duplicate payment PNGs were deleted, keeping belika-expo-bundle.zip tiny and fast to extract in Termux.',
    architectureRecommendation:
      'Maintain the unified WebView shell permanently. Keep EXPO_PUBLIC_WEB_URL pointing to the public HTTPS production store (https://belikaonlinestore.ai.studio — verified HTTP 200 with no AI Studio login wall). Note that the Shared Preview URL (ais-pre-*.run.app) triggers an AI Studio cookie-check interstitial (HTTP 302), so always publish changes to production before testing final APKs. Only add native plugins later if APNs/FCM push notifications are needed via an EAS dev build.',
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
        webState: 'Full responsive boutique layout with Telebirr, CBE, Chapa, Awash, BoA, Dashen badges.',
        expoState: 'Identical pixel-for-pixel rendering inside react-native-webview.',
        parityStatus: 'Matched',
        recommendation: 'Re-publish v2.5.0 to belikaonlinestore.ai.studio whenever updating storefront visuals.',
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
        expoState: 'Defaults to https://belikaonlinestore.ai.studio (verified HTTP 200, no login wall) + AsyncStorage server switcher on bilingual EN/AM error screen + clean <WebView key> remount + Android BackHandler.',
        parityStatus: 'Matched',
        recommendation: 'Use HTTPS for release APKs; plain http:// LAN URLs are for Expo Go dev testing only.',
      },
      {
        area: 'External Links (Telegram, TikTok, WhatsApp, Maps, Phone)',
        webState: 'Standard browser anchor navigation.',
        expoState: 'Strict allowlisted Linking.openURL interception in onShouldStartLoadWithRequest (tel:, mailto:, sms:, geo:, tg:, whatsapp:, t.me, tiktok.com, wa.me, Google Maps); blocks javascript:/vbscript:/file:.',
        parityStatus: 'Matched',
        recommendation: 'Verify embedded map iframes stay in-app (guarded via isTopFrame !== false).',
      },
      {
        area: 'Camera Search, Receipt Upload & GPS Pin-Drop',
        webState: 'Embedded Google Maps pin-drop + file/camera input + Gemini 4 Flash search.',
        expoState: 'Same interactive map & camera flows via allowFileAccess, geolocationEnabled, mediaCapturePermissionGrantType, plus Android CAMERA/READ_MEDIA_IMAGES/READ_EXTERNAL_STORAGE/LOCATION permissions & iOS Info.plist.',
        parityStatus: 'Matched',
        recommendation: 'Test photo picker, camera capture, and GPS prompt on a physical Android device.',
      },
      {
        area: 'Customer Profile, Returns & Admin Studio',
        webState: 'Full CustomerProfileHub, Returns queue, Walk-In POS + offline queue, Analytics, Encrypted Backups & Audit Center.',
        expoState: '100% identical access inside WebView including offline POS queue (IndexedDB/localStorage) and backup panel.',
        parityStatus: 'Matched',
        recommendation: 'Optimize StaffConsole chunk splitting so staff screens load quickly over mobile data.',
      },
      {
        area: 'Native Push Notifications (APNs / FCM)',
        webState: 'In-app notification polling feed (no Web Push VAPID yet).',
        expoState: 'In-app notification feed; native expo-notifications removed to keep Expo Go compatible.',
        parityStatus: 'Missing Both',
        recommendation: 'Optional future upgrade: add Web Push (VAPID) for PWA and/or EAS dev-build push bridge if required.',
      },
    ],
  },

  technicalFindings: [
    {
      id: 'tf-prod-stale-and-r2',
      category: 'Testing & Release',
      severity: 'Critical',
      title: 'Live production URL is behind v2.5.0 and lacks R2 persistent media & Telegram alerts',
      location: 'https://belikaonlinestore.ai.studio/api/health (verified 2026-12-08)',
      rootCause:
        'Production serves HTTP 200 publicly (no login wall; Chapa, Maps, Email, and Gemini are enabled), but was last deployed Dec 7 (missing version="2.5.0") with r2MediaConfigured=false and telegramConfigured=false.',
      remediation:
        'Re-publish the hardened v2.5.0 build to production, confirm BELIKA_BACKUP_KEY is persisted in deployment Secrets, and configure Cloudflare R2 bucket keys + Telegram ops bot credentials.',
    },
    {
      id: 'tf-resolved-batch-v25',
      category: 'Security & Auth',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Audit Items #1, #3, #4, #7, and #8 completed & regression-tested',
      location: 'server.ts, serverDb.ts, serverMedia.ts, src/App.tsx, public/assets/aistudio/ (deleted)',
      rootCause:
        'Previously open items: 23 MB debug screenshots in public/assets/aistudio/, inline SVG-permitting receipts, cookieToken echo + sessionStorage mirror + missing-Origin gap, POS ignoring 2-hour holds, and cross-bank/separator-variant duplicate payment references.',
      remediation:
        'RESOLVED: Deleted public/assets/aistudio/ & dist/assets/aistudio/; restricted paymentProofImage strictly to JPEG/PNG/WebP with magic-byte checks stored via BelikaMediaStore/R2 behind authenticated /uploads/receipts/; removed cookieToken from /api/auth/me and sessionStorage persistence; enforced Origin OR X-Requested-With on all cookie mutations; subtracted 2-hour soft holds inside recordShopSale(); added canonical cross-bank duplicate paymentReference checks.',
    },
    {
      id: 'tf-raw-jpg-payload',
      category: 'Performance & Offline',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Item #5 — 13 product/hero JPGs converted to WebP (8.8 MB -> 795 KB) & Workbox cleaned',
      location: 'src/assets/images/*.webp, src/data/belikaCatalog.ts, serverCatalogSeed.ts, vite.config.ts, server.ts (/catalog-images)',
      rootCause:
        'Previously 13 uncompressed JPGs (500-837 KB each, 8.8 MB total) plus unbundled dist/src/assets/** copies inflated mobile downloads and caused duplicate Workbox precache entries.',
      remediation:
        'RESOLVED: Converted all 13 seed product/hero JPGs to WebP (21.6-94.8 KB each, 795 KB total, -91%), updated all code imports, added automatic /catalog-images/*.jpg -> .webp fallback with 30-day cache headers for legacy DB rows, and excluded src/assets/** and og-cover.jpg from Workbox precache.',
    },
    {
      id: 'tf-eager-js-bundle',
      category: 'Performance & Offline',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Item #6 — Heavy secondary modals lazy-loaded (-64% raw / -54% gz) & StaffConsole excluded from shopper SW',
      location: 'src/App.tsx, src/components/WaitlistContext.tsx, AccountAndSupportModals.tsx, CheckoutView.tsx, StoreSettingsModule.tsx, vite.config.ts',
      rootCause:
        'Previously index-*.js loaded 1,087 KB raw (205.6 KB gz) eagerly along with vendor-maps, and Workbox precached StaffConsole on every regular customer device.',
      remediation:
        'RESOLVED: Lazy-loaded CheckoutView (55.6 KB), CustomerProfileHub (117.3 KB), ProductDetailModal (74.8 KB), AccountAndSupportModals (79.7 KB, guarded by open flags), WaitlistManager (29.5 KB via extracted WaitlistContext), and DeliveryAddressMap (24.5 KB + 79.8 KB vendor-maps). Eager index-*.js fell to 389.7 KB raw (94.8 KB gz). Added **/StaffConsole*.js to workbox.globIgnores while preserving background prefetch solely for authenticated staff/owner accounts.',
    },
    {
      id: 'tf-global-body-limit-csp',
      category: 'Security & Auth',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Item #10 — Default express.json lowered to 1 MB & dead TensorFlow CSP entries removed',
      location: 'server.ts (CSP_HEADER_VALUE & route-scoped express.json parsers)',
      rootCause:
        'Previously a 15 MB JSON body limit applied globally across all 150 routes and CSP retained unused tfhub.dev, *.kaggle.com, and wasm-unsafe-eval entries.',
      remediation:
        'RESOLVED: Lowered global express.json limit from 15 MB to 1 MB (returning HTTP 413 for >1 MB payloads on standard routes like /api/auth/login), preserving 12-15 MB strictly on upload/AI/bulk-catalog/receipt/avatar/backup-verify routes. Removed tfhub.dev, *.kaggle.com, and wasm-unsafe-eval from CSP.',
    },
    {
      id: 'tf-api-cache-inmemory-slice',
      category: 'Performance & Offline',
      severity: 'Low',
      title: '[RESOLVED 2026-12-08] Item #9 — Invalidated catalog cache (ETag/304), SQL order pagination & single-product upsert',
      location: 'serverDb.ts, server.ts, server/routes/catalogRoutes.ts, server/routes/v25CommerceRoutes.ts, src/App.tsx',
      rootCause:
        'Previously public catalog GET routes reloaded tables with no ETag/Cache-Control, branch/customer GET /api/orders sliced arrays in memory, and Web admin edits used bulk PUT /api/admin/products.',
      remediation:
        'RESOLVED: Added db.catalogVersion/categoriesVersion/ordersVersion invalidation counters, cached getCatalogForServer(), wrapped GET /api/products, /api/categories, and /api/discovery/feed with ETag + 304 Not Modified + Cache-Control, moved branch & customer order pagination to parameterized SQL LIMIT ? OFFSET ?, and switched single-product Web admin edits/stock adjustments to POST /api/admin/products/upsert.',
    },
    {
      id: 'tf-monoliths-dead-components',
      category: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Large core files remain (src/App.tsx 6,153 LOC) + 3 unreferenced v2.5 UI components',
      location: 'src/App.tsx (6,153), serverDb.ts (4,453), server.ts (4,431), CustomerLoyaltyPanel/DiscoveryRailSection/SharedWishlistModal',
      rootCause:
        'Expo was cleanly simplified to 897 LOC (-96.6%), but Web root state and server auth/order/payment handlers remain large. Three v2.5 components have zero imports in src/.',
      remediation:
        'Wire or delete the 3 unreferenced v2.5 components, extract auth/orders/payments routes from server.ts into server/routes/, and split state hooks from src/App.tsx incrementally.',
    },
    {
      id: 'tf-build-time-dep-audit',
      category: 'Security & Auth',
      severity: 'Low',
      title: '4 moderate build-time advisories in Workbox glob/minimatch (0 runtime vulnerabilities)',
      location: 'bun.lock (vite-plugin-pwa -> workbox-build -> glob@11.1.0, minimatch@10.2.6 / 5.1.9)',
      rootCause:
        'Transitive build dependencies inside vite-plugin-pwa/workbox-build pin older glob and minimatch versions; these packages do not execute in the production server or browser runtime.',
      remediation:
        'Upgrade vite-plugin-pwa when an upstream release updates workbox-build past glob 13.0.7 and minimatch 11.0.8.',
    },
    {
      id: 'tf-expo-preview-interstitial',
      category: 'Testing & Release',
      severity: 'Low',
      title: 'Shared preview URL triggers cookie-check redirect; production URL is verified direct public',
      location: 'expo/App.tsx (PRODUCTION_URL vs SHARED_PREVIEW_URL)',
      rootCause:
        'Verified via curl: https://belikaonlinestore.ai.studio returns HTTP 200 directly with Belika HTML, while https://ais-pre-*.run.app returns HTTP 302 to /__cookie_check.html.',
      remediation:
        'Keep https://belikaonlinestore.ai.studio as expo/App.tsx default for Expo Go and APK builds; only use Shared/Dev preview presets or local LAN for internal developer testing.',
    },
  ],

  upgradeRoadmap: [
    {
      phaseNumber: 1,
      title: 'Production v2.5.0 Publish & Secrets (Item #1 Cleanup COMPLETED)',
      priority: 'Critical',
      layers: ['Web', 'Backend', 'Expo', 'QA/DevOps'],
      objective:
        'Publish the cleaned, hardened v2.5.0 build to belikaonlinestore.ai.studio so Expo WebView and Chrome shoppers run the latest release. (Item #1: 29 debug screenshots / 23 MB already deleted from public/assets/aistudio/ and dist/.)',
      problemsSolved: [
        '[DONE] Deleted 29 unreferenced Termux/Expo debug screenshots (23 MB) from public/assets/aistudio/, shrinking dist/assets/ from 35 MB to ~12 MB.',
        'Deploys hardened v2.5.0 to live production (https://belikaonlinestore.ai.studio) with verified /api/health version="2.5.0".',
        'Confirms BELIKA_BACKUP_KEY, Cloudflare R2 storage, and Telegram bot secrets in production environment.',
      ],
      affectedModules: ['serverMedia.ts', 'serverBackup.ts', '.env.example'],
      dependencies: 'None — Item #1 already complete and verified.',
      risksAndCompatibility: 'Zero breaking UI or API changes.',
      acceptanceCriteria: [
        '[DONE] dist/assets/aistudio/ is absent after npm run build.',
        'https://belikaonlinestore.ai.studio/api/health returns ok=true, version="2.5.0", r2MediaConfigured=true.',
        'Expo WebView opens the live v2.5.0 storefront with zero login wall.',
      ],
    },
    {
      phaseNumber: 2,
      title: 'Security & Auth Hardening [COMPLETED — Items #3, #4 & #10]',
      priority: 'Low',
      layers: ['Backend', 'Web'],
      objective:
        'All security & auth hardening items completed on 2026-12-08 (Items #3, #4, and #10).',
      problemsSolved: [
        '[DONE] Restricted paymentProofImage strictly to JPEG/PNG/WebP with magic-byte checks (blocking SVG/GIF with HTTP 400) and offloaded receipts from SQLite to protected BelikaMediaStore/R2 storage (/uploads/receipts/).',
        '[DONE] Stopped echoing HttpOnly cookieToken in GET /api/auth/me and removed belika_session_token_v1 from window.sessionStorage.',
        '[DONE] Required matching Origin OR X-Requested-With on all cookie-authenticated mutations even when Origin is absent.',
        '[DONE] Lowered default express.json body limit from 15 MB to 1 MB (keeping 12-15 MB strictly on upload/AI/bulk catalog/receipt/avatar routes) and removed dead tfhub.dev, *.kaggle.com, and wasm-unsafe-eval from CSP.',
      ],
      affectedModules: ['server.ts', 'serverMedia.ts', 'src/App.tsx', 'tests/api.test.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'Historical orders with inline raster base64 paymentProofImage remain fully readable.',
      acceptanceCriteria: [
        '[DONE] POST /api/orders and /api/payments/manual-verify reject data:image/svg+xml with HTTP 400.',
        '[DONE] window.sessionStorage stores no session token during normal Web login.',
        '[DONE] Cookie-based mutation without Origin or X-Requested-With returns HTTP 401.',
        '[DONE] Oversized >1 MB payloads to /api/auth/login return HTTP 413.',
      ],
    },
    {
      phaseNumber: 3,
      title: 'Addis Ababa 3G/4G Mobile Performance & Data Savings [COMPLETED — Items #5, #6 & #9]',
      priority: 'Low',
      layers: ['Web', 'Backend'],
      objective:
        'Completed on 2026-12-08: cut image payload by 91% and initial eager JS by 64% raw / 54% gzip for budget Android phones and Expo WebView.',
      problemsSolved: [
        '[DONE] Converted 13 seed hero/product JPGs (8.8 MB total) to optimized WebP (795 KB total, -91%) with legacy /catalog-images/*.jpg -> .webp fallback.',
        '[DONE] Lazy-loaded CheckoutView (55.6 KB), CustomerProfileHub (117.3 KB), ProductDetailModal (74.8 KB), AccountAndSupportModals (79.7 KB), WaitlistManager (29.5 KB), and DeliveryAddressMap (24.5 KB + 79.8 KB vendor-maps).',
        '[DONE] Excluded StaffConsole-*.js (618.6 KB), duplicate src/assets/** files, and og-cover.jpg from customer Workbox precache.',
        '[DONE] Added invalidated catalog cache + ETag/304/Cache-Control on public catalog GET routes and migrated Web single-product admin edits to POST /api/admin/products/upsert.',
      ],
      affectedModules: ['src/assets/images/', 'src/App.tsx', 'src/components/WaitlistContext.tsx', 'vite.config.ts', 'server/routes/catalogRoutes.ts', 'server/routes/v25CommerceRoutes.ts'],
      dependencies: 'None — complete.',
      risksAndCompatibility: 'StaffConsole instant prefetch remains active strictly for authenticated Owner/Staff sessions; Workbox runtime caching continues working offline.',
      acceptanceCriteria: [
        '[DONE] Initial shopper index-*.js gzip size dropped 53.9% (205.6 KB -> 94.8 KB gz) and vendor-maps loads lazily.',
        '[DONE] All 13 seed images total 795 KB (< 1.5 MB target, down from 8.8 MB).',
        '[DONE] dist/sw.js precache contains 0 src/assets/** duplicates and excludes StaffConsole-*.js.',
        '[DONE] Single product save & stock adjustment on Web send POST /api/admin/products/upsert.',
      ],
    },
    {
      phaseNumber: 4,
      title: 'Inventory Consistency, Duplicate Receipt Guard & SQL Pagination (Items #7, #8 & #9 COMPLETED)',
      priority: 'Medium',
      layers: ['Database', 'Backend', 'Web'],
      objective:
        'Add optional nightly off-server R2 backup automation now that walk-in POS soft stock holds (#7), duplicate payment reference checks (#8), and SQL order pagination (#9) are complete.',
      problemsSolved: [
        '[DONE] Walk-in POS recordShopSale() subtracts active 2-hour online order soft stock holds inside BEGIN IMMEDIATE and blocks overselling with HTTP 409.',
        '[DONE] Enforced canonical cross-bank duplicate paymentReference detection across Telebirr, CBE, Awash, BoA, and Dashen.',
        '[DONE] Moved branch-scoped merchant & customer GET /api/orders pagination into parameterized SQL WHERE ... LIMIT ? OFFSET ?.',
        'Remaining: Add optional scheduled daily encrypted SQLite backup job uploading snapshots to Cloudflare R2.',
      ],
      affectedModules: ['serverDb.ts', 'server.ts', 'serverBackup.ts', 'server/routes/posAndCatalogExtrasRoutes.ts'],
      dependencies: 'Phase 1 (R2 credentials for automated backup upload).',
      risksAndCompatibility: 'Purely additive query/validation changes; zero breaking changes to existing orders or POS offline queue.',
      acceptanceCriteria: [
        '[DONE] Walk-in POS returns HTTP 409 when attempting to sell a unit reserved by an active 2-hour pending online order.',
        '[DONE] Reusing a Telebirr/CBE/Awash/BoA/Dashen reference (including case/hyphen variants or cross-bank) returns HTTP 409.',
        '[DONE] Branch & customer GET /api/orders paginate accurately via SQL LIMIT/OFFSET.',
        'Nightly AES-256-GCM snapshot passes serverBackup verify check across all 32 tables.',
      ],
    },
    {
      phaseNumber: 5,
      title: 'Ethiopian Customer Conversion, SEO (Item #11 COMPLETED) & v2.5 Feature Activation',
      priority: 'Medium',
      layers: ['Web', 'Backend', 'Shared'],
      objective:
        'SEO & Telegram/WhatsApp social share cards completed (Item #11); optional follow-ups remain for wiring v2.5 components, Amharic polish, and Guest Checkout.',
      problemsSolved: [
        '[DONE] Added 1200x630 branded public/og-cover.jpg (72 KB), canonical URL, ClothingStore JSON-LD schema, public/robots.txt, and public/sitemap.xml.',
        'Remaining: Wire or clean up the 3 unused v2.5 components (DiscoveryRailSection, CustomerLoyaltyPanel, SharedWishlistModal).',
        'Remaining: Localize OfflineIndicator.tsx, key server error codes, and Audit Center labels into Amharic.',
        'Remaining: Optionally introduce Guest Checkout and local +251 SMS OTP support.',
      ],
      affectedModules: ['index.html', 'public/', 'src/App.tsx', 'src/components/OfflineIndicator.tsx', 'src/components/CustomerProfileHub.tsx'],
      dependencies: 'Phase 3 (complete).',
      risksAndCompatibility: 'Keep 360px phone layout uncluttered and test both English and Amharic string wrapping.',
      acceptanceCriteria: [
        '[DONE] index.html has 1200x630 og:image, canonical URL, Twitter Card tags, and ClothingStore JSON-LD.',
        '[DONE] public/robots.txt and public/sitemap.xml ship in dist/ root.',
        'Zero unreferenced components remain in src/components/.',
      ],
    },
    {
      phaseNumber: 6,
      title: 'Monolith Refactoring & Frontend / Mobile E2E Testing',
      priority: 'Low',
      layers: ['Web', 'Backend', 'QA/DevOps'],
      objective:
        'Improve long-term engineering speed and add automated 360px visual/interactive regression protection.',
      problemsSolved: [
        'Splits inline auth, orders, and payments routes from server.ts (4,431 LOC) into server/routes/*.',
        'Extracts custom state hooks from src/App.tsx (6,153 LOC) and query slices from serverDb.ts (4,453 LOC).',
        'Adds Vitest + React Testing Library specs and Playwright 360px phone smoke tests in CI.',
        'Upgrades vite-plugin-pwa once upstream resolves the 4 moderate build-time glob/minimatch advisories.',
      ],
      affectedModules: ['server.ts', 'serverDb.ts', 'src/App.tsx', 'tests/', '.github/workflows/ci.yml'],
      dependencies: 'Phases 1-5.',
      risksAndCompatibility: 'Refactor incrementally behind the existing 43-spec backend test suite with zero behavior changes.',
      acceptanceCriteria: [
        'CI runs backend tests, RTL component tests, and Playwright 360px checkout smoke test.',
        'No single runtime source file exceeds ~3,000 LOC.',
        'bun audit reports 0 moderate/high advisories.',
      ],
    },
    {
      phaseNumber: 7,
      title: 'Optional Native Push Notifications Bridge (EAS Dev Build)',
      priority: 'Low',
      layers: ['Expo', 'Backend', 'Web'],
      objective:
        'Restore optional native Android/iOS push alerts without re-introducing Expo Go crashes.',
      problemsSolved: [
        'Re-enables order status & delivery alerts via FCM/APNs inside standalone EAS builds (plus optional Web Push VAPID for PWA).',
      ],
      affectedModules: ['expo/App.tsx', 'expo/app.json', 'serverNotify.ts'],
      dependencies: 'Standalone EAS build setup (kept out of Expo Go).',
      risksAndCompatibility: 'Only pursue after APK rollout if email/Telegram + in-app notifications are insufficient.',
      acceptanceCriteria: [
        'Expo Go continues launching with 0 native module crashes.',
        'Standalone Android APK receives order-confirmed and out-for-delivery notifications.',
      ],
    },
  ],

  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'npm test (vitest run — full 52-spec backend & backup suite)',
        result: 'Passed (52/52 specs, 0 failures)',
        scope: '42 specs in tests/api.test.ts (auth, HttpOnly cookie isolation & missing-Origin guard, RBAC, promo rules, delivery PIN, returns & restock, synced preferences, active sessions, branch delivery pricing, 2-hour soft stock holds across online + walk-in POS, raster-only authenticated receipt storage, cross-bank duplicate paymentReference rejection, WebP fallback, ETag/304 cache invalidation, SQL order pagination, 1 MB JSON body limit, CSP cleanup, SEO assets, encrypted backup API, Chapa webhooks, Expo WebView ZIP export, Audit Center v2.5.0, Maps proxy rate limits, media uploads) + 10 specs in tests/backup.test.ts.',
      },
      {
        command: 'npm run lint (tsc --noEmit) & npm run build (vite build)',
        result: 'Passed with 0 errors',
        scope: 'TypeScript check across Web, Backend, and Shared + Workbox PWA build (index 389.7 KB / 94.8 KB gz down from 1,087 KB / 205.6 KB gz; lazy chunks: CustomerProfileHub 117.3 KB, AccountAndSupportModals 79.7 KB, vendor-maps 79.8 KB, ProductDetailModal 74.8 KB, CheckoutView 55.6 KB, WaitlistManager 29.5 KB, DeliveryAddressMap 24.5 KB; StaffConsole 618.6 KB excluded from shopper SW; total dist/ 5.6 MB).',
      },
      {
        command: 'npm run verify:expo (node scripts/verifyExpoConfig.mjs)',
        result: 'Passed (15/15 checks, 0 warnings)',
        scope: 'Validates expo/app.json Android/iOS IDs & camera/media/location permissions, expo/eas.json, logo assets, version 2.5.0 consistency, react-native-webview & safe-area-context dependencies, esbuild bundling, and Expo TypeScript check.',
      },
      {
        command: 'bun audit (read-only dependency scan)',
        result: '4 moderate build-time advisories, 0 runtime production vulnerabilities',
        scope: 'Flagged glob@11.1.0 and minimatch@10.2.6/5.1.9 under vite-plugin-pwa -> workbox-build (dev/build tooling only).',
      },
      {
        command: 'Live URL check (curl -sIL https://belikaonlinestore.ai.studio & /api/health)',
        result: 'HTTP/2 200 direct public storefront (no login wall); Chapa, Maps, Email & Gemini active',
        scope: 'Confirmed production loads cleanly for Expo WebView, while ais-pre-*.run.app redirects HTTP 302 to /__cookie_check.html. Production awaits v2.5.0 redeploy + R2/Telegram secrets.',
      },
    ],
    unverifiableAreas: [
      'Physical Android APK (EAS) and Expo Go device tests (camera picker, gallery receipt upload, GPS permission dialog, Android hardware back button, external Telegram/TikTok/WhatsApp/Maps handoff) cannot run inside this headless Linux container.',
      'Real-device Ethio Telecom / Safaricom 3G & 4G latency, Lighthouse score, Chrome Add to Home Screen prompt, and 360px touch scrolling require manual phone testing.',
      'End-to-end live payment settlements (Chapa live card/Telebirr checkout, SMS/bank transfer receipt verification) cannot be charged in automated tests.',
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
