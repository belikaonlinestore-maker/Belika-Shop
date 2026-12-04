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
  maturityStage: 'Prototype' | 'Functional MVP' | 'Advanced MVP' | 'Production-ready platform';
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
  version: 'v1.0.0',
  auditDate: '2026-12-04',
  maturityStage: 'Advanced MVP',
  overallScore: 67,
  executiveSummary:
    'BELIKA is an Advanced MVP multi-branch Ethiopian e-commerce platform covering Men, Women, and Kids departments across Web (React/Vite PWA), Mobile (Expo/React Native), and an Express + node:sqlite backend with 80 API endpoints. Core storefront browsing, Checkout + Ethiopian bank/Chapa proof verification, Walk-In POS, AI garment tagging, and Owner-preserved admin controls are implemented. Reaching production-ready status requires closing two critical security gaps (unauthenticated Owner reset when BELIKA_ADMIN_PASSCODE is unset and unenforced StaffPermissionMatrix flags), fixing branch delivery pricing calculation on the backend, building a full Customer Profile v1 (self-edit, multi-address book, returns), modularizing the 21,944-line Expo monolith and 5,677-line Web root, and adding frontend/E2E test coverage.',

  scorecard: [
    {
      id: 'overall',
      category: 'Overall product readiness',
      score: 67,
      status: 'Moderate',
      evidence:
        'End-to-end storefront, 8 Ethiopian payment methods, Owner/Merchant workspaces, and transactional SQLite persistence work, but critical RBAC/reset hardening, Customer Profile editing, branch delivery fee parity, and automated UI/E2E tests are missing.',
    },
    {
      id: 'customer-xp',
      category: 'Customer experience',
      score: 74,
      status: 'Solid',
      evidence:
        'Bilingual EN/AM UI, multi-branch discovery, visual camera search, waitlist notifications, guest order lookup, and 4-step order stepper work; held back by read-only customer profile, lack of return requests, and mandatory login blocking guest checkout.',
    },
    {
      id: 'customer-profile',
      category: 'Customer account/profile completeness',
      score: 38,
      status: 'Critical Gap',
      evidence:
        'Customer Auth modal supports sign-up, OTP, login, forgot/reset password, order history, and notifications, but lacks self-service profile editing, password change, multi-address book synced to SQLite, returns/refunds, preference persistence, and active session revocation.',
    },
    {
      id: 'storefront',
      category: 'Storefront and shopping',
      score: 82,
      status: 'Strong',
      evidence:
        'Hero carousel, circular category strip, multi-facet filters, 2-item compare modal, CM/IN size chart, size recommender, verified-purchase reviews, bag free-delivery progress bar, and Google Maps pin-drop.',
    },
    {
      id: 'merchant',
      category: 'Merchant workspace',
      score: 76,
      status: 'Solid',
      evidence:
        '7-module StaffConsole (Web) and 13-section Studio (Expo) with AI garment recognition, variant matrix builder, Walk-In POS, stock ledger, workspace tasks, and CSV exports; missing backend enforcement of granular StaffPermissionMatrix and bulk CSV import.',
    },
    {
      id: 'owner-admin',
      category: 'Owner Admin completeness',
      score: 78,
      status: 'Solid',
      evidence:
        'Owner identity/profile strictly separated from Staff Management, merchant product approval gates, branch locations/delivery pricing/hero curation, promo manager, and ZIP/CSV exports. Critical gap in /api/auth/reset-owner-admin when passcode env var is unset.',
    },
    {
      id: 'web',
      category: 'Web implementation',
      score: 79,
      status: 'Solid',
      evidence:
        'React 19 + Vite + Tailwind v4 with modular admin sub-components under src/components/admin/, Workbox PWA, and TypeScript strict check passing cleanly; src/App.tsx remains oversized at 5,677 lines.',
    },
    {
      id: 'expo',
      category: 'Expo implementation',
      score: 64,
      status: 'Moderate',
      evidence:
        'Feature-rich Android/iOS client supporting storefront, PDP, checkout, Chapa deep link, Expo Push token registration, and full Staff Studio, but compacted into a 21,944-line single-file monolith (expo/App.tsx) with inline domain duplication.',
      unverifiedNotes: 'Live Android/iOS device runtime via Expo Go could not be executed inside this Linux container.',
    },
    {
      id: 'parity',
      category: 'Web/Expo feature parity',
      score: 68,
      status: 'Moderate',
      evidence:
        'Core catalog, checkout, orders, promos, workspace tasks, and Owner tools match closely. Web has embedded Google Maps pin-drop, studioPhotoPrep canvas editor, CompareModal, and Project ZIP export; Expo has PDP Related Products carousel and native Push registration.',
    },
    {
      id: 'ui-ux',
      category: 'UI/UX quality',
      score: 75,
      status: 'Solid',
      evidence:
        'Clean light-surface boutique aesthetic (#FAFAFA/#FFFFFF/#111111/#F97316), responsive mobile bottom tabs, bilingual Amharic support, and clear payment badges; minor edge case in Web Account modal falling back to cached orders when userOrders is empty.',
    },
    {
      id: 'architecture',
      category: 'Architecture and maintainability',
      score: 48,
      status: 'Needs Work',
      evidence:
        'shared/belikaDomain.ts cleanly centralizes domain math/types for Web + Backend, and src/components/admin/ is modularized; however, server.ts (5,335 lines), src/App.tsx (5,677 lines), and expo/App.tsx (21,944 lines) are overly monolithic with duplicated domain code in Expo.',
    },
    {
      id: 'security',
      category: 'Security and authentication',
      score: 54,
      status: 'Needs Work',
      evidence:
        'Good primitives exist (scrypt + timingSafeEqual, HttpOnly cookie + CSRF X-Requested-With, HMAC-SHA256 Chapa webhooks, SQLite transactions, CSV formula escaping). Severely undermined by unprotected reset-owner-admin without env passcode, un-enforced StaffPermissionMatrix, 4-char password floor on profile/staff, and in-memory rate limits.',
    },
    {
      id: 'performance',
      category: 'Performance',
      score: 61,
      status: 'Moderate',
      evidence:
        'SQLite WAL mode and Vite manual vendor splitting are configured. Bottlenecks include storing base64 product/proof images inside JSON blobs in SQLite, unpaginated 600-item full-catalog payload PUT/GET, and giant React trees in App.tsx / expo/App.tsx.',
    },
    {
      id: 'testing',
      category: 'Testing and release readiness',
      score: 36,
      status: 'Critical Gap',
      evidence:
        '11 backend integration tests in tests/api.test.ts and strict tsc --noEmit pass, but zero frontend unit/component tests, zero Playwright/Detox E2E tests, and zero live provider tests for AI/Chapa/SMTP.',
      unverifiedNotes: 'External Chapa, Verify.ET, Brevo/Resend/SMTP, Gemini/Groq live responses, and Google Maps browser key rendering require production credentials.',
    },
  ],

  featureInventory: [
    {
      id: 'fi-1',
      area: 'Customer Storefront',
      feature: 'Bilingual EN/AM multi-branch catalog (Men, Women, Kids), hero slider, filters & compare',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/App.tsx, src/components/FilterDrawer.tsx, src/components/CompareModal.tsx, expo/App.tsx, shared/belikaDomain.ts',
    },
    {
      id: 'fi-2',
      area: 'Customer Storefront',
      feature: 'Product Detail Modal (variants, zoom, CM/IN sizing chart, fit-tagged verified reviews, waitlist)',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'src/components/ProductDetailModal.tsx (lines 1-1965), WaitlistManager.tsx, /api/products/:id/reviews',
    },
    {
      id: 'fi-3',
      area: 'Customer Storefront',
      feature: 'Related / similar products carousel inside Product Detail view',
      status: 'Partially implemented',
      platforms: 'Expo Only',
      evidence: 'Present in expo/App.tsx:11581; missing in Web src/components/ProductDetailModal.tsx',
      gapNote: 'Web PDP lacks cross-sell carousel.',
    },
    {
      id: 'fi-4',
      area: 'Customer Storefront',
      feature: 'AI Visual Camera Search (Gemini/Groq/OpenRouter/HF server router + browser color/MobileNet)',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'serverAiRouter.ts, POST /api/ai/visual-search, CameraSearchModal.tsx, expo/App.tsx',
      gapNote: 'Live external AI API keys not verifiable in test sandbox; requires at least one configured provider key.',
    },
    {
      id: 'fi-5',
      area: 'Customer Account & Profile',
      feature: 'Customer registration (Email OTP), sign-in, password recovery & guest order lookup',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'server.ts (/api/auth/send-otp, /register, /login, /forgot-password, /api/orders/track), tests/api.test.ts',
    },
    {
      id: 'fi-6',
      area: 'Customer Account & Profile',
      feature: 'Customer order history, 4-step delivery progress, rider info, pre-dispatch cancellation & notifications',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'AccountAndSupportModals.tsx:556-1184, POST /api/orders/:id/cancel, /api/notifications',
    },
    {
      id: 'fi-7',
      area: 'Customer Account & Profile',
      feature: 'Customer self-service profile editing (name, email, phone, avatar, password change)',
      status: 'Missing entirely',
      platforms: 'Backend Only',
      evidence: 'POST /api/profile exists in server.ts:1192, but Web AuthAccountModal (lines 1187-1264) & Expo Customer Profile tab have no edit form.',
      gapNote: 'Only staff/owner have ProfileSettingsModule.',
    },
    {
      id: 'fi-8',
      area: 'Customer Account & Profile',
      feature: 'Saved Delivery Address Book (Home/Work, sub-city, GPS coordinates synced to account)',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'Only a single localStorage string preferredAddress in belika:v2:customerProfile; not persisted in SQLite.',
    },
    {
      id: 'fi-9',
      area: 'Customer Account & Profile',
      feature: 'Post-delivery Returns, Exchanges & Refund Requests',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'POST /api/orders/:id/cancel blocks cancellation once out-for-delivery/completed; no returns schema or UI.',
    },
    {
      id: 'fi-10',
      area: 'Customer Account & Profile',
      feature: 'Active session list/revocation, persisted preferences (language/alerts), & privacy delete/export',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'sessions table exists in serverDb.ts, but no customer-facing session/preference/GDPR controls.',
    },
    {
      id: 'fi-11',
      area: 'Checkout & Payments',
      feature: '2-step Checkout, promo codes, 8 Ethiopian payment methods, receipt proof upload & Verify.ET / Chapa API',
      status: 'Partially implemented',
      platforms: 'Web + Expo + Backend',
      evidence: 'CheckoutView.tsx, server.ts /api/orders & /api/payments/chapa/*',
      gapNote: 'CRITICAL BUG: server.ts:3307 omits branch param in calculateDeliveryFee, ignoring Owner custom area/flat delivery pricing.',
    },
    {
      id: 'fi-12',
      area: 'Checkout & Payments',
      feature: 'Guest Checkout without prior account creation',
      status: 'Missing entirely',
      platforms: 'None',
      evidence: 'POST /api/orders enforces strict getAuthAccount check (401) and UI warns only after reaching checkout.',
    },
    {
      id: 'fi-13',
      area: 'Merchant & Staff Workspace',
      feature: 'Orders & Payment Proof Verification, Support Inbox, Waitlist, Walk-In POS & Stock Ledger',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'StaffConsole.tsx, OrdersInboxModule.tsx, InventoryUploadModule.tsx, WorkspaceHubModule.tsx, tests/api.test.ts',
    },
    {
      id: 'fi-14',
      area: 'Merchant & Staff Workspace',
      feature: 'Granular Department & Role Permission Matrix (StaffPermissionMatrix)',
      status: 'UI present but functionality incomplete',
      platforms: 'Web + Backend',
      evidence: 'StaffDepartmentModule.tsx saves permissions matrix to SQLite, but server.ts never checks individual permission flags on endpoints.',
    },
    {
      id: 'fi-15',
      area: 'Owner Admin Control',
      feature: 'Owner Profile isolation, Staff & Branch CRUD, Product Approval Gate, Store/Hero/Bank Settings, CSV & ZIP Exports',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'ProfileSettingsModule.tsx, StaffDepartmentModule.tsx, StoreSettingsModule.tsx, server.ts:4738-4935, tests/api.test.ts',
    },
    {
      id: 'fi-16',
      area: 'Owner Admin Control',
      feature: 'Owner-only Project Audit & Upgrade Center with Markdown/PDF export',
      status: 'Fully implemented and verified',
      platforms: 'Web + Expo + Backend',
      evidence: 'Added in this deliverable: shared/belikaAuditReport.ts, /api/admin/audit-report*, ProjectAuditCenterModule.tsx, expo/App.tsx.',
    },
    {
      id: 'fi-17',
      area: 'Expo Mobile App',
      feature: 'Native Expo Push registration & Chapa deep link callback',
      status: 'Not verifiable from available code/environment',
      platforms: 'Expo + Backend',
      evidence: 'POST /api/auth/push-token & serverNotify.ts implemented; physical device APNs/FCM push receipt requires Expo Go runtime.',
    },
    {
      id: 'fi-18',
      area: 'Security, Testing & DevOps',
      feature: 'Owner recovery & startup BELIKA_OWNER_PASSWORD sync',
      status: 'Fully implemented and verified',
      platforms: 'Backend Only',
      evidence: 'server.ts recover-owner-password & tests/api.test.ts:1046-1115',
    },
  ],

  missingAndGapReport: [
    {
      id: 'gap-1',
      domain: 'Security & Owner Protection',
      severity: 'Critical',
      title: 'Unprotected /api/auth/reset-owner-admin when BELIKA_ADMIN_PASSCODE is unset',
      currentState:
        'server.ts:740-755 only validates passcode if BELIKA_ADMIN_PASSCODE is non-empty; send-otp (line 918) also deletes an existing non-owner account with matching email if isOwner: true before OTP verification.',
      impact:
        'Any unauthenticated attacker on a deployment missing BELIKA_ADMIN_PASSCODE can wipe Owner accounts and immediately reclaim Owner Admin.',
      recommendedFix:
        'Disable reset-owner-admin completely when BELIKA_ADMIN_PASSCODE is unset (return 403), require an authenticated owner or valid non-empty timing-safe passcode + rate-limit, and never delete existing accounts in send-otp prior to OTP verification.',
      files: ['server.ts'],
    },
    {
      id: 'gap-2',
      domain: 'Checkout & Pricing Integrity',
      severity: 'Critical',
      title: 'Backend order calculation ignores Owner branch deliveryPricing overrides',
      currentState:
        'CheckoutView.tsx computes delivery fees using calculateDeliveryFeeDetail({ ..., branch: checkoutBranch }), while POST /api/orders in server.ts:3307 calls calculateDeliveryFee(...) without passing the branch object.',
      impact:
        'Custom flat rates, area rates, and free-delivery thresholds configured by Owner Admin in Store Settings are ignored on final server totals, causing customer receipt mismatches.',
      recommendedFix:
        'Resolve the order branch in server.ts POST /api/orders from the branch catalog/line departments and pass branch.deliveryPricing into calculateDeliveryFee.',
      files: ['server.ts', 'shared/belikaDomain.ts'],
    },
    {
      id: 'gap-3',
      domain: 'Merchant RBAC Enforcement',
      severity: 'High',
      title: 'StaffPermissionMatrix is saved in SQLite but never enforced by API routes',
      currentState:
        'server.ts only checks acc.role === "owner" || acc.role === "merchant" and branch equality. Disabled permission keys (e.g., canVerifyPayments, canManageProducts, canExportCsv) still succeed via API calls.',
      impact:
        'Staff restrictions configured by the Owner in Staff & Teams are purely cosmetic client-side.',
      recommendedFix:
        'Introduce requireStaffPermission(permissionKey) middleware in server.ts and apply it across payment verification, product mutation, POS, promo, stock adjustment, support, and CSV routes.',
      files: ['server.ts', 'shared/belikaDomain.ts'],
    },
    {
      id: 'gap-4',
      domain: 'Customer Profile & Retention',
      severity: 'High',
      title: 'Incomplete Customer Profile: no self-edit, multi-address book, returns, or session management',
      currentState:
        'Customer Account tab is read-only text (name, identifier, policy), addresses live only as one string in localStorage, and no return/refund workflow exists after dispatch.',
      impact:
        'Repeat customers must re-enter delivery addresses, cannot update phone/password cleanly, and must manually message support for every post-delivery issue.',
      recommendedFix:
        'Build Customer Profile v1: self-edit UI wired to POST /api/profile, synced multi-address book table/columns, notification/language preference sync, and post-delivery Return/Exchange request workflow.',
      files: ['src/components/AccountAndSupportModals.tsx', 'expo/App.tsx', 'serverDb.ts', 'server.ts'],
    },
    {
      id: 'gap-5',
      domain: 'Inventory & Checkout Concurrency',
      severity: 'High',
      title: 'No inventory hold at order placement causes overselling races',
      currentState:
        'POST /api/orders checks variant.stock > 0 at placement without reserving stock; stock is only decremented when staff transition status to confirmed.',
      impact:
        'Two customers can purchase the last unit of a garment simultaneously; the second customer already transferred money before confirmation fails with 409.',
      recommendedFix:
        'Add atomic soft inventory reservation (or reservedStock column with 2-hour TTL on unpaid orders, released on cancel/expiry) inside SQLite runInTransaction.',
      files: ['server.ts', 'serverDb.ts'],
    },
    {
      id: 'gap-6',
      domain: 'Web Customer Privacy Edge Case',
      severity: 'Medium',
      title: 'Account modal falls back to all locally cached orders when userOrders is empty',
      currentState:
        'src/components/AccountAndSupportModals.tsx:556 renders `const displayOrders = userOrders.length > 0 ? userOrders : orders;`.',
      impact:
        'On shared browsers, a newly logged-in user with 0 orders could view guest/previous-user orders stored in local state.',
      recommendedFix:
        'Remove the `orders` fallback for authenticated customers and strictly scope displayed orders to userOrders matched by customerId/identifier.',
      files: ['src/components/AccountAndSupportModals.tsx'],
    },
  ],

  customerProfileSpec: {
    summary:
      'BELIKA currently provides strong Customer Auth (OTP registration, password login/reset) and Order Tracking, but lacks a real Customer Profile hub. The rollout below prioritizes high-value v1 essentials (using existing SQLite and /api/profile foundations) before loyalty and advanced automation.',
    capabilities: [
      {
        capability: 'Self-service profile edit (name, phone, email, avatar) & password update',
        currentState: 'UI present but functionality incomplete',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'Existing POST /api/profile + harmonize password minimum to 6+ chars',
        specification:
          'Add editable form inside Web AuthAccountModal (Profile tab) and Expo Customer Account modal reusing POST /api/profile with current-password verification for credential changes.',
      },
      {
        capability: 'Saved Multi-Address Book (Home/Office, sub-city, landmark, GPS lat/lng)',
        currentState: 'Missing entirely',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'SQLite customer_addresses table or account JSON column + Checkout selector sync',
        specification:
          'Allow saving up to 5 labeled Addis/Regional addresses with default selection, pre-filling Step 1 Checkout and Google Maps pin coordinates across Web & Expo.',
      },
      {
        capability: 'Account-level Language & Notification Preferences (Email, Push, Restock Alerts)',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'Extend StoredAccount preferences in serverDb.ts + /api/profile',
        specification:
          'Persist en/am language and channel opt-ins on the user record so switching devices (Web <-> Expo) preserves notification choices.',
      },
      {
        capability: 'Strict Order History Isolation + Order Receipt / Invoice Download',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 1 (Immediate)',
        businessValue: 'High',
        implementationCost: 'Low',
        dependencies: 'Fix AccountAndSupportModals.tsx:556 fallback',
        specification:
          'Show strictly user-owned orders synced from /api/orders with full item breakdown, promo applied, payment verification badge, and printable/shareable summary.',
      },
      {
        capability: 'Post-Delivery Returns, Size Exchange & Refund Request Flow',
        currentState: 'Missing entirely',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'High',
        implementationCost: 'Medium',
        dependencies: 'Order return window policy (e.g. 7 days from completed) + Merchant Inbox queue',
        specification:
          'Allow customers on completed orders to submit return/exchange requests (wrong size, defect) with photo proof; route to Branch Merchant/Operations queue with restock reconciliation.',
      },
      {
        capability: 'Wishlist & Recently Viewed Cross-Device Sync',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Low',
        dependencies: 'Account wishlistIds/recentlyViewedIds endpoints',
        specification:
          'Wishlist and recentlyViewedIds currently live in localStorage/AsyncStorage only; merge and sync on login across Web & Expo.',
      },
      {
        capability: 'Active Sessions Viewer & Privacy / Account Deletion Controls',
        currentState: 'Missing entirely',
        releaseTarget: 'Release 2 (Next)',
        businessValue: 'Medium',
        implementationCost: 'Medium',
        dependencies: 'GET /api/auth/sessions + DELETE /api/auth/sessions/:id + anonymize-on-delete',
        specification:
          'List active Web/Expo devices with last-seen timestamp, one-tap Sign Out All Devices, and GDPR-style account deactivation preserving anonymized accounting rows.',
      },
      {
        capability: 'Verified-Purchase Product Reviews History & Customer Support Ticket Threading',
        currentState: 'Partially implemented',
        releaseTarget: 'Release 3 (Later)',
        businessValue: 'Medium',
        implementationCost: 'Medium',
        dependencies: 'Existing product_reviews & support_messages tables',
        specification:
          'Show customer-authored reviews & threaded multi-reply support conversations directly inside the Account Center.',
      },
    ],
  },

  discoveredFeatures: [
    {
      id: 'df-1',
      title: 'Server-Enforced Granular Permission Middleware (RBAC Matrix Enforcement)',
      tier: 'Essential',
      priority: 'Critical',
      problemSolved:
        'Prevents branch merchants or restricted department staff from bypassing client UI limits to verify payments, edit catalogs, export CSVs, or record POS sales.',
      whyBelikaNeedsIt:
        'StaffDepartmentModule already lets the Owner configure granular permissions, so the Owner reasonably expects backend security to match UI toggles.',
      dependencies: 'shared/belikaDomain.ts StaffPermissionMatrix + server.ts route handlers',
    },
    {
      id: 'df-2',
      title: 'Soft Inventory Reservation Hold (TTL Stock Lock on Order Placement)',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Eliminates double-selling the last garment unit between the moment a customer transfers via Telebirr/CBE and when staff confirm the order.',
      whyBelikaNeedsIt:
        'Manual Ethiopian bank transfer verification has a human review window; without holds, concurrent shoppers clash and require manual refunds.',
      dependencies: 'SQLite variant reserved_stock tracking + periodic expiry sweep in server.ts',
    },
    {
      id: 'df-3',
      title: 'External Media Asset Storage (R2 / S3 / File Upload Endpoint)',
      tier: 'Recommended',
      priority: 'High',
      problemSolved:
        'Removes multi-megabyte Base64 image data URLs from SQLite JSON payloads, reducing API payload bloat, memory spikes, and sync failures at scale.',
      whyBelikaNeedsIt:
        'Currently product images and payment receipts are serialized inside JSON arrays in SQLite; 200+ products slows bootstrap fetches on Ethiopian mobile networks.',
      dependencies: 'Multipart or binary upload endpoint + public CDN/disk URL migration script',
    },
    {
      id: 'df-4',
      title: 'Post-Delivery Returns, Size Exchange & Refund Ledger',
      tier: 'Essential',
      priority: 'High',
      problemSolved:
        'Replaces ad-hoc phone/Telegram return negotiations with traceable approval, item return-to-stock, and refund proof tracking.',
      whyBelikaNeedsIt:
        'Apparel & footwear have high size-exchange frequency; tying exchanges to StockMovement prevents inventory drift.',
      dependencies: 'Customer Profile Order Detail UI + OrdersInboxModule return tab + SQLite return_requests table',
    },
    {
      id: 'df-5',
      title: 'Promo Code Governance (Expiry Dates, Per-User Cap & Branch Restrictions)',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Prevents indefinite reuse of seasonal promos (e.g., holiday/Meskel campaigns) and controls margin erosion.',
      whyBelikaNeedsIt:
        'PromoCode currently has only active boolean and minSubtotal; adding expiresAt, maxUses, and usedBy validation safeguards campaigns.',
      dependencies: 'PromoCode schema in shared/belikaDomain.ts + server.ts checkout calculation',
    },
    {
      id: 'df-6',
      title: 'Courier Dispatch Sheet & Rider Verification Code (POD)',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Gives local Addis Ababa riders and regional bus dispatchers a clean mobile handoff slip and 4-digit delivery PIN confirmation.',
      whyBelikaNeedsIt:
        'Reduces disputes over "order marked delivered but never received" without paying for an external courier SaaS.',
      dependencies: 'Orders status transition + optional deliveryPin field on StoreOrder',
    },
    {
      id: 'df-7',
      title: 'Scheduled Encrypted SQLite Backup & Restore Utility (Owner Only)',
      tier: 'Recommended',
      priority: 'Medium',
      problemSolved:
        'Protects store orders, staff, and financials against host disk loss or accidental edits.',
      whyBelikaNeedsIt:
        'While Project ZIP excludes .belika_store.sqlite for security, Owner has no dedicated snapshot backup download/verify tool inside Store Settings.',
      dependencies: 'SQLite WAL checkpoint + Owner-only /api/admin/db-backup endpoint',
    },
  ],

  webVsExpoComparison: {
    summary:
      'Both Web and Expo cover the core shopping journey, 8 Ethiopian payment methods, bilingual EN/AM copy, and full Staff/Owner Admin workflows, but code organization and several secondary capabilities diverge significantly.',
    sharedLogicAnalysis:
      'Web (src/) and Express (server.ts) genuinely import shared/belikaDomain.ts for domain types, pricing, payment methods, delivery fee math, and branch helpers. However, expo/App.tsx inlines its own copy of domain constants, types, catalog seed, and fee calculations (largely to keep the Termux single-file App.tsx export easy, though causing subtle drift such as server vs client logic).',
    architectureRecommendation:
      'Keep platform-native UI separate (Tailwind DOM components on Web vs React Native Views/FlatLists on Expo) while extracting shared state/API clients and expo/src/* modular screens. Configure Metro in expo/metro.config.js to resolve ../shared/belikaDomain.ts cleanly (and update /api/export-expo.zip to include shared/belikaDomain.ts + expo/src/) so business rules live in one canonical file with zero duplication.',
    rows: [
      {
        area: 'Code Structure & Modularity',
        webState: 'Modular src/components/* & 8 src/components/admin/* modules; src/App.tsx is 5,677 lines.',
        expoState: 'Single 21,944-line file (expo/App.tsx) containing all customer, admin, styles & domain code.',
        parityStatus: 'Web Ahead',
        recommendation: 'Split expo/App.tsx into expo/src/screens/* & components/* and decompose src/App.tsx into Context/Hooks.',
      },
      {
        area: 'Shared Business Logic',
        webState: 'Imports shared/belikaDomain.ts directly via src/data/belikaCatalog.ts.',
        expoState: 'Duplicates types, banks, promo & delivery fee helpers inline inside expo/App.tsx.',
        parityStatus: 'Web Ahead',
        recommendation: 'Point Expo to shared/belikaDomain.ts via Metro resolver and bundle shared/ in export-expo.zip.',
      },
      {
        area: 'Customer Account Modal',
        webState: '3 tabs inside AuthAccountModal: My Orders, Messages, Profile (+ Track Order link).',
        expoState: 'Customer modal shows Account & Notifications; Orders live in Cart/Track Lookup tabs without editable Profile.',
        parityStatus: 'Web Ahead',
        recommendation: 'Standardize 4-tab Customer Hub across Web & Expo: Profile & Addresses, My Orders, Messages, Security/Preferences.',
      },
      {
        area: 'Product Detail Related Items',
        webState: 'Missing Related Products carousel in ProductDetailModal.tsx.',
        expoState: 'Includes Related/Similar items carousel inside PDP (expo/App.tsx:11581).',
        parityStatus: 'Expo Ahead',
        recommendation: 'Add 4-item "You May Also Like" carousel to Web ProductDetailModal.tsx.',
      },
      {
        area: 'Delivery Map Pin-Drop',
        webState: 'Interactive embedded Google Map pin-drop (@vis.gl/react-google-maps) with draggable marker.',
        expoState: 'Uses text/sub-city selector + reverse-geocode helper + opens external Maps URL.',
        parityStatus: 'Web Ahead',
        recommendation: 'Evaluate react-native-maps or interactive Leaflet WebView for Expo Checkout parity.',
      },
      {
        area: 'Garment Photo Prep & Visual Search',
        webState: 'Canvas studioPhotoPrep background cleanup/crop editor + Gemini/server & browser color search.',
        expoState: 'Native expo-image-picker camera + server Gemini/AI recognition; no client-side studio canvas prep.',
        parityStatus: 'Web Ahead',
        recommendation: 'Keep heavy canvas photo prep Web/server-side; allow server-side image normalization endpoint for Expo uploads.',
      },
      {
        area: 'Push Notifications',
        webState: 'Workbox PWA service worker + in-app notification polling feed.',
        expoState: 'Native Expo Push Token registration (/api/auth/push-token) + live feed.',
        parityStatus: 'Expo Ahead',
        recommendation: 'Keep native Expo push on mobile and add optional Web Push (VAPID) later.',
      },
      {
        area: 'Owner Audit & Upgrade Center',
        webState: 'Full Owner-only Project Audit & Upgrade Center + Markdown/PDF downloads.',
        expoState: 'Full Owner-only Audit tab inside Studio + live /api/admin/audit-report & ticketed .md/.pdf downloads.',
        parityStatus: 'Matched',
        recommendation: 'Maintained in sync via shared/belikaAuditReport.ts + Owner-only API endpoints.',
      },
    ],
  },

  technicalFindings: [
    {
      id: 'tf-1',
      category: 'Security & Auth',
      severity: 'Critical',
      title: 'Reset Owner Admin succeeds with no secret when BELIKA_ADMIN_PASSCODE is unset',
      location: 'server.ts:740-755 & server.ts:918-923',
      rootCause:
        'Conditional check `if (adminPasscode && !verifyPasscodeMatch(...))` evaluates false when env var is empty, allowing unauthenticated Owner deletion. Also /api/auth/send-otp deletes non-owner account with matching email if `isOwner: true` before verifying OTP.',
      remediation:
        'Fail closed (HTTP 403) when BELIKA_ADMIN_PASSCODE is unset; require existing Owner session or non-empty timing-safe passcode + strict rate limit; defer any role/account change until OTP passes.',
    },
    {
      id: 'tf-2',
      category: 'Security & Auth',
      severity: 'High',
      title: 'StaffPermissionMatrix flags are unvalidated across backend routes',
      location: 'server.ts (admin & orders routes) + StaffDepartmentModule.tsx',
      rootCause:
        'Route guards inspect only role === "owner"|"merchant" and assignedBranch without verifying acc.permissions keys stored in SQLite.',
      remediation:
        'Create requirePermission(key) helper resolving effective StaffPermissionMatrix per staff role/department and enforce on all mutation & CSV endpoints.',
    },
    {
      id: 'tf-3',
      category: 'Data Integrity & Checkout',
      severity: 'Critical',
      title: 'Server POST /api/orders drops branch context in calculateDeliveryFee',
      location: 'server.ts:3307 vs shared/belikaDomain.ts:1013',
      rootCause:
        'calculateDeliveryFee is invoked without passing branch.deliveryPricing from branch store settings, reverting custom branch fees to static defaults.',
      remediation:
        'Look up active branch deliveryPricing from normalized store settings on the server and pass it to calculateDeliveryFee before creating the order.',
    },
    {
      id: 'tf-4',
      category: 'Security & Auth',
      severity: 'Medium',
      title: 'Inconsistent password length rules, weak rate limiting & permissive dev CORS',
      location: 'server.ts:169, 671, 876, 1212, 1335',
      rootCause:
        'Registration enforces >=6 chars while /api/profile and /api/admin/staff accept >=4 chars; rateLimitBuckets Map (cap 1500) resets on restart and keys login by ip+identifier; CORS allows any origin if !IS_PRODUCTION.',
      remediation:
        'Enforce >=8 char password policy across all endpoints, back rate limiting in SQLite (with per-IP and per-account counters), and restrict dev CORS to explicit localhost/preview allowlists.',
    },
    {
      id: 'tf-5',
      category: 'Architecture & Maintainability',
      severity: 'High',
      title: 'Extreme single-file bloat in Expo (21,944 LOC), Web App (5,677 LOC) & Server (5,335 LOC)',
      location: 'expo/App.tsx, src/App.tsx, server.ts',
      rootCause:
        'Features accumulated in top-level App files without route/domain router splitting (though src/components/admin/ already shows a clean refactoring pattern).',
      remediation:
        'Split server.ts into express Routers (auth, catalog, orders, payments, admin, ai); extract Context/hooks from src/App.tsx; modularize expo/App.tsx into expo/src/*.',
    },
    {
      id: 'tf-6',
      category: 'Performance & Offline',
      severity: 'High',
      title: 'Base64 product & proof images serialized inside bulk SQLite JSON payloads',
      location: 'serverDb.ts, server.ts PUT /api/admin/products, GET /api/store/bootstrap',
      rootCause:
        'Images stored as inline base64 strings up to 9.5MB inside catalog/order payloads cause high RAM usage, slow first-load JSON parsing, and 600-item full-array rewrites on every edit.',
      remediation:
        'Add binary/multipart upload endpoint storing files under persistent uploads/ or object storage URLs, and paginate/patch individual products via POST/PATCH /api/admin/products/:id.',
    },
    {
      id: 'tf-7',
      category: 'Testing & Release',
      severity: 'High',
      title: 'Zero frontend unit tests, component tests, or E2E browser/mobile tests',
      location: 'tests/api.test.ts (only test file in repo)',
      rootCause:
        'Only backend Supertest integration tests exist (11 specs); React DOM components, checkout math UI, and Expo views have no automated regression coverage.',
      remediation:
        'Add Vitest + React Testing Library specs for Checkout, Customer Profile & Staff RBAC UI, plus Playwright smoke tests for Web critical paths.',
    },
  ],

  upgradeRoadmap: [
    {
      phaseNumber: 1,
      title: 'Critical Security Hardening & Checkout Pricing Integrity',
      priority: 'Critical',
      layers: ['Backend', 'Shared', 'QA/DevOps'],
      objective:
        'Close immediate unauthenticated Owner-reset & OTP pre-deletion risks, enforce granular StaffPermissionMatrix on all backend routes, and fix server branch delivery pricing parity before expanding features.',
      problemsSolved: [
        'Fixes unprotected /api/auth/reset-owner-admin when BELIKA_ADMIN_PASSCODE is unset.',
        'Fixes /api/auth/send-otp deleting non-owner accounts prior to OTP verification.',
        'Enforces StaffPermissionMatrix server-side instead of UI-only toggles.',
        'Passes Owner-configured branch deliveryPricing to calculateDeliveryFee in POST /api/orders.',
        'Removes localStorage guest-order fallback leak in Web AccountAndSupportModals.tsx:556.',
      ],
      affectedModules: ['server.ts', 'shared/belikaDomain.ts', 'src/components/AccountAndSupportModals.tsx', 'tests/api.test.ts'],
      dependencies: 'None — prerequisite before opening Customer Profile or scaling merchants.',
      risksAndCompatibility:
        'Existing Owner accounts remain 100% preserved. Environments missing BELIKA_ADMIN_PASSCODE must explicitly set it if passcode-based owner recovery is desired.',
      acceptanceCriteria: [
        'POST /api/auth/reset-owner-admin returns 403 when BELIKA_ADMIN_PASSCODE is unset or invalid.',
        'POST /api/auth/send-otp with isOwner: true never deletes an existing user before OTP code confirmation.',
        'Merchant missing canVerifyPayments receives HTTP 403 from /api/orders/:id/payment-decision.',
        'POST /api/orders matches CheckoutView.tsx delivery fee for custom branch area & flat rates.',
        'All existing and new security regression tests in tests/api.test.ts pass.',
      ],
    },
    {
      phaseNumber: 2,
      title: 'Customer Profile Hub v1 & Multi-Address Book (Web + Expo)',
      priority: 'High',
      layers: ['Web', 'Expo', 'Backend', 'Database'],
      objective:
        'Deliver a complete, synchronized Customer Profile experience on Web and Expo including self-service profile editing, labeled saved addresses, order isolation, and synced preferences.',
      problemsSolved: [
        'Replaces read-only Customer Profile tab with editable name, phone, email, avatar & password update.',
        'Replaces local-only preferredAddress string with synced multi-address book (up to 5 labeled Addis/Regional addresses + map coordinates).',
        'Harmonizes password rules (6-8+ chars) across registration, profile edit & staff creation.',
        'Syncs EN/AM language & notification opt-ins across Web and Expo.',
      ],
      affectedModules: [
        'src/components/AccountAndSupportModals.tsx',
        'src/components/CheckoutView.tsx',
        'expo/App.tsx',
        'serverDb.ts',
        'server.ts',
      ],
      dependencies: 'Phase 1 security baseline.',
      risksAndCompatibility:
        'Additive SQLite columns/tables only (preserving all existing customer orders and Owner/Staff profiles).',
      acceptanceCriteria: [
        'Logged-in customers can edit profile & change password on both Web and Expo.',
        'Saved addresses persist in SQLite and appear as 1-tap selectors in Step 1 Checkout.',
        'Account modal on Web & Expo shows strictly the logged-in user orders (never guest cache).',
      ],
    },
    {
      phaseNumber: 3,
      title: 'Order Lifecycle Resilience: Soft Stock Holds, Returns/Exchanges & Promo Governance',
      priority: 'High',
      layers: ['Web', 'Expo', 'Backend', 'Database'],
      objective:
        'Prevent last-unit overselling during Ethiopian bank transfer verification, launch post-delivery Return/Exchange requests, and add expiry/usage limits to Promo codes.',
      problemsSolved: [
        'Eliminates concurrent last-item checkout race between placement and staff confirmation.',
        'Adds formal Customer Return / Size Exchange request flow connected to Merchant Orders Inbox & StockMovement.',
        'Prevents unlimited reuse of expired or one-per-customer promo codes.',
      ],
      affectedModules: [
        'serverDb.ts',
        'server.ts',
        'shared/belikaDomain.ts',
        'src/components/AccountAndSupportModals.tsx',
        'src/components/admin/OrdersInboxModule.tsx',
        'src/components/admin/StoreSettingsModule.tsx',
        'expo/App.tsx',
      ],
      dependencies: 'Phase 2 Customer Profile & Orders hub.',
      risksAndCompatibility:
        'Requires transactional migration adding reserved_stock and return_requests without disrupting active orders.',
      acceptanceCriteria: [
        'Concurrent placement for stock=1 succeeds for 1 customer and rejects the 2nd cleanly with out-of-stock message.',
        'Expired/cancelled orders automatically release reserved stock.',
        'Customers can submit a Return/Exchange on completed orders and track status updates from staff.',
        'Expired or exhausted promo codes return clear validation errors at checkout.',
      ],
    },
    {
      phaseNumber: 4,
      title: 'Storefront Parity, Guest Checkout & Cross-Platform UI Enhancements',
      priority: 'Medium',
      layers: ['Web', 'Expo', 'Backend'],
      objective:
        'Close storefront feature gaps between Web and Expo (Web PDP Related Products carousel, verified Guest Checkout token flow, customer-side active session revocation, and thermal POS receipt printing).',
      problemsSolved: [
        'Brings Related/Similar items carousel to Web ProductDetailModal.',
        'Lets first-time shoppers check out via OTP-verified guest order token or inline quick sign-up.',
        'Adds active session list & "Sign out other devices" for customers and staff.',
        'Adds branch-specific inventory visibility when products span locations.',
      ],
      affectedModules: [
        'src/components/ProductDetailModal.tsx',
        'src/components/CheckoutView.tsx',
        'src/components/admin/InventoryUploadModule.tsx',
        'expo/App.tsx',
        'server.ts',
      ],
      dependencies: 'Phases 1–3.',
      risksAndCompatibility:
        'Guest checkout tokens must be tightly scoped and rate-limited to avoid anonymous spam orders.',
      acceptanceCriteria: [
        'Web PDP renders Related Products matching Expo.',
        'Guest shopper can complete checkout smoothly without losing bag state.',
        'Users can inspect and revoke active login sessions.',
      ],
    },
    {
      phaseNumber: 5,
      title: 'Architecture Modularization, Media Storage & Performance Scaling',
      priority: 'High',
      layers: ['Shared', 'Web', 'Expo', 'Backend'],
      objective:
        'Eliminate single-file monolith bottlenecks in Expo (21,944 LOC), Web root (5,677 LOC), and Server (5,335 LOC), share domain logic directly with Expo, and move binary images out of SQLite JSON blobs.',
      problemsSolved: [
        'Removes duplicated domain types/pricing in expo/App.tsx by resolving shared/belikaDomain.ts cleanly.',
        'Splits server.ts into domain routers and src/App.tsx into Context providers + custom hooks.',
        'Replaces full 600-product PUT rewrites & Base64 blobs with incremental product endpoints & file/object storage URLs.',
      ],
      affectedModules: ['expo/App.tsx', 'expo/metro.config.js', 'src/App.tsx', 'server.ts', 'serverDb.ts'],
      dependencies: 'Phases 1–4 feature stabilization.',
      risksAndCompatibility:
        'Must update /api/export-expo.zip generator in server.ts whenever expo/ splits into multiple files so Termux bundles remain plug-and-play.',
      acceptanceCriteria: [
        'Zero duplicated domain constants between shared/belikaDomain.ts and expo/.',
        'Individual product saves use single-item PATCH/POST rather than full catalog array overwrite.',
        'Catalog initial bootstrap payload shrinks by >65% once images resolve via static/CDN URLs.',
      ],
    },
    {
      phaseNumber: 6,
      title: 'Automated Testing, CI/CD, Observability & Production Release Readiness',
      priority: 'Medium',
      layers: ['QA/DevOps', 'Web', 'Expo', 'Backend'],
      objective:
        'Establish full-stack regression safety with frontend unit/component tests, Playwright E2E checkout/admin flows, scheduled SQLite backups, and persistent rate-limiting.',
      problemsSolved: [
        'Closes the frontend/E2E testing gap (currently 0 UI/E2E specs).',
        'Persists rate-limit & security audit logs cleanly in SQLite with Owner backup download.',
        'Adds automated CI check running TypeScript strict check, Vitest unit/API suite & production build.',
      ],
      affectedModules: ['tests/', 'src/components/admin/StoreSettingsModule.tsx', 'server.ts', 'package.json'],
      dependencies: 'Phases 1–5.',
      risksAndCompatibility:
        'Playwright requires browser binaries in CI environment; keep API & unit suites fast (<15s) for local dev.',
      acceptanceCriteria: [
        'Frontend component tests cover Bag, Checkout delivery/promo math, Customer Profile, and Owner RBAC guards.',
        'Playwright E2E verifies full guest-to-customer checkout and Owner approval workflow.',
        'Owner can trigger and verify an on-demand SQLite snapshot backup.',
      ],
    },
  ],

  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'npm test (vitest run tests/api.test.ts)',
        result: 'Passed (verified baseline 11 backend API specs + Owner Audit Center security/PDF/MD specs added in this change)',
        scope: 'Express API auth, RBAC, Owner recovery, order pricing/transactions, ZIP exports, and Owner Audit endpoints.',
      },
      {
        command: 'npx tsc --noEmit (lint_applet) & vite build (compile_applet)',
        result: 'Passed with 0 errors',
        scope: 'Web TypeScript strict check and production SPA bundle compilation.',
      },
    ],
    unverifiableAreas: [
      'Physical Android / iOS Expo Go runtime execution (camera picker, native gestures, AsyncStorage, APNs/FCM push delivery) could not be executed in the headless Linux workspace.',
      'Live external provider handshakes for Chapa, Verify.ET, Brevo/Resend/SMTP email, Telegram bot alerts, and paid Gemini/Groq/OpenRouter keys depend on live environment secrets not present in CI.',
      'Production Workbox PWA service-worker offline caching and mobile browser install prompts were not exercised in a real browser instance.',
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
