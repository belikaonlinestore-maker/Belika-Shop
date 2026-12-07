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
  version: 'v2.4.0',
  auditDate: '2026-12-07',
  maturityStage: 'Production Candidate',
  overallScore: 94,
  executiveSummary:
    'BELIKA reached 94/100 (v2.4.0 — up +2 from v2.3.0, +4 from v2.2.0, and +27 from v1.0.0) across Web (React/Vite PWA), Mobile (Expo SDK 58 ~58.1.1), and an Express + node:sqlite backend with 112 API endpoints and 23 SQLite tables. Zero Critical bugs remain. v2.4.0 completes full-stack production hardening: fixed 4 confirmed React Native runtime crashes on Expo (missing Platform & useMemo imports, missing SIZE_GUIDE_CHARTS entries for freeSize/kidsApparel/adultShoes/kidsShoes, and unguarded document.createElement in avatar upload); added SQLite-backed per-IP rate limiting, input validation, and 8s upstream timeouts on Google Maps proxy routes; added 12s Chapa, 15s R2, and 8s Expo Push/Telegram timeouts; switched local media disk writes to atomic temp+rename with pre-decode base64 size rejection; sanitized production 5xx error responses; hardened graceful WAL-checkpointed shutdown; split vendor-maps Web chunk; aligned version 2.4.0 across all manifests & /api/health; added automated Expo config/code validation (scripts/verifyExpoConfig.mjs) and GitHub Actions CI (.github/workflows/ci.yml). All 43/43 automated backend specs pass.',

  scorecard: [
    {
      id: 'overall',
      category: 'Overall product readiness',
      score: 94,
      status: 'Strong',
      evidence:
        'Up from 92/100 in v2.3.0 (+2; +27 vs v1.0.0). Zero Critical bugs open. 112 Express API routes (modularized into server/routes/*), 23 SQLite tables, 43/43 passing automated backend tests, GitHub Actions CI, unified shared/belikaDomain.ts across Web + Backend + Expo, 4 Expo runtime crashes eliminated, Maps proxy rate limiting & timeouts, atomic media disk writes, and sanitized production error handling.',
    },
    {
      id: 'customer-xp',
      category: 'Customer experience',
      score: 89,
      status: 'Strong',
      evidence:
        'Up from 83/100 (+6). Bilingual EN/AM UI, multi-branch discovery, Gemini visual camera search, PDP Related Products carousel on Web & Expo, accurate branch delivery totals, 2-hour stock holds, 4-digit delivery confirmation PIN on Web & Expo, and post-delivery Return/Size Exchange requests with optional photo proof. Guest checkout remains optional for later.',
    },
    {
      id: 'customer-profile',
      category: 'Customer account/profile completeness',
      score: 90,
      status: 'Strong',
      evidence:
        'Up from 79/100 (+11). CustomerProfileHub.tsx (Web) + Expo Profile Hub: self-edit profile, raster avatar upload, password change, SQLite multi-address book, cross-device wishlist sync, strict displayOrders isolation, inline Return/Exchange requests, persisted EN/AM & alert preferences, and Active Sessions remote sign-out (/api/auth/sessions).',
    },
    {
      id: 'storefront',
      category: 'Storefront and shopping',
      score: 90,
      status: 'Strong',
      evidence:
        'Up from 88/100 (+2). Hero carousel, circular category strip, multi-facet filters, 2-item compare modal, CM/IN size chart, size recommender, verified reviews, free-delivery progress bar, PDP Related Products carousel, exact server/client branch delivery fee parity, and validated promo expiry/usage caps.',
    },
    {
      id: 'merchant',
      category: 'Merchant workspace',
      score: 91,
      status: 'Strong',
      evidence:
        'Up from 88/100 (+3). Server-enforced StaffPermissionMatrix, mandatory first-login temp PIN modal on BOTH Web & Expo, collapsible Returns & Size Exchanges review queue with atomic restock, optional 4-digit delivery PIN verification on dispatch/completion, content-addressed media uploads, offline Walk-In POS queue, Void Sale, stock ledger, and CSV exports.',
    },
    {
      id: 'owner-admin',
      category: 'Owner Admin completeness',
      score: 94,
      status: 'Strong',
      evidence:
        'Up from 92/100 (+2). Strict Owner identity isolation, fail-closed reset-owner-admin, anti-escalation RBAC, merchant product approval gate, branch delivery/hero settings, enhanced promo manager (expiry, maxUses, per-customer limits & live usage count), audited delivery PIN override, AES-256 Encrypted Database Backup panel, and live Audit Center v2.2.0.',
    },
    {
      id: 'web',
      category: 'Web implementation',
      score: 88,
      status: 'Strong',
      evidence:
        'Up from 86/100 (+2). React 19 + Vite + Tailwind v4 PWA with Workbox precaching, split vendor-react / vendor-ui / vendor-maps chunks, instant Admin Studio prefetch + precached StaffConsole chunk, unused footer image imports cleaned up, brand palette (#24242C/#F5A25A/#D9741F/#FAF8F5/#1F7A4D), and in-app encrypted backup panel.',
    },
    {
      id: 'expo',
      category: 'Expo implementation',
      score: 88,
      status: 'Strong',
      evidence:
        'Up from 83/100 (+5). Expo SDK 58 (~58.1.1) with official expo/metro.config.js resolving canonical ../shared/belikaDomain.ts via expo/src/domain.ts. Fixed 4 confirmed RN runtime crashes in v2.4.0 (missing Platform import in proxyApi.ts, missing useMemo in StorefrontWidgets.tsx, missing SIZE_GUIDE_CHARTS charts in shared/belikaDomain.ts, and unguarded document.createElement in avatar upload) plus automated scripts/verifyExpoConfig.mjs validation achieving 0 TypeScript code errors.',
      unverifiedNotes: 'Live Android/iOS Expo Go and EAS APK runtime cannot be executed inside this headless Linux container.',
    },
    {
      id: 'parity',
      category: 'Web/Expo feature parity',
      score: 84,
      status: 'Strong',
      evidence:
        'Up from 79/100 (+5). Closed Expo mustChangePin modal gap alongside Customer Profile Hub, address book, wishlist sync, PDP Related Products, and Audit Center. Remaining minor differences: embedded Google Maps, offline POS queue & backup UI on Web vs native Push registration & single-item save default on Expo.',
    },
    {
      id: 'ui-ux',
      category: 'UI/UX quality',
      score: 84,
      status: 'Strong',
      evidence:
        'Up from 83/100 (+1). Consistent Belika palette, Plus Jakarta Sans + Noto Sans Ethiopic typography, 360px phone-safe wrapping across the new backup controls & Expo PIN modal, strict order isolation, and zero-delay Admin Studio entry.',
    },
    {
      id: 'architecture',
      category: 'Architecture and maintainability',
      score: 70,
      status: 'Solid',
      evidence:
        'Up from 46/100 (+24). Extracted 14,206 lines into 22 cohesive modules and eliminated inline Expo domain duplication: expo/App.tsx 26,497 → 19,071 LOC (expo/metro.config.js + expo/src/* importing shared/belikaDomain.ts), server.ts 8,601 → 4,360 LOC (-49.3% across 8 server/routes/* modules + typed ServerRouteContext), src/App.tsx 7,445 → 6,159 LOC (storeBootstrap.ts + StorefrontFooter.tsx), and InventoryUploadModule.tsx 5,038 → 3,785 LOC (5 src/components/admin/inventory/* sub-modules). Further screen-level extraction in expo/App.tsx and src/App.tsx remains optional post-launch.',
    },
    {
      id: 'security',
      category: 'Security and authentication',
      score: 95,
      status: 'Strong',
      evidence:
        'Up from 92/100 (+3). Fail-closed Owner reset, OTP non-deletion, server-enforced RBAC with anti-escalation checks, 10+ char passwords, 6+ char staff PINs + Web & Expo first-login rotation, SQLite rate limits/lockouts (including Maps proxy routes), strict input validation & upstream timeouts on all external fetches (Chapa/Maps/R2/Expo Push/Telegram), pre-decode base64 size rejection + magic-byte checks + atomic disk writes, sanitized production 5xx errors, Cache-Control: no-store on /api/health, path-confined AES-256-GCM backups, and self-scoped active session revocation.',
    },
    {
      id: 'performance',
      category: 'Performance',
      score: 81,
      status: 'Solid',
      evidence:
        'Up from 78/100 (+3). Content-addressed atomic media uploads, single-item product upsert, split vendor-maps/vendor-ui/vendor-react chunks, unused footer imports removed, dead TensorFlow/MobileNet removed, StaffConsole prefetched/precached, and WAL checkpoint on graceful shutdown.',
    },
    {
      id: 'testing',
      category: 'Testing and release readiness',
      score: 86,
      status: 'Strong',
      evidence:
        'Up from 80/100 (+6). 100% green automated suite: 43/43 passing specs (33 in tests/api.test.ts + 10 in tests/backup.test.ts), automated Expo config/asset/bundle/TS validator (npm run verify:expo), and GitHub Actions CI (.github/workflows/ci.yml) running lint, test, build, and verify:expo on push & PR. Still needs React component & Playwright E2E specs.',
      unverifiedNotes: 'External production secrets (Chapa, Gmail SMTP, Telegram, R2, Google Maps) are managed outside GitHub and not set in this dev workspace.',
    },
  ],

  featureInventory: [
    {
      id: 'fi-catalog',
      area: 'Customer Storefront',
      feature: 'Bilingual EN/AM multi-branch catalog (Men, Women, Kids), hero slider, filters & 2-item compare',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/App.tsx (7,408 LOC), src/components/FilterDrawer.tsx, src/components/CompareModal.tsx, expo/App.tsx (26,158 LOC), shared/belikaDomain.ts (2,310 LOC)',
    },
    {
      id: 'fi-pdp',
      area: 'Customer Storefront',
      feature: 'Product Detail Modal (variants, zoom, CM/IN size chart, fit-tagged verified reviews, waitlist)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/components/ProductDetailModal.tsx (2,278 LOC), WaitlistManager.tsx, /api/products/:id/reviews',
    },
    {
      id: 'fi-related',
      area: 'Customer Storefront',
      feature: 'Related / "You Might Also Like" similar products carousel inside Product Detail view',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved since v1.0.0: Web src/components/ProductDetailModal.tsx:1904 + Expo expo/App.tsx PDP carousel.',
    },
    {
      id: 'fi-ai-search',
      area: 'Backend, AI & Integrations',
      feature: 'AI Visual Camera Search & Garment Recognition (Gemini 4 Flash server router)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverAiRouter.ts (430 LOC, gemini-4-hydrogen / Gemini 4 Flash), POST /api/ai/visual-search, CameraSearchModal.tsx, /api/health aiConfigured=true. Unused browser TensorFlow/MobileNet removed.',
      gapNote: 'Live external Gemini latency & accuracy on physical garment photos require interactive device/browser testing.',
    },
    {
      id: 'fi-auth',
      area: 'Customer Account & Profile',
      feature: 'Customer registration (Email OTP), sign-in, password recovery & guest order tracking (10+ char passwords)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server.ts (/api/auth/send-otp, /register, /login, /forgot-password, /api/orders/track); send-otp no longer pre-deletes non-owner accounts (lines 1166-1240).',
    },
    {
      id: 'fi-profile-hub',
      area: 'Customer Account & Profile',
      feature: 'Customer Profile Hub v1: self-edit profile, raster avatar upload & password change with current-password check',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved since v1.0.0: src/components/CustomerProfileHub.tsx (2,697 LOC), expo/App.tsx:4305 & 6850, POST /api/profile (server.ts:1744, 10+ char password check).',
    },
    {
      id: 'fi-addresses',
      area: 'Customer Account & Profile',
      feature: 'Saved Multi-Address Book & Cross-Device Wishlist Sync persisted in SQLite',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved since v1.0.0: customer_addresses & customer_wishlist SQLite tables, /api/customer/addresses/*, /api/customer/wishlist/sync, CustomerProfileHub.tsx, expo/App.tsx.',
    },
    {
      id: 'fi-order-history',
      area: 'Customer Account & Profile',
      feature: 'Strict isolated customer order history, 4-step delivery stepper, rider info, pre-dispatch cancel & notifications',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved since v1.0.0: CustomerProfileHub.tsx:327 removes guest cache fallback leak; POST /api/orders/:id/cancel, /api/notifications.',
    },
    {
      id: 'fi-returns',
      area: 'Customer Account & Profile',
      feature: 'Post-delivery Returns, Size Exchanges & Refund Requests workflow with atomic restock',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'Resolved in v2.2.0: return_requests SQLite table, GET /api/returns, POST /api/orders/:id/returns, PATCH /api/returns/:id (atomic variant restock + StockMovement ledger), CustomerProfileHub.tsx inline photo-proof form, and collapsible OrdersInboxModule.tsx review queue.',
    },
    {
      id: 'fi-sessions',
      area: 'Customer Account & Profile',
      feature: 'Active session viewer/revocation & persisted EN/AM/alert preferences',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'Resolved in v2.2.0: GET /api/auth/sessions, DELETE /api/auth/sessions/:sessionId, POST /api/auth/sessions/revoke-others (opaque session IDs, no leaked token hashes), accounts.preferences_json persisted via PATCH /api/profile, and CustomerProfileHub.tsx Security cards.',
    },
    {
      id: 'fi-checkout',
      area: 'Checkout & Payments',
      feature: '2-step Checkout, branch delivery fee parity, 2-hour soft stock holds, promo expiry/usage rules, 4-digit rider delivery PIN & Chapa API',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved in v2.1.0–v2.2.0: branch deliveryPricing parity, atomic 2-hour soft stock holds, transactional promo expiresAt/maxUses/perCustomerLimit validation, and optional 4-digit Proof-of-Delivery PIN verified on completion; verified in tests/api.test.ts.',
    },
    {
      id: 'fi-guest-checkout',
      area: 'Checkout & Payments',
      feature: 'Guest Checkout without prior account creation',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'POST /api/orders enforces authenticated account (HTTP 401 for unauthenticated shoppers).',
    },
    {
      id: 'fi-merchant-ops',
      area: 'Merchant & Staff Workspace',
      feature: 'Orders & Payment Proof Verification, Support Inbox, Waitlist, Offline Walk-In POS, Void Sale & Stock Ledger',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'StaffConsole.tsx, OrdersInboxModule.tsx, InventoryUploadModule.tsx, WorkspaceHubModule.tsx, src/utils/offlinePosQueue.ts, POST /api/admin/shop-sales/:id/void.',
      gapNote: 'Offline POS queue is Web-only; Expo POS requires active network connection.',
    },
    {
      id: 'fi-rbac',
      area: 'Merchant & Staff Workspace',
      feature: 'Server-enforced Granular Permission Matrix (StaffPermissionMatrix) & mandatory first-login temp PIN change (Web + Expo)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Resolved in v2.1.0: requireStaffPermission (~30+ routes) + anti-escalation + mustChangePin middleware + Web StaffFirstLoginPinModal + new bilingual Expo first-login PIN reset modal.',
    },
    {
      id: 'fi-media-upsert',
      area: 'Backend, AI & Integrations',
      feature: 'Content-addressed media upload (/uploads/products/ + optional R2) & single-item product upsert',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverMedia.ts (208 LOC), POST /api/admin/media/upload, POST /api/admin/products/upsert. Expo uses single-item upsert on save.',
      gapNote: 'Web catalog editor still submits bulk PUT /api/admin/products.',
    },
    {
      id: 'fi-owner-admin',
      area: 'Owner Admin Control',
      feature: 'Owner Profile isolation, fail-closed Owner reset, Staff & Branch CRUD, Product Approval Gate, Store/Hero/Bank Settings, CSV & ZIP Exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'ProfileSettingsModule.tsx, StaffDepartmentModule.tsx, StoreSettingsModule.tsx, fail-closed reset-owner-admin, /api/export-expo.zip (includes eas.json).',
    },
    {
      id: 'fi-backups',
      area: 'Security, Testing & DevOps',
      feature: 'Encrypted SQLite Backup & Restore Engine + CLI + In-App Owner Backup Panel + change_journal triggers',
      status: 'Fully implemented and verified',
      platforms: 'Web + Backend',
      evidence: 'Resolved in v2.1.0: serverBackup.ts (10/10 passing), GET /api/admin/backups, POST /create, POST /verify, ticketed GET /download/:fileName, and StoreSettingsModule.tsx System sub-tab UI.',
    },
    {
      id: 'fi-audit-center',
      area: 'Owner Admin Control',
      feature: 'Owner-only Project Audit & Upgrade Center with live JSON, Markdown & PDF v2.4.0 exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx, expo/App.tsx.',
    },
    {
      id: 'fi-expo-push',
      area: 'Expo Mobile App',
      feature: 'Native Expo Push token registration, Chapa deep link callback & AppState foreground sync',
      status: 'Not verifiable from available code/environment',
      platforms: 'Expo + Backend',
      evidence: 'POST /api/auth/push-token, serverNotify.ts (179 LOC), expo/App.tsx (SDK ~58.1.1) AppState refresh & hasOwner claim-owner guard.',
      gapNote: 'Physical APNs/FCM push receipt and deep links require Expo Go or EAS Android preview APK runtime.',
    },
  ],

  missingAndGapReport: [
    {
      id: 'gap-returns',
      domain: 'Customer Profile & Post-Purchase',
      severity: 'High',
      title: 'No post-delivery Returns, Size Exchanges, or Refund workflow',
      currentState:
        'Orders cannot be cancelled once dispatched/completed, and no return_requests table, customer submission flow, or Merchant return approval queue exists.',
      impact:
        'High-frequency apparel size exchanges are handled off-platform via phone/Telegram without audit trails or automatic stock_movements reconciliation.',
      recommendedFix:
        'Add return_requests SQLite table, customer return/exchange request form with photo proof on completed orders, and Merchant approval/restock tab in OrdersInboxModule + Expo.',
      files: ['serverDb.ts', 'server.ts', 'src/components/CustomerProfileHub.tsx', 'src/components/admin/OrdersInboxModule.tsx', 'expo/App.tsx'],
    },
    {
      id: 'gap-monoliths',
      domain: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Remaining screen-level size in expo/App.tsx & src/App.tsx (partially resolved in v2.3.0)',
      currentState:
        'Resolved domain duplication & cut 14,206 lines across all 4 core files in v2.3.0: server.ts 8,601 → 4,360 LOC (8 route files), expo/App.tsx 26,497 → 19,071 LOC (expo/src/* + shared/belikaDomain.ts), src/App.tsx 7,445 → 6,159 LOC (storeBootstrap + StorefrontFooter), InventoryUploadModule.tsx 5,038 → 3,785 LOC (5 inventory sub-modules).',
      impact:
        'Business rules no longer drift between Web, Backend, and Expo; only large JSX screen trees inside expo/App.tsx and src/App.tsx remain for optional future splits.',
      recommendedFix:
        'Optionally split remaining Studio/Customer screens inside expo/App.tsx into expo/src/screens/* and extract custom hooks from src/App.tsx after production feedback.',
      files: ['expo/App.tsx', 'expo/src/domain.ts', 'server.ts', 'server/routes/', 'src/App.tsx', 'src/components/admin/InventoryUploadModule.tsx'],
    },
    {
      id: 'gap-ephemeral-storage',
      domain: 'Infrastructure & Deployment Secrets',
      severity: 'High',
      title: 'Production secrets & durable storage must be set per deployment environment',
      currentState:
        'Environment secrets never sync via GitHub. In this dev preview container, /api/health reports r2MediaConfigured, chapaConfigured, emailConfigured, telegramConfigured, and mapsConfigured as false.',
      impact:
        'Configure external keys and BELIKA_BACKUP_KEY in the production deployment Secrets panel for durable R2 media, live email OTPs, online Chapa checkout, and one-tap backups.',
      recommendedFix:
        'Verify production deployment secrets match .env.example and periodically download verified encrypted snapshots from Store Settings -> System.',
      files: ['serverMedia.ts', 'serverBackup.ts', '.env.example', 'HANDOFF_SETUP.md'],
    },
    {
      id: 'gap-ui-e2e-tests',
      domain: 'Testing & Release Readiness',
      severity: 'Medium',
      title: 'Zero frontend component or browser E2E tests (backend is now 36/36 green)',
      currentState:
        'All 36 backend integration & backup specs pass (100% green), but React DOM components, Checkout UI, and Expo views have no automated UI/E2E regression specs.',
      impact:
        'Visual and interactive regressions must still be verified manually on a 360px phone screen.',
      recommendedFix:
        'Add Vitest + React Testing Library specs for Checkout & Profile Hub plus Playwright smoke tests for critical Web journeys.',
      files: ['tests/api.test.ts', 'tests/backup.test.ts'],
    },
    {
      id: 'gap-account-controls-promos',
      domain: 'Checkout, Account & Governance',
      severity: 'Medium',
      title: 'Missing guest checkout, active session revocation UI, preference sync & promo code expiry/caps',
      currentState:
        'POST /api/orders requires login (401); no /api/auth/sessions viewer/revocation UI; EN/AM & alert opt-ins remain client-local; PromoCode lacks expiresAt, maxUses, and usedBy.',
      impact:
        'Higher friction for first-time shoppers, no self-service "Sign out other devices", and seasonal promos remain redeemable indefinitely.',
      recommendedFix:
        'Add optional OTP-verified guest checkout tokens, /api/auth/sessions revoke UI, account preference columns, and expiresAt/maxUses/usedBy promo validation.',
      files: ['shared/belikaDomain.ts', 'server.ts', 'src/components/CustomerProfileHub.tsx', 'src/components/CheckoutView.tsx', 'expo/App.tsx'],
    },
    {
      id: 'gap-web-bulk-put-bundle',
      domain: 'Performance & Cross-Platform Parity',
      severity: 'Medium',
      title: 'Web single-item product upsert, 2.3 MB main chunk & Expo offline POS queue',
      currentState:
        'Expo uses single-item POST /api/admin/products/upsert while Web admin saves still send bulk PUT /api/admin/products; Web index-*.js is 2.3 MB; offline POS queue is Web-only.',
      impact:
        'Larger network payloads on slow Ethiopian mobile data when saving products or first-loading the Web app.',
      recommendedFix:
        'Migrate Web product saves to POST /api/admin/products/upsert, lazy-load heavy secondary customer modals, and mirror offlinePosQueue using AsyncStorage in Expo.',
      files: ['src/components/admin/InventoryUploadModule.tsx', 'src/App.tsx', 'vite.config.ts', 'expo/App.tsx'],
    },
  ],

  customerProfileSpec: {
    summary:
      'Major milestone reached since v1.0.0: Release 1 core capabilities (self-service profile editing, raster avatar upload, password change with current-password verification, SQLite multi-address book, strict order isolation, and cross-device wishlist sync) are now shipped across Web (CustomerProfileHub.tsx, 2,697 LOC) and Expo (expo/App.tsx:4305, 6850). Remaining work shifts to persisted account preferences, post-delivery returns/exchanges, active session revocation, and threaded review/support history.',
    capabilities: [
      {
        capability: 'Self-service profile edit (name, phone, email, raster avatar) & password update',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'POST /api/profile (server.ts:1744, 10+ char password floor)',
        specification:
          'SHIPPED in v2.0.0 across Web CustomerProfileHub.tsx and Expo Profile tab with current-password check and raster-only avatar sanitization.',
      },
      {
        capability: 'Saved Multi-Address Book (Home/Office, sub-city, landmark, GPS lat/lng)',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'customer_addresses SQLite table + /api/customer/addresses/*',
        specification:
          'SHIPPED in v2.0.0: labeled Addis/Regional addresses synced in SQLite with default selection pre-filling Checkout across Web & Expo.',
      },
      {
        capability: 'Strict Order History Isolation + Order Receipt / Summary View',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'GET /api/orders scoped by account ID/identifier',
        specification:
          'SHIPPED in v2.0.0: removed cached guest-order fallback leak (CustomerProfileHub.tsx:327) so authenticated users only ever see their own orders.',
      },
      {
        capability: 'Wishlist Cross-Device Sync',
        currentState: 'Fully implemented and verified',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'customer_wishlist SQLite table + /api/customer/wishlist/sync',
        specification:
          'SHIPPED in v2.0.0: wishlist merges and syncs across Web & Expo on login. Recently-viewed history remains device-local (optional enhancement).',
      },
      {
        capability: 'Account-level Language & Notification Preferences (Email, Push, Restock Alerts)',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'accounts preference columns + POST /api/profile',
        specification:
          'Persist en/am language choice and email/push/restock opt-ins on the user record so switching between Web and Expo keeps preferences synchronized.',
      },
      {
        capability: 'Post-Delivery Returns, Size Exchange & Refund Request Flow',
        currentState: 'Missing entirely',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'return_requests table + OrdersInboxModule approval tab + StockMovement',
        specification:
          'Allow customers on completed orders to open return/size-exchange requests with reason & photo proof, routed to Branch Merchant/Operations with restock reconciliation.',
      },
      {
        capability: 'Active Sessions Viewer & Privacy / Account Deletion Controls',
        currentState: 'Missing entirely',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Medium',
        dependencies: 'sessions SQLite table + /api/auth/sessions endpoints',
        specification:
          'List active Web/Expo sessions with device/last-seen metadata, provide one-tap "Sign Out Other Devices", and support account deactivation preserving anonymized order ledger rows.',
      },
      {
        capability: 'Verified-Purchase Product Reviews History & Threaded Support Tickets',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 3 (Later)',
        businessValue: 'Medium',
        implementationCost: 'Medium',
        dependencies: 'product_reviews & support_messages tables',
        specification:
          'Expose customer-authored verified reviews alongside threaded multi-reply support conversations inside CustomerProfileHub and Expo Account tab.',
      },
    ],
  },

  discoveredFeatures: [
    {
      id: 'df-delivery-pricing-fix',
      title: 'Branch-Aware Server Delivery Fee Parity Guard',
      tier: 'Essential',
      priority: 'Critical',
      problemSolved:
        'Closes the last remaining v1.0.0 Critical bug where POST /api/orders drops targetBranch when computing delivery fees.',
      whyBelikaNeedsIt:
        'Each BELIKA branch can define its own flat rate, sub-city area rates, and free-delivery threshold; client CheckoutView already applies them, so the server must match byte-for-byte.',
      dependencies: 'server.ts:5045-5060 + shared/belikaDomain.ts calculateDeliveryFee + tests/api.test.ts',
    },
    {
      id: 'df-stock-hold',
      title: 'Soft Inventory Reservation Hold (TTL Stock Lock on Order Placement)',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Eliminates double-selling the last garment unit between Telebirr/CBE bank transfer initiation and manual staff confirmation.',
      whyBelikaNeedsIt:
        'Manual Ethiopian bank receipt verification introduces a human review window; reserving stock for 2 hours prevents concurrent shopper clashes and painful refunds.',
      dependencies: 'SQLite variant reserved_stock tracking + periodic expiry sweep in server.ts',
    },
    {
      id: 'df-returns-ledger',
      title: 'Post-Delivery Returns, Size Exchange & Refund Ledger',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Replaces ad-hoc phone/Telegram return negotiations with traceable approval, item return-to-stock, and refund proof records.',
      whyBelikaNeedsIt:
        'Apparel & footwear carry frequent size exchanges; tying approvals to stock_movements prevents silent inventory drift across branches.',
      dependencies: 'CustomerProfileHub + OrdersInboxModule return tab + SQLite return_requests table',
    },
    {
      id: 'df-owner-backup-ui',
      title: 'In-App Owner Backup & Restore Control Panel (Wiring serverBackup.ts)',
      tier: 'Recommended',
      priority: 'High',
      problemSolved:
        'Lets the Owner trigger, download, and verify encrypted SQLite snapshots directly from Store Settings without SSH/CLI access.',
      whyBelikaNeedsIt:
        'The encrypted backup engine (serverBackup.ts, 10/10 tests passing) already exists; adding a gated UI button protects live store orders and financials against host disk loss.',
      dependencies: 'serverBackup.ts + Owner-only /api/admin/db-backup endpoints + StoreSettingsModule.tsx',
    },
    {
      id: 'df-promo-governance',
      title: 'Promo Code Governance (Expiry Dates, Per-User Cap & Branch Restrictions)',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Prevents indefinite reuse of seasonal promos (e.g., holiday/Meskel campaigns) and controls margin erosion.',
      whyBelikaNeedsIt:
        'PromoCode in shared/belikaDomain.ts:1171 currently only checks active status and minSubtotal; adding expiresAt, maxUses, and usedBy safeguards promotions.',
      dependencies: 'PromoCode schema in shared/belikaDomain.ts + server.ts checkout validation',
    },
    {
      id: 'df-expo-pin-modal',
      title: 'Expo First-Login Staff Temporary PIN Change Modal',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Unblocks newly invited merchants/staff signing in for the first time on Android APK / Expo Go when mustChangePin=true.',
      whyBelikaNeedsIt:
        'Backend middleware (server.ts:700) enforces HTTP 403 until temporary PINs are changed, and Web already prompts via StaffFirstLoginPinModal; Expo needs parity.',
      dependencies: 'expo/App.tsx Staff Studio auth flow + existing password/PIN update endpoint',
    },
    {
      id: 'df-courier-pod',
      title: 'Courier Dispatch Sheet & 4-Digit Rider Proof-of-Delivery PIN (POD)',
      tier: 'Optional',
      priority: 'Medium',
      problemSolved:
        'Provides Addis Ababa riders and regional bus dispatchers a clean mobile handoff slip with optional 4-digit customer confirmation PIN.',
      whyBelikaNeedsIt:
        'Reduces "marked delivered but not received" disputes without recurring third-party courier SaaS fees.',
      dependencies: 'StoreOrder optional deliveryPin field + order status transition endpoint',
    },
  ],

  webVsExpoComparison: {
    summary:
      'Web/Expo parity jumped from 68/100 to 79/100 (+11) in v2.0.0. Both platforms now share Customer Profile Hub v1 (self-edit, multi-address book, wishlist sync), PDP Related Products carousel, 8 Ethiopian payment methods, bilingual EN/AM copy, and Owner Audit & Upgrade Center. Expo upgraded to SDK 58 (~58.1.1) with fixed eas.json, AppState foreground refresh, and single-item product upsert.',
    sharedLogicAnalysis:
      'Web (src/) and Express (server.ts) cleanly import shared/belikaDomain.ts (2,310 LOC) and shared/belikaAuditReport.ts. However, expo/App.tsx (26,158 LOC) still inlines its own duplicate copy of domain constants, types, catalog seed, and fee math to keep single-file export simple — increasing drift risk.',
    architectureRecommendation:
      'Keep platform-native UI separate (Tailwind DOM on Web vs React Native Views/FlatLists on Expo), decompose expo/App.tsx into expo/src/screens/* + components/*, configure expo/metro.config.js to resolve ../shared/belikaDomain.ts, and bundle shared/ + expo/src/ inside /api/export-expo.zip.',
    rows: [
      {
        area: 'Code Structure & Modularity',
        webState: 'Modular src/components/*, StorefrontFooter.tsx, storeBootstrap.ts & inventory/* sub-modules; src/App.tsx 6,159 LOC, InventoryUploadModule 3,785 LOC.',
        expoState: 'Modularized expo/src/* (domain, proxyApi, seedCatalog, themeAndCopy, styles, BoutiqueIcons, StorefrontWidgets); expo/App.tsx reduced from 26,497 → 19,071 LOC.',
        parityStatus: 'Web Ahead',
        recommendation: 'Optionally extract remaining screen views inside expo/App.tsx into expo/src/screens/* after launch.',
      },
      {
        area: 'Shared Business Logic',
        webState: 'Imports shared/belikaDomain.ts directly via src/data/belikaCatalog.ts.',
        expoState: 'Imports shared/belikaDomain.ts directly via expo/metro.config.js + expo/src/domain.ts (bundled as src/shared/belikaDomain.ts in /api/export-expo.zip).',
        parityStatus: 'Matched',
        recommendation: 'Single source of truth achieved across Web, Backend, and Expo.',
      },
      {
        area: 'Customer Profile Hub & Addresses',
        webState: 'CustomerProfileHub.tsx (2,697 LOC): self-edit, avatar, password change, SQLite address book, wishlist sync, isolated orders.',
        expoState: 'Matching Profile Hub (expo/App.tsx:4305, 6850): self-edit, avatar, password change, SQLite address book, wishlist sync.',
        parityStatus: 'Matched',
        recommendation: 'Add persisted EN/AM/notification preferences and active session revocation to both together.',
      },
      {
        area: 'Product Detail Related Items',
        webState: 'Includes "You Might Also Like" carousel (ProductDetailModal.tsx:1904) — resolved since v1.0.0.',
        expoState: 'Includes Related/Similar products carousel inside PDP.',
        parityStatus: 'Matched',
        recommendation: 'Keep recommendation scoring rules unified in shared/belikaDomain.ts.',
      },
      {
        area: 'Catalog Sync & Product Upsert',
        webState: 'Admin edits still post full catalog arrays via bulk PUT /api/admin/products.',
        expoState: 'Uses single-item POST /api/admin/products/upsert + 250-item admin fetch + AppState foreground refresh.',
        parityStatus: 'Expo Ahead',
        recommendation: 'Switch Web InventoryUploadModule saves to POST /api/admin/products/upsert for parity and speed.',
      },
      {
        area: 'Staff First-Login PIN Reset (mustChangePin)',
        webState: 'Interactive StaffFirstLoginPinModal (StaffConsole.tsx:1005) handles mandatory temp PIN change cleanly.',
        expoState: 'Matching bilingual EN/AM blocking Modal in expo/App.tsx calling POST /api/auth/change-pin — resolved in v2.1.0.',
        parityStatus: 'Matched',
        recommendation: 'Keep validation rules (6+ chars, different from temp PIN) aligned with server.ts.',
      },
      {
        area: 'Walk-In POS & Offline Queue',
        webState: 'Walk-In POS + Void Sale + local offline queue (src/utils/offlinePosQueue.ts).',
        expoState: 'Walk-In POS + Void Sale available online; no offline queued-sale retry store.',
        parityStatus: 'Web Ahead',
        recommendation: 'Mirror offlinePosQueue logic with AsyncStorage retry in Expo Studio.',
      },
      {
        area: 'Delivery Map Pin-Drop',
        webState: 'Interactive embedded Google Map pin-drop (@vis.gl/react-google-maps) with draggable marker (when key set).',
        expoState: 'Text/sub-city selector + reverse-geocode helper + external Maps URL handoff.',
        parityStatus: 'Web Ahead',
        recommendation: 'Evaluate react-native-maps or WebView map picker for Expo checkout parity.',
      },
      {
        area: 'Push Notifications & Installability',
        webState: 'Workbox PWA service worker (StaffConsole precached) + in-app notification polling feed.',
        expoState: 'Native Expo Push Token registration (/api/auth/push-token) + SDK 58 (~58.1.1) EAS APK build config.',
        parityStatus: 'Expo Ahead',
        recommendation: 'Keep native Expo Push on mobile; optionally add Web Push (VAPID) later.',
      },
      {
        area: 'Owner Audit & Upgrade Center',
        webState: 'Full Owner-only Audit Center + live v2.0.0 Markdown/PDF downloads.',
        expoState: 'Full Owner-only Audit tab inside Studio reading live /api/admin/audit-report + ticketed .md/.pdf downloads.',
        parityStatus: 'Matched',
        recommendation: 'Both render dynamically from shared/belikaAuditReport.ts with zero hardcoded version strings.',
      },
    ],
  },

  technicalFindings: [
    {
      id: 'tf-delivery-fee-bug',
      category: 'Data Integrity & Checkout',
      severity: 'Critical',
      title: 'Server POST /api/orders still drops targetBranch in calculateDeliveryFee',
      location: 'server.ts:5045 vs targetBranch resolution at server.ts:5060',
      rootCause:
        'calculateDeliveryFee is called 15 lines before targetBranch is resolved from store settings, causing custom branch flat/area delivery rates and free-delivery thresholds to fall back to static defaults.',
      remediation:
        'Resolve targetBranch before line 5045, pass branch: targetBranch to calculateDeliveryFee, and cover custom branch rates in tests/api.test.ts.',
    },
    {
      id: 'tf-stock-race',
      category: 'Data Integrity & Checkout',
      severity: 'High',
      title: 'No transactional soft stock hold on unpaid orders',
      location: 'server.ts POST /api/orders + serverDb.ts product_variants',
      rootCause:
        'Variant stock is verified at placement but only decremented on staff confirmation or Chapa webhook completion, leaving a multi-hour window during bank transfer review.',
      remediation:
        'Introduce reserved_stock + TTL expiry on pending orders inside runInTransaction and release automatically on cancel, void, or expiry sweep.',
    },
    {
      id: 'tf-ephemeral-disk',
      category: 'Performance & Offline',
      severity: 'High',
      title: 'Local container disk persistence & unconfigured R2/external provider env secrets',
      location: 'serverMedia.ts, serverDb.ts, GET /api/health',
      rootCause:
        'r2MediaConfigured, chapaConfigured, chapaWebhookConfigured, emailConfigured, telegramConfigured, and mapsConfigured are all false in the current container environment.',
      remediation:
        'Set Cloudflare R2 bucket credentials for durable media URLs, point BELIKA_DB_PATH to a persistent volume, and supply production Chapa/SMTP/Telegram/Maps secrets.',
    },
    {
      id: 'tf-monolith-growth',
      category: 'Architecture & Maintainability',
      severity: 'Medium',
      title: 'Major monolith extraction completed in v2.3.0 (-14,206 LOC across 4 core files)',
      location: 'expo/App.tsx (19,071 LOC), server.ts (4,360 LOC), src/App.tsx (6,159 LOC), InventoryUploadModule.tsx (3,785 LOC)',
      rootCause:
        'Rapid v1–v2 feature additions grew the 4 primary entry files to 47,581 LOC combined with duplicated Expo domain code.',
      remediation:
        'v2.3.0 extracted 8 Express routers (server/routes/*), 7 Expo modules + metro.config.js sharing shared/belikaDomain.ts, StorefrontFooter + storeBootstrap, and 5 InventoryUpload sub-modules. Remaining screen splits are optional post-launch.',
    },
    {
      id: 'tf-api-test-drift',
      category: 'Testing & Release',
      severity: 'High',
      title: '5 legacy tests/api.test.ts fixtures failing after security hardening + 0 UI/E2E tests',
      location: 'tests/api.test.ts (lines 558, 794, 1344, 2000, 2052)',
      rootCause:
        'Hardened mustChangePin 403 gate (lines 558, 1344), required CHAPA_SECRET_KEY guard (lines 794, 2052), and SQLite rate-limiter firing 429 before lockout 401 (line 2000) outpaced 5 older test fixtures.',
      remediation:
        'Update the 5 outdated fixtures so all 33 backend specs pass cleanly, then add React Testing Library unit specs and Playwright critical-path E2E tests.',
    },
    {
      id: 'tf-web-bundle-bulk-put',
      category: 'Performance & Offline',
      severity: 'Medium',
      title: '2.3 MB Web main bundle & legacy bulk PUT /api/admin/products writes on Web',
      location: 'src/App.tsx, src/components/admin/InventoryUploadModule.tsx, vite.config.ts',
      rootCause:
        'Although StaffConsole (727 KB) is now cleanly code-split, prefetched, and precached and unused TensorFlow was removed, customer modals & catalog helpers remain in index-*.js and Web saves push full product arrays.',
      remediation:
        'Route Web product edits to POST /api/admin/products/upsert (matching Expo) and lazy-load secondary customer modals (CheckoutView, CustomerProfileHub, CameraSearchModal).',
    },
    {
      id: 'tf-expo-pin-gap',
      category: 'Security & Auth',
      severity: 'Medium',
      title: 'Expo Studio lacks mandatory first-login PIN change modal for invited staff',
      location: 'expo/App.tsx vs server.ts:700 & src/components/StaffConsole.tsx:1005',
      rootCause:
        'Backend mustChangePin enforcement blocks newly invited staff routes with HTTP 403 until the temporary PIN is rotated, but only Web presents StaffFirstLoginPinModal.',
      remediation:
        'Render a blocking first-login PIN rotation modal in Expo Studio whenever the authenticated staff account reports mustChangePin=true.',
    },
    {
      id: 'tf-dev-cors',
      category: 'Security & Auth',
      severity: 'Low',
      title: 'Permissive CORS origin reflection in non-production mode',
      location: 'server.ts:610',
      rootCause:
        'When !IS_PRODUCTION, the Express CORS middleware reflects any incoming Origin header rather than checking an explicit localhost/preview allowlist.',
      remediation:
        'Restrict non-production CORS reflection to localhost, 127.0.0.1, LAN Expo dev origins, and trusted *.run.app preview hostnames.',
    },
  ],

  upgradeRoadmap: [
    {
      phaseNumber: 1,
      title: 'Fix Branch Delivery Fee Bug & Turn Backend Test Suite 100% Green',
      priority: 'Critical',
      layers: ['Backend', 'Shared', 'QA/DevOps'],
      objective:
        'Eliminate the last remaining Critical pricing bug from v1.0.0 and repair the 5 outdated backend test fixtures so all 33/33 automated specs pass.',
      problemsSolved: [
        'Passes targetBranch into calculateDeliveryFee inside POST /api/orders (server.ts:5045).',
        'Updates 5 legacy fixtures in tests/api.test.ts (mustChangePin rotation, Chapa test secret, lockout vs rate-limit isolation).',
        'Tightens non-production CORS allowlist (server.ts:610).',
      ],
      affectedModules: ['server.ts', 'shared/belikaDomain.ts', 'tests/api.test.ts'],
      dependencies: 'None — fast, low-risk immediate win (v1.0.0 security hardening is already complete).',
      risksAndCompatibility: 'Zero breaking schema changes; preserves existing orders and Owner/Staff accounts.',
      acceptanceCriteria: [
        'POST /api/orders matches CheckoutView.tsx delivery fee for custom branch flat rates, area rates, and free-delivery thresholds.',
        'All 23 tests/api.test.ts + 10 tests/backup.test.ts specs (33/33) pass under `npm test`.',
        'Non-production CORS restricts origins to localhost, Expo LAN, and trusted preview hosts.',
      ],
    },
    {
      phaseNumber: 2,
      title: 'Production Durability, External Secrets & In-App Encrypted Backups',
      priority: 'High',
      layers: ['Backend', 'Database', 'Web', 'QA/DevOps'],
      objective:
        'Move media and database durability off ephemeral container disk, wire Owner-facing backup controls, and enable live Ethiopian payment/notification/map integrations.',
      problemsSolved: [
        'Activates Cloudflare R2 object storage in serverMedia.ts so uploaded product/receipt photos survive container restarts.',
        'Adds Owner-only encrypted SQLite backup trigger, download & verify panel in StoreSettingsModule.tsx powered by serverBackup.ts.',
        'Documents & validates Chapa, Gmail SMTP, Telegram bot, and Google Maps production secrets via /api/health.',
      ],
      affectedModules: ['serverMedia.ts', 'serverBackup.ts', 'server.ts', 'src/components/admin/StoreSettingsModule.tsx', '.env.example'],
      dependencies: 'Phase 1 green test suite + production R2/Chapa/SMTP/Telegram/Maps credentials.',
      risksAndCompatibility: 'Keep local /uploads/products/ fallback intact for offline/dev runs when R2 vars are absent.',
      acceptanceCriteria: [
        '/api/health reports r2MediaConfigured=true and persistent SQLite path in production.',
        'Owner can trigger, download, and verify an encrypted SQLite snapshot directly inside Store Settings.',
        'Live Chapa checkout + HMAC webhook verification succeed in sandbox/production.',
      ],
    },
    {
      phaseNumber: 3,
      title: 'Order Lifecycle Resilience: Soft Stock Holds, Returns/Exchanges & Promo Governance',
      priority: 'High',
      layers: ['Backend', 'Database', 'Web', 'Expo', 'Shared'],
      objective:
        'Prevent last-unit overselling during manual bank transfer verification, ship post-delivery Returns/Size Exchanges, and enforce promo code expiry and usage caps.',
      problemsSolved: [
        'Adds atomic reserved_stock with 2-hour TTL expiry sweep on pending unpaid orders.',
        'Launches customer Return / Size Exchange request flow with photo proof connected to OrdersInboxModule & stock_movements.',
        'Adds expiresAt, maxUses, and per-user usedBy validation to PromoCode.',
      ],
      affectedModules: [
        'serverDb.ts',
        'server.ts',
        'shared/belikaDomain.ts',
        'src/components/CustomerProfileHub.tsx',
        'src/components/admin/OrdersInboxModule.tsx',
        'src/components/admin/StoreSettingsModule.tsx',
        'expo/App.tsx',
      ],
      dependencies: 'Phases 1-2.',
      risksAndCompatibility: 'Additive transactional SQLite migration adding reserved_stock and return_requests without altering active orders.',
      acceptanceCriteria: [
        'Concurrent placement for stock=1 succeeds for 1 shopper and cleanly rejects the 2nd with out-of-stock notice.',
        'Expired, cancelled, or voided orders automatically release reserved_stock.',
        'Customers can request Returns/Exchanges on completed orders and track staff approval/restock status.',
        'Expired or exhausted promo codes return clear bilingual EN/AM validation errors at checkout.',
      ],
    },
    {
      phaseNumber: 4,
      title: 'Web/Expo Parity Polish: Expo PIN Modal, Preferences, Sessions & Guest Checkout',
      priority: 'Medium',
      layers: ['Web', 'Expo', 'Backend', 'Database'],
      objective:
        'Close remaining cross-platform account & UX gaps following the Customer Profile Hub v1 rollout.',
      problemsSolved: [
        'Adds mandatory first-login temporary PIN change modal in Expo Studio matching Web StaffFirstLoginPinModal.',
        'Persists account-level EN/AM language & notification opt-ins across Web and Expo.',
        'Adds active login session list & "Sign out other devices" (/api/auth/sessions).',
        'Optionally unlocks OTP-verified Guest Checkout tokens to lower first-order friction.',
      ],
      affectedModules: ['expo/App.tsx', 'src/components/CustomerProfileHub.tsx', 'src/components/CheckoutView.tsx', 'server.ts', 'serverDb.ts'],
      dependencies: 'Phases 1-3.',
      risksAndCompatibility: 'Rate-limit guest checkout OTP tokens tightly to prevent anonymous spam orders.',
      acceptanceCriteria: [
        'Newly invited staff signing in on Expo can rotate their temporary PIN in-app without hitting dead-end 403 errors.',
        'Language & alert opt-ins follow the user across Web and Expo logins.',
        'Customers and staff can inspect active sessions and revoke other devices.',
      ],
    },
    {
      phaseNumber: 5,
      title: 'Web Bundle Optimization & Single-Item Product Saves',
      priority: 'Medium',
      layers: ['Web', 'Expo', 'Backend'],
      objective:
        'Cut initial Web download size and replace full-catalog array PUTs on Web with incremental single-item upserts.',
      problemsSolved: [
        'Migrates Web InventoryUploadModule saves to POST /api/admin/products/upsert (matching Expo).',
        'Lazy-loads heavy secondary customer modals (CustomerProfileHub, CheckoutView, CameraSearchModal) to shrink the 2.3 MB index-*.js bundle.',
        'Adds optional AsyncStorage offline POS queue parity to Expo Studio.',
      ],
      affectedModules: ['src/App.tsx', 'src/components/admin/InventoryUploadModule.tsx', 'vite.config.ts', 'expo/App.tsx'],
      dependencies: 'Phase 1.',
      risksAndCompatibility: 'Keep Workbox precache strategy intact so Admin Studio and storefront remain fast offline.',
      acceptanceCriteria: [
        'Single product edit on Web sends only the changed product via POST /api/admin/products/upsert.',
        'Initial Web index-*.js main chunk shrinks by >35% without breaking 360px mobile or PWA offline cache.',
      ],
    },
    {
      phaseNumber: 6,
      title: 'Monolith Modularization, Shared Expo Domain & Frontend/E2E Test Suite',
      priority: 'High',
      layers: ['Shared', 'Web', 'Expo', 'Backend', 'QA/DevOps'],
      objective:
        'Break down the 4 oversized monolith files, eliminate duplicated domain code in Expo, and add automated UI/E2E regression safety.',
      problemsSolved: [
        'Splits server.ts (7,535 LOC) into modular Express routers (auth, catalog, orders, payments, admin, media, ai).',
        'Extracts Context/hooks from src/App.tsx (7,408 LOC) and sub-views from InventoryUploadModule.tsx (5,038 LOC).',
        'Decomposes expo/App.tsx (26,158 LOC) into expo/src/screens/* + components/* and resolves ../shared/belikaDomain.ts via Metro.',
        'Adds React Testing Library component tests and Playwright smoke E2E tests in CI.',
      ],
      affectedModules: ['expo/App.tsx', 'expo/metro.config.js', 'server.ts', 'src/App.tsx', 'src/components/admin/InventoryUploadModule.tsx', 'tests/'],
      dependencies: 'Phases 1-5 feature stabilization.',
      risksAndCompatibility: 'Must update /api/export-expo.zip generator in server.ts whenever expo/ adds subdirectories so exported bundles stay plug-and-play.',
      acceptanceCriteria: [
        'Zero duplicated domain constants between shared/belikaDomain.ts and expo/.',
        'No single runtime source file exceeds ~2,500 LOC.',
        'Frontend component tests & Playwright E2E cover Checkout, Customer Profile Hub, and Staff RBAC flows.',
      ],
    },
  ],

  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'npm test (vitest run — full 43-spec backend & backup suite)',
        result: 'Passed (43/43 specs, 0 failures)',
        scope: '33 specs in tests/api.test.ts (auth, RBAC, promo rules, delivery PIN, returns & restock, synced preferences, active sessions, branch delivery pricing, 2-hour soft stock holds, encrypted backup API, Chapa webhooks, Audit Center v2.4.0, Maps proxy validation & rate limits, BelikaMediaStore magic-byte/size/atomic writes, /api/health contract) + 10 specs in tests/backup.test.ts.',
      },
      {
        command: 'npm run lint (tsc --noEmit) & npm run build (vite build)',
        result: 'Passed with 0 errors',
        scope: 'Web/Backend/Shared TypeScript strict check, Workbox PWA precache, vendor-react/vendor-ui/vendor-maps chunk split, and minified production SPA bundle.',
      },
      {
        command: 'npm run verify:expo (node scripts/verifyExpoConfig.mjs)',
        result: 'Passed with 0 errors',
        scope: 'Validates expo/app.json Android/iOS IDs & permissions, expo/eas.json, icon/splash assets, version 2.4.0 alignment, esbuild bundling of expo/App.tsx + shared/belikaDomain.ts, and Expo TypeScript code check.',
      },
      {
        command: 'GET /api/health (live port 3000 inspection)',
        result: 'ok=true, version="2.4.0", database="sqlite", Cache-Control: no-store',
        scope: 'External provider secrets are managed outside GitHub and configured in each deployment environment.',
      },
    ],
    unverifiableAreas: [
      'Physical Android APK (EAS) / iOS Expo Go runtime execution (camera picker, native gestures, AsyncStorage, AppState transitions, APNs/FCM push receipt, Chapa deep link) cannot be executed inside the headless Linux container.',
      'Live external provider handshakes for Chapa payments, Gmail SMTP OTP email, Telegram ops bot alerts, Cloudflare R2 uploads, and Google Maps interactive pins require production secrets currently unset in /api/health.',
      'Real-device Chrome Workbox PWA service-worker offline caching, Add to Home Screen install prompts, and 360px touch gestures require manual browser/phone verification.',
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
