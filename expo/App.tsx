import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

import {
  ADDIS_SUBCITIES,
  BELIKA_SHOP_COORDS,
  DEFAULT_BRANCHES,
  DEFAULT_CATEGORIES,
  DEFAULT_DELIVERY_PRICING,
  DEFAULT_PROMO_CODES,
  DEFAULT_STOREFRONT_ANNOUNCEMENT,
  DEFAULT_STORE_LOCATIONS,
  DELIVERY_PROVIDERS,
  ETHIOPIAN_BANKS,
  ETHIOPIA_REGIONAL_CITIES,
  FREE_DELIVERY_THRESHOLD,
  PAYMENT_CATALOG,
  SIZE_GUIDE_CHARTS,
  SIZE_PRESETS,
  STAFF_DEPARTMENTS,
  branchServesDepartment,
  calculateExpoDeliveryFeeDetail,
  colorSwatchHex,
  computeDistanceKm,
  createDefaultBankAccounts,
  estimateAddisDeliveryFee,
  formatFooterBranchLines,
  formatPaymentMethodLabel,
  formatShopNumberLabel,
  getActivePaymentMethods,
  getBankAccountNumber,
  getContextualSizes,
  getPaymentAccountName,
  getPaymentAccountNumber,
  getPopulatedCategories,
  getPopulatedSubcategories,
  isMockupProduct,
  isPaymentMethodActive,
  isProductPubliclyApproved,
  isPromoExpired,
  isWithinScheduleWindow,
  matchesCategoryFilter,
  normalizeBranchMap,
  normalizeCategoryKey,
  normalizeStorefrontAnnouncement,
  resolveFooterStoreBranches,
  resolveImageIndexForColor,
  sanitizeRealBranchField,
  type ActivePaymentMethodOption,
  type AppNotification,
  type ApprovalStatus,
  type AuthUser,
  type BranchDeliveryPricing,
  type BranchDepartment,
  type BranchInfo,
  type CandidateFilter,
  type CandidateKind,
  type CandidateStatus,
  type CartItem,
  type ColorSwatch,
  type CustomerAddress,
  type CustomerProfile,
  type CustomerTab,
  type DeliveryCoordinates,
  type DeliveryProvider,
  type Department,
  type EthiopianBankId,
  type HeroPromoSlide,
  type Language,
  type MatrixRow,
  type NotificationItemSummary,
  type OrderStatus,
  type PaymentMethod,
  type PaymentVerificationStatus,
  type PriceBand,
  type Product,
  type ProductReview,
  type ProductVariant,
  type PromoCode,
  type ShopSale,
  type SortOption,
  type StaffDepartment,
  type StaffSection,
  type StockMovement,
  type StoreBranchLocation,
  type StoreCategory,
  type StoreOrder,
  type SupportMessage,
  type SystemCapacityPayload,
  type TelegramCandidate,
  type UserRole,
  type VisualSearchResult,
  type WaitlistEntry,
  type WorkspaceActivityItem,
  type WorkspaceTask,
  type WorkspaceTaskPriority,
  type WorkspaceTaskStatus,
} from "./src/domain";
import {
  DEFAULT_API_BASE,
  DEV_API_BASE,
  INSTAGRAM_URL,
  PUBLISHED_API_BASE,
  SHARED_API_BASE,
  SHARED_PROXY_TOKEN,
  buildProxyRequestInit,
  ensureSharedProxySession,
  getUrlOrigin,
  proxyFetch,
  safeFetchJson,
} from "./src/proxyApi";
import {
  DEFAULT_PRODUCTS,
  PRODUCTS,
  TELEGRAM_PREVIEW_CANDIDATES,
  getInitialSizes,
} from "./src/seedCatalog";
import {
  ADDIS_PRESETS,
  ADDIS_ZONES,
  BELIKA_LOGO_ICON,
  BELIKA_LOGO_SPLASH,
  BELIKA_LOGO_TRANSPARENT,
  CATEGORY_THUMBNAILS,
  COLORS,
  COPY,
  GALLERY_WIDTH,
  HERO_PREVIEW_PHOTO,
  HERO_PROMO_SLIDES,
  HUB_COLORS,
  PDP_SLIDE_HEIGHT,
  SCREEN_WIDTH,
  STORAGE_KEYS,
  TOP_INSET,
  convertCmTextToInches,
  getLocalizedCategory,
  getLocalizedColor,
  getLocalizedSize,
  hubFormatAddressTitle,
  hubFormatDateTime,
  hubFormatShortDate,
  hubGetInitials,
  monogramFor,
  resolveImageSource,
} from "./src/themeAndCopy";
import {
  BoutiqueBagIcon,
  BoutiqueCameraIcon,
  BoutiqueCategoriesIcon,
  BoutiqueExternalLinkIcon,
  BoutiqueHomeIcon,
  BoutiqueMessageIcon,
  BoutiquePackageIcon,
  BoutiquePhoneIcon,
  BoutiquePinIcon,
  BoutiqueSearchIcon,
  BoutiqueSendIcon,
  BoutiqueUploadIcon,
  BoutiqueUserIcon,
  HubBellIcon,
  HubDressEmblem,
  HubLockIcon,
  HubShieldCheckIcon,
  HubSolidBagIcon,
  TibebStrip,
} from "./src/components/BoutiqueIcons";
import {
  ExpoProductCard,
  FlashCountdownBadge,
  TrackerStepRow,
  ZoomablePhoto,
} from "./src/components/StorefrontWidgets";
import { CustomerReturnsSection } from "./src/components/CustomerReturnsSection";
import { ActiveSessionsCard } from "./src/components/ActiveSessionsCard";
import { StaffReturnsPanel } from "./src/components/admin/StaffReturnsPanel";
import { StaffPermissionsMatrixCard } from "./src/components/admin/StaffPermissionsMatrixCard";
import { EncryptedBackupsCard } from "./src/components/admin/EncryptedBackupsCard";
import {
  getNativeGpsCoordinates,
  registerPushTokenSafely,
} from "./src/services/nativeIntegrations";
import { ExpoDiscoveryRail } from "./src/components/ExpoDiscoveryRail";
import { ExpoLoyaltyPanel } from "./src/components/ExpoLoyaltyPanel";
import { ExpoOrderTimeline } from "./src/components/ExpoOrderTimeline";
import {
  ExpoWishlistShareAndAlerts,
  extractWishlistTokenFromInput,
} from "./src/components/ExpoWishlistShareAndAlerts";
import { ExpoSharedWishlistModal } from "./src/components/ExpoSharedWishlistModal";
import { ExpoProductRecommendations } from "./src/components/ExpoProductRecommendations";
import ExpoAnalyticsIntelligencePanel from "./src/components/admin/ExpoAnalyticsIntelligencePanel";
import ExpoSupplyChainPanel from "./src/components/admin/ExpoSupplyChainPanel";
import ExpoMarketingPanel from "./src/components/admin/ExpoMarketingPanel";
import { ExpoCompareModal } from "./src/components/ExpoCompareModal";
import { styles } from "./src/styles";

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<CustomerTab>('shop');
  const [department, setDepartment] = useState<Department>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [query, setQuery] = useState('');

  const [showFilters, setShowFilters] = useState(false);
  const [dealsOnly, setDealsOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(false);
  const [showCategoryDrawer, setShowCategoryDrawer] = useState(false);
  const [drawerBrowseDep, setDrawerBrowseDep] = useState<Department>('All');
  const [drawerCatQuery, setDrawerCatQuery] = useState('');
  const [drawerViewMode, setDrawerViewMode] = useState<'grid' | 'expanded'>('grid');
  const [showSplash, setShowSplash] = useState(true);
  const [showPromoBanner, setShowPromoBanner] = useState(true);
  const [colorFilter, setColorFilter] = useState<string>('All');
  const [sizeFilter, setSizeFilter] = useState<string>('All');
  const [priceBand, setPriceBand] = useState<PriceBand>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [categories, setCategories] = useState<StoreCategory[]>(DEFAULT_CATEGORIES);
  const [promos, setPromos] = useState<PromoCode[]>(DEFAULT_PROMO_CODES);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [showStaff, setShowStaff] = useState(false);
  const [staffSection, setStaffSection] = useState<StaffSection>('hub');
  const [hubSubTab, setHubSubTab] = useState<'queue' | 'analytics'>('queue');
  const [stockSubTab, setStockSubTab] = useState<'list' | 'intel' | 'supply'>('list');
  const [promosSubTab, setPromosSubTab] = useState<'codes' | 'marketing'>('codes');
  const [showOrderRequest, setShowOrderRequest] = useState(false);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [staffDeliveryPins, setStaffDeliveryPins] = useState<Record<string, string>>({});
  const [trackingOrder, setTrackingOrder] = useState<StoreOrder | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [telegramCandidates, setTelegramCandidates] = useState<TelegramCandidate[]>(
    TELEGRAM_PREVIEW_CANDIDATES,
  );
  const [candidateFilter, setCandidateFilter] = useState<CandidateFilter>('pending');
  const [draftSourceId, setDraftSourceId] = useState<string | null>(null);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_API_BASE);
  const [serverReachable, setServerReachable] = useState<'checking' | 'online' | 'not-published' | 'offline'>('checking');
  const [showServerConfigInAuth, setShowServerConfigInAuth] = useState(false);
  const [expandedExpoProducts, setExpandedExpoProducts] = useState<Record<string, boolean>>({});
  const [expandedExpoSizes, setExpandedExpoSizes] = useState<Record<string, boolean>>({});
  const [addExpoColorInputs, setAddExpoColorInputs] = useState<
    Record<string, { color: string; stock: string }>
  >({});
  const [showAddExpoSizeForProduct, setShowAddExpoSizeForProduct] = useState<string | null>(null);
  const [newExpoSizeName, setNewExpoSizeName] = useState('');
  const [newExpoSizeColor, setNewExpoSizeColor] = useState('');
  const [newExpoSizeStock, setNewExpoSizeStock] = useState('1');

  // Stock filter, Edit Product, Approvals & Walk-In Sales states
  const [stockQuery, setStockQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending_approval' | 'approved' | 'rejected'>('all');
  const [rejectionDrafts, setRejectionDrafts] = useState<Record<string, string>>({});
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [shopSales, setShopSales] = useState<ShopSale[]>([]);
  const [posProductId, setPosProductId] = useState('');
  const [posVariantId, setPosVariantId] = useState('');
  const [posQty, setPosQty] = useState('1');
  const [posPayment, setPosPayment] = useState<PaymentMethod>('cod');
  const [posNotes, setPosNotes] = useState('');
  const [posSubmitting, setPosSubmitting] = useState(false);
  const [posFeedback, setPosFeedback] = useState<string | null>(null);
  const [voidTargetSaleId, setVoidTargetSaleId] = useState<string | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');
  const [voidingSaleId, setVoidingSaleId] = useState<string | null>(null);
  const [exportingCsvType, setExportingCsvType] = useState<'sales' | 'inventory' | null>(null);
  const [catalogSyncing, setCatalogSyncing] = useState(true);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percent' | 'fixed'>('percent');
  const [newPromoValue, setNewPromoValue] = useState('');
  const [newPromoMin, setNewPromoMin] = useState('');

  // Hero Carousel, Card Color Preview & PDP Zoom Pan Lock
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [cardPreviewColors, setCardPreviewColors] = useState<Record<string, string>>({});
  const [isImageZoomed, setIsImageZoomed] = useState(false);

  // Role-Based Auth, Editable Branch Directory & Customer Support
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [hasOwnerSetup, setHasOwnerSetup] = useState<boolean>(true);
  const [ownerLoginHint, setOwnerLoginHint] = useState<string | null>(null);
  const [passcodeRequired, setPasscodeRequired] = useState<boolean>(false);
  const [chapaConfigured, setChapaConfigured] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'claim-owner'>('signin');
  const [authName, setAuthName] = useState('');
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authOwnerPin, setAuthOwnerPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [firstLoginCurrentPin, setFirstLoginCurrentPin] = useState('');
  const [firstLoginNewPin, setFirstLoginNewPin] = useState('');
  const [firstLoginConfirmPin, setFirstLoginConfirmPin] = useState('');
  const [firstLoginPinSubmitting, setFirstLoginPinSubmitting] = useState(false);
  const [firstLoginPinError, setFirstLoginPinError] = useState<string | null>(null);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [pendingOtpEmail, setPendingOtpEmail] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'verify' | 'passcode' | null>(null);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetOwnerPasscode, setResetOwnerPasscode] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showOwnerResetPasscode, setShowOwnerResetPasscode] = useState(false);
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  const [branches, setBranches] = useState<Record<BranchDepartment, BranchInfo>>(DEFAULT_BRANCHES);
  const [selectedFooterBranchId, setSelectedFooterBranchId] = useState<string>('megenagna');
  const [showFooterDeptMenu, setShowFooterDeptMenu] = useState(false);
  const [showFooterBranchMenu, setShowFooterBranchMenu] = useState(false);
  const [showBranchDrawer, setShowBranchDrawer] = useState(false);
  const [branchDrawerFilter, setBranchDrawerFilter] = useState<Department>('All');
  const [expandedDrawerBranchId, setExpandedDrawerBranchId] = useState<string | null>('megenagna');
  const [expandedFooterChannel, setExpandedFooterChannel] = useState<'tiktok' | 'telegram' | null>(null);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportTopic, setSupportTopic] = useState('Order & Payment');
  const [supportOrderId, setSupportOrderId] = useState('');
  const [supportMessageText, setSupportMessageText] = useState('');
  const [supportFeedback, setSupportFeedback] = useState<string | null>(null);
  const [registeredCustomers, setRegisteredCustomers] = useState<AuthUser[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customersLoading, setCustomersLoading] = useState(false);

  // Waitlist & Track Order Lookup
  const [waitlistEntries, setWaitlistEntries] = useState<WaitlistEntry[]>([]);
  const [waitlistContact, setWaitlistContact] = useState('');
  const [showTrackLookupModal, setShowTrackLookupModal] = useState(false);
  const [trackOrderIdInput, setTrackOrderIdInput] = useState('');
  const [trackPhoneInput, setTrackPhoneInput] = useState('');
  const [trackLookupResult, setTrackLookupResult] = useState<StoreOrder | null>(null);
  const [trackLookupError, setTrackLookupError] = useState<string | null>(null);
  const [trackLookupLoading, setTrackLookupLoading] = useState(false);

  // Studio Category Filter + Matrix Variant Builder + Owner Admin + Workspace + Profile
  const [catViewDept, setCatViewDept] = useState<Department>('All');
  const [matrixPreset, setMatrixPreset] = useState<keyof typeof SIZE_PRESETS>('apparel');
  const [matrixSelectedColor, setMatrixSelectedColor] = useState('');
  const [matrixCustomColor, setMatrixCustomColor] = useState('');
  const [matrixPickedSizes, setMatrixPickedSizes] = useState<string[]>([]);
  const [matrixQtyInput, setMatrixQtyInput] = useState('5');
  const [uploadMatrix, setUploadMatrix] = useState<MatrixRow[]>([]);

  const [ownerAdminBranchFilter, setOwnerAdminBranchFilter] = useState<Department>('All');
  const [hubQueueFilter, setHubQueueFilter] = useState<'all' | 'approvals' | 'payments' | 'support' | 'stock'>('all');
  const [hubFulfillmentOpen, setHubFulfillmentOpen] = useState(false);
  const [hubReplyMsgId, setHubReplyMsgId] = useState<string | null>(null);
  const [hubReplyDrafts, setHubReplyDrafts] = useState<Record<string, string>>({});

  const [workspaceTasks, setWorkspaceTasks] = useState<WorkspaceTask[]>([]);
  const [workspaceAudit, setWorkspaceAudit] = useState<WorkspaceActivityItem[]>([]);
  const [workspaceTeam, setWorkspaceTeam] = useState<AuthUser[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceSegment, setWorkspaceSegment] = useState<'all' | 'urgent' | 'in_progress' | 'completed'>('all');
  const [workspaceDeptFilter, setWorkspaceDeptFilter] = useState<'All' | StaffDepartment>('All');
  const [showTaskCreator, setShowTaskCreator] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskDept, setNewTaskDept] = useState<StaffDepartment>('Operations');
  const [newTaskPriority, setNewTaskPriority] = useState<WorkspaceTaskPriority>('medium');
  const [newTaskBranch, setNewTaskBranch] = useState<Department>('All');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState('');

  const [staffAccounts, setStaffAccounts] = useState<AuthUser[]>([]);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffIdentifier, setNewStaffIdentifier] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('merchant');
  const [newStaffBranch, setNewStaffBranch] = useState<Department>('Women');
  const [newStaffDept, setNewStaffDept] = useState<StaffDepartment>('Operations');
  const [newStaffJobTitle, setNewStaffJobTitle] = useState('Branch Merchant');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffDeptFilter, setStaffDeptFilter] = useState<'All' | StaffDepartment>('All');
  const [editingStaffMember, setEditingStaffMember] = useState<AuthUser | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffJobTitle, setEditStaffJobTitle] = useState('');
  const [editStaffDept, setEditStaffDept] = useState<StaffDepartment>('Operations');
  const [editStaffBranch, setEditStaffBranch] = useState<Department>('All');
  const [editStaffPin, setEditStaffPin] = useState('');

  const [editingBranchDept, setEditingBranchDept] = useState<BranchDepartment>('Women');
  const [storeSubTab, setStoreSubTab] = useState<
    'locations' | 'delivery' | 'payments' | 'social' | 'hero' | 'promos' | 'system'
  >('locations');
  const [expandedAdminBranchIdx, setExpandedAdminBranchIdx] = useState<number | null>(0);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaRate, setNewAreaRate] = useState('');
  const [systemCapacity, setSystemCapacity] = useState<SystemCapacityPayload | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);
  const [auditReportData, setAuditReportData] = useState<{
    reportTitle: string;
    version: string;
    auditDate: string;
    maturityStage: string;
    overallScore: number;
    executiveSummary: string;
    scorecard: Array<{ id: string; category: string; score: number; status: string; evidence: string; unverifiedNotes?: string }>;
    missingAndGapReport: Array<{ id: string; domain: string; severity: string; title: string; currentState: string; impact: string; recommendedFix: string }>;
    customerProfileSpec: { summary: string; capabilities: Array<{ capability: string; currentState: string; releaseTarget: string; specification: string }> };
    discoveredFeatures: Array<{ id: string; title: string; tier: string; priority: string; problemSolved: string; whyBelikaNeedsIt: string }>;
    webVsExpoComparison: { summary: string; architectureRecommendation: string; rows: Array<{ area: string; parityStatus: string; webState: string; expoState: string; recommendation: string }> };
    technicalFindings: Array<{ id: string; category: string; severity: string; title: string; location: string; rootCause: string; remediation: string }>;
    upgradeRoadmap: Array<{ phaseNumber: number; title: string; priority: string; layers: string[]; objective: string; problemsSolved: string[]; dependencies: string; acceptanceCriteria: string[] }>;
    testResultsAndLimitations: { verifiedCommands: Array<{ command: string; result: string }>; unverifiableAreas: string[] };
  } | null>(null);
  const [auditReportLoading, setAuditReportLoading] = useState(false);
  const [auditReportError, setAuditReportError] = useState<string | null>(null);
  const [auditSubTab, setAuditSubTab] = useState<
    'scorecard' | 'gaps' | 'customer' | 'parity' | 'security' | 'roadmap'
  >('scorecard');
  const [auditDownloading, setAuditDownloading] = useState<'md' | 'pdf' | null>(null);

  const [profileName, setProfileName] = useState('');
  const [profileJobTitle, setProfileJobTitle] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileCurrentPw, setProfileCurrentPw] = useState('');
  const [profileNewPw, setProfileNewPw] = useState('');
  const [profileConfirmPw, setProfileConfirmPw] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Phase 2 Customer Profile Hub (Persistent Addresses & Server-Synced Wishlist)
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [customerHubTab, setCustomerHubTab] = useState<
    'overview' | 'orders' | 'wishlist' | 'addresses' | 'security' | 'inbox' | 'profile' | 'rewards'
  >('overview');
  const [profileHubMode, setProfileHubMode] = useState<'executive' | 'personal'>('executive');
  const [hubWishlistNotice, setHubWishlistNotice] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipientName, setAddrRecipientName] = useState('');
  const [addrRecipientPhone, setAddrRecipientPhone] = useState('');
  const [addrCity, setAddrCity] = useState('Addis Ababa');
  const [addrSubcity, setAddrSubcity] = useState('Bole Subcity');
  const [addrLine, setAddrLine] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrLat, setAddrLat] = useState('');
  const [addrLng, setAddrLng] = useState('');
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrSaving, setAddrSaving] = useState(false);
  const [addrFeedback, setAddrFeedback] = useState<string | null>(null);
  const [showCustomerPwForm, setShowCustomerPwForm] = useState(false);
  const [sharedWishlistModalToken, setSharedWishlistModalToken] = useState<string | null>(null);
  const [watchedPriceProductIds, setWatchedPriceProductIds] = useState<string[]>([]);
  const [priceAlertBusyId, setPriceAlertBusyId] = useState<string | null>(null);
  const favoritesRef = useRef<string[]>([]);
  const syncedWishlistUserIdRef = useRef<string | null>(null);
  const cartSyncedUserIdRef = useRef<string | null>(null);
  const syncedRecentUserIdRef = useRef<string | null>(null);
  const latestCartItemsRef = useRef<CartItem[]>([]);
  const latestAuthTokenRef = useRef<string | null>(null);
  const latestApiBaseRef = useRef<string>(DEFAULT_API_BASE);
  const hubScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);
  useEffect(() => {
    latestCartItemsRef.current = cartItems;
  }, [cartItems]);
  useEffect(() => {
    latestAuthTokenRef.current = authToken;
  }, [authToken]);
  useEffect(() => {
    latestApiBaseRef.current = apiBaseUrl;
  }, [apiBaseUrl]);

  const mainScrollRef = useRef<React.ComponentRef<typeof FlatList<Product>>>(null);
  const staffScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const galleryScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [storageReady, setStorageReady] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [pdpQty, setPdpQty] = useState(1);
  const [pdpTab, setPdpTab] = useState<'overview' | 'size-guide' | 'reviews'>('overview');
  const [showPdpStickyBar, setShowPdpStickyBar] = useState(false);
  const [pdpError, setPdpError] = useState<string | null>(null);
  const [includeBundlePartner, setIncludeBundlePartner] = useState(true);
  const [bundleFeedback, setBundleFeedback] = useState<string | null>(null);
  const [calcHeightCm, setCalcHeightCm] = useState('170');
  const [calcWeightKg, setCalcWeightKg] = useState('65');
  const [calcFitPref, setCalcFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular');
  const [fitChildAgeYrs, setFitChildAgeYrs] = useState('7');
  const [fitFootCm, setFitFootCm] = useState('24.5');
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'in'>('cm');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'true-to-size' | 'runs-small' | 'runs-large'>('all');
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewFit, setReviewFit] = useState<'runs-small' | 'true-to-size' | 'runs-large'>('true-to-size');
  const [reviewComment, setReviewComment] = useState('');

  // Customer Camera Visual Search Modal
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [visualPreviewUri, setVisualPreviewUri] = useState<string | null>(null);
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [visualResult, setVisualResult] = useState<VisualSearchResult | null>(null);

  // Staff Upload & AI State
  const [uploadedPhotoUris, setUploadedPhotoUris] = useState<string[]>([]);
  const [uploadedBase64Images, setUploadedBase64Images] = useState<string[]>([]);
  const [perImageColors, setPerImageColors] = useState<string[]>([]);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [batchAiAnalyzing, setBatchAiAnalyzing] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [serverTestMsg, setServerTestMsg] = useState<string | null>(null);
  const [detectedSwatches, setDetectedSwatches] = useState<ColorSwatch[]>([]);
  const [newName, setNewName] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newDepartment, setNewDepartment] = useState<Exclude<Department, 'All'>>('Women');
  const [newCategory, setNewCategory] = useState('Dresses & Kemis');
  const [newSubcategory, setNewSubcategory] = useState('');
  const [newSizes, setNewSizes] = useState('');
  const [newColors, setNewColors] = useState('');
  const [newInitialStock, setNewInitialStock] = useState('');
  const [newFabric, setNewFabric] = useState('');
  const [newSizeGuidance, setNewSizeGuidance] = useState('');
  const [newSizeGuidanceAm, setNewSizeGuidanceAm] = useState('');

  // Staff Category Builder
  const [catName, setCatName] = useState('');
  const [catNameAm, setCatNameAm] = useState('');
  const [catDepartment, setCatDepartment] = useState<Department>('All');
  const [catSubcategories, setCatSubcategories] = useState('');

  // Checkout + Promo + Payment Proof + Delivery Provider & Subcity State
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryProvider, setDeliveryProvider] = useState<DeliveryProvider>('mela');
  const [deliveryCity, setDeliveryCity] = useState('Addis Ababa');
  const [customCityInput, setCustomCityInput] = useState('');
  const [deliverySubcity, setDeliverySubcity] = useState('Bole Subcity');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentProofImage, setPaymentProofImage] = useState<string | undefined>(undefined);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [chapaInitializing, setChapaInitializing] = useState(false);
  const [paymentVerifyChecking, setPaymentVerifyChecking] = useState(false);
  const [paymentVerifyFeedback, setPaymentVerifyFeedback] = useState<{
    status: 'verified' | 'pending' | 'error';
    message: string;
  } | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLandmark, setDeliveryLandmark] = useState('');
  const [deliveryCoords, setDeliveryCoords] = useState<DeliveryCoordinates | undefined>(undefined);
  const [deliveryZone, setDeliveryZone] = useState<string | undefined>(undefined);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | undefined>(undefined);
  const [estimatedDeliveryFee, setEstimatedDeliveryFee] = useState<number>(140);
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  const [isEditingCheckoutContact, setIsEditingCheckoutContact] = useState(false);
  const [showInternationalDelivery, setShowInternationalDelivery] = useState(false);
  const [internationalCountry, setInternationalCountry] = useState('US');
  const [internationalAddress, setInternationalAddress] = useState('');
  const [locationSearchInput, setLocationSearchInput] = useState('');
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placeSuggestions, setPlaceSuggestions] = useState<
    Array<{ description: string; placeId?: string; mainText?: string; secondaryText?: string }>
  >([]);
  const [showPlaceSuggestions, setShowPlaceSuggestions] = useState(false);
  const [confirmedLocationInfo, setConfirmedLocationInfo] = useState<{
    area: string;
    fee: number;
    isExact: boolean;
  } | null>(null);
  const [isBagSummaryExpanded, setIsBagSummaryExpanded] = useState(false);
  const [showCheckoutMapPin, setShowCheckoutMapPin] = useState(false);
  const [copiedPaymentKey, setCopiedPaymentKey] = useState<string | null>(null);

  const t = COPY[language];
  const isStaffUser = currentUser?.role === 'merchant' || currentUser?.role === 'owner';
  const isOwnerUser = currentUser?.role === 'owner';
  const assignedBranch = currentUser?.assignedBranch;
  const isBranchScoped =
    currentUser?.role === 'merchant' &&
    (assignedBranch === 'Men' || assignedBranch === 'Women' || assignedBranch === 'Kids');
  const scopedBranch: BranchDepartment | null = isBranchScoped
    ? (assignedBranch as BranchDepartment)
    : null;

  useEffect(() => {
    if (scopedBranch) {
      setNewDepartment(scopedBranch);
      setCatDepartment(scopedBranch);
      setCatViewDept(scopedBranch);
    }
  }, [scopedBranch]);

  useEffect(() => {
    let active = true;
    const loadSavedStore = async () => {
      try {
        const entries = (await AsyncStorage.multiGet(Object.values(STORAGE_KEYS))) as Array<[string, string | null]>;
        const saved = new Map<string, string | null>(entries);
        const savedProducts = saved.get(STORAGE_KEYS.products);
        const savedCategories = saved.get(STORAGE_KEYS.categories);
        const savedCart = saved.get(STORAGE_KEYS.cart);
        const savedFavorites = saved.get(STORAGE_KEYS.favorites);
        const savedRecent = saved.get(STORAGE_KEYS.recentlyViewed);
        const savedOrders = saved.get(STORAGE_KEYS.orders);
        const savedMovements = saved.get(STORAGE_KEYS.movements);
        const savedPromos = saved.get(STORAGE_KEYS.promos);
        const savedProfile = saved.get(STORAGE_KEYS.profile);
        const savedTelegramCandidates = saved.get(STORAGE_KEYS.telegramCandidates);
        const savedBranches = saved.get(STORAGE_KEYS.branches);
        const savedSupport = saved.get(STORAGE_KEYS.supportMessages);
        const savedWaitlist = saved.get(STORAGE_KEYS.waitlist);
        const savedShopSales = saved.get(STORAGE_KEYS.shopSales);
        const savedApiBase = saved.get(STORAGE_KEYS.apiBaseUrl);

        if (savedProducts) {
          const parsed = JSON.parse(savedProducts);
          if (Array.isArray(parsed)) {
            setProducts(
              parsed.map((item: Product) => {
                const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
                return {
                  ...defaultMatch,
                  ...item,
                  category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                  images: defaultMatch?.images ?? item.images,
                  variants: item.variants?.length ? item.variants : defaultMatch?.variants,
                };
              }),
            );
          }
        }
        if (savedCategories) {
          const parsed = JSON.parse(savedCategories);
          if (Array.isArray(parsed) && parsed.length > 0) setCategories(parsed);
        }
        if (savedCart) {
          const parsed = JSON.parse(savedCart);
          if (Array.isArray(parsed)) setCartItems(parsed);
        }
        if (savedFavorites) {
          const parsed = JSON.parse(savedFavorites);
          if (Array.isArray(parsed)) setFavorites(parsed);
        }
        if (savedRecent) {
          const parsed = JSON.parse(savedRecent);
          if (Array.isArray(parsed)) setRecentlyViewedIds(parsed);
        }
        if (savedOrders) {
          const parsed = JSON.parse(savedOrders);
          if (Array.isArray(parsed)) setOrders(parsed);
        }
        if (savedMovements) {
          const parsed = JSON.parse(savedMovements);
          if (Array.isArray(parsed)) setMovements(parsed);
        }
        if (savedPromos) {
          const parsed = JSON.parse(savedPromos);
          if (Array.isArray(parsed) && parsed.length > 0) setPromos(parsed);
        }
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile) as CustomerProfile;
          if (parsed && typeof parsed === 'object') {
            setCustomerProfile(parsed);
            if (parsed.name) setCustomerName(parsed.name);
            if (parsed.phone) setCustomerPhone(parsed.phone);
            if (parsed.preferredCity) setDeliveryCity(parsed.preferredCity);
            if (parsed.preferredSubcity) setDeliverySubcity(parsed.preferredSubcity);
            if (parsed.preferredAddress) setDeliveryAddress(parsed.preferredAddress);
            if (parsed.preferredLandmark) setDeliveryLandmark(parsed.preferredLandmark);
            if (parsed.preferredZone) setDeliveryZone(parsed.preferredZone);
          }
        }
        if (savedBranches) {
          const parsed = JSON.parse(savedBranches);
          if (parsed && parsed.Women && parsed.Men && parsed.Kids) {
            setBranches(normalizeBranchMap(parsed));
          }
        }
        if (savedSupport) {
          const parsed = JSON.parse(savedSupport);
          if (Array.isArray(parsed)) setSupportMessages(parsed);
        }
        if (savedWaitlist) {
          const parsed = JSON.parse(savedWaitlist);
          if (Array.isArray(parsed)) setWaitlistEntries(parsed);
        }
        if (savedShopSales) {
          const parsed = JSON.parse(savedShopSales);
          if (Array.isArray(parsed)) setShopSales(parsed);
        }
        if (savedTelegramCandidates) {
          const parsed = JSON.parse(savedTelegramCandidates);
          if (Array.isArray(parsed)) setTelegramCandidates(parsed);
        }
        if (savedApiBase && savedApiBase.trim()) {
          const cleaned = savedApiBase.trim();
          const isStaleProjectUrl =
            cleaned.includes('yz7izvq72qmobesx2qkbpb') ||
            cleaned.includes('koeh254wp46rbpjoh4mhdn') ||
            cleaned.includes('europe-west3.run.app') ||
            cleaned === DEV_API_BASE ||
            cleaned === SHARED_API_BASE;
          setApiBaseUrl(isStaleProjectUrl ? PUBLISHED_API_BASE : cleaned);
        }
      } catch (error) {
        console.warn('Could not load Belika local data', error);
      } finally {
        if (active) setStorageReady(true);
      }
    };
    void loadSavedStore();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    const timer = setTimeout(() => setShowSplash(false), 1500);
    return () => clearTimeout(timer);
  }, [storageReady]);

  const heroPausedRef = useRef(false);
  useEffect(() => {
    heroPausedRef.current = Boolean(
      showStaff ||
        selectedProduct ||
        showAuthModal ||
        showOrderRequest ||
        showCategoryDrawer ||
        activeTab === 'cart' ||
        department !== 'All',
    );
  }, [showStaff, selectedProduct, showAuthModal, showOrderRequest, showCategoryDrawer, activeTab, department]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!heroPausedRef.current) {
        setHeroSlideIndex((prev) => (prev + 1) % HERO_PROMO_SLIDES.length);
      }
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    const base = apiBaseUrl.replace(/\/+$/, '');
    setServerReachable('checking');
    (async () => {
      await ensureSharedProxySession(base);
      if (!active) return;
      proxyFetch(`${base}/api/health`)
        .then(async (res) => {
          const text = await res.text();
          if (!active) return;
          if (res.status === 404 && (base.includes('ais-pre-') || base.includes('belikaonlinestore.ai.studio'))) {
            setServerReachable('not-published');
            return;
          }
          if (!res.ok || text.trim().startsWith('<')) {
            setServerReachable('offline');
            return;
          }
          setServerReachable('online');
          try {
            const parsedHealth = JSON.parse(text) as { chapaConfigured?: boolean };
            setChapaConfigured(Boolean(parsedHealth?.chapaConfigured));
          } catch {
            // ignore non-json health payload
          }
        })
        .catch(() => {
          if (active) setServerReachable('offline');
        });
      proxyFetch(`${base}/api/store/branches`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && data?.branches?.Women) setBranches(normalizeBranchMap(data.branches));
        })
        .catch(() => {});
      proxyFetch(`${base}/api/auth/status`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && typeof data?.hasOwner === 'boolean') {
            setHasOwnerSetup(data.hasOwner);
            if (data.hasOwner) {
              setAuthMode((prev) => (prev === 'claim-owner' ? 'signin' : prev));
            }
            if (typeof data.ownerIdentifier === 'string') setOwnerLoginHint(data.ownerIdentifier);
            setPasscodeRequired(Boolean(data.passcodeRequired));
          }
        })
        .catch(() => {});
      proxyFetch(`${base}/api/products`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.products) && data.products.length > 0) {
            setProducts(
              (data.products as Product[]).map((item) => {
                const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
                return {
                  ...defaultMatch,
                  ...item,
                  category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                  images: item.images?.length ? item.images : defaultMatch?.images,
                  variants: item.variants?.length ? item.variants : defaultMatch?.variants,
                };
              }),
            );
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setCatalogSyncing(false);
        });
      proxyFetch(`${base}/api/promos`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.promos)) setPromos(data.promos as PromoCode[]);
        })
        .catch(() => {});
      proxyFetch(`${base}/api/categories`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.categories) && data.categories.length > 0) {
            setCategories(data.categories as StoreCategory[]);
          }
        })
        .catch(() => {});
    })();
    return () => {
      active = false;
    };
  }, [apiBaseUrl]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      const base = apiBaseUrl.replace(/\/+$/, '');
      const isStaff = currentUser?.role === 'merchant' || currentUser?.role === 'owner';
      const catalogUrl =
        isStaff && authToken
          ? `${base}/api/admin/products?page=1&limit=250`
          : `${base}/api/products`;
      const headers: Record<string, string> =
        isStaff && authToken ? { Authorization: `Bearer ${authToken}` } : {};
      proxyFetch(catalogUrl, { headers })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (Array.isArray(data?.products) && (isStaff || data.products.length > 0)) {
            setProducts(
              (data.products as Product[]).map((item) => {
                const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
                return {
                  ...defaultMatch,
                  ...item,
                  category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                  images: item.images?.length ? item.images : defaultMatch?.images,
                  variants: item.variants?.length ? item.variants : defaultMatch?.variants,
                };
              }),
            );
          }
        })
        .catch(() => {});
      proxyFetch(`${base}/api/auth/status`)
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (typeof data?.hasOwner === 'boolean') {
            setHasOwnerSetup(data.hasOwner);
            if (data.hasOwner) {
              setAuthMode((prev) => (prev === 'claim-owner' ? 'signin' : prev));
            }
          }
        })
        .catch(() => {});
    });
    return () => sub.remove();
  }, [apiBaseUrl, authToken, currentUser?.role]);

  useEffect(() => {
    if (!authToken) {
      setNotifications([]);
      setUnreadNotificationCount(0);
      return;
    }
    let active = true;
    const base = apiBaseUrl.replace(/\/+$/, '');
    const authHeaders = { Authorization: `Bearer ${authToken}` };

    proxyFetch(`${base}/api/notifications`, {
      headers: authHeaders,
    })
      .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
      .then((data: any) => {
        if (active && Array.isArray(data?.notifications)) {
          setNotifications(data.notifications as AppNotification[]);
          setUnreadNotificationCount(Number(data.unreadCount) || 0);
        }
      })
      .catch(() => {});

    proxyFetch(`${base}/api/orders`, {
      headers: authHeaders,
    })
      .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
      .then((data: any) => {
        if (active && Array.isArray(data?.orders)) {
          setOrders(data.orders as StoreOrder[]);
        }
      })
      .catch(() => {});

    proxyFetch(`${base}/api/customer/addresses`, {
      headers: authHeaders,
    })
      .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
      .then((data: any) => {
        if (!active || !Array.isArray(data?.addresses)) return;
        const list = data.addresses as CustomerAddress[];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setDeliveryAddress((prev) => {
            if (prev.trim()) return prev;
            if (def.city) setDeliveryCity(def.city);
            if (def.subcity) setDeliverySubcity(def.subcity);
            if (def.landmark) setDeliveryLandmark(def.landmark);
            if (def.coords) setDeliveryCoords(def.coords);
            return def.address;
          });
        }
      })
      .catch(() => {});

    if (currentUser?.id && syncedWishlistUserIdRef.current !== currentUser.id) {
      const uid = currentUser.id;
      const guestFavs = favoritesRef.current;
      const wishlistReq =
        guestFavs.length > 0
          ? proxyFetch(`${base}/api/customer/wishlist/sync`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...authHeaders },
              body: JSON.stringify({ productIds: guestFavs.slice(0, 50) }),
            })
          : proxyFetch(`${base}/api/customer/wishlist`, {
              headers: authHeaders,
            });
      wishlistReq
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (!active || !data) return;
          if (Array.isArray(data.productIds)) {
            setFavorites(data.productIds as string[]);
            syncedWishlistUserIdRef.current = uid;
          }
        })
        .catch(() => {});
    }

    if (currentUser?.role === 'merchant' || currentUser?.role === 'owner') {
      proxyFetch(`${base}/api/admin/products?page=1&limit=250`, {
        headers: authHeaders,
      })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.products)) {
            setProducts(
              (data.products as Product[]).map((item) => {
                const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
                return {
                  ...defaultMatch,
                  ...item,
                  category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                  images: item.images?.length ? item.images : defaultMatch?.images,
                  variants: item.variants?.length ? item.variants : defaultMatch?.variants,
                };
              }),
            );
          }
        })
        .catch(() => {});

      proxyFetch(`${base}/api/admin/shop-sales`, {
        headers: authHeaders,
      })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.sales)) setShopSales(data.sales as ShopSale[]);
        })
        .catch(() => {});

      proxyFetch(`${base}/api/support`, {
        headers: authHeaders,
      })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.messages)) setSupportMessages(data.messages as SupportMessage[]);
        })
        .catch(() => {});

      proxyFetch(`${base}/api/waitlist`, {
        headers: authHeaders,
      })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (active && Array.isArray(data?.waitlist)) setWaitlistEntries(data.waitlist as WaitlistEntry[]);
        })
        .catch(() => {});

      proxyFetch(`${base}/api/workspace/overview`, {
        headers: authHeaders,
      })
        .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
        .then((data: any) => {
          if (!active || !data) return;
          if (Array.isArray(data.tasks)) setWorkspaceTasks(data.tasks as WorkspaceTask[]);
          if (Array.isArray(data.audit)) setWorkspaceAudit(data.audit as WorkspaceActivityItem[]);
          if (Array.isArray(data.team)) setWorkspaceTeam(data.team as AuthUser[]);
        })
        .catch(() => {});
    }

    if (currentUser) {
      setProfileName(currentUser.name || '');
      setProfileJobTitle(
        currentUser.role === 'customer'
          ? ''
          : currentUser.jobTitle || (currentUser.role === 'owner' ? 'Store Owner' : 'Branch Merchant'),
      );
      setProfileEmail(currentUser.email ?? '');
      setProfilePhone(currentUser.phone ?? '');
    }

    return () => {
      active = false;
    };
  }, [authToken, currentUser?.id, currentUser?.role, currentUser?.assignedBranch, apiBaseUrl]);

  useEffect(() => {
    if (!authToken || !currentUser?.id) return;
    void registerPushTokenSafely(apiBaseUrl, authToken);
  }, [apiBaseUrl, authToken, currentUser?.id]);

  // Cross-Device Cart, Recently Viewed & Price Alerts Sync
  useEffect(() => {
    if (!authToken || !currentUser?.id) return;
    let active = true;
    const base = apiBaseUrl.replace(/\/+$/, '');
    const headers = { Authorization: `Bearer ${authToken}` };

    if (syncedRecentUserIdRef.current !== currentUser.id) {
      proxyFetch(`${base}/api/customer/recently-viewed`, { headers })
        .then((res) => (res.ok ? (res.json() as Promise<{ productIds?: string[] }>) : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.productIds)) return;
          syncedRecentUserIdRef.current = currentUser.id;
          setRecentlyViewedIds((prev) =>
            Array.from(new Set([...data.productIds!, ...prev])).slice(0, 24),
          );
        })
        .catch(() => {});
    }

    proxyFetch(`${base}/api/customer/price-alerts`, { headers })
      .then((res) => (res.ok ? (res.json() as Promise<{ alerts?: Array<{ productId: string }> }>) : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.alerts)) return;
        setWatchedPriceProductIds(data.alerts.map((a) => a.productId));
      })
      .catch(() => {});

    if (cartSyncedUserIdRef.current !== currentUser.id) {
      proxyFetch(`${base}/api/customer/cart`, { headers })
        .then((res) => (res.ok ? (res.json() as Promise<{ items?: CartItem[] }>) : null))
        .then((data) => {
          if (!active) return;
          const uid = currentUser.id;
          cartSyncedUserIdRef.current = uid;
          const remoteItems = Array.isArray(data?.items) ? data.items : [];
          const localItems = latestCartItemsRef.current;
          if (remoteItems.length === 0) return;
          const mergedMap = new Map<string, CartItem>();
          for (const item of remoteItems) mergedMap.set(item.id, item);
          for (const local of localItems) {
            const existing = mergedMap.get(local.id);
            mergedMap.set(
              local.id,
              existing
                ? { ...existing, quantity: Math.max(existing.quantity, local.quantity) }
                : local,
            );
          }
          setCartItems(Array.from(mergedMap.values()));
        })
        .catch(() => {
          cartSyncedUserIdRef.current = currentUser.id;
        });
    }

    return () => {
      active = false;
    };
  }, [apiBaseUrl, authToken, currentUser?.id]);

  // Debounced server cart sync on local cart updates
  useEffect(() => {
    if (!authToken || !currentUser?.id || cartSyncedUserIdRef.current !== currentUser.id) return;
    const base = apiBaseUrl.replace(/\/+$/, '');
    const timer = setTimeout(() => {
      void proxyFetch(`${base}/api/customer/cart`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ items: cartItems }),
      }).catch(() => {});
    }, 650);
    return () => clearTimeout(timer);
  }, [apiBaseUrl, authToken, cartItems, currentUser?.id]);

  // Shared Wishlist Deep-Link Listener
  useEffect(() => {
    const inspectUrl = (rawUrl: string | null | undefined) => {
      if (!rawUrl || !rawUrl.toLowerCase().includes('wishlist')) return;
      const tok = extractWishlistTokenFromInput(rawUrl);
      if (tok && tok.length >= 16) {
        setSharedWishlistModalToken(tok);
      }
    };
    void Linking.getInitialURL().then(inspectUrl).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => inspectUrl(url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    void AsyncStorage.multiSet([
      [STORAGE_KEYS.products, JSON.stringify(products)],
      [STORAGE_KEYS.categories, JSON.stringify(categories)],
      [STORAGE_KEYS.cart, JSON.stringify(cartItems)],
      [STORAGE_KEYS.favorites, JSON.stringify(favorites)],
      [STORAGE_KEYS.recentlyViewed, JSON.stringify(recentlyViewedIds)],
      [STORAGE_KEYS.orders, JSON.stringify(orders)],
      [STORAGE_KEYS.movements, JSON.stringify(movements)],
      [STORAGE_KEYS.promos, JSON.stringify(promos)],
      [STORAGE_KEYS.profile, JSON.stringify(customerProfile || {})],
      [STORAGE_KEYS.branches, JSON.stringify(branches)],
      [STORAGE_KEYS.supportMessages, JSON.stringify(supportMessages)],
      [STORAGE_KEYS.waitlist, JSON.stringify(waitlistEntries)],
      [STORAGE_KEYS.shopSales, JSON.stringify(shopSales)],
      [STORAGE_KEYS.telegramCandidates, JSON.stringify(telegramCandidates)],
      [STORAGE_KEYS.apiBaseUrl, apiBaseUrl],
    ]).catch((error) => console.warn('Could not save Belika local data', error));
  }, [
    storageReady,
    products,
    categories,
    cartItems,
    favorites,
    recentlyViewedIds,
    orders,
    movements,
    promos,
    customerProfile,
    branches,
    supportMessages,
    waitlistEntries,
    shopSales,
    telegramCandidates,
    apiBaseUrl,
  ]);

  const cartCount = useMemo(
    () => cartItems.reduce((count, item) => count + item.quantity, 0),
    [cartItems],
  );

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce((total, item) => {
        const product = products.find((candidate) => candidate.id === item.productId);
        return total + (product?.price ?? 0) * item.quantity;
      }, 0),
    [cartItems, products],
  );

  const activePromo = useMemo(
    () =>
      appliedPromoCode
        ? promos.find((p) => p.code.toUpperCase() === appliedPromoCode.toUpperCase() && p.active)
        : undefined,
    [appliedPromoCode, promos],
  );

  const promoDiscountAmount = useMemo(() => {
    if (!activePromo) return 0;
    if (activePromo.minSubtotal && cartSubtotal < activePromo.minSubtotal) return 0;
    return activePromo.type === 'percent'
      ? Math.round((cartSubtotal * activePromo.value) / 100)
      : Math.min(cartSubtotal, activePromo.value);
  }, [activePromo, cartSubtotal]);

  const discountedSubtotal = Math.max(0, cartSubtotal - promoDiscountAmount);
  const checkoutBranchInfo = department !== 'All' ? branches[department] : branches.Women;
  const deliveryFeeDetail = calculateExpoDeliveryFeeDetail({
    fulfillment,
    deliveryCity,
    deliverySubcity,
    deliveryAddress,
    deliveryDistanceKm,
    discountedSubtotal,
    branch: checkoutBranchInfo,
  });
  const qualifiesForFreeDelivery = discountedSubtotal >= (checkoutBranchInfo.deliveryPricing?.freeThreshold ?? FREE_DELIVERY_THRESHOLD);
  const effectiveDeliveryFee = fulfillment === 'delivery' ? deliveryFeeDetail.fee : 0;
  const orderTotal = Math.max(0, discountedSubtotal + effectiveDeliveryFee);

  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 3),
    [compareIds, products],
  );

  const effectiveAdminBranch: BranchDepartment | null =
    scopedBranch ??
    (isOwnerUser && ownerAdminBranchFilter !== 'All'
      ? (ownerAdminBranchFilter as BranchDepartment)
      : null);

  const scopedStaffProducts = useMemo(
    () => (effectiveAdminBranch ? products.filter((p) => p.department === effectiveAdminBranch) : products),
    [products, effectiveAdminBranch],
  );

  const scopedOrders = useMemo(() => {
    if (!effectiveAdminBranch) return orders;
    return orders.filter((order) =>
      order.items.some((item) => {
        const prod = products.find((p) => p.id === item.productId);
        return prod?.department === effectiveAdminBranch;
      }),
    );
  }, [orders, products, effectiveAdminBranch]);

  const scopedShopSales = useMemo(
    () => (effectiveAdminBranch ? shopSales.filter((s) => s.department === effectiveAdminBranch) : shopSales),
    [shopSales, effectiveAdminBranch],
  );

  const scopedSupportMessages = useMemo(
    () =>
      effectiveAdminBranch
        ? supportMessages.filter(
            (m) => !m.department || m.department === 'All' || m.department === effectiveAdminBranch,
          )
        : supportMessages,
    [supportMessages, effectiveAdminBranch],
  );

  const scopedCategories = useMemo(
    () =>
      effectiveAdminBranch
        ? categories.filter((c) => c.department === 'All' || c.department === effectiveAdminBranch)
        : categories,
    [categories, effectiveAdminBranch],
  );

  const pendingApprovalCount = useMemo(
    () => scopedStaffProducts.filter((p) => p.approvalStatus === 'pending_approval').length,
    [scopedStaffProducts],
  );

  const merchantMetrics = useMemo(() => {
    const validOrders = scopedOrders.filter((o) => o.status !== 'cancelled');
    const onlineRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const walkInRevenue = scopedShopSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const activeRevenue = onlineRevenue + walkInRevenue;
    const requestedCount = scopedOrders.filter((o) => o.status === 'requested').length;
    const confirmedCount = scopedOrders.filter((o) => o.status === 'confirmed').length;
    const outForDeliveryCount = scopedOrders.filter((o) => o.status === 'out-for-delivery').length;
    const completedCount = scopedOrders.filter((o) => o.status === 'completed').length;
    const openOrders = requestedCount + confirmedCount + outForDeliveryCount;
    const fulfillmentRate =
      validOrders.length > 0 ? Math.round((completedCount / validOrders.length) * 100) : 0;
    const pendingPaymentOrders = validOrders.filter(
      (o) =>
        Boolean(o.paymentMethod) &&
        o.paymentMethod !== 'cod' &&
        o.paymentStatus !== 'merchant_verified' &&
        o.paymentStatus !== 'gateway_verified' &&
        o.paymentStatus !== 'rejected',
    );
    const pendingPayoutAmount = pendingPaymentOrders.reduce((sum, o) => sum + o.total, 0);
    const lowStockVariants = scopedStaffProducts.reduce(
      (sum, p) => sum + (p.variants ?? []).filter((v) => v.stock <= 2).length,
      0,
    );
    const publishedCount = scopedStaffProducts.filter((p) => isProductPubliclyApproved(p)).length;
    return {
      onlineRevenue,
      walkInRevenue,
      activeRevenue,
      requestedCount,
      confirmedCount,
      outForDeliveryCount,
      completedCount,
      openOrders,
      fulfillmentRate,
      pendingPaymentCount: pendingPaymentOrders.length,
      pendingPayoutAmount,
      lowStockVariants,
      publishedCount,
    };
  }, [scopedOrders, scopedShopSales, scopedStaffProducts]);

  const filteredStockProducts = useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    return scopedStaffProducts.filter((p) => {
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nameAm.includes(stockQuery.trim()) ||
        (p.brand ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const hasLow = (p.variants ?? []).some((v) => v.stock <= 2);
      const effectiveApproval = p.approvalStatus ?? 'approved';
      const matchesApproval = approvalFilter === 'all' || effectiveApproval === approvalFilter;
      return matchesQ && (!lowStockOnly || hasLow) && matchesApproval;
    });
  }, [scopedStaffProducts, stockQuery, lowStockOnly, approvalFilter]);

  const hideDemoProducts = Boolean(branches.Women?.storefrontAnnouncement?.hideDemoProducts);
  const publishedProducts = useMemo(
    () =>
      products.filter(
        (product) =>
          isProductPubliclyApproved(product) &&
          (!hideDemoProducts || !isMockupProduct(product)),
      ),
    [products, hideDemoProducts],
  );

  const dynamicHeroSlides = useMemo<HeroPromoSlide[]>(() => {
    const uploadedWithPhotos = publishedProducts
      .filter((p) => p.isSample !== true && Array.isArray(p.images) && p.images.length > 0)
      .slice()
      .sort((a, b) => ((b.createdAt || b.sourceDate) ?? '').localeCompare((a.createdAt || a.sourceDate) ?? ''));

    const pickedIds = new Set<string>();

    const findForDept = (dept: 'Women' | 'Men' | 'Kids') => {
      const found = uploadedWithPhotos.find((p) => p.department === dept && !pickedIds.has(p.id));
      if (found) {
        pickedIds.add(found.id);
        return found;
      }
      return null;
    };

    const womenItem = findForDept('Women');
    const menItem = findForDept('Men');
    const kidsItem = findForDept('Kids');
    const dealOrNewestItem =
      uploadedWithPhotos.find(
        (p) =>
          !pickedIds.has(p.id) &&
          ((p.compareAtPrice && p.compareAtPrice > p.price) || p.badge === 'Flash Drop'),
      ) ||
      uploadedWithPhotos.find((p) => !pickedIds.has(p.id)) ||
      null;

    const buildSlide = (
      defaultSlide: HeroPromoSlide,
      product: Product | null,
    ): HeroPromoSlide => {
      if (!product || !product.images || product.images.length === 0) {
        return defaultSlide;
      }
      const discountPct =
        product.compareAtPrice && product.compareAtPrice > product.price
          ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
          : null;

      const deptLabelEn =
        product.department === 'Women' ? 'WOMEN' : product.department === 'Men' ? 'MAN' : 'KIDS';
      const deptLabelAm =
        product.department === 'Women'
          ? 'ሴቶች'
          : product.department === 'Men'
            ? 'ወንዶች'
            : 'ልጆች';

      return {
        ...defaultSlide,
        id: `${defaultSlide.id}-${product.id}`,
        department: product.department,
        badgeEn: `BELIKA ${deptLabelEn} · NEW ARRIVAL`,
        badgeAm: `ቤሊካ ${deptLabelAm} · አዲስ የገባ`,
        titleEn: product.name,
        titleAm: product.nameAm || product.name,
        subtitleEn: discountPct
          ? `Fresh studio piece at ETB ${product.price.toLocaleString()} (${discountPct}% special drop savings).`
          : `Ethiopian studio piece at ETB ${product.price.toLocaleString()} in ${product.department} collection.`,
        subtitleAm: discountPct
          ? `አዲስ የገባ ልዩ ልብስ በETB ${product.price.toLocaleString()} (${discountPct}% ቅናሽ)።`
          : `ለአዲስ አበባ ፋሽን የተዘጋጀ በETB ${product.price.toLocaleString()}።`,
        ctaEn: `Shop ${product.department === 'Men' ? 'Men' : product.department === 'Women' ? 'Women' : 'Kids'}`,
        ctaAm: `${deptLabelAm} ይዩ`,
        image: product.images[0],
        accentHex: defaultSlide.accentHex,
        featuredProduct: product,
      };
    };

    return [
      buildSlide(HERO_PROMO_SLIDES[0], womenItem),
      buildSlide(HERO_PROMO_SLIDES[1], menItem),
      buildSlide(HERO_PROMO_SLIDES[2], kidsItem),
      buildSlide(HERO_PROMO_SLIDES[3], dealOrNewestItem),
    ];
  }, [publishedProducts]);

  const customerStatsMap = useMemo(() => {
    const map = new Map<string, { orderCount: number; totalSpent: number; lastOrderDate: string | null }>();
    const cleanDigits = (s?: string) => (s ?? '').replace(/\D+/g, '');
    for (const cust of registeredCustomers) {
      const custPhone = cleanDigits(cust.phone || cust.identifier);
      const custEmail = (cust.email || (cust.identifier.includes('@') ? cust.identifier : '')).trim().toLowerCase();
      let orderCount = 0;
      let totalSpent = 0;
      let lastOrderDate: string | null = null;
      for (const ord of orders) {
        const ordPhone = cleanDigits(ord.customerPhone);
        const ordEmail = (ord.customerEmail ?? '').trim().toLowerCase();
        const isMatch =
          (custPhone.length >= 9 && ordPhone.endsWith(custPhone.slice(-9))) ||
          (custEmail.length > 3 && ordEmail === custEmail);
        if (isMatch) {
          orderCount++;
          if (ord.status !== 'cancelled') {
            totalSpent += ord.total;
          }
          if (!lastOrderDate || new Date(ord.createdAt) > new Date(lastOrderDate)) {
            lastOrderDate = ord.createdAt;
          }
        }
      }
      map.set(cust.id, { orderCount, totalSpent, lastOrderDate });
    }
    return map;
  }, [registeredCustomers, orders]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return registeredCustomers;
    return registeredCustomers.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const ident = (c.identifier || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      return name.includes(q) || ident.includes(q) || email.includes(q) || phone.includes(q);
    });
  }, [registeredCustomers, customerSearch]);

  const flashDrops = useMemo(
    () => publishedProducts.filter((p) => (p.compareAtPrice && p.compareAtPrice > p.price) || p.badge === 'Flash Drop'),
    [publishedProducts],
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => publishedProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, publishedProducts],
  );

  const visibleCategories = useMemo(
    () => getPopulatedCategories(categories, products, department),
    [categories, products, department],
  );

  const activeCategoryObj = useMemo(
    () =>
      selectedCategory === 'All'
        ? undefined
        : visibleCategories.find((c) => matchesCategoryFilter(c.name, selectedCategory)),
    [visibleCategories, selectedCategory],
  );

  const activeSubcategories = useMemo(
    () => getPopulatedSubcategories(activeCategoryObj, products, department),
    [activeCategoryObj, products, department],
  );

  useEffect(() => {
    if (selectedCategory !== 'All' && !activeCategoryObj) {
      setSelectedCategory('All');
      setSelectedSubcategory('All');
    } else if (selectedSubcategory !== 'All' && !activeSubcategories.includes(selectedSubcategory)) {
      setSelectedSubcategory('All');
    }
  }, [selectedCategory, activeCategoryObj, selectedSubcategory, activeSubcategories]);

  const availableColors = useMemo(() => {
    const seen: Record<string, string> = {};
    for (const p of publishedProducts) {
      for (const sw of p.colorSwatches ?? []) {
        if (!seen[sw.name]) seen[sw.name] = sw.hex;
      }
      for (const v of p.variants ?? []) {
        if (v.color && v.color !== 'Unspecified' && !seen[v.color]) {
          seen[v.color] = colorSwatchHex(v.color);
        }
      }
    }
    return Object.entries(seen).map(([name, hex]) => ({ name, hex }));
  }, [publishedProducts]);

  const availableSizes = useMemo(
    () => getContextualSizes(products, department, selectedCategory, selectedSubcategory, query),
    [products, department, selectedCategory, selectedSubcategory, query],
  );

  useEffect(() => {
    if (sizeFilter !== 'All' && !availableSizes.includes(sizeFilter)) {
      setSizeFilter('All');
    }
  }, [availableSizes, sizeFilter]);

  const newArrivalsShelf = useMemo(() => {
    const pool = publishedProducts.filter((p) => department === 'All' || p.department === department);
    return [...pool]
      .sort((a, b) => ((b.createdAt || b.sourceDate) ?? '').localeCompare((a.createdAt || a.sourceDate) ?? ''))
      .slice(0, 6);
  }, [publishedProducts, department]);

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedSubcategory !== 'All' ? 1 : 0) +
    (colorFilter !== 'All' ? 1 : 0) +
    (sizeFilter !== 'All' ? 1 : 0) +
    (priceBand !== 'all' ? 1 : 0) +
    (dealsOnly ? 1 : 0) +
    (trendingOnly ? 1 : 0) +
    (newArrivalsOnly ? 1 : 0) +
    (sortBy !== 'featured' ? 1 : 0);

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    const filtered = publishedProducts.filter((product) => {
      const inDepartment = department === 'All' || product.department === department;
      const inCategory = matchesCategoryFilter(product.category, selectedCategory);
      const inSubcategory =
        selectedSubcategory === 'All' ||
        (product.subcategory ?? '').toLowerCase() === selectedSubcategory.toLowerCase();
      const matchesSearch =
        !search ||
        product.name.toLowerCase().includes(search) ||
        product.nameAm.includes(query.trim()) ||
        (product.brand ?? '').toLowerCase().includes(search) ||
        product.category.toLowerCase().includes(search) ||
        (product.styleTags ?? []).some((tag) => tag.toLowerCase().includes(search));
      const matchesColor =
        colorFilter === 'All' ||
        (product.colorSwatches ?? []).some((sw) =>
          sw.name.toLowerCase().includes(colorFilter.toLowerCase()),
        ) ||
        (product.variants ?? []).some((v) =>
          v.color.toLowerCase().includes(colorFilter.toLowerCase()),
        );
      const matchesSize =
        sizeFilter === 'All' ||
        (product.variants ?? []).some(
          (v) => v.size.toLowerCase() === sizeFilter.toLowerCase() && v.stock > 0,
        );
      const matchesPrice =
        priceBand === 'all' ||
        (priceBand === 'under-2500' && product.price < 2500) ||
        (priceBand === 'under-5000' && product.price < 5000) ||
        (priceBand === '2500-5000' && product.price >= 2500 && product.price <= 5000) ||
        (priceBand === 'over-5000' && product.price > 5000);
      const matchesDeal =
        !dealsOnly ||
        Boolean((product.compareAtPrice && product.compareAtPrice > product.price) || product.badge === 'Flash Drop');
      const matchesTrending =
        !trendingOnly ||
        product.badge === 'Trending' ||
        (product.soldCount ?? 0) >= 90;
      const matchesNew =
        !newArrivalsOnly ||
        product.badge === 'New' ||
        product.isNew === true ||
        (product.createdAt ?? '').localeCompare('2026-11-24') >= 0;
      const isSaved = activeTab !== 'wishlist' || favorites.includes(product.id);
      return (
        inDepartment &&
        inCategory &&
        inSubcategory &&
        matchesSearch &&
        matchesColor &&
        matchesSize &&
        matchesPrice &&
        matchesDeal &&
        matchesTrending &&
        matchesNew &&
        isSaved
      );
    });

    const sorted = [...filtered];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => ((b.createdAt || b.sourceDate) ?? '').localeCompare((a.createdAt || a.sourceDate) ?? ''));
    } else if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else if (sortBy === 'bestselling') sorted.sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    return sorted;
  }, [
    publishedProducts,
    department,
    selectedCategory,
    selectedSubcategory,
    query,
    colorFilter,
    sizeFilter,
    priceBand,
    dealsOnly,
    trendingOnly,
    newArrivalsOnly,
    sortBy,
    activeTab,
    favorites,
  ]);

  const searchSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return { categories: [], brands: [], products: [] };
    const cats = categories
      .filter((c) => c.name.toLowerCase().includes(q) || c.nameAm.toLowerCase().includes(q))
      .map((c) => c.name)
      .slice(0, 4);
    const brandsSet = new Set<string>();
    for (const p of publishedProducts) {
      if (p.brand && p.brand.toLowerCase().includes(q)) {
        brandsSet.add(p.brand);
      }
    }
    const brands = Array.from(brandsSet).slice(0, 4);
    const prods = publishedProducts
      .filter((p) => p.name.toLowerCase().includes(q) || p.nameAm.toLowerCase().includes(q))
      .map((p) => (language === 'en' ? p.name : p.nameAm))
      .slice(0, 4);
    return { categories: cats, brands, products: prods };
  }, [query, categories, publishedProducts, language]);

  const hasSearchSuggestions =
    query.trim().length > 0 &&
    (searchSuggestions.categories.length > 0 ||
      searchSuggestions.brands.length > 0 ||
      searchSuggestions.products.length > 0);

  const filteredTelegramCandidates = useMemo(() => {
    if (candidateFilter === 'all') return telegramCandidates;
    if (candidateFilter === 'matches') {
      return telegramCandidates.filter((item) => item.kind === 'possible-duplicate');
    }
    if (candidateFilter === 'restocks') {
      return telegramCandidates.filter((item) => item.kind === 'restock');
    }
    return telegramCandidates.filter(
      (item) => !item.status || item.status === 'pending' || item.status === 'prepared',
    );
  }, [telegramCandidates, candidateFilter]);

  const pendingTelegramCount = telegramCandidates.filter(
    (item) => !item.status || item.status === 'pending' || item.status === 'prepared',
  ).length;

  const updateTelegramCandidate = (id: string, status: CandidateStatus) => {
    setTelegramCandidates((current) =>
      current.map((item) => (item.id === id ? { ...item, status } : item)),
    );
  };

  const updateTelegramGroup = (groupId: string, status: CandidateStatus) => {
    setTelegramCandidates((current) =>
      current.map((item) => (item.groupId === groupId ? { ...item, status } : item)),
    );
  };

  const openExternalUrl = async (url: string, label: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(label, 'Could not open this link on your device.');
    }
  };

  const formSizesFromPost = (sizeSpec: string) => {
    const normalized = sizeSpec.trim().replace(/[–—]/g, '-');
    const numericRange = normalized.match(/^(\d+)\s*-\s*(\d+)$/);
    if (numericRange) {
      const start = Number(numericRange[1]);
      const end = Number(numericRange[2]);
      if (end >= start && end - start <= 20) {
        return Array.from({ length: end - start + 1 }, (_, index) => String(start + index)).join(', ');
      }
    }
    if (/^M-XXL$/i.test(normalized)) return 'M, L, XL, XXL';
    if (/^M-(3XL|XXXL)$/i.test(normalized)) return 'M, L, XL, XXL, 3XL';
    if (/^L-XXL$/i.test(normalized)) return 'L, XL, XXL';
    if (/free size/i.test(normalized)) return 'Free size';
    if (/not stated|available|plus size/i.test(normalized)) return '';
    return sizeSpec;
  };

  const prepareTelegramDraft = (candidate: TelegramCandidate) => {
    setNewName(candidate.name);
    setNewNameAm('');
    setNewPrice(String(candidate.price));
    setNewDepartment(candidate.department);
    setNewSizes(formSizesFromPost(candidate.sizeSpec) || 'Unspecified');
    setNewColors('Unspecified');
    setDraftSourceId(candidate.id);
    updateTelegramCandidate(candidate.id, 'prepared');
    setStaffSection('catalog');
    staffScrollRef.current?.scrollTo({ y: 0, animated: true });
    Alert.alert(
      language === 'en' ? 'Draft form filled' : 'የረቂቅ ቅጹ ተሞልቷል',
      language === 'en'
        ? 'Upload a photo to run AI color & category recognition, or save as draft.'
        : 'ቀለምና ምድብ በAI ለመለየት ፎቶ ይጫኑ ወይም እንደ ረቂቅ ያስቀምጡ።',
    );
  };

  const pickImageForVisualSearch = async (source: 'camera' | 'gallery') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow camera or photo access to use visual search.');
        return;
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.7,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.7,
              base64: true,
            });

      if (pickerResult.canceled || !pickerResult.assets?.[0]) return;
      const asset = pickerResult.assets[0];
      if (!asset.base64) {
        setVisualError('Could not read image data from selected photo.');
        return;
      }

      setVisualPreviewUri(asset.uri);
      setVisualLoading(true);
      setVisualError(null);
      setVisualResult(null);

      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<VisualSearchResult>(`${base}/api/ai/visual-search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          catalog: publishedProducts.map((p) => ({
            id: p.id,
            name: p.name,
            nameAm: p.nameAm,
            department: p.department,
            category: p.category,
            subcategory: p.subcategory ?? '',
            colors: (p.colorSwatches ?? []).map((c) => c.name).concat(p.imageLabels ?? []),
            styleTags: p.styleTags ?? [],
            price: p.price,
          })),
        }),
      });
      setVisualResult(data);
    } catch (err) {
      setVisualError(err instanceof Error ? err.message : 'Could not run AI visual search.');
    } finally {
      setVisualLoading(false);
    }
  };

  const pickImageForStaffUpload = async (source: 'camera' | 'gallery') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow camera or photo library access.');
        return;
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.42,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsMultipleSelection: true,
              selectionLimit: 8,
              quality: 0.42,
              base64: true,
            });

      if (pickerResult.canceled || !pickerResult.assets?.length) return;

      const addedUris: string[] = [];
      const addedBase64s: string[] = [];
      for (const asset of pickerResult.assets) {
        const mime = asset.mimeType || 'image/jpeg';
        if (asset.base64) {
          const dataUri = `data:${mime};base64,${asset.base64}`;
          addedUris.push(dataUri);
          addedBase64s.push(dataUri);
        } else if (asset.uri) {
          addedUris.push(asset.uri);
        }
      }

      const nextUris = [...uploadedPhotoUris, ...addedUris].slice(0, 8);
      const nextBase64s = [...uploadedBase64Images, ...addedBase64s].slice(0, 8);
      setUploadedPhotoUris(nextUris);
      setUploadedBase64Images(nextBase64s);
      setPerImageColors([]);
      if (nextBase64s.length > 0) {
        void runAiRecognizeUpload(nextBase64s, true);
      }
    } catch {
      Alert.alert('Photo error', 'Could not select image.');
    }
  };

  const removeUploadedPhotoAt = (index: number) => {
    setUploadedPhotoUris((prev) => prev.filter((_, i) => i !== index));
    setUploadedBase64Images((prev) => prev.filter((_, i) => i !== index));
    setPerImageColors((prev) => prev.filter((_, i) => i !== index));
  };

  const runAiRecognizeUpload = async (overrideImages?: string[], silentErrors = false) => {
    const targetImages = overrideImages ?? uploadedBase64Images;
    if (targetImages.length === 0) {
      Alert.alert('Photo required', 'Take or choose at least one garment photo first.');
      return;
    }
    setAiAnalyzing(true);
    setAiStatusMsg(
      language === 'en'
        ? 'AI analyzing product, brand, material, colors & category…'
        : 'AI ምርቱን፣ ብራንዱን፣ ጨርቁንና ቀለሞቹን በመለየት ላይ ነው…',
    );
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<any>(`${base}/api/ai/analyze-garment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          images: targetImages,
          existingCategories: categories.map((c) => c.name),
        }),
      });

      const validGroups: any[] = Array.isArray(data.productGroups)
        ? data.productGroups.filter((g: any) => Array.isArray(g?.photoIndices) && g.photoIndices.length > 0)
        : [];
      const primaryGroup = validGroups.length > 1 ? validGroups[0] : null;
      const formSource = primaryGroup || data;

      if (validGroups.length > 1) {
        const currentUris = overrideImages ?? uploadedPhotoUris;
        const currentB64 = overrideImages ?? uploadedBase64Images;
        const firstIdx: number[] = primaryGroup.photoIndices;
        setUploadedPhotoUris(firstIdx.map((idx) => currentUris[idx]).filter(Boolean));
        setUploadedBase64Images(firstIdx.map((idx) => currentB64[idx]).filter(Boolean));

        const extraDrafts: Product[] = validGroups.slice(1).map((grp: any, gIdx: number) => {
          const grpId = `item-${Date.now()}-${gIdx + 1}`;
          const grpIndices: number[] = grp.photoIndices || [];
          const grpColors: ColorSwatch[] = Array.isArray(grp.colors) ? grp.colors : [];
          const grpColorNames = grpColors.length
            ? grpColors.map((c) => c.name)
            : Array.isArray(grp.perImageColors) && grp.perImageColors.length
              ? grp.perImageColors
              : ['Classic'];
          const grpSizes: string[] =
            Array.isArray(grp.recommendedSizes) && grp.recommendedSizes.length
              ? grp.recommendedSizes
              : ['Free size'];
          return {
            id: grpId,
            department:
              scopedBranch ??
              (grp.department === 'Men' || grp.department === 'Women' || grp.department === 'Kids'
                ? grp.department
                : 'Women'),
            category: grp.category || 'Apparel',
            subcategory: grp.subcategory || undefined,
            name: grp.name || `Draft ${gIdx + 2}`,
            nameAm: grp.nameAm || grp.name || `ረቂቅ ${gIdx + 2}`,
            brand: grp.brand || undefined,
            price: 0,
            badge: 'New',
            sizes: grpSizes.join(', '),
            sizeGuidance: grp.sizeGuidance || undefined,
            sizeGuidanceAm: grp.sizeGuidanceAm || undefined,
            fabric: grp.fabric || undefined,
            colorSwatches: grpColors,
            customizable: Boolean(grp.customizable),
            rating: 5.0,
            reviewCount: 0,
            emoji: '🛍️',
            tint: grpColors[0]?.hex ? `${grpColors[0].hex}22` : '#EFEAE1',
            images: grpIndices.map((idx) => currentUris[idx] || currentB64[idx]).filter(Boolean),
            imageLabels: Array.isArray(grp.perImageColors) ? grp.perImageColors : [],
            variants: grpSizes.flatMap((size, sIdx) =>
              grpColorNames.map((color, cIdx) => ({
                id: `${grpId}-v${sIdx}-${cIdx}`,
                size,
                color,
                stock: 0,
              })),
            ),
            status: 'draft',
            approvalStatus: isOwnerUser ? 'approved' : 'pending_approval',
            submittedBy: currentUser?.name,
          };
        });

        if (extraDrafts.length > 0) {
          setProducts((prev) => {
            const next = [...extraDrafts, ...prev];
            syncProductsToServer(next);
            return next;
          });
        }
      }

      setNewName(formSource.name || '');
      setNewNameAm(formSource.nameAm || '');
      setNewBrand(formSource.brand || '');
      if (scopedBranch) {
        setNewDepartment(scopedBranch);
      } else if (formSource.department === 'Men' || formSource.department === 'Women' || formSource.department === 'Kids') {
        setNewDepartment(formSource.department);
      }
      if (formSource.category) {
        const matchedCat = categories.find(
          (c) => matchesCategoryFilter(c.name, String(formSource.category)),
        );
        if (matchedCat) {
          setNewCategory(matchedCat.name);
        } else {
          setNewCategory(String(formSource.category));
          setCategories((prev) => [
            ...prev,
            {
              id: `cat-${Date.now()}`,
              name: String(formSource.category),
              nameAm: String(formSource.category),
              department: formSource.department || 'All',
              subcategories: formSource.subcategory ? [String(formSource.subcategory)] : [],
              accentColor: COLORS.forest,
              isCustom: true,
            },
          ]);
        }
      }
      setNewSubcategory(formSource.subcategory || '');
      if (Array.isArray(formSource.colors) && formSource.colors.length) {
        setDetectedSwatches(formSource.colors);
        setNewColors(formSource.colors.map((c: ColorSwatch) => c.name).join(', '));
      }
      if (Array.isArray(formSource.perImageColors) && formSource.perImageColors.length) {
        setPerImageColors(formSource.perImageColors);
      }
      setNewFabric(formSource.fabric || '');
      setNewSizeGuidance(formSource.sizeGuidance || '');
      setNewSizeGuidanceAm(formSource.sizeGuidanceAm || '');

      const sourceTag = data.aiSource?.label ? ` [${data.aiSource.label}]` : '';
      const splitNote =
        validGroups.length > 1
          ? language === 'en'
            ? ` Separated into ${validGroups.length} products (${validGroups.length - 1} saved as Drafts).`
            : ` ወደ ${validGroups.length} ምርቶች ተከፋፍሏል (${validGroups.length - 1} በረቂቅ ተቀምጠዋል)።`
          : '';
      const summary =
        language === 'en'
          ? `AI detected "${formSource.name}"${formSource.brand ? ` (${formSource.brand})` : ''} · ${formSource.fabric || 'Material'} · ${formSource.department} → ${formSource.category}${sourceTag}.${splitNote} Enter Price, Sizes & Quantity manually.`
          : `AI "${formSource.nameAm || formSource.name}"${formSource.brand ? ` (${formSource.brand})` : ''} እና ${formSource.fabric || ''} ለይቷል${sourceTag}።${splitNote} አሁን ዋጋ፣ መጠንና ብዛት ያስገቡ።`;
      setAiStatusMsg(summary);
      if (!silentErrors) {
        Alert.alert('AI Recognized', summary);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze photo.';
      setAiStatusMsg(msg);
      if (!silentErrors) {
        Alert.alert('AI Error', msg);
      }
    } finally {
      setAiAnalyzing(false);
    }
  };

  const runBatchCreateSeparateProducts = async () => {
    if (uploadedBase64Images.length < 2) return;
    setBatchAiAnalyzing(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const created: Product[] = [];
      const rawBatchImages = uploadedPhotoUris.map((u, idx) => u || uploadedBase64Images[idx]).filter(Boolean);
      const uploadedBatchUrls =
        rawBatchImages.length > 0 ? await uploadPhotosToMediaEndpoint(rawBatchImages) : [];

      for (let i = 0; i < uploadedBase64Images.length; i += 1) {
        const data = await safeFetchJson<any>(`${base}/api/ai/analyze-garment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({
            images: [uploadedBase64Images[i]],
            existingCategories: categories.map((c) => c.name),
          }),
        });
        const sizeList: string[] =
          Array.isArray(data.recommendedSizes) && data.recommendedSizes.length
            ? data.recommendedSizes
            : ['M', 'L', 'XL'];
        const swatches: ColorSwatch[] = Array.isArray(data.colors) ? data.colors : [];
        const colorNames = swatches.length ? swatches.map((c) => c.name) : ['Classic'];
        const id = `item-${Date.now()}-${i}`;
        const variants = sizeList.flatMap((size, sIdx) =>
          colorNames.map((color, cIdx) => ({
            id: `${id}-v${sIdx}-${cIdx}`,
            size,
            color,
            stock: 4,
          })),
        );
        const resolvedBatchPhoto = uploadedBatchUrls[i] || uploadedPhotoUris[i] || uploadedBase64Images[i];
        created.push({
          id,
          department:
            scopedBranch ??
            (data.department === 'Men' || data.department === 'Women' || data.department === 'Kids'
              ? data.department
              : 'Women'),
          category: data.category || 'Apparel',
          subcategory: data.subcategory || undefined,
          name: data.name || `Item ${i + 1}`,
          nameAm: data.nameAm || data.name || `እቃ ${i + 1}`,
          brand: data.brand || undefined,
          price: data.suggestedPriceEtb > 0 ? data.suggestedPriceEtb : 2500,
          badge: 'New',
          sizes: sizeList.length > 1 ? `${sizeList[0]}–${sizeList[sizeList.length - 1]}` : sizeList[0],
          sizeGuidance: data.sizeGuidance || undefined,
          sizeGuidanceAm: data.sizeGuidanceAm || undefined,
          fabric: data.fabric || undefined,
          colorSwatches: swatches,
          customizable: false,
          rating: 5.0,
          reviewCount: 0,
          emoji: '🛍️',
          tint: swatches[0]?.hex ? `${swatches[0].hex}22` : '#EFEAE1',
          images: resolvedBatchPhoto ? [resolvedBatchPhoto] : undefined,
          imageLabels: [data.perImageColors?.[0] || colorNames[0]],
          variants,
          status: 'published',
          approvalStatus: isOwnerUser ? 'approved' : 'pending_approval',
          submittedBy: currentUser?.name,
        });
      }

      if (created.length > 0) {
        setProducts((prev) => {
          const next = [...created.reverse(), ...prev];
          syncProductsToServer(next);
          return next;
        });
        setUploadedPhotoUris([]);
        setUploadedBase64Images([]);
        setPerImageColors([]);
        setDetectedSwatches([]);
        Alert.alert(
          language === 'en'
            ? isOwnerUser
              ? 'Products Published'
              : 'Submitted for Approval'
            : 'ምርቶች ታክለዋል',
          language === 'en'
            ? isOwnerUser
              ? `Created and published ${created.length} separate products.`
              : `Submitted ${created.length} ${scopedBranch ?? ''} products for Owner approval.`
            : `${created.length} የተለያዩ ምርቶች ተፈጥረዋል።`,
        );
      }
    } catch (err) {
      Alert.alert('Batch AI Error', err instanceof Error ? err.message : 'Batch analysis failed.');
    } finally {
      setBatchAiAnalyzing(false);
    }
  };

  const testServerConnection = async () => {
    setServerTestMsg(language === 'en' ? 'Checking server…' : 'በመፈተሽ ላይ…');
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const health = await safeFetchJson<{
        ok?: boolean;
        aiConfigured?: boolean;
        aiSources?: Array<{ id: string; label: string; coolingDown?: boolean }>;
        mapsConfigured?: boolean;
      }>(`${base}/api/health`);
      const sourceCount = Array.isArray(health.aiSources) ? health.aiSources.length : 0;
      const aiSummary = health.aiConfigured
        ? `Ready (${sourceCount || 1} source${sourceCount === 1 ? '' : 's'})`
        : 'No server AI key';
      if (health.ok) {
        setServerReachable('online');
      }
      setServerTestMsg(
        health.ok
          ? `Connected · AI: ${aiSummary} · Maps: ${health.mapsConfigured ? 'Ready' : 'No key'}`
          : 'Server responded, but status was not OK.',
      );
    } catch (err) {
      setServerReachable('offline');
      setServerTestMsg(err instanceof Error ? err.message : 'Connection failed.');
    }
  };

  const selectAddisZone = async (hub: { label: string; labelAm: string; coords: DeliveryCoordinates }) => {
    const dist = computeDistanceKm(BELIKA_SHOP_COORDS, hub.coords);
    const fee = estimateAddisDeliveryFee(dist);
    const zoneLabel = language === 'en' ? hub.label : hub.labelAm;
    setDeliveryCoords(hub.coords);
    setDeliveryZone(zoneLabel);
    setDeliveryDistanceKm(dist);
    setEstimatedDeliveryFee(fee);
    setDeliveryAddress(`${zoneLabel}, Addis Ababa`);

    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const res = await proxyFetch(
        `${base}/api/maps/reverse-geocode?lat=${hub.coords.lat}&lng=${hub.coords.lng}&language=${language}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { formattedAddress?: string };
        if (data?.formattedAddress) setDeliveryAddress(data.formattedAddress);
      }
    } catch {
      // Keep zone label fallback cleanly
    }
  };

  useEffect(() => {
    if (!showOrderRequest) return;
    const q = locationSearchInput.trim();
    if (q.length < 2) {
      setPlaceSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingPlaces(true);
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const res = await proxyFetch(
          `${base}/api/maps/places-autocomplete?input=${encodeURIComponent(q)}`,
        );
        const data = (await res.json().catch(() => ({}))) as { predictions?: any[] };
        if (cancelled) return;
        const apiPredictions: Array<{
          description: string;
          placeId?: string;
          mainText?: string;
          secondaryText?: string;
        }> = Array.isArray(data?.predictions)
          ? data.predictions.map((p) => ({
              description: String(p.description ?? ''),
              placeId: typeof p.place_id === 'string' ? p.place_id : undefined,
              mainText: String(p.structured_formatting?.main_text ?? p.description ?? ''),
              secondaryText: String(p.structured_formatting?.secondary_text ?? ''),
            }))
          : [];

        const qLower = q.toLowerCase();
        const localMatches = ADDIS_PRESETS.filter(
          (p) =>
            p.label.toLowerCase().includes(qLower) ||
            p.subcity.toLowerCase().includes(qLower) ||
            p.address.toLowerCase().includes(qLower),
        ).map((p) => ({
          description: p.address,
          placeId: undefined,
          mainText: p.label,
          secondaryText: `${p.subcity}, Addis Ababa`,
        }));

        const combined = [...localMatches, ...apiPredictions];
        const unique = combined.filter(
          (item, idx, self) =>
            idx ===
            self.findIndex(
              (s) => s.description.toLowerCase() === item.description.toLowerCase(),
            ),
        );
        setPlaceSuggestions(unique.slice(0, 6));
      } catch {
        if (!cancelled) {
          const qLower = q.toLowerCase();
          setPlaceSuggestions(
            ADDIS_PRESETS.filter(
              (p) =>
                p.label.toLowerCase().includes(qLower) ||
                p.subcity.toLowerCase().includes(qLower) ||
                p.address.toLowerCase().includes(qLower),
            )
              .slice(0, 6)
              .map((p) => ({
                description: p.address,
                mainText: p.label,
                secondaryText: `${p.subcity}, Addis Ababa`,
              })),
          );
        }
      } finally {
        if (!cancelled) setIsSearchingPlaces(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [locationSearchInput, showOrderRequest, apiBaseUrl]);

  const handleSelectPlaceSuggestion = async (item: {
    description: string;
    placeId?: string;
    mainText?: string;
    secondaryText?: string;
  }) => {
    setShowPlaceSuggestions(false);
    setLocationSearchInput(item.mainText || item.description);

    let coords: DeliveryCoordinates | undefined;
    let formattedAddr = item.description;
    let subcityGuess = '';

    if (item.placeId) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const res = await proxyFetch(
          `${base}/api/maps/place-details?place_id=${encodeURIComponent(item.placeId)}`,
        );
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            result?: {
              geometry?: { location?: { lat?: number; lng?: number } };
              formatted_address?: string;
              address_components?: Array<{ long_name: string; types: string[] }>;
            };
          };
          const loc = data?.result?.geometry?.location;
          if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
            coords = { lat: loc.lat, lng: loc.lng };
          }
          if (data?.result?.formatted_address) {
            formattedAddr = data.result.formatted_address;
          }
          if (Array.isArray(data?.result?.address_components)) {
            for (const comp of data.result.address_components) {
              const types = comp.types || [];
              if (
                types.includes('sublocality') ||
                types.includes('sublocality_level_1') ||
                types.includes('neighborhood')
              ) {
                subcityGuess = comp.long_name;
              }
            }
          }
        }
      } catch {
        // fallback cleanly
      }
    }

    if (!subcityGuess) {
      const textLower = `${item.description} ${formattedAddr}`.toLowerCase();
      for (const preset of ADDIS_PRESETS) {
        if (
          textLower.includes(preset.label.toLowerCase()) ||
          textLower.includes(preset.subcity.toLowerCase())
        ) {
          subcityGuess = preset.subcity;
          break;
        }
      }
    }

    setDeliveryAddress(formattedAddr);
    if (subcityGuess) setDeliverySubcity(subcityGuess);
    setDeliveryCity('Addis Ababa');
    setDeliveryZone(item.mainText || subcityGuess || formattedAddr);

    let distKm: number | undefined;
    if (coords) {
      setDeliveryCoords(coords);
      distKm = computeDistanceKm(checkoutBranchInfo.coords, coords);
      setDeliveryDistanceKm(distKm);
    }

    const detail = calculateExpoDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      deliverySubcity: subcityGuess || deliverySubcity,
      deliveryAddress: formattedAddr,
      deliveryDistanceKm: distKm,
      discountedSubtotal,
      branch: checkoutBranchInfo,
    });

    setEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({
      area: item.mainText || formattedAddr,
      fee: detail.fee,
      isExact: detail.isExact,
    });
  };

  const handleSelectPresetChip = (preset: { label: string; subcity: string; address: string }) => {
    setDeliverySubcity(preset.subcity);
    setDeliveryAddress(preset.address);
    setDeliveryCity('Addis Ababa');
    setDeliveryZone(preset.label);
    setLocationSearchInput(preset.label);
    setShowPlaceSuggestions(false);

    const detail = calculateExpoDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      deliverySubcity: preset.subcity,
      deliveryAddress: preset.address,
      discountedSubtotal,
      branch: checkoutBranchInfo,
    });

    setEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({
      area: preset.label,
      fee: detail.fee,
      isExact: detail.isExact,
    });
  };

  const copyPaymentAccount = async (value: string, key: string) => {
    if (!value) return;
    const webNav = (globalThis as any)?.navigator;
    if (Platform.OS === 'web' && webNav?.clipboard?.writeText) {
      try {
        await webNav.clipboard.writeText(value);
        setCopiedPaymentKey(key);
        setTimeout(() => setCopiedPaymentKey(null), 1800);
        return;
      } catch {
        // fallback below
      }
    }
    try {
      await Share.share({ message: value });
      setCopiedPaymentKey(key);
      setTimeout(() => setCopiedPaymentKey(null), 1800);
    } catch {
      Alert.alert(key.toUpperCase(), value);
    }
  };

  const openCheckoutModal = () => {
    setCheckoutStep(1);
    setIsEditingCheckoutContact(!currentUser);
    setShowPlaceSuggestions(false);
    setShowOrderRequest(true);
  };

  const selectAddisSubcity = (sub: (typeof ADDIS_SUBCITIES)[number]) => {
    const label = language === 'en' ? sub.en : sub.am;
    const nextAddr = `${label}, Addis Ababa`;
    const dist = computeDistanceKm(BELIKA_SHOP_COORDS, sub.coords);
    setDeliveryCity('Addis Ababa');
    setDeliverySubcity(label);
    setDeliveryZone(label);
    setDeliveryCoords(sub.coords);
    setDeliveryDistanceKm(dist);
    setDeliveryAddress(nextAddr);
    const detail = calculateExpoDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      deliverySubcity: label,
      deliveryAddress: nextAddr,
      deliveryDistanceKm: dist,
      discountedSubtotal,
      branch: checkoutBranchInfo,
    });
    setEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({ area: label, fee: detail.fee, isExact: detail.isExact });
  };

  const selectRegionalCity = (city: (typeof ETHIOPIA_REGIONAL_CITIES)[number]) => {
    const label = language === 'en' ? city.en : city.am;
    const nextCity = city.id === 'other-city' ? 'Other' : label;
    const nextAddr = city.id !== 'other-city' ? `${label}, Ethiopia` : deliveryAddress;
    setDeliveryCity(nextCity);
    setDeliverySubcity('');
    setDeliveryZone(label);
    setDeliveryDistanceKm(undefined);
    setDeliveryProvider('regional-parcel');
    if (city.id !== 'other-city') setDeliveryAddress(nextAddr);
    const detail = calculateExpoDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: nextCity,
      deliveryAddress: nextAddr,
      discountedSubtotal,
      branch: checkoutBranchInfo,
    });
    setEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({ area: label, fee: detail.fee, isExact: detail.isExact });
  };

  const shareMyCurrentLocation = async () => {
    setGpsLoading(true);
    try {
      const result = await getNativeGpsCoordinates();
      if (!result.ok || !result.coords) {
        if (result.reason === 'denied') {
          Alert.alert(
            language === 'en' ? 'Location Permission Needed' : 'የቦታ ፈቃድ ያስፈልጋል',
            language === 'en'
              ? 'Please allow Location access in Settings, or search/tap an Addis preset chip below.'
              : 'እባክዎ የቦታ ፈቃድ ይፍቀዱ ወይም ከታች አካባቢዎን ይፈልጉ።',
          );
        } else {
          Alert.alert(
            language === 'en' ? 'Select Area or Maps Pin' : 'አካባቢ ወይም ካርታ ይምረጡ',
            language === 'en'
              ? 'GPS is unavailable on this device. Search or tap an Addis preset chip below.'
              : 'GPS በዚህ ስልክ አልተገኘም። ከታች አካባቢዎን ይፈልጉ ወይም ይምረጡ።',
          );
        }
        return;
      }

      const coords: DeliveryCoordinates = result.coords;
      const dist = computeDistanceKm(BELIKA_SHOP_COORDS, coords);
      setDeliveryCoords(coords);
      setDeliveryDistanceKm(dist);
      setDeliveryZone(`GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
      let resolvedAddr = `GPS Pin (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
      let resolvedSubcity = deliverySubcity;
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const res = await proxyFetch(
          `${base}/api/maps/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}&language=${language}`,
        );
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            formattedAddress?: string;
            address?: string;
            subcity?: string;
          };
          if (data?.formattedAddress) resolvedAddr = data.formattedAddress;
          else if (data?.address) resolvedAddr = data.address;
          if (data?.subcity) resolvedSubcity = data.subcity;
        }
      } catch {
        // keep GPS fallback
      }
      setDeliveryAddress(resolvedAddr);
      if (resolvedSubcity) setDeliverySubcity(resolvedSubcity);
      setDeliveryCity('Addis Ababa');
      setLocationSearchInput(resolvedAddr);
      setShowPlaceSuggestions(false);
      const detail = calculateExpoDeliveryFeeDetail({
        fulfillment: 'delivery',
        deliveryCity: 'Addis Ababa',
        deliverySubcity: resolvedSubcity,
        deliveryAddress: resolvedAddr,
        deliveryDistanceKm: dist,
        discountedSubtotal,
        branch: checkoutBranchInfo,
      });
      setEstimatedDeliveryFee(detail.fee);
      setConfirmedLocationInfo({
        area: resolvedSubcity ? `${resolvedSubcity} (GPS)` : 'Addis Ababa (GPS)',
        fee: detail.fee,
        isExact: detail.isExact,
      });
    } finally {
      setGpsLoading(false);
    }
  };

  const pickPaymentProofImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow photo access to attach transfer proof.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.35,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.base64) {
        setPaymentProofImage(`data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`);
      } else if (asset.uri) {
        setPaymentProofImage(asset.uri);
      }
    } catch {
      Alert.alert('Error', 'Could not attach payment proof screenshot.');
    }
  };

  const loadWorkspaceOverview = async (tokenOverride?: string | null) => {
    const t = tokenOverride ?? authToken;
    if (!t) return;
    setWorkspaceLoading(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{
        tasks?: WorkspaceTask[];
        audit?: WorkspaceActivityItem[];
        team?: AuthUser[];
      }>(`${base}/api/workspace/overview`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(data.tasks)) setWorkspaceTasks(data.tasks);
      if (Array.isArray(data.audit)) setWorkspaceAudit(data.audit);
      if (Array.isArray(data.team)) setWorkspaceTeam(data.team);
    } catch {
      // ignore offline
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const loadSystemCapacity = async (tokenOverride?: string | null) => {
    const t = tokenOverride ?? authToken;
    if (!t) return;
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<SystemCapacityPayload>(`${base}/api/admin/system-capacity`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (data && typeof data.sqliteBytes === 'number') setSystemCapacity(data);
    } catch {
      // ignore offline
    }
  };

  const loadAuditReport = async (tokenOverride?: string | null) => {
    const t = tokenOverride ?? authToken;
    if (!t || currentUser?.role !== 'owner') return;
    setAuditReportLoading(true);
    setAuditReportError(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ report?: typeof auditReportData; error?: string }>(
        `${base}/api/admin/audit-report`,
        {
          headers: { Authorization: `Bearer ${t}` },
        },
      );
      if (data?.report) {
        setAuditReportData(data.report);
      } else {
        setAuditReportError(data?.error || 'Could not load Project Audit & Upgrade Center.');
      }
    } catch (err) {
      setAuditReportError(err instanceof Error ? err.message : 'Network error loading audit report.');
    } finally {
      setAuditReportLoading(false);
    }
  };

  const downloadAuditReport = async (format: 'md' | 'pdf') => {
    if (!authToken || currentUser?.role !== 'owner') {
      Alert.alert('Owner Admin Only', 'Owner authentication is required to download audit reports.');
      return;
    }
    setAuditDownloading(format);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const kind = format === 'md' ? 'audit-md' : 'audit-pdf';
      const ticketRes = await proxyFetch(`${base}/api/export/ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ kind }),
      });
      const ticketData = (await ticketRes.json().catch(() => null)) as { ticket?: string; error?: string } | null;
      if (!ticketRes.ok || !ticketData?.ticket) {
        throw new Error(ticketData?.error || `Could not authorize download (${ticketRes.status})`);
      }
      const downloadUrl = `${base}/api/admin/audit-report.${format}?ticket=${encodeURIComponent(ticketData.ticket)}`;
      await openExternalUrl(
        downloadUrl,
        format === 'md' ? 'Audit Report (.md)' : 'Audit Report (.pdf)',
      );
    } catch (err) {
      Alert.alert(
        'Audit Download Error',
        err instanceof Error ? err.message : 'Could not download audit report.',
      );
    } finally {
      setAuditDownloading(null);
    }
  };

  const loadOwnerDirectory = async (token?: string | null) => {
    const t = token ?? authToken;
    if (!t) return;
    const base = apiBaseUrl.replace(/\/+$/, '');
    try {
      const data = await safeFetchJson<{ staff?: AuthUser[] }>(`${base}/api/admin/staff`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(data.staff)) setStaffAccounts(data.staff);
    } catch {
      // ignore if offline
    }
    try {
      const cData = await safeFetchJson<{ customers?: AuthUser[] }>(`${base}/api/admin/customers`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(cData.customers)) setRegisteredCustomers(cData.customers);
    } catch {
      // ignore
    }
    try {
      const sData = await safeFetchJson<{ messages?: SupportMessage[] }>(`${base}/api/support`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(sData.messages)) setSupportMessages(sData.messages);
    } catch {
      // ignore
    }
    try {
      const wData = await safeFetchJson<{ waitlist?: WaitlistEntry[] }>(`${base}/api/waitlist`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(wData.waitlist)) setWaitlistEntries(wData.waitlist);
    } catch {
      // ignore
    }
    void loadWorkspaceOverview(t);
    void loadSystemCapacity(t);
  };

  const loadCustomers = async (token?: string | null) => {
    const t = token ?? authToken;
    if (!t) return;
    setCustomersLoading(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const cData = await safeFetchJson<{ customers?: AuthUser[] }>(`${base}/api/admin/customers`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (Array.isArray(cData.customers)) setRegisteredCustomers(cData.customers);
    } catch {
      // ignore
    } finally {
      setCustomersLoading(false);
    }
  };

  const submitAuth = async () => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const emailInput = authIdentifier.trim().toLowerCase();
      const isEmailRegistration = (authMode === 'signup' || authMode === 'claim-owner') && emailInput.includes('@');

      if (isEmailRegistration && !showOtpStep) {
        const otpRes = await safeFetchJson<{ ok: boolean; devCode?: string }>(
          `${base}/api/auth/send-otp`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: emailInput,
              name: authName.trim() || (authMode === 'claim-owner' ? 'Belika Owner' : 'Customer'),
              identifier: emailInput,
              password: authPassword,
              isOwner: authMode === 'claim-owner',
              passcode: authMode === 'claim-owner' ? authOwnerPin.trim() || undefined : undefined,
            }),
          },
        );
        setPendingOtpEmail(emailInput);
        if (otpRes?.devCode) setDevOtpHint(otpRes.devCode);
        setShowOtpStep(true);
        setAuthSubmitting(false);
        return;
      }

      if (authMode === 'claim-owner') {
        const data = await safeFetchJson<{ token: string; user: AuthUser }>(
          `${base}/api/auth/claim-owner`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: authName.trim() || 'Belika Owner',
              identifier: authIdentifier.trim(),
              password: authPassword,
              passcode: authOwnerPin.trim() || undefined,
            }),
          },
        );
        setAuthToken(data.token);
        setCurrentUser(data.user);
        setHasOwnerSetup(true);
        setCustomerName(data.user.name);
        if (data.user.phone) setCustomerPhone(data.user.phone);
        setShowAuthModal(false);
        setAuthPassword('');
        setAuthOwnerPin('');
        setShowOtpStep(false);
        setOtpCode('');
        setDevOtpHint(null);
        void loadOwnerDirectory(data.token);
        setShowStaff(true);
        return;
      }

      const endpoint = authMode === 'signup' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        authMode === 'signup'
          ? {
              name: authName.trim(),
              identifier: authIdentifier.trim(),
              phone: authPhone.trim() || authIdentifier.trim(),
              password: authPassword,
            }
          : {
              identifier: authIdentifier.trim(),
              password: authPassword,
            };

      const data = await safeFetchJson<{ token: string; user: AuthUser }>(`${base}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setAuthToken(data.token);
      setCurrentUser(data.user);
      setCustomerName(data.user.name);
      if (data.user.phone) setCustomerPhone(data.user.phone);
      setShowAuthModal(false);
      setAuthPassword('');
      setShowOtpStep(false);
      setOtpCode('');
      setDevOtpHint(null);
      if (data.user.role === 'owner' || data.user.role === 'merchant') {
        void loadOwnerDirectory(data.token);
        setShowStaff(true);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const verifyAndCompleteOtp = async () => {
    setAuthError(null);
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setAuthError(language === 'en' ? 'Enter the 6-digit verification code sent to your email.' : 'የ6 አሃዝ ማረጋገጫ ኮድ ያስገቡ።');
      return;
    }
    setAuthSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ token: string; user: AuthUser }>(
        `${base}/api/auth/verify-and-register`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: pendingOtpEmail,
            code: otpCode.trim(),
          }),
        },
      );
      setAuthToken(data.token);
      setCurrentUser(data.user);
      if (data.user.role === 'owner') setHasOwnerSetup(true);
      setCustomerName(data.user.name);
      if (data.user.phone) setCustomerPhone(data.user.phone);
            if (data.user.role === 'owner' || data.user.role === 'merchant') {
        void loadOwnerDirectory(data.token);
        setShowStaff(true);
      }
      setShowAuthModal(false);
      setAuthPassword('');
      setShowOtpStep(false);
      setOtpCode('');
      setDevOtpHint(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const continueOfflineCustomer = () => {
    const cleanName = authName.trim() || customerName.trim() || 'Belika Guest';
    const cleanPhone = authPhone.trim() || authIdentifier.trim() || customerPhone.trim();
    if (!cleanPhone) {
      setAuthError(
        language === 'en'
          ? 'Enter your phone number above to continue offline.'
          : 'ለመቀጠል እባክዎ ስልክ ቁጥርዎን ያስገቡ።',
      );
      return;
    }
    const localUser: AuthUser = {
      id: `local-${Date.now()}`,
      name: cleanName,
      identifier: cleanPhone,
      phone: cleanPhone,
      role: 'customer',
      assignedBranch: 'All',
      active: true,
      createdAt: new Date().toISOString(),
    };
    setCurrentUser(localUser);
    setCustomerName(cleanName);
    setCustomerPhone(cleanPhone);
    setAuthError(null);
    setShowAuthModal(false);
  };

  const requestResetOtp = async () => {
    setAuthError(null);
    const clean = resetIdentifier.trim();
    if (!clean) {
      setAuthError(
        language === 'en'
          ? 'Enter your registered email or phone number.'
          : 'የተመዘገበ ኢሜይል ወይም ስልክ ያስገቡ።',
      );
      return;
    }
    setAuthSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ email?: string; devCode?: string }>(
        `${base}/api/auth/forgot-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: clean }),
        },
      );
      setResetEmail(data.email || clean);
      setDevResetHint(data.devCode || null);
      setResetStep('verify');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const completeResetPassword = async () => {
    setAuthError(null);
    if (resetCode.trim().length !== 6 || resetNewPassword.length < 6) {
      setAuthError(
        language === 'en'
          ? 'Enter the 6-digit code and a new password (6+ chars).'
          : 'የ6 አሃዝ ኮድ እና አዲስ የይለፍ ቃል (6+) ያስገቡ።',
      );
      return;
    }
    setAuthSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ token: string; user: AuthUser }>(
        `${base}/api/auth/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: resetEmail,
            code: resetCode.trim(),
            newPassword: resetNewPassword,
          }),
        },
      );
      setAuthToken(data.token);
      setCurrentUser(data.user);
      setCustomerName(data.user.name);
      if (data.user.phone) setCustomerPhone(data.user.phone);
      setResetStep(null);
      setResetCode('');
      setResetNewPassword('');
      setDevResetHint(null);
      setShowAuthModal(false);
      if (data.user.role === 'owner' || data.user.role === 'merchant') {
        void loadOwnerDirectory(data.token);
        setShowStaff(true);
      }
      Alert.alert(
        language === 'en' ? 'Password updated' : 'የይለፍ ቃል ተቀይሯል',
        language === 'en' ? 'You are now signed in.' : 'አሁን ገብተዋል።',
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const completeOwnerPasscodeReset = async () => {
    setAuthError(null);
    if (!resetOwnerPasscode.trim() || resetNewPassword.length < 6) {
      setAuthError(
        language === 'en'
          ? 'Enter your Admin Setup Passcode and a new password (6+ chars).'
          : 'የአስተዳዳሪ ሚስጥር ቃል እና አዲስ የይለፍ ቃል (6+) ያስገቡ።',
      );
      return;
    }
    setAuthSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ token: string; user: AuthUser }>(
        `${base}/api/auth/recover-owner-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: (resetIdentifier || ownerLoginHint || '').trim(),
            passcode: resetOwnerPasscode.trim(),
            newPassword: resetNewPassword,
          }),
        },
      );
      setAuthToken(data.token);
      setCurrentUser(data.user);
      setCustomerName(data.user.name);
      if (data.user.phone) setCustomerPhone(data.user.phone);
      setResetStep(null);
      setResetOwnerPasscode('');
      setResetNewPassword('');
      setDevResetHint(null);
      setShowAuthModal(false);
      if (data.user.role === 'owner' || data.user.role === 'merchant') {
        void loadOwnerDirectory(data.token);
        setShowStaff(true);
      }
      Alert.alert(
        language === 'en' ? 'Owner password updated' : 'የባለቤት የይለፍ ቃል ተቀይሯል',
        language === 'en' ? 'You are now signed in.' : 'አሁን ገብተዋል።',
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to reset owner password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const markNotificationsRead = async (id?: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n));
      setUnreadNotificationCount(next.filter((n) => !n.isRead).length);
      return next;
    });
    if (authToken) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        await proxyFetch(`${base}/api/notifications/read`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(id ? { id } : {}),
        });
      } catch {
        // ignore offline
      }
    }
  };

  const handleStaffNotificationPress = (notif: AppNotification) => {
    if (!notif.isRead) void markNotificationsRead(notif.id);
    if (notif.actionType === 'approval') {
      setStaffSection('stock');
      setApprovalFilter('pending_approval');
      setLowStockOnly(false);
    } else if (notif.actionType === 'product' || notif.kind === 'stock') {
      setStaffSection('stock');
      setLowStockOnly(notif.kind === 'stock');
      setApprovalFilter('all');
    } else if (notif.actionType === 'sale' || notif.kind === 'sale') {
      setStaffSection('sales');
    } else if (notif.actionType === 'support' || notif.kind === 'support') {
      setStaffSection('orders');
      setFocusedOrderId(notif.orderId ?? null);
    } else {
      setStaffSection('orders');
      setFocusedOrderId(notif.orderId ?? null);
    }
  };

  const handleCustomerNotificationPress = (item: AppNotification) => {
    if (!item.isRead) void markNotificationsRead(item.id);
    if (item.orderId) {
      const matched = orders.find((o) => o.id === item.orderId);
      setShowAuthModal(false);
      if (matched) {
        setTrackingOrder(matched);
      } else {
        setTrackOrderIdInput(item.orderId);
        setTrackLookupResult(null);
        setTrackLookupError(null);
        setShowTrackLookupModal(true);
      }
      return;
    }
    if (item.productId) {
      const matchedProduct = publishedProducts.find((p) => p.id === item.productId);
      if (matchedProduct) {
        setShowAuthModal(false);
        openProductDetails(matchedProduct);
      }
    }
  };

  const handleSubmitFirstLoginPin = async () => {
    const isEn = language === 'en';
    setFirstLoginPinError(null);
    if (!firstLoginCurrentPin) {
      setFirstLoginPinError(isEn ? 'Enter your temporary PIN.' : 'ጊዜያዊ ፒንዎን ያስገቡ።');
      return;
    }
    if (firstLoginNewPin.length < 6) {
      setFirstLoginPinError(
        isEn ? 'New PIN must be at least 6 characters.' : 'አዲሱ ፒን ቢያንስ 6 ቁምፊ መሆን አለበት።',
      );
      return;
    }
    if (firstLoginNewPin === firstLoginCurrentPin) {
      setFirstLoginPinError(
        isEn
          ? 'Choose a different PIN from your temporary PIN.'
          : 'ከጊዜያዊው ፒን የተለየ አዲስ ፒን ይምረጡ።',
      );
      return;
    }
    if (firstLoginNewPin !== firstLoginConfirmPin) {
      setFirstLoginPinError(isEn ? 'New PIN entries do not match.' : 'አዲሶቹ ፒኖች አይመሳሰሉም።');
      return;
    }
    if (!authToken) {
      setFirstLoginPinError(isEn ? 'Please sign in again.' : 'እባክዎ እንደገና ይግቡ።');
      return;
    }
    setFirstLoginPinSubmitting(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok?: boolean; user?: AuthUser; error?: string }>(
        `${base}/api/auth/change-pin`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            currentPin: firstLoginCurrentPin,
            newPin: firstLoginNewPin,
          }),
        },
      );
      if (!data?.user) {
        setFirstLoginPinError(data?.error || (isEn ? 'Could not update PIN.' : 'ፒን መቀየር አልተቻለም።'));
        return;
      }
      setCurrentUser({ ...data.user, mustChangePin: false });
      setFirstLoginCurrentPin('');
      setFirstLoginNewPin('');
      setFirstLoginConfirmPin('');
      setFirstLoginPinError(null);
      void loadOwnerDirectory(authToken);
    } catch (err) {
      setFirstLoginPinError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Network error updating PIN. Please try again.'
            : 'የኔትወርክ ችግር። እባክዎ እንደገና ይሞክሩ።',
      );
    } finally {
      setFirstLoginPinSubmitting(false);
    }
  };

  const handleLogout = () => {
    if (authToken) {
      const base = apiBaseUrl.replace(/\/+$/, '');
      void proxyFetch(`${base}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setCurrentUser(null);
    setAuthToken(null);
    setNotifications([]);
    setUnreadNotificationCount(0);
    setShopSales([]);
    setOrders([]);
    setSavedAddresses([]);
    setFavorites([]);
    setWatchedPriceProductIds([]);
    syncedWishlistUserIdRef.current = null;
    cartSyncedUserIdRef.current = null;
    syncedRecentUserIdRef.current = null;
    setCustomerProfile(null);
    setDeliveryAddress('');
    setDeliveryLandmark('');
    setDeliveryCoords(undefined);
    setShowAddressForm(false);
    setEditingAddressId(null);
    setAddrFeedback(null);
    setProfileFeedback(null);
    setFirstLoginCurrentPin('');
    setFirstLoginNewPin('');
    setFirstLoginConfirmPin('');
    setFirstLoginPinError(null);
    setFirstLoginPinSubmitting(false);
    setShowCustomerPwForm(false);
    setHubWishlistNotice(null);
    setCustomerHubTab('overview');
    syncedWishlistUserIdRef.current = null;
    setSupportMessages([]);
    setMovements([]);
    setShowStaff(false);
    void AsyncStorage.multiRemove([
      STORAGE_KEYS.orders,
      STORAGE_KEYS.favorites,
      STORAGE_KEYS.profile,
      STORAGE_KEYS.supportMessages,
      STORAGE_KEYS.movements,
      STORAGE_KEYS.shopSales,
    ]).catch(() => {});
    const base = apiBaseUrl.replace(/\/+$/, '');
    void proxyFetch(`${base}/api/products`)
      .then((res) => (res.ok ? (res.json() as Promise<{ products?: Product[] }>) : null))
      .then((data) => {
        if (Array.isArray(data?.products)) {
          setProducts(
            (data.products as Product[]).map((item) => {
              const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
              return {
                ...defaultMatch,
                ...item,
                category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                images: item.images?.length ? item.images : defaultMatch?.images,
                variants: item.variants?.length ? item.variants : defaultMatch?.variants,
              };
            }),
          );
        }
      })
      .catch(() => {});
  };

  const replySupportMessage = async (msgId: string, replyText: string) => {
    const text = replyText.trim();
    if (!text) return;
    setSupportMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, reply: text, status: 'resolved' } : m)),
    );
    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        await proxyFetch(`${base}/api/support/${msgId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ reply: text, status: 'resolved' }),
        });
      } catch {
        // saved locally
      }
    }
  };

  const submitSupportMessage = async () => {
    if (!supportMessageText.trim()) {
      setSupportFeedback(language === 'en' ? 'Please write your question or order issue.' : 'እባክዎ መልዕክትዎን ይጻፉ።');
      return;
    }
    const newMsg: SupportMessage = {
      id: `SUP-${Date.now().toString().slice(-6)}`,
      orderId: supportOrderId.trim() || undefined,
      customerName: customerName.trim() || currentUser?.name || 'Guest Customer',
      contact: customerPhone.trim() || currentUser?.identifier || 'Not provided',
      department,
      topic: supportTopic,
      message: supportMessageText.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    setSupportMessages((prev) => [newMsg, ...prev]);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await proxyFetch(`${base}/api/support`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMsg),
      });
    } catch {
      // Kept locally even when offline
    }
    setSupportMessageText('');
    setSupportFeedback(language === 'en' ? 'Message sent to Belika Support!' : 'መልዕክትዎ ወደ ቤሊካ ድጋፍ ተልኳል!');
  };

  const joinWaitlist = async (
    product: Product,
    size: string,
    color: string,
    rawContact: string,
  ) => {
    const contact = rawContact.trim();
    if (!contact) {
      Alert.alert(
        language === 'en' ? 'Contact required' : 'ስልክ ወይም ኢሜል ያስገቡ',
        language === 'en'
          ? 'Enter your phone number or email so we can alert you when restocked.'
          : 'ዕቃው ሲገባ እንድናሳውቅዎ ስልክ ቁጥር ወይም ኢሜል ያስገቡ።',
      );
      return;
    }
    const isEmail = contact.includes('@');
    const entry: WaitlistEntry = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product.id,
      productName: product.name,
      size: size || 'Standard',
      color: color || 'Default',
      email: isEmail ? contact : undefined,
      phone: isEmail ? undefined : contact,
      createdAt: new Date().toISOString(),
      dismissedAlert: false,
      status: 'pending',
    };
    setWaitlistEntries((prev) => [entry, ...prev]);
    setWaitlistContact('');
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await proxyFetch(`${base}/api/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
    } catch {
      // Saved locally
    }
    Alert.alert(
      language === 'en' ? 'Alert saved' : 'ማሳወቂያ ተመዝግቧል',
      language === 'en'
        ? `We will notify you when ${product.name} (${entry.size} · ${entry.color}) is restocked.`
        : `${product.nameAm} ሲገባ እናሳውቅዎታለን።`,
    );
  };

  const notifyWaitlistEntries = async (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    setWaitlistEntries((prev) =>
      prev.map((item) =>
        idSet.has(item.id)
          ? { ...item, status: 'notified', notifiedAt: nowIso, dismissedAlert: false }
          : item,
      ),
    );
    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        await proxyFetch(`${base}/api/waitlist/notify-batch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ ids }),
        });
      } catch {
        // Saved locally
      }
    }
  };

  const dismissWaitlistAlert = async (id: string) => {
    setWaitlistEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, dismissedAlert: true } : item)),
    );
    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        await proxyFetch(`${base}/api/waitlist/${id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ dismissedAlert: true }),
        });
      } catch {
        // ignore offline
      }
    }
  };

  const removeWaitlistEntry = async (id: string) => {
    setWaitlistEntries((prev) => prev.filter((item) => item.id !== id));
    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        await proxyFetch(`${base}/api/waitlist/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // ignore offline
      }
    }
  };

  const handleTrackOrderLookup = async () => {
    const idClean = trackOrderIdInput.trim().toUpperCase();
    const phoneDigits = trackPhoneInput.replace(/\D/g, '').slice(-9);
    if (!idClean || phoneDigits.length < 7) {
      setTrackLookupError(
        language === 'en'
          ? 'Enter both Order ID (e.g. BL-123456) and your customer phone number.'
          : 'የትዕዛዝ መለያ እና ስልክ ቁጥር ያስገቡ።',
      );
      return;
    }
    setTrackLookupError(null);
    const localHit = orders.find(
      (o) =>
        o.id.toUpperCase() === idClean &&
        o.customerPhone.replace(/\D/g, '').slice(-9) === phoneDigits,
    );
    if (localHit) {
      setTrackLookupResult(localHit);
      return;
    }
    setTrackLookupLoading(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ order?: StoreOrder }>(
        `${base}/api/orders/track`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            orderId: idClean,
            phone: trackPhoneInput.trim(),
          }),
        },
      );
      if (data.order) {
        setTrackLookupResult(data.order);
      } else {
        setTrackLookupError('Order not found.');
      }
    } catch (err) {
      setTrackLookupError(
        err instanceof Error
          ? err.message
          : 'No matching order found for that Order ID and phone number.',
      );
      setTrackLookupResult(null);
    } finally {
      setTrackLookupLoading(false);
    }
  };

  const addMatrixToUpload = () => {
    const color = (matrixCustomColor.trim() || matrixSelectedColor).trim();
    if (!color || matrixPickedSizes.length === 0) {
      Alert.alert(
        language === 'en' ? 'Select Color & Sizes' : 'ቀለምና መጠን ይምረጡ',
        language === 'en' ? 'Choose a color and tap one or more size chips first.' : 'ቀለምና መጠኖችን ይምረጡ።',
      );
      return;
    }
    const qty = Math.max(0, parseInt(matrixQtyInput || '1', 10) || 1);
    setUploadMatrix((prev) => {
      const next = [...prev];
      for (const sz of matrixPickedSizes) {
        const idx = next.findIndex(
          (r) => r.color.toLowerCase() === color.toLowerCase() && r.size.toLowerCase() === sz.toLowerCase(),
        );
        if (idx >= 0) next[idx] = { ...next[idx], stock: next[idx].stock + qty };
        else next.push({ color, size: sz, stock: qty });
      }
      return next;
    });
    setMatrixPickedSizes([]);
  };

  const createStaffAccount = async () => {
    if (!authToken || currentUser?.role !== 'owner') return;
    setAdminFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ staff: AuthUser }>(`${base}/api/admin/staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: newStaffName.trim(),
          identifier: newStaffIdentifier.trim(),
          pin: newStaffPassword,
          assignedBranch: newStaffBranch,
          department: newStaffDept,
          jobTitle: newStaffJobTitle.trim() || 'Branch Merchant',
        }),
      });
      setStaffAccounts((prev) => [data.staff, ...prev.filter((u) => u.id !== data.staff.id)]);
      setNewStaffName('');
      setNewStaffIdentifier('');
      setNewStaffPhone('');
      setNewStaffPassword('');
      setNewStaffJobTitle('Branch Merchant');
      setAdminFeedback(`Added ${data.staff.name} (${data.staff.department ?? 'Operations'} · ${data.staff.assignedBranch})`);
    } catch (err) {
      setAdminFeedback(err instanceof Error ? err.message : 'Failed to create staff account.');
    }
  };

  const updateStaffMemberOnServer = async (
    memberId: string,
    patch: {
      name?: string;
      jobTitle?: string;
      department?: StaffDepartment;
      assignedBranch?: Department;
      active?: boolean;
      pin?: string;
    },
  ) => {
    if (!authToken || currentUser?.role !== 'owner') return;
    setAdminFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ staff: AuthUser }>(
        `${base}/api/admin/staff/${encodeURIComponent(memberId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(patch),
        },
      );
      if (data.staff) {
        setStaffAccounts((prev) => prev.map((s) => (s.id === memberId ? data.staff : s)));
        setAdminFeedback(`Updated ${data.staff.name}.`);
      }
      setEditingStaffMember(null);
    } catch (err) {
      setAdminFeedback(err instanceof Error ? err.message : 'Failed to update staff account.');
    }
  };

  const deleteStaffMemberOnServer = async (memberId: string) => {
    if (!authToken || currentUser?.role !== 'owner') return;
    setAdminFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await safeFetchJson(`${base}/api/admin/staff/${encodeURIComponent(memberId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setStaffAccounts((prev) => prev.filter((s) => s.id !== memberId));
      setAdminFeedback('Staff account removed.');
    } catch (err) {
      setAdminFeedback(err instanceof Error ? err.message : 'Failed to remove staff account.');
    }
  };

  const createWorkspaceTask = async () => {
    if (!authToken || !isStaffUser) return;
    const cleanTitle = newTaskTitle.trim();
    if (!cleanTitle) {
      Alert.alert(language === 'en' ? 'Title required' : 'ርዕስ ያስገቡ');
      return;
    }
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ task: WorkspaceTask }>(`${base}/api/workspace/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: cleanTitle,
          description: newTaskDesc.trim() || undefined,
          department: newTaskDept,
          priority: newTaskPriority,
          branch: scopedBranch ?? newTaskBranch,
          assigneeId: newTaskAssigneeId || undefined,
        }),
      });
      if (data.task) {
        setWorkspaceTasks((prev) => [data.task, ...prev]);
      }
      setNewTaskTitle('');
      setNewTaskDesc('');
      setShowTaskCreator(false);
      void loadWorkspaceOverview();
    } catch (err) {
      Alert.alert('Task Error', err instanceof Error ? err.message : 'Could not create task.');
    }
  };

  const cycleWorkspaceTaskStatus = async (task: WorkspaceTask) => {
    if (!authToken || !isStaffUser) return;
    const nextStatus: WorkspaceTaskStatus =
      task.status === 'todo' || task.status === 'urgent'
        ? 'in_progress'
        : task.status === 'in_progress'
          ? 'completed'
          : 'todo';
    setWorkspaceTasks((prev) =>
      prev.map((tItem) => (tItem.id === task.id ? { ...tItem, status: nextStatus } : tItem)),
    );
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await safeFetchJson(`${base}/api/workspace/tasks/${encodeURIComponent(task.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      void loadWorkspaceOverview();
    } catch {
      // optimistic UI fallback
    }
  };

  const deleteWorkspaceTask = async (taskId: string) => {
    if (!authToken || !isStaffUser) return;
    setWorkspaceTasks((prev) => prev.filter((tItem) => tItem.id !== taskId));
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await safeFetchJson(`${base}/api/workspace/tasks/${encodeURIComponent(taskId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    } catch {
      // ignore
    }
  };

  const saveProfileDetails = async () => {
    if (!authToken) return;
    if (!profileName.trim()) {
      setProfileFeedback('Display name is required.');
      return;
    }
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok: boolean; user?: AuthUser }>(`${base}/api/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: profileName.trim(),
          jobTitle: currentUser?.role === 'customer' ? undefined : profileJobTitle.trim() || undefined,
          email: profileEmail.trim() || undefined,
          phone: profilePhone.trim() || undefined,
        }),
      });
      if (data.user) {
        setCurrentUser(data.user);
      }
      setProfileFeedback(language === 'en' ? 'Profile details saved.' : 'የመገለጫ መረጃ ተቀምጧል።');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const changeProfilePassword = async () => {
    if (!authToken) return;
    const minLen = currentUser?.role === 'customer' ? 6 : 4;
    if (!profileCurrentPw || profileNewPw.length < minLen) {
      setProfileFeedback(
        currentUser?.role === 'customer'
          ? 'Enter current password and new password (6+ characters).'
          : 'Enter current password and new password/PIN (4+ characters).',
      );
      return;
    }
    if (profileNewPw !== profileConfirmPw) {
      setProfileFeedback('New password and confirmation do not match.');
      return;
    }
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      await safeFetchJson(`${base}/api/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          currentPassword: profileCurrentPw,
          newPassword: profileNewPw,
        }),
      });
      setProfileCurrentPw('');
      setProfileNewPw('');
      setProfileConfirmPw('');
      setProfileFeedback(
        language === 'en' ? 'Password updated successfully.' : 'የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል።',
      );
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setProfileSaving(false);
    }
  };

  const resetAddressForm = () => {
    setEditingAddressId(null);
    setAddrLabel('Home');
    setAddrRecipientName(currentUser?.name || '');
    setAddrRecipientPhone(currentUser?.phone || '');
    setAddrCity('Addis Ababa');
    setAddrSubcity('Bole Subcity');
    setAddrLine('');
    setAddrLandmark('');
    setAddrLat('');
    setAddrLng('');
    setAddrIsDefault(savedAddresses.length === 0);
    setAddrFeedback(null);
  };

  const openEditAddressForm = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setAddrLabel(addr.label || 'Home');
    setAddrRecipientName(addr.recipientName || '');
    setAddrRecipientPhone(addr.recipientPhone || '');
    setAddrCity(addr.city || 'Addis Ababa');
    setAddrSubcity(addr.subcity || '');
    setAddrLine(addr.address || '');
    setAddrLandmark(addr.landmark || '');
    setAddrLat(addr.coords ? String(addr.coords.lat) : '');
    setAddrLng(addr.coords ? String(addr.coords.lng) : '');
    setAddrIsDefault(addr.isDefault);
    setAddrFeedback(null);
    setShowAddressForm(true);
  };

  const saveCustomerAddress = async () => {
    if (!authToken) return;
    if (!addrCity.trim() || !addrLine.trim()) {
      setAddrFeedback(
        language === 'en' ? 'City and street/area address are required.' : 'ከተማ እና አድራሻ ያስፈልጋሉ።',
      );
      return;
    }
    const latStr = addrLat.trim();
    const lngStr = addrLng.trim();
    let coordsPayload: DeliveryCoordinates | null | undefined = undefined;
    if (latStr || lngStr) {
      const latNum = Number(latStr);
      const lngNum = Number(lngStr);
      if (
        !latStr ||
        !lngStr ||
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < -90 ||
        latNum > 90 ||
        lngNum < -180 ||
        lngNum > 180
      ) {
        setAddrFeedback(
          language === 'en'
            ? 'Optional GPS requires both valid latitude (-90 to 90) and longitude (-180 to 180).'
            : 'ትክክለኛ የGPS ላቲቲዩድ እና ሎንጊቲዩድ ያስገቡ ወይም ባዶ ይተዉት።',
        );
        return;
      }
      coordsPayload = { lat: latNum, lng: lngNum };
    } else if (editingAddressId) {
      coordsPayload = null;
    }

    setAddrSaving(true);
    setAddrFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const url = editingAddressId
        ? `${base}/api/customer/addresses/${encodeURIComponent(editingAddressId)}`
        : `${base}/api/customer/addresses`;
      const method = editingAddressId ? 'PATCH' : 'POST';
      const data = await safeFetchJson<{ ok: boolean; addresses?: CustomerAddress[] }>(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          label: addrLabel.trim() || 'Home',
          recipientName: addrRecipientName.trim() || undefined,
          recipientPhone: addrRecipientPhone.trim() || undefined,
          city: addrCity.trim(),
          subcity: addrSubcity.trim() || undefined,
          address: addrLine.trim(),
          landmark: addrLandmark.trim() || undefined,
          coords: coordsPayload,
          isDefault: addrIsDefault,
        }),
      });
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
      setShowAddressForm(false);
      setEditingAddressId(null);
      setAddrFeedback(language === 'en' ? 'Address saved.' : 'አድራሻ ተቀምጧል።');
    } catch (err) {
      setAddrFeedback(err instanceof Error ? err.message : 'Failed to save address.');
    } finally {
      setAddrSaving(false);
    }
  };

  const setDefaultCustomerAddress = async (addressId: string) => {
    if (!authToken) return;
    setAddrFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok: boolean; addresses?: CustomerAddress[] }>(
        `${base}/api/customer/addresses/${encodeURIComponent(addressId)}/default`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
    } catch (err) {
      setAddrFeedback(err instanceof Error ? err.message : 'Could not update default address.');
    }
  };

  const deleteCustomerAddress = async (addressId: string) => {
    if (!authToken) return;
    setAddrFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok: boolean; addresses?: CustomerAddress[] }>(
        `${base}/api/customer/addresses/${encodeURIComponent(addressId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
      if (editingAddressId === addressId) {
        setShowAddressForm(false);
        setEditingAddressId(null);
      }
    } catch (err) {
      setAddrFeedback(err instanceof Error ? err.message : 'Could not delete address.');
    }
  };

  const applySavedAddressToCheckout = (addr: CustomerAddress, openCart = false) => {
    if (addr.recipientName) setCustomerName(addr.recipientName);
    if (addr.recipientPhone) setCustomerPhone(addr.recipientPhone);
    setFulfillment('delivery');
    const isAddis = addr.city.trim().toLowerCase() === 'addis ababa';
    setDeliveryCity(addr.city);
    if (!isAddis) setCustomCityInput(addr.city);
    if (addr.subcity) setDeliverySubcity(addr.subcity);
    setDeliveryAddress(addr.address);
    setDeliveryLandmark(addr.landmark || '');
    setDeliveryCoords(addr.coords);
    setLocationSearchInput(addr.address);
    setShowPlaceSuggestions(false);
    if (openCart) {
      setShowAuthModal(false);
      setActiveTab('cart');
      setShowOrderRequest(true);
    }
  };

  const pickAndSaveCustomerAvatar = async () => {
    if (!authToken || !currentUser) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setProfileFeedback(
          language === 'en'
            ? 'Allow photo library access to upload a profile photo.'
            : 'የመገለጫ ፎቶ ለመጫን የፎቶ ፈቃድ ይስጡ።',
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.4,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]?.base64) return;
      const asset = result.assets[0];
      const mime =
        asset.mimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(asset.mimeType)
          ? asset.mimeType.toLowerCase().replace('image/jpg', 'image/jpeg')
          : 'image/jpeg';
      const dataUrl = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
      if (dataUrl.length > 440_000) {
        setProfileFeedback(
          language === 'en'
            ? 'Image is too large. Please pick a smaller photo.'
            : 'ምስሉ በጣም ትልቅ ነው። አነስተኛ ፎቶ ይምረጡ።',
        );
        return;
      }
      setAvatarUploading(true);
      setProfileFeedback(null);
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok: boolean; user?: AuthUser }>(`${base}/api/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      if (data.user) setCurrentUser(data.user);
      setProfileFeedback(language === 'en' ? 'Profile photo updated.' : 'የመገለጫ ፎቶ ተዘምኗል።');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const removeCustomerAvatar = async () => {
    if (!authToken || !currentUser) return;
    setAvatarUploading(true);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ ok: boolean; user?: AuthUser }>(`${base}/api/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ avatarUrl: '' }),
      });
      if (data.user) setCurrentUser(data.user);
      setProfileFeedback(language === 'en' ? 'Profile photo removed.' : 'ፎቶ ተወግዷል።');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Could not remove photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const addSingleWishlistToBagExpo = (prod: Product) => {
    const available = prod.variants?.find((v) => {
      const existingQty = cartItems
        .filter((c) => c.productId === prod.id && c.variantId === v.id)
        .reduce((sum, c) => sum + c.quantity, 0);
      return v.stock > existingQty;
    });
    if (!available) {
      setHubWishlistNotice(
        language === 'en' ? `${prod.name} is currently unavailable.` : `${prod.name} ከክምችት አልቋል።`,
      );
      setTimeout(() => setHubWishlistNotice(null), 3000);
      return;
    }
    const itemId = `${prod.id}::${available.id}`;
    setCartItems((current) => {
      const hit = current.find((c) => c.id === itemId);
      if (hit) {
        return current.map((c) => (c.id === itemId ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...current,
        {
          id: itemId,
          productId: prod.id,
          variantId: available.id,
          size: available.size,
          color: available.color,
          quantity: 1,
        },
      ];
    });
    setHubWishlistNotice(
      language === 'en' ? `Added ${prod.name} to bag.` : `${prod.name} ወደ ቦርሳ ገብቷል።`,
    );
    setTimeout(() => setHubWishlistNotice(null), 3000);
  };

  const addAllWishlistToBagExpo = () => {
    const saved = products.filter((p) => favorites.includes(p.id));
    if (saved.length === 0) return;
    let added = 0;
    let skipped = 0;
    const pendingByVariant = new Map<string, number>();
    const additions: Array<{ product: Product; variantId: string; size: string; color: string }> = [];
    for (const prod of saved) {
      const available = prod.variants?.find((v) => {
        const key = `${prod.id}::${v.id}`;
        const existingQty = cartItems
          .filter((c) => c.productId === prod.id && c.variantId === v.id)
          .reduce((sum, c) => sum + c.quantity, 0);
        return v.stock > existingQty + (pendingByVariant.get(key) ?? 0);
      });
      if (!available) {
        skipped += 1;
        continue;
      }
      const key = `${prod.id}::${available.id}`;
      pendingByVariant.set(key, (pendingByVariant.get(key) ?? 0) + 1);
      additions.push({
        product: prod,
        variantId: available.id,
        size: available.size,
        color: available.color,
      });
      added += 1;
    }
    if (additions.length > 0) {
      setCartItems((current) => {
        const next = [...current];
        for (const a of additions) {
          const itemId = `${a.product.id}::${a.variantId}`;
          const idx = next.findIndex((c) => c.id === itemId);
          if (idx >= 0) {
            next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
          } else {
            next.push({
              id: itemId,
              productId: a.product.id,
              variantId: a.variantId,
              size: a.size,
              color: a.color,
              quantity: 1,
            });
          }
        }
        return next;
      });
    }
    if (added > 0 && skipped === 0) {
      setHubWishlistNotice(
        language === 'en'
          ? `Added ${added} item${added > 1 ? 's' : ''} to your bag.`
          : `${added} ዕቃ(ዎች) ወደ ቦርሳዎ ገብተዋል።`,
      );
    } else if (added > 0) {
      setHubWishlistNotice(
        language === 'en'
          ? `Added ${added} item${added > 1 ? 's' : ''}; ${skipped} unavailable.`
          : `${added} ገብተዋል፤ ${skipped} አልተገኙም።`,
      );
    } else {
      setHubWishlistNotice(
        language === 'en' ? 'Saved items are currently out of stock.' : 'ዕቃዎቹ ከክምችት አልቀዋል።',
      );
    }
    setTimeout(() => setHubWishlistNotice(null), 3500);
  };

  const saveBranchesToServer = async () => {
    if (!authToken || currentUser?.role !== 'owner') {
      Alert.alert('Saved locally', 'Owner sign-in syncs branch directory to all devices.');
      return;
    }
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ branches?: Record<BranchDepartment, BranchInfo> }>(
        `${base}/api/admin/branches`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ branches }),
        },
      );
      if (data.branches) setBranches(normalizeBranchMap(data.branches));
      setAdminFeedback(language === 'en' ? 'Branch directory saved & published!' : 'የሱቅ አድራሻዎች ተዘምነዋል!');
    } catch (err) {
      setAdminFeedback(err instanceof Error ? err.message : 'Failed to save branch directory.');
    }
  };

  useEffect(() => {
    const active = getActivePaymentMethods(branches.Women, language, chapaConfigured);
    if (active.length > 0 && !active.some((m) => m.id === paymentMethod)) {
      setPaymentMethod(active[0].id);
    }
  }, [branches, language, paymentMethod, chapaConfigured]);

  const sizeOptions = (product: Product): string[] => {
    if (product.variants?.length) {
      return [...new Set(product.variants.map((variant) => variant.size))];
    }
    return ['Unspecified'];
  };

  const colorOptions = (product: Product, size?: string | null): string[] => {
    const variants = product.variants ?? [];
    return [
      ...new Set(
        variants
          .filter((variant) => !size || variant.size === size)
          .map((variant) => variant.color),
      ),
    ];
  };

  const findVariant = (product: Product, size: string, color: string) =>
    product.variants?.find((variant) => variant.size === size && variant.color === color);

  const departmentLabel = (item: Department) =>
    ({ All: t.all, Men: t.men, Women: t.women, Kids: t.kids }[item]);

  const categoryIcon = (cat: StoreCategory) => {
    const n = cat.name.toLowerCase();
    if (n.includes('shoe') || n.includes('footwear')) {
      return cat.department === 'Women' ? '👠' : '👟';
    }
    if (n.includes('jumpsuit')) return '🦺';
    if (n.includes('dress') || n.includes('kemis')) return '👗';
    if (n.includes('skirt') || n.includes('tight') || n.includes('trouser') || n.includes('denim')) return '👖';
    if (n.includes('suit')) return '🤵';
    if (n.includes('jacket') || n.includes('outerwear')) return '🧥';
    if (n.includes('top') || n.includes('crop') || n.includes('polo')) return '👚';
    return cat.department === 'Women' ? '👗' : cat.department === 'Men' ? '👔' : '🧸';
  };

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const toggleFavorite = useCallback(
    (id: string, variantId?: string) => {
      const prev = favoritesRef.current;
      const wasSaved = prev.includes(id);
      const next = wasSaved ? prev.filter((saved) => saved !== id) : [...prev, id];
      setFavorites(next);

      if (authToken && currentUser) {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const req = wasSaved
          ? proxyFetch(
              `${base}/api/customer/wishlist/${encodeURIComponent(id)}${
                variantId ? `?variantId=${encodeURIComponent(variantId)}` : ''
              }`,
              {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${authToken}` },
              },
            )
          : proxyFetch(`${base}/api/customer/wishlist`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${authToken}`,
              },
              body: JSON.stringify({ productId: id, variantId: variantId || undefined }),
            });

        req
          .then(async (res) => {
            if (!res.ok) throw new Error('Wishlist sync failed');
            const data = (await res.json()) as { productIds?: string[] };
            if (Array.isArray(data?.productIds)) {
              setFavorites(data.productIds);
            }
          })
          .catch(() => {
            setFavorites(prev);
          });
      }
    },
    [authToken, currentUser, apiBaseUrl],
  );

  const openProductDetails = useCallback((product: Product, preferredColor?: string) => {
    const sizes = sizeOptions(product);
    const defaultSize = sizes.length === 1 ? sizes[0] : (sizes[0] ?? null);
    const colors = colorOptions(product, defaultSize);
    const defaultColor =
      (preferredColor && colors.includes(preferredColor) ? preferredColor : null) ??
      colors[0] ??
      null;

    setSelectedProduct(product);
    setSelectedSize(defaultSize);
    setSelectedColor(defaultColor);
    const imgIdx = defaultColor ? resolveImageIndexForColor(product, defaultColor) : 0;
    setSelectedImageIndex(imgIdx);
    setIsImageZoomed(false);
    setPdpQty(1);
    setPdpTab('overview');
    setShowPdpStickyBar(false);
    setPdpError(null);
    setIncludeBundlePartner(true);
    setBundleFeedback(null);
    setRecentlyViewedIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8));
    const tok = latestAuthTokenRef.current;
    if (tok) {
      const base = latestApiBaseRef.current.replace(/\/+$/, '');
      void proxyFetch(`${base}/api/customer/recently-viewed`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({ productId: product.id }),
      }).catch(() => {});
    }
  }, []);

  const togglePriceDropWatch = async (product: Product) => {
    if (!authToken || !currentUser) {
      setSelectedProduct(null);
      setShowAuthModal(true);
      return;
    }
    const base = apiBaseUrl.replace(/\/+$/, '');
    const alreadyWatching = watchedPriceProductIds.includes(product.id);
    setPriceAlertBusyId(product.id);
    try {
      if (alreadyWatching) {
        await safeFetchJson(`${base}/api/customer/price-alerts/${encodeURIComponent(product.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        setWatchedPriceProductIds((prev) => prev.filter((id) => id !== product.id));
      } else {
        await safeFetchJson(`${base}/api/customer/price-alerts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ productId: product.id }),
        });
        setWatchedPriceProductIds((prev) => Array.from(new Set([product.id, ...prev])));
        Alert.alert(
          language === 'en' ? 'Price Drop Watch Active' : 'የዋጋ ቅናሽ ክትትል ተጀምሯል',
          language === 'en'
            ? `We'll alert you if ${product.name} drops below ETB ${product.price.toLocaleString('en-US')}.`
            : `${product.nameAm || product.name} ዋጋው ሲቀንስ እናሳውቅዎታለን።`,
        );
      }
    } catch (err) {
      Alert.alert('Price Alert', err instanceof Error ? err.message : 'Could not update price watch.');
    } finally {
      setPriceAlertBusyId(null);
    }
  };

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) return [...prev.slice(1), productId];
      return [...prev, productId];
    });
  };

  const applyPromoCode = (codeToApply?: string) => {
    const clean = (codeToApply ?? promoInput).trim().toUpperCase();
    if (!clean) return;
    const match = promos.find((p) => p.code.toUpperCase() === clean && p.active);
    if (!match) {
      setPromoFeedback(language === 'en' ? 'Invalid or inactive promo code.' : 'የቅናሽ ኮዱ ልክ አይደለም።');
      return;
    }
    if (isPromoExpired(match)) {
      setPromoFeedback(
        language === 'en'
          ? `Promo code "${match.code}" has expired.`
          : `የቅናሽ ኮድ "${match.code}" ጊዜው አልፏል።`,
      );
      return;
    }
    if (match.maxUses && (match.usedCount ?? 0) >= match.maxUses) {
      setPromoFeedback(
        language === 'en'
          ? `Promo code "${match.code}" has reached its usage limit.`
          : `የቅናሽ ኮድ "${match.code}" የአጠቃቀም ገደቡ ሞልቷል።`,
      );
      return;
    }
    if (match.minSubtotal && cartSubtotal < match.minSubtotal) {
      setPromoFeedback(
        language === 'en'
          ? `Requires ETB ${match.minSubtotal.toLocaleString('en-US')} minimum bag.`
          : `ቢያንስ ${match.minSubtotal.toLocaleString('en-US')} ብር ያስፈልጋል።`,
      );
      return;
    }
    setAppliedPromoCode(match.code);
    setPromoInput(match.code);
    setPromoFeedback(language === 'en' ? `Applied ${match.code}: ${match.label}` : `${match.code} ተተግብሯል።`);
  };

  const shareProduct = async (product: Product) => {
    try {
      await Share.share({
        message: `${product.name} (${product.nameAm}) · ETB ${product.price.toLocaleString('en-US')} at Belika Online Store · Megenagna, Addis Ababa`,
      });
    } catch {
      // ignore cancelled share
    }
  };

  const submitProductReview = () => {
    if (!selectedProduct || !reviewComment.trim()) return;
    const newRev: ProductReview = {
      id: `rev-${Date.now()}`,
      author: reviewAuthor.trim() || 'Belika Shopper',
      rating: reviewRating,
      fit: reviewFit,
      comment: reviewComment.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== selectedProduct.id) return p;
        const nextRevs = [newRev, ...(p.reviews ?? [])];
        const nextCount = (p.reviewCount ?? 0) + 1;
        const nextRating = Number(
          (((p.rating ?? 4.8) * (p.reviewCount ?? 1) + reviewRating) / ((p.reviewCount ?? 1) + 1)).toFixed(1),
        );
        return { ...p, reviews: nextRevs, reviewCount: nextCount, rating: nextRating };
      }),
    );
    setSelectedProduct((prev) =>
      prev && prev.id === selectedProduct.id
        ? {
            ...prev,
            reviews: [newRev, ...(prev.reviews ?? [])],
            reviewCount: (prev.reviewCount ?? 0) + 1,
          }
        : prev,
    );
    setReviewComment('');
    Alert.alert(language === 'en' ? 'Review posted' : 'ግምገማዎ ተቀምጧል');
  };

  const mergeExpoServerProducts = (items: Product[]): Product[] =>
    items.map((item) => {
      const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
      return {
        ...defaultMatch,
        ...item,
        category: item.category || defaultMatch?.category || 'Dresses & Kemis',
        images: item.images?.length ? item.images : defaultMatch?.images,
        variants: item.variants?.length ? item.variants : defaultMatch?.variants,
      };
    });

  const refreshExpoCatalogFromServer = async () => {
    const base = apiBaseUrl.replace(/\/+$/, '');
    try {
      const data = await safeFetchJson<{ products?: Product[] }>(`${base}/api/products`);
      if (Array.isArray(data?.products)) {
        setProducts(mergeExpoServerProducts(data.products));
      }
    } catch {
      // Keep current catalog if offline
    }
  };

  const syncProductsToServer = (nextProducts: Product[]) => {
    if (!authToken || !isStaffUser) return;
    const base = apiBaseUrl.replace(/\/+$/, '');
    const payload = scopedBranch
      ? nextProducts.filter((p) => p.department === scopedBranch)
      : nextProducts;
    void proxyFetch(`${base}/api/admin/products`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ products: payload }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as { products?: Product[] } | null;
        if (Array.isArray(data?.products)) {
          setProducts(mergeExpoServerProducts(data.products));
        }
      })
      .catch(() => {});
  };

  const uploadPhotosToMediaEndpoint = async (uris: string[]): Promise<string[]> => {
    const clean = uris.slice(0, 8).filter(Boolean);
    if (clean.length === 0 || !authToken || !isStaffUser) return clean;
    const hasInlineDataUrl = clean.some((u) => typeof u === 'string' && u.startsWith('data:image/'));
    if (!hasInlineDataUrl) return clean;
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{
        ok?: boolean;
        items?: Array<{ fullUrl: string; thumbnailUrl: string }>;
      }>(`${base}/api/admin/media/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ images: clean }),
      });
      if (Array.isArray(data?.items) && data.items.length === clean.length) {
        return data.items.map((item, idx) => item.fullUrl || clean[idx]);
      }
    } catch {
      // Fallback safely to original URIs when offline or upload rejected
    }
    return clean;
  };

  const upsertProductToServer = (product: Product) => {
    if (!authToken || !isStaffUser) return;
    const base = apiBaseUrl.replace(/\/+$/, '');
    void proxyFetch(`${base}/api/admin/products/upsert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ product }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
          Alert.alert(
            language === 'en' ? 'Sync warning' : 'የማመሳሰል ማስጠንቀቂያ',
            errBody?.error ||
              (language === 'en'
                ? 'Saved locally, but could not sync to the Belika server yet.'
                : 'በስልክዎ ላይ ተቀምጧል፣ ግን ከሰርቨር ጋር ማመሳሰል አልተቻለም።'),
          );
          return;
        }
        const data = (await res.json().catch(() => null)) as { product?: Product } | null;
        if (data?.product?.id) {
          const saved = data.product;
          setProducts((prev) =>
            prev.map((item) => (item.id === saved.id ? mergeExpoServerProducts([saved])[0] : item)),
          );
        }
      })
      .catch(() => {});
  };

  const approveProductOnServer = async (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => {
    if (!authToken || !isOwnerUser) return;
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ product: Product; products?: Product[] }>(
        `${base}/api/admin/products/${encodeURIComponent(productId)}/approval`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ decision, note }),
        },
      );
      if (Array.isArray(data.products)) {
        setProducts(
          data.products.map((item) => {
            const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
            return {
              ...defaultMatch,
              ...item,
              category: item.category || defaultMatch?.category || 'Dresses & Kemis',
              images: item.images?.length ? item.images : defaultMatch?.images,
              variants: item.variants?.length ? item.variants : defaultMatch?.variants,
            };
          }),
        );
      } else if (data.product) {
        setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
      }
      setRejectionDrafts((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      Alert.alert(
        decision === 'approved' ? 'Approved & Published' : 'Item Rejected',
        decision === 'approved'
          ? 'Product is now visible in the customer catalog.'
          : 'Staff member was notified with your note.',
      );
    } catch (err) {
      Alert.alert('Approval Error', err instanceof Error ? err.message : 'Could not update approval.');
    }
  };

  const recordShopSaleOnServer = async () => {
    const product = scopedStaffProducts.find((p) => p.id === posProductId);
    const variant = product?.variants?.find((v) => v.id === posVariantId);
    const qty = Number.parseInt(posQty, 10);
    if (!product || !variant) {
      setPosFeedback(language === 'en' ? 'Select a product and size/color first.' : 'መጀመሪያ ምርት እና መጠን ይምረጡ።');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setPosFeedback(language === 'en' ? 'Enter a valid quantity.' : 'ትክክለኛ ብዛት ያስገቡ።');
      return;
    }
    if (variant.stock < qty) {
      setPosFeedback(
        language === 'en'
          ? `Only ${variant.stock} left for ${variant.size} / ${variant.color}.`
          : `በመጋዘን የቀረው ${variant.stock} ብቻ ነው።`,
      );
      return;
    }
    if (!authToken || !isStaffUser) {
      setPosFeedback('Sign in as staff first.');
      return;
    }
    setPosSubmitting(true);
    setPosFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ sale: ShopSale; products?: Product[] }>(
        `${base}/api/admin/shop-sales`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            productId: product.id,
            variantId: variant.id,
            quantity: qty,
            paymentMethod: posPayment,
            customerNote: posNotes.trim() || undefined,
          }),
        },
      );
      if (Array.isArray(data.products)) {
        setProducts(
          data.products.map((item) => {
            const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
            return {
              ...defaultMatch,
              ...item,
              category: item.category || defaultMatch?.category || 'Dresses & Kemis',
              images: item.images?.length ? item.images : defaultMatch?.images,
              variants: item.variants?.length ? item.variants : defaultMatch?.variants,
            };
          }),
        );
      }
      if (data.sale) {
        setShopSales((prev) => [data.sale, ...prev]);
      }
      setPosQty('1');
      setPosNotes('');
      setPosFeedback(
        language === 'en'
          ? `Recorded walk-in sale (${qty} × ${product.name}) · Stock deducted.`
          : `የመደብር ሽያጭ ተመዝግቧል (${qty} × ${product.nameAm})።`,
      );
    } catch (err) {
      setPosFeedback(err instanceof Error ? err.message : 'Failed to record walk-in sale.');
    } finally {
      setPosSubmitting(false);
    }
  };

  const voidShopSaleOnServer = async (saleId: string, reason: string) => {
    if (!authToken || !isOwnerUser) {
      setPosFeedback(language === 'en' ? 'Owner sign-in required to void sales.' : 'ሽያጭ ለመሰረዝ የባለቤት መግቢያ ያስፈልጋል።');
      return;
    }
    setVoidingSaleId(saleId);
    setPosFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const res = await safeFetchJson<{
        ok?: boolean;
        sale?: ShopSale;
        movement?: StockMovement;
        products?: Product[];
      }>(`${base}/api/admin/shop-sales/${encodeURIComponent(saleId)}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      if (res?.sale) {
        setShopSales((prev) =>
          prev.map((entry) => (entry.id === saleId ? res.sale! : entry)),
        );
      }
      if (Array.isArray(res?.products)) {
        setProducts(mergeExpoServerProducts(res.products));
      }
      if (res?.movement) {
        setMovements((prev) => [res.movement!, ...prev].slice(0, 200));
      }
      setVoidTargetSaleId(null);
      setVoidReasonInput('');
      setPosFeedback(
        language === 'en'
          ? `Sale ${saleId} voided & inventory restored.`
          : `ሽያጭ ${saleId} ተሰርዟል፤ ክምችት ተመልሷል።`,
      );
    } catch (err) {
      setPosFeedback(err instanceof Error ? err.message : 'Failed to void walk-in sale.');
    } finally {
      setVoidingSaleId(null);
    }
  };

  const exportCsvReport = async (reportType: 'sales' | 'inventory') => {
    if (!authToken || !isStaffUser) {
      Alert.alert(
        language === 'en' ? 'Staff Sign In Required' : 'የሰራተኛ መግቢያ ያስፈልጋል',
        language === 'en' ? 'Please sign in as staff or owner first.' : 'እባክዎ መጀመሪያ ይግቡ።',
      );
      return;
    }
    setExportingCsvType(reportType);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const deptParam =
        !scopedBranch && department !== 'All'
          ? `?department=${encodeURIComponent(department)}`
          : '';
      const res = await proxyFetch(`${base}/api/admin/reports/${reportType}.csv${deptParam}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const csvText = await res.text();
      if (!res.ok) {
        throw new Error(csvText || `Export failed (${res.status})`);
      }
      await Share.share({
        title: `Belika ${reportType === 'sales' ? 'Sales' : 'Inventory'} CSV`,
        message: csvText,
      });
    } catch (err) {
      Alert.alert(
        'CSV Export Error',
        err instanceof Error ? err.message : 'Could not export CSV report.',
      );
    } finally {
      setExportingCsvType(null);
    }
  };

  const saveEditedProduct = () => {
    if (!editingProduct) return;
    const safeProduct = scopedBranch
      ? { ...editingProduct, department: scopedBranch }
      : editingProduct;
    setProducts((prev) => {
      const next = prev.map((p) => (p.id === safeProduct.id ? safeProduct : p));
      syncProductsToServer(next);
      return next;
    });
    setEditingProduct(null);
    Alert.alert(language === 'en' ? 'Product updated' : 'ምርቱ ተሻሽሏል');
  };

  const syncPromosToServer = (nextPromos: PromoCode[]) => {
    if (!authToken || !isStaffUser) return;
    const base = apiBaseUrl.replace(/\/+$/, '');
    void proxyFetch(`${base}/api/admin/promos`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ promos: nextPromos }),
    }).catch(() => {});
  };

  const createPromoCode = () => {
    const clean = newPromoCode.trim().toUpperCase();
    const val = Number(newPromoValue);
    if (!clean || !Number.isFinite(val) || val <= 0) {
      Alert.alert('Promo', 'Enter a valid code and discount value.');
      return;
    }
    const min = Number(newPromoMin) || 0;
    const created: PromoCode = {
      code: clean,
      type: newPromoType,
      value: val,
      minSubtotal: min > 0 ? min : undefined,
      label: newPromoType === 'percent' ? `${val}% off` : `ETB ${val} off`,
      labelAm: newPromoType === 'percent' ? `${val}% ቅናሽ` : `${val} ብር ቅናሽ`,
      active: true,
    };
    setPromos((prev) => {
      const next = [created, ...prev.filter((p) => p.code !== clean)];
      syncPromosToServer(next);
      return next;
    });
    setNewPromoCode('');
    setNewPromoValue('');
    setNewPromoMin('');
  };

  const addToCart = (
    product: Product,
    size: string | null,
    color: string | null,
    quantityToAdd = 1,
  ) => {
    if (!size || !color) {
      setPdpError(t.chooseVariant);
      Alert.alert(t.chooseVariant);
      return false;
    }
    const variant = findVariant(product, size, color);
    if (!variant) {
      setPdpError(t.chooseVariant);
      Alert.alert(t.chooseVariant);
      return false;
    }
    setPdpError(null);
    const itemId = `${product.id}::${variant.id}`;
    const totalForVariant = cartItems
      .filter((item) => item.productId === product.id && item.variantId === variant.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    if (variant.stock < totalForVariant + quantityToAdd) {
      Alert.alert(t.outOfStock, t.stockError);
      return false;
    }
    setCartItems((current) => {
      const currentExisting = current.find((item) => item.id === itemId);
      if (currentExisting) {
        return current.map((item) =>
          item.id === itemId ? { ...item, quantity: item.quantity + quantityToAdd } : item,
        );
      }
      return [
        ...current,
        {
          id: itemId,
          productId: product.id,
          variantId: variant.id,
          size,
          color,
          quantity: quantityToAdd,
        },
      ];
    });
    return true;
  };

  const changeCartQuantity = (itemId: string, difference: number) => {
    const item = cartItems.find((candidate) => candidate.id === itemId);
    if (!item) return;
    const product = products.find((candidate) => candidate.id === item.productId);
    const variant = product?.variants?.find((candidate) => candidate.id === item.variantId);
    if (difference > 0 && variant && item.quantity >= variant.stock) {
      Alert.alert(t.outOfStock, t.stockError);
      return;
    }
    setCartItems((current) =>
      current.map((entry) =>
        entry.id === itemId
          ? { ...entry, quantity: Math.max(1, entry.quantity + difference) }
          : entry,
      ),
    );
  };

  const adjustStock = (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement['kind'],
  ) => {
    const product = products.find((item) => item.id === productId);
    const variant = product?.variants?.find((item) => item.id === variantId);
    if (!variant) return;
    if (difference < 0 && variant.stock < Math.abs(difference)) {
      Alert.alert(t.outOfStock);
      return;
    }
    setProducts((current) => {
      const next = current.map((item) =>
        item.id !== productId
          ? item
          : {
              ...item,
              variants: item.variants?.map((entry) =>
                entry.id === variantId
                  ? { ...entry, stock: Math.max(0, entry.stock + difference) }
                  : entry,
              ),
            },
      );
      syncProductsToServer(next);
      return next;
    });
    setMovements((current) =>
      [
        {
          id: `move-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId,
          variantId,
          kind,
          quantity: difference,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 200),
    );
  };

  const handleAddColorToSize = (productId: string, sizeName: string) => {
    const key = `${productId}::${sizeName}`;
    const input = addExpoColorInputs[key];
    const colorName = input?.color?.trim();
    if (!colorName) {
      Alert.alert(
        language === 'en' ? 'Color required' : 'ቀለም ያስፈልጋል',
        language === 'en' ? 'Please enter or select a color name.' : 'እባክዎ የቀለም ስም ያስገቡ ወይም ይምረጡ።',
      );
      return;
    }
    const stockNum = Math.max(0, parseInt(input?.stock || '1', 10) || 0);

    setProducts((prev) => {
      const next = prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const existingVariants = prod.variants || [];
        const existingIndex = existingVariants.findIndex(
          (v) =>
            v.size.trim().toLowerCase() === sizeName.trim().toLowerCase() &&
            v.color.trim().toLowerCase() === colorName.toLowerCase(),
        );

        let nextVariants: ProductVariant[];
        if (existingIndex >= 0) {
          nextVariants = existingVariants.map((v, i) =>
            i === existingIndex ? { ...v, stock: v.stock + stockNum } : v,
          );
        } else {
          const newVariant: ProductVariant = {
            id: `${prod.id}-${sizeName.toLowerCase().replace(/\s+/g, '-')}-${colorName.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
            size: sizeName,
            color: colorName,
            stock: stockNum,
          };
          nextVariants = [...existingVariants, newVariant];
        }

        const swatchHex = colorSwatchHex(colorName);
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === colorName.toLowerCase(),
        );
        const updatedSwatches = swatchExists
          ? prod.colorSwatches
          : [...(prod.colorSwatches || []), { name: colorName, hex: swatchHex }];

        return {
          ...prod,
          variants: nextVariants,
          colorSwatches: updatedSwatches,
        };
      });
      syncProductsToServer(next);
      return next;
    });

    setAddExpoColorInputs((prev) => ({
      ...prev,
      [key]: { color: '', stock: '1' },
    }));
  };

  const handleRemoveVariant = (
    productId: string,
    variantId: string,
    sizeName: string,
    colorName: string,
  ) => {
    Alert.alert(
      language === 'en' ? 'Remove Variant?' : 'ልዩነቱን ያጥፉ?',
      language === 'en'
        ? `Delete Size ${sizeName} · Color ${colorName}?`
        : `መጠን ${sizeName} · ቀለም ${colorName} ይወገድ?`,
      [
        { text: language === 'en' ? 'Cancel' : 'ይቅር', style: 'cancel' },
        {
          text: language === 'en' ? 'Remove' : 'አጥፋ',
          style: 'destructive',
          onPress: () =>
            setProducts((prev) => {
              const next = prev.map((prod) =>
                prod.id !== productId
                  ? prod
                  : {
                      ...prod,
                      variants: (prod.variants || []).filter((v) => v.id !== variantId),
                    },
              );
              syncProductsToServer(next);
              return next;
            }),
        },
      ],
    );
  };

  const handleAddSizeToProduct = (productId: string) => {
    const size = newExpoSizeName.trim();
    if (!size) {
      Alert.alert(
        language === 'en' ? 'Size required' : 'መጠን ያስፈልጋል',
        language === 'en' ? 'Enter a size (e.g. S, M, XL, 38).' : 'እባክዎ መጠን ያስገቡ።',
      );
      return;
    }
    const color = newExpoSizeColor.trim() || 'Standard';
    const stock = Math.max(0, parseInt(newExpoSizeStock || '1', 10) || 0);

    setProducts((prev) => {
      const next = prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const newVariant: ProductVariant = {
          id: `${prod.id}-${size.toLowerCase().replace(/\s+/g, '-')}-${color.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
          size,
          color,
          stock,
        };
        const swatchHex = colorSwatchHex(color);
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === color.toLowerCase(),
        );
        const updatedSwatches = swatchExists
          ? prod.colorSwatches
          : [...(prod.colorSwatches || []), { name: color, hex: swatchHex }];

        return {
          ...prod,
          variants: [...(prod.variants || []), newVariant],
          colorSwatches: updatedSwatches,
        };
      });
      syncProductsToServer(next);
      return next;
    });

    setExpandedExpoSizes((prev) => ({
      ...prev,
      [`${productId}::${size}`]: true,
    }));
    setNewExpoSizeName('');
    setNewExpoSizeColor('');
    setNewExpoSizeStock('1');
    setShowAddExpoSizeForProduct(null);
  };

  const handleDeleteProduct = (product: Product) => {
    Alert.alert(
      language === 'en' ? 'Delete Product?' : 'ምርቱን ያጥፉ?',
      language === 'en'
        ? `Are you sure you want to delete "${product.name}"?`
        : `"${product.nameAm}"ን ማጥፋት ይፈልጋሉ?`,
      [
        { text: language === 'en' ? 'Cancel' : 'ይቅር', style: 'cancel' },
        {
          text: language === 'en' ? 'Delete' : 'አጥፋ',
          style: 'destructive',
          onPress: () =>
            setProducts((current) => {
              const next = current.filter((item) => item.id !== product.id);
              syncProductsToServer(next);
              return next;
            }),
        },
      ],
    );
  };

  const saveProductFromStaff = async (publishImmediately: boolean) => {
    const price = Number(newPrice);
    const parsedStock = Number.parseInt(newInitialStock, 10);
    const stockCount = Number.isFinite(parsedStock) && parsedStock >= 0
      ? parsedStock
      : publishImmediately
        ? 1
        : 0;

    let variants: ProductVariant[] = [];
    let sizeList: string[] = [];
    let colorList: string[] = [];
    const id = `item-${Date.now()}`;

    if (uploadMatrix.length > 0) {
      variants = uploadMatrix.map((row, idx) => ({
        id: `${id}-m${idx}`,
        size: row.size,
        color: row.color,
        stock: row.stock,
      }));
      sizeList = [...new Set(uploadMatrix.map((r) => r.size))];
      colorList = [...new Set(uploadMatrix.map((r) => r.color))];
    } else {
      sizeList = newSizes
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      colorList = newColors
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (sizeList.length && colorList.length) {
        variants = sizeList.flatMap((size, sizeIndex) =>
          colorList.map((color, colorIndex) => ({
            id: `${id}-v${sizeIndex}-${colorIndex}`,
            size,
            color,
            stock: publishImmediately ? Math.max(1, stockCount) : stockCount,
          })),
        );
      }
    }

    if (
      !newName.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !variants.length
    ) {
      Alert.alert(t.addDraft, t.productFieldsRequired);
      return;
    }

    const swatches: ColorSwatch[] = colorList.map((name) => {
      const found = detectedSwatches.find((s) => s.name.toLowerCase() === name.toLowerCase());
      return found ?? { name, hex: colorSwatchHex(name) };
    });

    const finalPhotoUris =
      uploadedPhotoUris.length > 0 ? await uploadPhotosToMediaEndpoint(uploadedPhotoUris) : [];

    const effectiveDept = scopedBranch ?? newDepartment;
    const approvalStatus: ApprovalStatus | undefined = !publishImmediately
      ? undefined
      : isOwnerUser
        ? 'approved'
        : 'pending_approval';

    const product: Product = {
      id,
      department: effectiveDept,
      category: newCategory || 'Apparel',
      subcategory: newSubcategory.trim() || undefined,
      name: newName.trim(),
      nameAm: newNameAm.trim() || newName.trim(),
      brand: newBrand.trim() || undefined,
      price,
      badge: publishImmediately ? 'New' : undefined,
      sizes: sizeList.length > 1 ? `${sizeList[0]}–${sizeList[sizeList.length - 1]}` : sizeList[0],
      sizeGuidance: newSizeGuidance.trim() || undefined,
      sizeGuidanceAm: newSizeGuidanceAm.trim() || undefined,
      fabric: newFabric.trim() || undefined,
      colorSwatches: swatches,
      customizable: false,
      rating: 5.0,
      reviewCount: 0,
      emoji: '🛍️',
      tint: '#EFEAE1',
      images: finalPhotoUris.length > 0 ? finalPhotoUris : undefined,
      imageLabels:
        perImageColors.length === finalPhotoUris.length && perImageColors.length > 0
          ? perImageColors
          : colorList,
      variants,
      status: publishImmediately ? 'published' : 'draft',
      approvalStatus,
      submittedBy: currentUser?.name,
      sourceUrl: draftSourceId
        ? telegramCandidates.find((item) => item.id === draftSourceId)?.postUrl
        : undefined,
      sourceChannel: draftSourceId
        ? telegramCandidates.find((item) => item.id === draftSourceId)?.channel
        : undefined,
      sourceDate: draftSourceId
        ? telegramCandidates.find((item) => item.id === draftSourceId)?.postedAt
        : undefined,
    };
    setProducts((current) => [product, ...current]);
    upsertProductToServer(product);
    if (draftSourceId) updateTelegramCandidate(draftSourceId, 'drafted');
    setDraftSourceId(null);
    setUploadedPhotoUris([]);
    setUploadedBase64Images([]);
    setPerImageColors([]);
    setDetectedSwatches([]);
    setUploadMatrix([]);
    setMatrixPickedSizes([]);
    setAiStatusMsg(null);
    setNewName('');
    setNewNameAm('');
    setNewBrand('');
    setNewPrice('');
    setNewSubcategory('');
    setNewSizes('');
    setNewColors('');
    setNewInitialStock('');
    setNewFabric('');
    setNewSizeGuidance('');
    setNewSizeGuidanceAm('');
    Alert.alert(
      !publishImmediately
        ? t.draft
        : isOwnerUser
          ? t.published
          : language === 'en'
            ? 'Submitted for Approval'
            : 'ለፍቃድ ተልኳል',
      !publishImmediately
        ? t.verifyPublish
        : isOwnerUser
          ? product.name
          : language === 'en'
            ? `${product.name} sent to Owner for approval before going live.`
            : `${product.nameAm} ለባለቤት ፍቃድ ተልኳል።`,
    );
  };

  const addCustomCategory = async () => {
    if (!catName.trim()) {
      Alert.alert('Category name', 'Enter a category name first.');
      return;
    }
    const effectiveDept: Department = scopedBranch ?? catDepartment;
    const created: StoreCategory = {
      id: `cat-${Date.now()}`,
      name: catName.trim(),
      nameAm: catNameAm.trim() || catName.trim(),
      department: effectiveDept,
      subcategories: catSubcategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      accentColor: COLORS.terracotta,
      isCustom: true,
    };
    setCategories((prev) => [...prev, created]);
    setNewCategory(created.name);
    setCatName('');
    setCatNameAm('');
    setCatSubcategories('');
    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const data = await safeFetchJson<{ category?: StoreCategory }>(`${base}/api/categories`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(created),
        });
        if (data?.category) {
          setCategories((prev) => [
            ...prev.filter((c) => c.id !== created.id && c.id !== data.category!.id),
            data.category!,
          ]);
        }
      } catch {
        // keep optimistic category if offline
      }
    }
    Alert.alert('Category added', created.name);
  };

  const launchChapaCheckout = async () => {
    if (!authToken || !currentUser || currentUser.id.startsWith('local-')) {
      setPaymentVerifyFeedback({
        status: 'error',
        message: language === 'en' ? 'Sign in first to pay via Chapa.' : 'መጀመሪያ ይግቡ።',
      });
      return;
    }
    setChapaInitializing(true);
    setPaymentVerifyFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ checkoutUrl: string; txRef: string }>(
        `${base}/api/payments/chapa/initialize`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            amount: orderTotal,
            customerName: customerName.trim() || currentUser.name,
            customerEmail: currentUser.email,
            customerPhone: customerPhone.trim() || currentUser.phone,
          }),
        },
      );
      setPaymentReference(data.txRef);
      setPaymentVerifyFeedback({
        status: 'pending',
        message:
          language === 'en'
            ? `Ref ${data.txRef} created. Complete payment in browser, then tap Check Reference.`
            : `ማረጋገጫ ${data.txRef} ተፈጥሯል። ክፍያውን ከጨረሱ በኋላ "ቁጥር አረጋግጥ" ይጫኑ።`,
      });
      await openExternalUrl(data.checkoutUrl, 'Chapa Checkout');
    } catch (err) {
      setPaymentVerifyFeedback({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not launch Chapa checkout.',
      });
    } finally {
      setChapaInitializing(false);
    }
  };

  const verifyExpoPaymentReference = async () => {
    if (!authToken || !currentUser || currentUser.id.startsWith('local-')) {
      setPaymentVerifyFeedback({
        status: 'error',
        message: language === 'en' ? 'Sign in first to verify transfer reference.' : 'መጀመሪያ ይግቡ።',
      });
      return;
    }
    const cleanRef = paymentReference.trim();
    if (cleanRef.length < 6) {
      setPaymentVerifyFeedback({
        status: 'error',
        message: language === 'en' ? 'Enter a 6+ character transfer reference ID.' : 'ቢያንስ 6 ፊደል/ቁጥር ማረጋገጫ ያስገቡ።',
      });
      return;
    }
    setPaymentVerifyChecking(true);
    setPaymentVerifyFeedback(null);
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{
        verified?: boolean;
        status?: string;
        message?: string;
        error?: string;
      }>(`${base}/api/payments/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          paymentMethod,
          paymentReference: cleanRef,
          expectedAmount: orderTotal,
        }),
      });
      if (data.verified) {
        setPaymentVerifyFeedback({
          status: 'verified',
          message: data.message || 'Verified via Chapa gateway.',
        });
      } else {
        setPaymentVerifyFeedback({
          status: 'pending',
          message:
            data.message ||
            'Reference is valid and unused. Staff will confirm receipt in Belika store account.',
        });
      }
    } catch (err) {
      setPaymentVerifyFeedback({
        status: 'error',
        message: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setPaymentVerifyChecking(false);
    }
  };

  const cancelCustomerOrder = async (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    Alert.alert(
      language === 'en' ? 'Cancel Order?' : 'ትዕዛዙን ይሰርዙ?',
      language === 'en'
        ? `Cancel order ${orderId}?`
        : `ትዕዛዝ ${orderId}ን መሰረዝ ይፈልጋሉ?`,
      [
        { text: language === 'en' ? 'Keep Order' : 'ተወው', style: 'cancel' },
        {
          text: language === 'en' ? 'Yes, Cancel' : 'አዎ፣ ሰርዝ',
          style: 'destructive',
          onPress: async () => {
            if (authToken && !currentUser?.id.startsWith('local-')) {
              try {
                const base = apiBaseUrl.replace(/\/+$/, '');
                const data = await safeFetchJson<{ order: StoreOrder; products?: Product[] }>(
                  `${base}/api/orders/${encodeURIComponent(orderId)}/cancel`,
                  {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${authToken}`,
                    },
                    body: JSON.stringify({ reason: 'Customer cancelled via mobile app' }),
                  },
                );
                if (Array.isArray(data.products) && data.products.length > 0) {
                  setProducts(
                    data.products.map((item) => {
                      const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
                      return {
                        ...defaultMatch,
                        ...item,
                        category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                        images: item.images?.length ? item.images : defaultMatch?.images,
                        variants: item.variants?.length ? item.variants : defaultMatch?.variants,
                      };
                    }),
                  );
                }
                setOrders((curr) => curr.map((o) => (o.id === orderId ? data.order : o)));
                setTrackingOrder((curr) => (curr?.id === orderId ? data.order : curr));
                Alert.alert(
                  language === 'en' ? 'Order Cancelled' : 'ትዕዛዝ ተሰርዟል',
                  `Order ${orderId} cancelled.`,
                );
              } catch (err) {
                Alert.alert('Cancel Error', err instanceof Error ? err.message : 'Failed to cancel order.');
              }
            }
          },
        },
      ],
    );
  };

  const requestOrder = async () => {
    if (!cartItems.length || submittingOrder) return;
    if (!currentUser) {
      setAuthMode('signup');
      setAuthError(
        language === 'en'
          ? 'Please sign up or sign in to place and track your Belika order.'
          : 'ትዕዛዝ ለማስገባት እባክዎ ይመዝገቡ ወይም ይግቡ።',
      );
      setShowAuthModal(true);
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      Alert.alert(t.contactRequired);
      return;
    }
    const resolvedCity =
      deliveryCity === 'Other' ? customCityInput.trim() || 'Other City' : deliveryCity;
    if (fulfillment === 'delivery' && !deliveryAddress.trim()) {
      Alert.alert(t.deliveryAddressRequired);
      return;
    }

    const idempotencyKey = `expo-ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const fee = effectiveDeliveryFee;
    const localFallbackOrder: StoreOrder = {
      id: `BL-${Date.now().toString().slice(-6)}`,
      userId: currentUser.id,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: currentUser.email,
      fulfillment,
      deliveryProvider: fulfillment === 'pickup' ? 'pickup' : deliveryProvider,
      deliveryCity: fulfillment === 'delivery' ? resolvedCity : 'Addis Ababa',
      deliverySubcity: fulfillment === 'delivery' && resolvedCity === 'Addis Ababa' ? deliverySubcity : undefined,
      paymentMethod,
      paymentReference: paymentMethod !== 'cod' ? paymentReference.trim() || undefined : undefined,
      paymentProofImage: paymentMethod !== 'cod' ? paymentProofImage : undefined,
      paymentStatus: paymentMethod === 'cod' ? 'cod' : 'pending_merchant_review',
      promoCode: promoDiscountAmount > 0 ? appliedPromoCode || undefined : undefined,
      discountAmount: promoDiscountAmount > 0 ? promoDiscountAmount : undefined,
      deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() : undefined,
      deliveryLandmark:
        fulfillment === 'delivery' && deliveryLandmark.trim()
          ? deliveryLandmark.trim()
          : undefined,
      deliveryCoords: fulfillment === 'delivery' ? deliveryCoords : undefined,
      deliveryZone: fulfillment === 'delivery' ? deliveryZone : undefined,
      deliveryDistanceKm: fulfillment === 'delivery' ? deliveryDistanceKm : undefined,
      estimatedDeliveryFee: fee > 0 ? fee : undefined,
      items: cartItems.map((item) => ({ ...item })),
      subtotal: cartSubtotal,
      total: orderTotal,
      status: 'requested',
      createdAt: new Date().toISOString(),
    };

    let finalOrder = localFallbackOrder;
    setSubmittingOrder(true);
    try {
      if (authToken && !currentUser.id.startsWith('local-')) {
        try {
          const base = apiBaseUrl.replace(/\/+$/, '');
          const res = await safeFetchJson<{ order: StoreOrder }>(`${base}/api/orders`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
              'Idempotency-Key': idempotencyKey,
            },
            body: JSON.stringify({
              idempotencyKey,
              customerName: localFallbackOrder.customerName,
              customerPhone: localFallbackOrder.customerPhone,
              customerEmail: localFallbackOrder.customerEmail,
              fulfillment: localFallbackOrder.fulfillment,
              deliveryProvider: localFallbackOrder.deliveryProvider,
              deliveryCity: localFallbackOrder.deliveryCity,
              deliverySubcity: localFallbackOrder.deliverySubcity,
              paymentMethod: localFallbackOrder.paymentMethod,
              paymentReference: localFallbackOrder.paymentReference,
              paymentProofImage: localFallbackOrder.paymentProofImage,
              promoCode: appliedPromoCode || undefined,
              deliveryAddress: localFallbackOrder.deliveryAddress,
              deliveryLandmark: localFallbackOrder.deliveryLandmark,
              deliveryCoords: localFallbackOrder.deliveryCoords,
              deliveryZone: localFallbackOrder.deliveryZone,
              deliveryDistanceKm: localFallbackOrder.deliveryDistanceKm,
              items: localFallbackOrder.items,
            }),
          });
          finalOrder = res.order;
        } catch (err) {
          Alert.alert(
            language === 'en' ? 'Order Error' : 'የትዕዛዝ ስህተት',
            err instanceof Error ? err.message : 'Could not submit order to server.',
          );
          return;
        }
      }

      setCustomerProfile({
        name: customerName.trim(),
        phone: customerPhone.trim(),
        email: currentUser.email,
        preferredCity: resolvedCity,
        preferredSubcity: deliverySubcity,
        preferredAddress: fulfillment === 'delivery' ? deliveryAddress.trim() : customerProfile?.preferredAddress,
        preferredLandmark: fulfillment === 'delivery' ? deliveryLandmark.trim() : customerProfile?.preferredLandmark,
        preferredZone: fulfillment === 'delivery' ? deliveryZone : customerProfile?.preferredZone,
      });
      setOrders((current) => [finalOrder, ...current.filter((o) => o.id !== finalOrder.id)]);
      setCartItems([]);
      setAppliedPromoCode(null);
      setPromoInput('');
      setPromoFeedback(null);
      setPaymentReference('');
      setPaymentProofImage(undefined);
      setPaymentVerifyFeedback(null);
      setShowOrderRequest(false);
      setCheckoutStep(1);
      setTrackingOrder(finalOrder);
      setActiveTab('cart');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const verifyOrderPayment = async (orderId: string, decision: 'verified' | 'rejected') => {
    if (!authToken || !isStaffUser) return;
    try {
      const base = apiBaseUrl.replace(/\/+$/, '');
      const data = await safeFetchJson<{ order: StoreOrder }>(
        `${base}/api/orders/${encodeURIComponent(orderId)}/payment-decision`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ decision }),
        },
      );
      setOrders((current) =>
        current.map((item) => (item.id === orderId ? data.order : item)),
      );
      Alert.alert(
        decision === 'verified' ? 'Payment Confirmed' : 'Payment Rejected',
        `Order ${orderId} updated.`,
      );
    } catch (err) {
      Alert.alert('Payment Update Failed', err instanceof Error ? err.message : 'Server error.');
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    options?: { deliveryPin?: string; bypassDeliveryPin?: boolean },
  ) => {
    const order = orders.find((item) => item.id === orderId);
    if (!order) return;

    if (authToken && isStaffUser) {
      try {
        const base = apiBaseUrl.replace(/\/+$/, '');
        const payload: Record<string, unknown> = { status: nextStatus };
        if (options?.deliveryPin) payload.deliveryPin = options.deliveryPin.trim();
        if (options?.bypassDeliveryPin) payload.bypassDeliveryPin = true;
        const data = await safeFetchJson<{ order: StoreOrder; products?: Product[] }>(
          `${base}/api/orders/${encodeURIComponent(orderId)}/status`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify(payload),
          },
        );
        if (nextStatus === 'completed') {
          setStaffDeliveryPins((prev) => {
            if (!(orderId in prev)) return prev;
            const copy = { ...prev };
            delete copy[orderId];
            return copy;
          });
        }
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(
            data.products.map((item) => {
              const defaultMatch = DEFAULT_PRODUCTS.find((d) => d.id === item.id);
              return {
                ...defaultMatch,
                ...item,
                category: item.category || defaultMatch?.category || 'Dresses & Kemis',
                images: item.images?.length ? item.images : defaultMatch?.images,
                variants: item.variants?.length ? item.variants : defaultMatch?.variants,
              };
            }),
          );
        }
        setOrders((current) =>
          current.map((item) => (item.id === orderId ? data.order : item)),
        );
      } catch (err) {
        Alert.alert('Status Update Failed', err instanceof Error ? err.message : 'Could not update order status.');
      }
      return;
    }

    if (nextStatus === 'confirmed' && order.status === 'requested') {
      const enoughStock = order.items.every((line) => {
        const product = products.find((item) => item.id === line.productId);
        const variant = product?.variants?.find((item) => item.id === line.variantId);
        return Boolean(variant && variant.stock >= line.quantity);
      });
      if (!enoughStock) {
        Alert.alert(t.stockError);
        return;
      }
      setProducts((current) =>
        current.map((product) => ({
          ...product,
          soldCount:
            (product.soldCount ?? 0) +
            order.items.filter((i) => i.productId === product.id).reduce((s, i) => s + i.quantity, 0),
          variants: product.variants?.map((variant) => {
            const line = order.items.find(
              (item) => item.productId === product.id && item.variantId === variant.id,
            );
            return line ? { ...variant, stock: variant.stock - line.quantity } : variant;
          }),
        })),
      );
      setMovements((current) =>
        [
          ...order.items.map((line) => ({
            id: `move-${Date.now()}-${line.id}`,
            productId: line.productId,
            variantId: line.variantId,
            kind: 'order' as const,
            quantity: -line.quantity,
            createdAt: new Date().toISOString(),
          })),
          ...current,
        ].slice(0, 200),
      );
    } else if (
      nextStatus === 'cancelled' &&
      (order.status === 'confirmed' || order.status === 'out-for-delivery')
    ) {
      setProducts((current) =>
        current.map((product) => ({
          ...product,
          variants: product.variants?.map((variant) => {
            const line = order.items.find(
              (item) => item.productId === product.id && item.variantId === variant.id,
            );
            return line ? { ...variant, stock: variant.stock + line.quantity } : variant;
          }),
        })),
      );
      setMovements((current) =>
        [
          ...order.items.map((line) => ({
            id: `return-${Date.now()}-${line.id}`,
            productId: line.productId,
            variantId: line.variantId,
            kind: 'return' as const,
            quantity: line.quantity,
            createdAt: new Date().toISOString(),
          })),
          ...current,
        ].slice(0, 200),
      );
    }
    setOrders((current) =>
      current.map((item) => (item.id === orderId ? { ...item, status: nextStatus } : item)),
    );
  };

  const removeCartItem = (itemId: string) => {
    setCartItems((current) => current.filter((item) => item.id !== itemId));
  };

  const resetFilters = () => {
    setDepartment('All');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setColorFilter('All');
    setSizeFilter('All');
    setPriceBand('all');
    setDealsOnly(false);
    setTrendingOnly(false);
    setNewArrivalsOnly(false);
    setSortBy('featured');
    setQuery('');
  };

  const departments: Department[] = ['All', 'Men', 'Women', 'Kids'];
  const selectedVariant =
    selectedProduct && selectedSize && selectedColor
      ? findVariant(selectedProduct, selectedSize, selectedColor)
      : undefined;

  const activeHeroSlide = useMemo(() => {
    if (department !== 'All') {
      const deptMatch = dynamicHeroSlides.find((s) => s.department === department);
      if (deptMatch) return deptMatch;
    }
    return dynamicHeroSlides[heroSlideIndex % dynamicHeroSlides.length];
  }, [department, dynamicHeroSlides, heroSlideIndex]);
  const activeBranchInfo = department !== 'All' ? branches[department] : null;

  const currentFootBranch = branches[department === 'All' ? 'Women' : department] ?? branches.Women;
  const allFooterBranches = useMemo(
    () => resolveFooterStoreBranches(branches, currentFootBranch),
    [branches, currentFootBranch],
  );

  const heroFocusDept: BranchDepartment =
    department !== 'All'
      ? department
      : activeHeroSlide.department === 'All'
        ? 'Women'
        : (activeHeroSlide.department as BranchDepartment);

  const { heroTrendingItems, heroPairingItems } = useMemo(() => {
    const deptPool = publishedProducts.filter((p) => p.department === heroFocusDept);
    const branchCfg = branches[heroFocusDept];
    const featuredId = activeHeroSlide.featuredProduct?.id;

    const pickFromIds = (ids: string[] | undefined) =>
      (ids ?? [])
        .map((id) => deptPool.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p));

    const trendingConfigured = pickFromIds(branchCfg?.heroTrendingIds);
    const trendingSeen = new Set(trendingConfigured.map((p) => p.id));
    const trendingFallback = [...deptPool]
      .sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0))
      .filter((p) => !trendingSeen.has(p.id) && (deptPool.length <= 3 || p.id !== featuredId));
    const heroTrendingItems = [...trendingConfigured, ...trendingFallback].slice(0, 3);

    const pairingConfigured = pickFromIds(branchCfg?.heroPairingIds).filter(
      (p) => p.id !== featuredId,
    );
    const pairingSeen = new Set(pairingConfigured.map((p) => p.id));
    const trendingIdSet = new Set(heroTrendingItems.map((p) => p.id));
    const pairingFallback = [...deptPool]
      .filter((p) => p.id !== featuredId && !pairingSeen.has(p.id))
      .sort((a, b) => {
        const aInTrend = trendingIdSet.has(a.id) ? 1 : 0;
        const bInTrend = trendingIdSet.has(b.id) ? 1 : 0;
        if (aInTrend !== bInTrend) return aInTrend - bInTrend;
        return (b.soldCount ?? 0) - (a.soldCount ?? 0);
      });
    const heroPairingItems = [...pairingConfigured, ...pairingFallback].slice(0, 3);

    return { heroTrendingItems, heroPairingItems };
  }, [publishedProducts, branches, heroFocusDept, activeHeroSlide.featuredProduct?.id]);

  const handleQuickAddRecommendation = (product: Product) => {
    const firstInStock = (product.variants ?? []).find((v) => v.stock > 0);
    if (!firstInStock) {
      Alert.alert(language === 'en' ? 'Out of Stock' : 'አልቋል', t.stockError);
      return;
    }
    const ok = addToCart(product, firstInStock.size, firstInStock.color, 1);
    if (ok) {
      Alert.alert(
        language === 'en' ? 'Added to Bag' : 'ወደ ጋሪ ተጨምሯል',
        `${language === 'en' ? product.name : product.nameAm} (${firstInStock.size} · ${firstInStock.color})`,
        [
          { text: language === 'en' ? 'Keep Shopping' : 'ይቀጥሉ', style: 'cancel' },
          { text: language === 'en' ? 'View Bag' : 'ጋሪ እይ', onPress: () => setActiveTab('cart') },
        ],
      );
    }
  };

  if (!storageReady || showSplash) {
    return (
      <GestureHandlerRootView style={styles.gestureRoot}>
        <StatusBar barStyle="dark-content" />
        <TouchableOpacity
          activeOpacity={1}
          style={styles.splashOverlay}
          onPress={() => {
            if (storageReady) setShowSplash(false);
          }}
        >
          <Image
            source={BELIKA_LOGO_SPLASH}
            style={styles.splashLogoImage}
            resizeMode="contain"
          />
        </TouchableOpacity>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <View style={styles.safe}>
        <StatusBar barStyle="dark-content" />

        {/* Slim Top Announcement Bar (live editable & schedule-aware via branches.Women.storefrontAnnouncement) */}
        {(() => {
          const activeAnnouncement = normalizeStorefrontAnnouncement(
            branches.Women?.storefrontAnnouncement ?? DEFAULT_STOREFRONT_ANNOUNCEMENT,
          );
          if (
            !showPromoBanner ||
            !activeAnnouncement.enabled ||
            !isWithinScheduleWindow(activeAnnouncement.startDate, activeAnnouncement.endDate)
          ) {
            return null;
          }
          const bannerText =
            language === 'en'
              ? activeAnnouncement.mobileTextEn || activeAnnouncement.textEn
              : activeAnnouncement.mobileTextAm || activeAnnouncement.textAm;
          const bannerCode = (activeAnnouncement.promoCode ?? '').trim().toUpperCase();
          return (
            <View style={styles.promoBanner}>
              <TouchableOpacity
                disabled={!bannerCode}
                onPress={() => {
                  if (!bannerCode) return;
                  applyPromoCode(bannerCode);
                  setActiveTab('cart');
                }}
                style={styles.promoBannerContent}
              >
                <Text style={styles.promoBannerText} numberOfLines={1}>
                  {bannerText}
                </Text>
                {bannerCode ? (
                  <View style={styles.promoBadgePill}>
                    <Text style={styles.promoBadgePillText}>{bannerCode}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowPromoBanner(false)} style={styles.promoCloseBtn}>
                <Text style={styles.promoCloseText}>×</Text>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* Strict Single-Row Gallery Top Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.brand}
            onPress={() => {
              setActiveTab('shop');
              setDepartment('All');
              setSelectedCategory('All');
              setSelectedSubcategory('All');
              setDealsOnly(false);
              mainScrollRef.current?.scrollToOffset({ offset: 0, animated: true });
            }}
            accessibilityLabel="Belika home"
          >
            <Image
              source={BELIKA_LOGO_TRANSPARENT}
              style={styles.brandWordmarkImage}
              resizeMode="contain"
            />
            <View style={styles.brandDivider} />
            <Text style={styles.brandOnlineLabel} numberOfLines={1}>
              ONLINE STORE
            </Text>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.langToggleBtn}
              onPress={() => setLanguage((prev) => (prev === 'en' ? 'am' : 'en'))}
              accessibilityLabel="Switch language"
            >
              <Text style={styles.languageText} numberOfLines={1}>
                {language === 'en' ? 'አማ' : 'EN'}
              </Text>
            </TouchableOpacity>
            {isStaffUser && (
              <TouchableOpacity
                style={styles.studioHeaderBtn}
                onPress={() => setShowStaff(true)}
                accessibilityLabel={t.staff}
              >
                <Text style={styles.studioHeaderBtnText} numberOfLines={1}>
                  {t.staff}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.bagHeaderBtn}
              onPress={() => setActiveTab('cart')}
              accessibilityLabel="Open shopping bag"
            >
              <BoutiqueBagIcon color={COLORS.white} />
              <Text style={styles.bagHeaderBtnText} numberOfLines={1}>
                {t.bag} ({cartCount})
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Back-in-Stock Waitlist Alert Banner */}
        {(() => {
          const readyAlerts = waitlistEntries.filter(
            (w) => w.status === 'notified' && !w.dismissedAlert,
          );
          if (readyAlerts.length === 0) return null;
          const firstAlert = readyAlerts[0];
          const prod = products.find((p) => p.id === firstAlert.productId);
          return (
            <View style={styles.waitlistTopBanner}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.waitlistTopTitle} numberOfLines={1}>
                  🔔 {language === 'en' ? 'Back in Stock:' : 'ተመልሶ ገብቷል፦'} {firstAlert.productName}
                </Text>
                <Text style={styles.waitlistTopSub} numberOfLines={1}>
                  {firstAlert.size} · {firstAlert.color}
                </Text>
              </View>
              {prod && (
                <TouchableOpacity
                  style={styles.waitlistTopViewBtn}
                  onPress={() => openProductDetails(prod)}
                >
                  <Text style={styles.waitlistTopViewText}>
                    {language === 'en' ? 'View' : 'እይ'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => void dismissWaitlistAlert(firstAlert.id)}
                style={{ paddingHorizontal: 6, paddingVertical: 4 }}
              >
                <Text style={{ color: COLORS.white, fontSize: 16, fontWeight: '700' }}>×</Text>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* Shop / Wishlist Content */}
        {activeTab !== 'cart' ? (
          <View style={{ flex: 1, backgroundColor: COLORS.sand }}>
            {/* Crisp Fixed Top Discovery Workspace (prevents search input losing focus & allows instant filtering) */}
            <View style={styles.stickyDiscoveryTop}>
              {/* Compact Mobile Department Underline Tabs */}
              <View style={styles.deptUnderlineBar}>
                {(
                  [
                    { id: 'All', label: language === 'en' ? 'Shop All' : 'ሁሉም' },
                    { id: 'Women', label: language === 'en' ? 'Women' : 'ሴቶች' },
                    { id: 'Men', label: language === 'en' ? 'Men' : 'ወንዶች' },
                    { id: 'Kids', label: language === 'en' ? 'Kids' : 'ልጆች' },
                  ] as const
                ).map((dep) => {
                  const active = activeTab === 'shop' && department === dep.id;
                  return (
                    <TouchableOpacity
                      key={`top-dep-${dep.id}`}
                      onPress={() => {
                        setActiveTab('shop');
                        setDepartment(dep.id);
                        setSelectedCategory('All');
                        setSelectedSubcategory('All');
                      }}
                      style={styles.deptUnderlineTab}
                    >
                      <Text
                        style={[
                          styles.deptUnderlineText,
                          active && styles.deptUnderlineTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {dep.label}
                      </Text>
                      {active && <View style={styles.deptUnderlineIndicator} />}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.discoveryWrap}>
                <View style={styles.searchRow}>
                  <View style={styles.searchBox}>
                    <BoutiqueSearchIcon color={COLORS.muted} />
                    <TextInput
                      value={query}
                      onChangeText={setQuery}
                      placeholder={t.search}
                      placeholderTextColor={COLORS.subtle}
                      style={styles.searchInput}
                    />
                    {query.length > 0 && (
                      <TouchableOpacity onPress={() => setQuery('')} style={styles.clearSearchBtn}>
                        <Text style={styles.clearSearchText}>×</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.cameraInlineBtn}
                      onPress={() => setShowCameraModal(true)}
                      accessibilityLabel="Camera AI Search"
                    >
                      <BoutiqueCameraIcon color={COLORS.white} />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.filterTriggerBtn, (showFilters || activeFilterCount > 0) && styles.filterTriggerActive]}
                    onPress={() => setShowFilters((v) => !v)}
                  >
                    <Text
                      style={[
                        styles.filterTriggerText,
                        (showFilters || activeFilterCount > 0) && styles.filterTriggerTextActive,
                      ]}
                    >
                      {t.filters}
                      {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Clean Rounded Quick-Filter Pill Strip (matches Web Preview) */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.trendingStrip}
                  contentContainerStyle={{ gap: 8, paddingRight: 20, alignItems: 'center' }}
                >
                  {(
                    [
                      {
                        id: 'new',
                        label: language === 'en' ? 'New Arrivals' : 'አዲስ የገቡ',
                        active: newArrivalsOnly,
                        accent: 'dark' as const,
                        onPress: () => {
                          setActiveTab('shop');
                          setNewArrivalsOnly((prev) => !prev);
                        },
                      },
                      {
                        id: 'trending',
                        label: language === 'en' ? 'Trending' : 'ተወዳጅ',
                        active: trendingOnly,
                        accent: 'dark' as const,
                        onPress: () => {
                          setActiveTab('shop');
                          setTrendingOnly((prev) => !prev);
                        },
                      },
                      {
                        id: 'deals',
                        label: language === 'en' ? 'Flash Deals' : 'ልዩ ቅናሾች',
                        active: dealsOnly,
                        accent: 'orange' as const,
                        onPress: () => {
                          setActiveTab('shop');
                          setDealsOnly((prev) => !prev);
                        },
                      },
                      {
                        id: 'under5000',
                        label: language === 'en' ? 'Under 5,000 ETB' : 'ከ5,000 ብር በታች',
                        active: priceBand === 'under-5000',
                        accent: 'dark' as const,
                        onPress: () => {
                          setActiveTab('shop');
                          setPriceBand((prev) => (prev === 'under-5000' ? 'all' : 'under-5000'));
                        },
                      },
                    ]
                  ).map((pill) => (
                    <TouchableOpacity
                      key={`qpill-${pill.id}`}
                      onPress={pill.onPress}
                      style={[
                        styles.quickFilterPill,
                        pill.active &&
                          (pill.accent === 'orange'
                            ? styles.quickFilterPillOrangeActive
                            : styles.quickFilterPillActive),
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        {pill.id === 'deals' && (
                          <View
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: 3,
                              backgroundColor: pill.active ? '#FFFFFF' : COLORS.accentStrong,
                            }}
                          />
                        )}
                        <Text
                          style={[
                            styles.quickFilterText,
                            pill.active && styles.quickFilterTextActive,
                          ]}
                        >
                          {pill.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Active Filter Feedback & Reset Strip */}
                {(department !== 'All' || activeFilterCount > 0 || Boolean(query.trim())) && (
                  <View style={styles.activeFilterBar}>
                    <Text style={styles.activeFilterBarText} numberOfLines={1}>
                      {language === 'en'
                        ? `${results.length} items${
                            department !== 'All' ? ` · ${departmentLabel(department)}` : ''
                          }${newArrivalsOnly ? ' · New Arrivals' : ''}${
                            trendingOnly ? ' · Trending' : ''
                          }${dealsOnly ? ' · Flash Deals' : ''}${
                            priceBand === 'under-5000' ? ' · < 5,000 ETB' : ''
                          }`
                        : `${results.length} ምርቶች${
                            department !== 'All' ? ` · ${departmentLabel(department)}` : ''
                          }${newArrivalsOnly ? ' · አዲስ የገቡ' : ''}${
                            trendingOnly ? ' · ተፈላጊ' : ''
                          }${dealsOnly ? ' · ቅናሾች' : ''}${
                            priceBand === 'under-5000' ? ' · ከ5,000 ብር በታች' : ''
                          }`}
                    </Text>
                    <TouchableOpacity onPress={resetFilters} style={styles.activeFilterResetBtn}>
                      <Text style={styles.activeFilterResetText}>{t.clearFilters}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Real-Time Search Suggestions Overlay */}
                {hasSearchSuggestions && (
                  <View style={styles.suggestionsDropdown}>
                    {searchSuggestions.categories.length > 0 && (
                      <View style={styles.suggestionSection}>
                        <Text style={styles.suggestionSectionLabel}>
                          {language === 'en' ? 'CATEGORIES' : 'ምድቦች'}
                        </Text>
                        <View style={styles.suggestionChipRow}>
                          {searchSuggestions.categories.map((catName) => (
                            <TouchableOpacity
                              key={`sugg-cat-${catName}`}
                              onPress={() => {
                                setSelectedCategory(catName);
                                setQuery('');
                              }}
                              style={styles.suggestionCatChip}
                            >
                              <Text style={styles.suggestionCatChipText}>{catName}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}

                    {searchSuggestions.brands.length > 0 && (
                      <View style={styles.suggestionSection}>
                        <Text style={styles.suggestionSectionLabel}>
                          {language === 'en' ? 'BRANDS' : 'ብራንዶች'}
                        </Text>
                        <View style={styles.suggestionChipRow}>
                          {searchSuggestions.brands.map((brandName) => (
                            <TouchableOpacity
                              key={`sugg-brand-${brandName}`}
                              onPress={() => setQuery(brandName)}
                              style={styles.suggestionBrandChip}
                            >
                              <Text style={styles.suggestionBrandChipText}>{brandName}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}

                    {searchSuggestions.products.length > 0 && (
                      <View style={styles.suggestionProdSection}>
                        <Text style={styles.suggestionSectionLabel}>
                          {language === 'en' ? 'MATCHING PRODUCTS' : 'የሚዛመዱ ምርቶች'}
                        </Text>
                        {searchSuggestions.products.map((prodName, idx) => (
                          <TouchableOpacity
                            key={`sugg-prod-${idx}`}
                            onPress={() => setQuery(prodName)}
                            style={styles.suggestionProdRow}
                          >
                            <Text style={styles.suggestionProdText} numberOfLines={1}>
                              {prodName}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                )}

                {/* Collapsible Multi-Facet Filter Panel */}
                {showFilters && (
                  <View style={styles.filterPanel}>
                    <View style={styles.filterPanelHead}>
                      <Text style={styles.filterPanelTitle}>{t.filters}</Text>
                      <TouchableOpacity onPress={resetFilters}>
                        <Text style={styles.resetFilterLink}>{t.clearFilters}</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.filterSubLabel}>{t.colors}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                      <TouchableOpacity
                        onPress={() => setColorFilter('All')}
                        style={[styles.miniChip, colorFilter === 'All' && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, colorFilter === 'All' && styles.miniChipTextActive]}>
                          {t.all}
                        </Text>
                      </TouchableOpacity>
                      {availableColors.map((sw) => {
                        const swatchAm = publishedProducts
                          .flatMap((p) => p.colorSwatches ?? [])
                          .find((c) => c.name.toLowerCase() === sw.name.toLowerCase())?.nameAm;
                        return (
                          <TouchableOpacity
                            key={sw.name}
                            onPress={() => setColorFilter(colorFilter === sw.name ? 'All' : sw.name)}
                            style={[styles.miniChip, colorFilter === sw.name && styles.miniChipActive]}
                          >
                            <View style={[styles.miniDot, { backgroundColor: sw.hex }]} />
                            <Text style={[styles.miniChipText, colorFilter === sw.name && styles.miniChipTextActive]}>
                              {language === 'en' ? sw.name : swatchAm || sw.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    <Text style={styles.filterSubLabel}>{t.sizes}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                      <TouchableOpacity
                        onPress={() => setSizeFilter('All')}
                        style={[styles.miniChip, sizeFilter === 'All' && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, sizeFilter === 'All' && styles.miniChipTextActive]}>
                          {t.all}
                        </Text>
                      </TouchableOpacity>
                      {availableSizes.map((sz) => (
                        <TouchableOpacity
                          key={sz}
                          onPress={() => setSizeFilter(sizeFilter === sz ? 'All' : sz)}
                          style={[styles.miniChip, sizeFilter === sz && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, sizeFilter === sz && styles.miniChipTextActive]}>
                            {getLocalizedSize(sz, language)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <Text style={styles.filterSubLabel}>
                      {language === 'en' ? 'Price & Sort' : 'ዋጋ እና ደርድር'}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                      {(
                        [
                          { id: 'all', label: t.all },
                          { id: 'under-2500', label: '< 2,500' },
                          { id: 'under-5000', label: '< 5,000' },
                          { id: '2500-5000', label: '2.5k–5k' },
                          { id: 'over-5000', label: '5,000+' },
                        ] as const
                      ).map((b) => (
                        <TouchableOpacity
                          key={b.id}
                          onPress={() => setPriceBand(b.id)}
                          style={[styles.miniChip, priceBand === b.id && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, priceBand === b.id && styles.miniChipTextActive]}>
                            {b.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      {(
                        [
                          { id: 'featured', label: language === 'en' ? 'Featured' : 'የተመረጡ' },
                          { id: 'newest', label: language === 'en' ? 'Newest' : 'አዲስ' },
                          { id: 'bestselling', label: language === 'en' ? 'Best Selling' : 'ብዙ የተሸጡ' },
                          { id: 'price-asc', label: 'ETB ↑' },
                          { id: 'price-desc', label: 'ETB ↓' },
                          { id: 'rating', label: '★ Top' },
                        ] as const
                      ).map((s) => (
                        <TouchableOpacity
                          key={s.id}
                          onPress={() => setSortBy(s.id)}
                          style={[styles.miniChip, sortBy === s.id && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, sortBy === s.id && styles.miniChipTextActive]}>
                            {s.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>
            </View>

            <FlatList
              ref={mainScrollRef}
              data={results.length === 0 && catalogSyncing && activeTab === 'shop' ? [] : results}
              numColumns={2}
              keyExtractor={(item) => item.id}
              columnWrapperStyle={styles.gridFlatRow}
              contentContainerStyle={styles.flatContent}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={6}
              maxToRenderPerBatch={6}
              windowSize={5}
              removeClippedSubviews={Platform.OS === 'android'}
              renderItem={({ item }) => (
                <ExpoProductCard
                  product={item}
                  language={language}
                  isSaved={favoritesSet.has(item.id)}
                  apiBaseUrl={apiBaseUrl}
                  samplePhotoLabel={t.samplePhoto}
                  deptLabel={departmentLabel(item.department)}
                  onOpenDetails={openProductDetails}
                  onToggleFavorite={toggleFavorite}
                />
              )}
              ListHeaderComponent={
                <View style={{ paddingHorizontal: 14 }}>
                  {/* Wishlist Header */}
                  {activeTab === 'wishlist' && (
                    <View style={styles.wishlistBanner}>
                      <View>
                        <Text style={styles.wishlistEyebrow}>{t.wishlist.toUpperCase()}</Text>
                        <Text style={styles.sectionTitleSerif}>
                          {language === 'en' ? 'Saved Pieces' : 'የተመረጡ ምርቶች'} ({favorites.length})
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.wishlistBackBtn}
                        onPress={() => setActiveTab('shop')}
                      >
                        <Text style={styles.wishlistBackText}>{t.backToShop}</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Compact Side-by-Side Split Hero Card + Clean Trust Strip (matches Web Preview) */}
                  {activeTab === 'shop' &&
                    !query.trim() &&
                    selectedCategory === 'All' &&
                    !dealsOnly &&
                    !trendingOnly &&
                    !newArrivalsOnly && (
                      <View style={styles.heroSection}>
                        <View style={styles.heroSplitCard}>
                          <View style={styles.heroCopyPanel}>
                            <View>
                              <Text style={styles.heroKickerOrange} numberOfLines={1}>
                                {language === 'en' ? activeHeroSlide.badgeEn : activeHeroSlide.badgeAm}
                              </Text>

                              <Text style={styles.heroSplitTitle} numberOfLines={2}>
                                {language === 'en' ? activeHeroSlide.titleEn : activeHeroSlide.titleAm}
                              </Text>

                              <Text style={styles.heroSplitSubtitle} numberOfLines={2}>
                                {language === 'en' ? activeHeroSlide.subtitleEn : activeHeroSlide.subtitleAm}
                              </Text>

                              <View style={styles.heroActionsRow}>
                                <TouchableOpacity
                                  style={styles.heroObsidianCtaBtn}
                                  onPress={() => {
                                    if (activeHeroSlide.featuredProduct) {
                                      openProductDetails(activeHeroSlide.featuredProduct);
                                    } else {
                                      setDepartment(activeHeroSlide.department);
                                      setSelectedCategory('All');
                                      setSelectedSubcategory('All');
                                    }
                                  }}
                                >
                                  <Text style={styles.heroObsidianCtaText} numberOfLines={1}>
                                    {language === 'en' ? activeHeroSlide.ctaEn : activeHeroSlide.ctaAm} →
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {department === 'All' && (
                              <View style={styles.heroBottomNav}>
                                <View style={styles.heroBarsRow}>
                                  {dynamicHeroSlides.map((sl, idx) => {
                                    const isActive = heroSlideIndex % dynamicHeroSlides.length === idx;
                                    return (
                                      <TouchableOpacity
                                        key={sl.id}
                                        onPress={() => setHeroSlideIndex(idx)}
                                        style={styles.heroBarTouch}
                                      >
                                        <View
                                          style={[styles.heroBar, isActive && styles.heroBarActive]}
                                        />
                                      </TouchableOpacity>
                                    );
                                  })}
                                  <Text style={styles.heroCounterText}>
                                    {String((heroSlideIndex % dynamicHeroSlides.length) + 1).padStart(2, '0')}/
                                    {String(dynamicHeroSlides.length).padStart(2, '0')}
                                  </Text>
                                </View>
                                <View style={{ flexDirection: 'row', gap: 4 }}>
                                  <TouchableOpacity
                                    style={styles.heroArrowBtn}
                                    onPress={() =>
                                      setHeroSlideIndex(
                                        (prev) => (prev - 1 + dynamicHeroSlides.length) % dynamicHeroSlides.length,
                                      )
                                    }
                                  >
                                    <Text style={styles.heroArrowText}>‹</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.heroArrowBtn}
                                    onPress={() =>
                                      setHeroSlideIndex((prev) => (prev + 1) % dynamicHeroSlides.length)
                                    }
                                  >
                                    <Text style={styles.heroArrowText}>›</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            )}
                          </View>

                          <TouchableOpacity
                            activeOpacity={activeHeroSlide.featuredProduct ? 0.85 : 1}
                            onPress={() => {
                              if (activeHeroSlide.featuredProduct) {
                                openProductDetails(activeHeroSlide.featuredProduct);
                              }
                            }}
                            style={styles.heroImageFrame}
                          >
                            <Image
                              source={resolveImageSource(activeHeroSlide.image, apiBaseUrl)}
                              style={styles.heroSplitImage}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        </View>

                        {/* Clean Single-Line Trust Strip (no noisy emojis) */}
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          style={styles.trustStripBar}
                          contentContainerStyle={styles.trustStripContent}
                        >
                          <View style={styles.trustStripItem}>
                            <Text style={styles.trustStripText}>
                              {language === 'en' ? 'Free Addis Delivery ETB 5,000+' : 'ከ5,000 ብር በላይ ነጻ ማድረስ'}
                            </Text>
                          </View>
                          <Text style={styles.trustStripDot}>·</Text>
                          <View style={styles.trustStripItem}>
                            <Text style={styles.trustStripText}>
                              {language === 'en' ? 'BELIKA10 · 10% Off' : 'ኮድ BELIKA10 · 10% ቅናሽ'}
                            </Text>
                          </View>
                          <Text style={styles.trustStripDot}>·</Text>
                          <View style={styles.trustStripItem}>
                            <Text style={styles.trustStripText}>
                              {language === 'en' ? '7-Day Exchange' : 'የ7 ቀን መቀየሪያ'}
                            </Text>
                          </View>
                          <Text style={styles.trustStripDot}>·</Text>
                          <View style={styles.trustStripItem}>
                            <Text style={styles.trustStripText}>
                              {getActivePaymentMethods(branches.Women, language, chapaConfigured)
                                .map((m) => m.shortLabel)
                                .join(' · ')}
                            </Text>
                          </View>
                        </ScrollView>
                      </View>
                    )}

                  {/* Horizontal Swipe Shelf 1: New Arrivals (matches Web order) */}
                  {activeTab === 'shop' &&
                    !query.trim() &&
                    selectedCategory === 'All' &&
                    !dealsOnly &&
                    !trendingOnly &&
                    !newArrivalsOnly &&
                    (() => {
                      const shelfItems = newArrivalsShelf.filter(
                        (p) => p.id !== activeHeroSlide.featuredProduct?.id,
                      );
                      if (shelfItems.length === 0) return null;
                      return (
                        <View style={styles.newArrivalsShelf}>
                          <View style={styles.newArrivalsShelfHeader}>
                             <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={{ color: COLORS.accentStrong, fontSize: 13 }}>✦</Text>
                              <Text style={styles.sectionTitleSerif}>
                                {language === 'en' ? 'New Arrivals' : 'አዲስ የገቡ'}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => {
                                setNewArrivalsOnly(true);
                                setSortBy('newest');
                              }}
                              style={styles.newArrivalsSeeAllBtn}
                            >
                              <Text style={styles.newArrivalsSeeAllText}>
                                {language === 'en' ? 'See All →' : 'ሁሉንም እይ →'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={{ paddingRight: 16 }}
                          >
                            {shelfItems.map((item) => {
                              const disc =
                                item.compareAtPrice && item.compareAtPrice > item.price
                                  ? Math.round(
                                      ((item.compareAtPrice - item.price) / item.compareAtPrice) * 100,
                                    )
                                  : null;
                              return (
                                <TouchableOpacity
                                  key={`new-shelf-${item.id}`}
                                  style={styles.newArrivalMiniCard}
                                  onPress={() => openProductDetails(item)}
                                >
                                  <View style={styles.newArrivalMiniPhoto}>
                                    <Image
                                      source={resolveImageSource(item.images?.[0], apiBaseUrl)}
                                      style={styles.productRealPhoto}
                                      resizeMode="cover"
                                    />
                                    {disc ? (
                                      <View style={[styles.badgeTag, { backgroundColor: COLORS.accentStrong }]}>
                                        <Text style={styles.badgeTagText}>−{disc}%</Text>
                                      </View>
                                    ) : item.isNew || item.badge === 'New' ? (
                                      <View style={styles.badgeTag}>
                                        <Text style={styles.badgeTagText}>
                                          {language === 'en' ? 'NEW' : 'አዲስ'}
                                        </Text>
                                      </View>
                                    ) : null}
                                  </View>
                                  <Text style={styles.newArrivalMiniName} numberOfLines={2}>
                                    {language === 'en' ? item.name : item.nameAm}
                                  </Text>
                                  <View
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'baseline',
                                      gap: 4,
                                      marginTop: 2,
                                      paddingHorizontal: 8,
                                      paddingBottom: 8,
                                    }}
                                  >
                                    <Text
                                      style={[
                                        styles.newArrivalMiniPrice,
                                        disc ? { color: COLORS.accentStrong } : null,
                                      ]}
                                    >
                                      ETB {item.price.toLocaleString('en-US')}
                                    </Text>
                                    {item.compareAtPrice && item.compareAtPrice > item.price ? (
                                      <Text style={[styles.strikePrice, { fontSize: 9.5 }]}>
                                        {item.compareAtPrice.toLocaleString('en-US')}
                                      </Text>
                                    ) : null}
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      );
                    })()}

                  {/* Horizontal Swipe Shelf 2: Flash Deals with Isolated Countdown (matches Web borderless clean shelf) */}
                  {activeTab === 'shop' &&
                    !query.trim() &&
                    selectedCategory === 'All' &&
                    !dealsOnly &&
                    !trendingOnly &&
                    flashDrops.length > 0 && (
                      <View style={styles.flashSectionBox}>
                        <View style={styles.flashHeadRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={styles.sectionTitleSerif}>
                              {language === 'en' ? 'Flash Deals' : 'ልዩ ቅናሾች'}
                            </Text>
                            <FlashCountdownBadge />
                          </View>
                          <TouchableOpacity onPress={() => setDealsOnly(true)}>
                            <Text style={styles.newArrivalsSeeAllText}>
                              {language === 'en' ? 'See All →' : 'ሁሉንም እይ →'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ paddingRight: 16 }}
                        >
                          {flashDrops.map((item) => {
                            const discountPct =
                              item.compareAtPrice && item.compareAtPrice > item.price
                                ? Math.round(
                                    ((item.compareAtPrice - item.price) / item.compareAtPrice) * 100,
                                  )
                                : null;
                            return (
                              <TouchableOpacity
                                key={`flash-${item.id}`}
                                style={styles.flashRailCard}
                                onPress={() => openProductDetails(item)}
                              >
                                <View style={styles.flashRailPhotoWrap}>
                                  {item.images?.[0] ? (
                                    <Image
                                      source={resolveImageSource(item.images[0], apiBaseUrl)}
                                      style={styles.flashGridImage}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View style={[styles.flashGridImage, { alignItems: 'center', justifyContent: 'center' }]}>
                                      <Text style={styles.placardMonogram}>{monogramFor(item.name)}</Text>
                                    </View>
                                  )}
                                  {discountPct ? (
                                    <View style={styles.crimsonBadgeTag}>
                                      <Text style={styles.badgeTagText}>−{discountPct}%</Text>
                                    </View>
                                  ) : null}
                                </View>
                                <View style={{ padding: 9 }}>
                                  <Text style={styles.featuredName} numberOfLines={2}>
                                    {language === 'en' ? item.name : item.nameAm}
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 3 }}>
                                    <Text style={[styles.featuredPrice, { color: COLORS.accentStrong }]}>
                                      ETB {item.price.toLocaleString('en-US')}
                                    </Text>
                                    {item.compareAtPrice ? (
                                      <Text style={styles.strikePrice}>
                                        {item.compareAtPrice.toLocaleString('en-US')}
                                      </Text>
                                    ) : null}
                                  </View>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}

                  {activeTab === 'shop' &&
                    !query.trim() &&
                    selectedCategory === 'All' &&
                    !dealsOnly &&
                    !trendingOnly &&
                    !newArrivalsOnly && (
                      <ExpoDiscoveryRail
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        department={department}
                        recentlyViewedIds={recentlyViewedIds}
                        language={language}
                        localProducts={products}
                        onOpenProductId={(pid) => {
                          const target = products.find((p) => p.id === pid);
                          if (target) openProductDetails(target);
                        }}
                      />
                    )}

                  {/* Visual Category Story Strip (matches Web order) */}
                  {activeTab === 'shop' && (
                    <View style={styles.categoryWrap}>
                      <View style={styles.listHeading}>
                        <Text style={styles.categoryHeadingCaps}>
                          {t.categories.toUpperCase()} ({visibleCategories.length})
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            setDrawerBrowseDep(department);
                            setShowCategoryDrawer(true);
                          }}
                        >
                          <Text style={styles.manageCatsLink}>
                            {language === 'en' ? 'Browse All ›' : 'ሁሉንም እይ ›'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.circularCatRow}>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedCategory('All');
                            setSelectedSubcategory('All');
                          }}
                          style={styles.circularCatItem}
                        >
                          <View
                            style={[
                              styles.circularCatBubble,
                              selectedCategory === 'All' && styles.circularCatBubbleActive,
                            ]}
                          >
                            <BoutiqueCategoriesIcon
                              color={selectedCategory === 'All' ? COLORS.gold : COLORS.ink}
                            />
                          </View>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.circularCatLabel,
                              selectedCategory === 'All' && styles.circularCatLabelActive,
                            ]}
                          >
                            {language === 'en' ? 'All Styles' : 'ሁሉም'}
                          </Text>
                        </TouchableOpacity>

                        {visibleCategories.map((cat) => {
                          const isActive = matchesCategoryFilter(cat.name, selectedCategory);
                          const liveSample = publishedProducts.find(
                            (p) =>
                              (department === 'All' || p.department === department) &&
                              matchesCategoryFilter(p.category, cat.name) &&
                              (p.thumbnail || p.images?.[0]),
                          );
                          const liveThumbUri = liveSample?.thumbnail || liveSample?.images?.[0];
                          const thumb =
                            CATEGORY_THUMBNAILS[cat.name] ??
                            (liveThumbUri ? { uri: liveThumbUri } : undefined);
                          return (
                            <TouchableOpacity
                              key={cat.id}
                              onPress={() => {
                                setSelectedCategory(isActive ? 'All' : cat.name);
                                setSelectedSubcategory('All');
                              }}
                              style={styles.circularCatItem}
                            >
                              <View
                                style={[
                                  styles.circularCatBubble,
                                  isActive && styles.circularCatBubbleActivePhoto,
                                ]}
                              >
                                {thumb ? (
                                  <Image
                                    source={thumb}
                                    style={styles.circularCatPhoto}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <Text style={styles.circularAllText}>
                                    {cat.name.slice(0, 2).toUpperCase()}
                                  </Text>
                                )}
                              </View>
                              <Text
                                numberOfLines={1}
                                style={[styles.circularCatLabel, isActive && styles.circularCatLabelActive]}
                              >
                                {language === 'en' ? cat.name : cat.nameAm}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>

                      {activeCategoryObj && activeSubcategories.length > 0 && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                          <TouchableOpacity
                            onPress={() => setSelectedSubcategory('All')}
                            style={[styles.miniChip, selectedSubcategory === 'All' && styles.miniChipActive]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                selectedSubcategory === 'All' && styles.miniChipTextActive,
                              ]}
                            >
                              {t.all}
                            </Text>
                          </TouchableOpacity>
                          {activeSubcategories.map((sub) => (
                            <TouchableOpacity
                              key={sub}
                              onPress={() =>
                                setSelectedSubcategory(selectedSubcategory === sub ? 'All' : sub)
                              }
                              style={[styles.miniChip, selectedSubcategory === sub && styles.miniChipActive]}
                            >
                              <Text
                                style={[
                                  styles.miniChipText,
                                  selectedSubcategory === sub && styles.miniChipTextActive,
                                ]}
                              >
                                {sub}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      )}
                    </View>
                  )}

                  {/* Curated Boutique Feed Header */}
                  <View style={styles.feedHeadingRow}>
                    <View>
                      <Text style={styles.sectionTitleSerif}>
                        {activeTab === 'wishlist'
                          ? t.wishlist
                          : newArrivalsOnly
                            ? language === 'en'
                              ? 'New Arrivals'
                              : 'አዲስ የገቡ'
                            : trendingOnly
                              ? language === 'en'
                                ? 'Trending Now'
                                : 'ተፈላጊ ምርቶች'
                              : dealsOnly
                                ? language === 'en'
                                  ? 'Flash Deals'
                                  : 'ቅናሾች'
                                : selectedCategory !== 'All'
                                  ? getLocalizedCategory(selectedCategory, language, categories)
                                  : t.featured}
                      </Text>
                      <Text style={styles.feedSubtitle}>
                        {results.length} {language === 'en' ? 'pieces curated' : 'ምርቶች'}
                      </Text>
                    </View>
                    {activeFilterCount > 0 && (
                      <TouchableOpacity onPress={resetFilters} style={styles.clearInlineBtn}>
                        <Text style={styles.clearInlineText}>{t.clearFilters}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              }
              ListEmptyComponent={
                <View style={{ paddingHorizontal: 14 }}>
                  {catalogSyncing && activeTab === 'shop' ? (
                    <View style={styles.grid}>
                      {[0, 1, 2, 3].map((idx) => (
                        <View key={`skel-${idx}`} style={styles.card}>
                          <View style={[styles.productPhoto, { backgroundColor: COLORS.surfaceAlt }]} />
                          <View style={[styles.skeletonLine, { width: '48%', marginTop: 10 }]} />
                          <View style={[styles.skeletonLine, { width: '82%', height: 12, marginTop: 6 }]} />
                          <View style={[styles.skeletonLine, { width: '40%', height: 12, marginTop: 8 }]} />
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.emptyBox}>
                      <View style={styles.emptyBadge}>
                        <Text style={styles.emptyIcon}>{activeTab === 'wishlist' ? '♡' : '✦'}</Text>
                      </View>
                      <Text style={styles.emptyText}>
                        {activeTab === 'wishlist'
                          ? t.wishlistEmpty
                          : department === 'Kids' && activeFilterCount === 0
                            ? t.kidsSoon
                            : t.empty}
                      </Text>
                    </View>
                  )}
                </View>
              }
              ListFooterComponent={
                <View style={{ paddingHorizontal: 14 }}>
                  {results.length > 0 && results.length % 2 === 1 && (
                    <TouchableOpacity
                      style={styles.browseAllBannerBtn}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (activeFilterCount > 0 || department !== 'All' || Boolean(query.trim())) {
                          resetFilters();
                        } else {
                          setShowCategoryDrawer(true);
                        }
                      }}
                    >
                      <Text style={styles.browseAllTitle}>
                        {activeFilterCount > 0 || department !== 'All' || Boolean(query.trim())
                          ? language === 'en'
                            ? 'Show All Belika Collection →'
                            : 'ሁሉንም የበሊካ ምርቶች አሳይ →'
                          : language === 'en'
                            ? `Explore All ${publishedProducts.length} Curated Styles →`
                            : `ሁሉንም ${publishedProducts.length} ምርቶች ይመልከቱ →`}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {/* Recently Viewed */}
                  {activeTab === 'shop' && recentlyViewedProducts.length > 0 && (
                    <View style={styles.featuredStrip}>
                      <Text style={styles.sectionTitle}>{t.recentlyViewed}</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.featuredRow}
                      >
                        {recentlyViewedProducts.map((item) => (
                          <TouchableOpacity
                            key={`recent-${item.id}`}
                            style={styles.featuredCard}
                            onPress={() => openProductDetails(item)}
                          >
                            {item.images?.[0] ? (
                              <Image
                                source={resolveImageSource(item.images[0], apiBaseUrl)}
                                style={styles.featuredImage}
                                resizeMode="cover"
                              />
                            ) : null}
                            <Text style={styles.featuredName} numberOfLines={1}>
                              {language === 'en' ? item.name : item.nameAm}
                            </Text>
                            <Text style={styles.featuredPrice}>
                              ETB {item.price.toLocaleString('en-US')}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}

            {/* Customer Restock Waitlist Alerts (inside Wishlist tab) */}
            {activeTab === 'wishlist' && waitlistEntries.length > 0 && (
              <View style={styles.featuredStrip}>
                <Text style={styles.sectionTitle}>
                  {language === 'en' ? 'My Stock Alerts' : 'የክምችት ማሳወቂያዎች'} ({waitlistEntries.length})
                </Text>
                {waitlistEntries.slice(0, 8).map((wl) => {
                  const wlProd = products.find((p) => p.id === wl.productId);
                  return (
                    <View key={wl.id} style={styles.staffCard}>
                      <View style={styles.filterPanelHead}>
                        <Text style={styles.staffCardTitle} numberOfLines={1}>
                          {wl.productName} · {wl.size}/{wl.color}
                        </Text>
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '800',
                            color: wl.status === 'notified' ? '#D9741F' : COLORS.muted,
                          }}
                        >
                          {wl.status === 'notified' ? 'RESTOCKED' : 'WAITING'}
                        </Text>
                      </View>
                      <Text style={styles.staffMeta}>{wl.phone || wl.email}</Text>
                      <View style={[styles.staffActions, { marginTop: 6 }]}>
                        {wlProd && (
                          <TouchableOpacity
                            style={styles.primarySmallButton}
                            onPress={() => openProductDetails(wlProd)}
                          >
                            <Text style={styles.primarySmallButtonText}>
                              {language === 'en' ? 'View Item' : 'እቃውን እይ'}
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.secondarySmallButton}
                          onPress={() => void removeWaitlistEntry(wl.id)}
                        >
                          <Text style={styles.secondarySmallButtonText}>{t.remove}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {activeTab === 'wishlist' && (
              <View style={{ paddingHorizontal: 14, paddingBottom: 16 }}>
                <ExpoWishlistShareAndAlerts
                  apiBaseUrl={apiBaseUrl}
                  authToken={authToken}
                  language={language}
                  products={products}
                  onOpenProductId={(pid) => {
                    const target = products.find((p) => p.id === pid);
                    if (target) openProductDetails(target);
                  }}
                  onOpenSharedToken={(tok) => setSharedWishlistModalToken(tok)}
                />
              </View>
            )}

            {/* Upgraded Obsidian & Orange Editorial Dark Footer */}
            {(() => {
              const footDept: BranchDepartment = department === 'All' ? 'Women' : department;
              const footBranch = branches[footDept] ?? branches.Women;
              const deptFilteredBranches =
                department === 'All'
                  ? allFooterBranches
                  : allFooterBranches.filter((loc) => branchServesDepartment(loc, department));
              const footerBranches =
                deptFilteredBranches.length > 0 ? deptFilteredBranches : allFooterBranches;

              const activeStoreBranch =
                footerBranches.find((loc) => loc.id === selectedFooterBranchId) ??
                footerBranches[0] ??
                null;
              const activeBranchDisplay = activeStoreBranch
                ? formatFooterBranchLines(activeStoreBranch, language)
                : null;
              const footerCallPhone =
                activeBranchDisplay?.phone || sanitizeRealBranchField(footBranch.salesPhone) || '';

              const defaultHoursMatch =
                !footBranch.hours ||
                footBranch.hours.startsWith('Mon–Sat 9:') ||
                footBranch.hours === 'Mon–Sun · 9 AM–9 PM';
              const footerHoursLabel =
                language === 'en'
                  ? defaultHoursMatch
                    ? 'Mon–Sun · 9 AM–9 PM'
                    : footBranch.hours
                  : defaultHoursMatch
                    ? 'ሰኞ–እሁድ · 3:00–3:00'
                    : footBranch.hoursAm || 'ሰኞ–እሁድ · 3:00–3:00';

              const activeFooterDeptLabel =
                department === 'All'
                  ? language === 'en'
                    ? 'All Shops'
                    : 'ሁሉም'
                  : department === 'Women'
                    ? language === 'en'
                      ? 'Women'
                      : 'ሴቶች'
                    : department === 'Men'
                      ? language === 'en'
                        ? 'Men'
                        : 'ወንዶች'
                      : language === 'en'
                        ? 'Kids'
                        : 'ልጆች';

              const showAllTikTok = Boolean(branches.Women?.tiktokUrl || branches.Men?.tiktokUrl || branches.Kids?.tiktokUrl);
              const showAllTelegram = Boolean(branches.Women?.telegramChannel || branches.Men?.telegramChannel || branches.Kids?.telegramChannel);
              const showSingleTikTok = Boolean(footBranch.tiktokUrl);
              const showSingleTelegram = Boolean(footBranch.telegramChannel);
              const activeFooterPayments = [...getActivePaymentMethods(footBranch, language, chapaConfigured)].sort((a, b) => {
                const rank = (id: PaymentMethod) => (id === 'telebirr' ? 0 : id === 'chapa' ? 1 : id === 'cod' ? 99 : 10);
                return rank(a.id) - rank(b.id);
              });

              return (
                <View style={styles.upgradedFooterCard}>
                  {/* 1. Top Brand & Interactive Department Switcher (Left) + We're Open (Right) */}
                  <View style={styles.footerTopRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => {
                          setActiveTab('shop');
                          setDepartment('All');
                          setSelectedCategory('All');
                          setSelectedSubcategory('All');
                          setDealsOnly(false);
                          setShowFooterDeptMenu(false);
                          setShowFooterBranchMenu(false);
                          mainScrollRef.current?.scrollToOffset({ offset: 0, animated: true });
                        }}
                        accessibilityLabel="Belika Online Store Home"
                      >
                        <View style={styles.footerLogoBadge}>
                          <Image
                            source={BELIKA_LOGO_TRANSPARENT}
                            style={styles.footerLogoWhite}
                            resizeMode="contain"
                          />
                        </View>
                        <Text style={styles.footerOnlineStoreLabel} numberOfLines={1}>
                          ONLINE STORE
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.footerDeptBadge,
                          showFooterDeptMenu && { borderColor: '#C5A46D', backgroundColor: 'rgba(112, 36, 58, 0.28)' },
                        ]}
                        onPress={() => {
                          setShowFooterDeptMenu((prev) => !prev);
                          setShowFooterBranchMenu(false);
                        }}
                      >
                        <Text style={styles.footerDeptBadgeText}>
                          {activeFooterDeptLabel.toUpperCase()} ▾
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.footerWereOpenLabel}>
                        {language === 'en' ? "WE'RE OPEN" : 'ክፍት ሰዓት'}
                      </Text>
                      <Text style={styles.footerWereOpenHours}>
                        {footerHoursLabel}
                      </Text>
                    </View>
                  </View>

                  {/* Interactive Footer Department Switcher Dropdown */}
                  {showFooterDeptMenu && (
                    <View style={styles.footerDropdownBox}>
                      {(['All', 'Women', 'Men', 'Kids'] as const).map((dep) => {
                        const isSel = department === dep;
                        const label =
                          dep === 'All'
                            ? language === 'en'
                              ? 'All Shops'
                              : 'ሁሉም ሱቆች'
                            : dep === 'Women'
                              ? language === 'en'
                                ? 'Women'
                                : 'የሴቶች'
                              : dep === 'Men'
                                ? language === 'en'
                                  ? 'Men'
                                  : 'የወንዶች'
                                : language === 'en'
                                  ? 'Kids'
                                  : 'የልጆች';
                        return (
                          <TouchableOpacity
                            key={`foot-dept-${dep}`}
                            style={[styles.footerDropdownOption, isSel && styles.footerDropdownOptionActive]}
                            onPress={() => {
                              setDepartment(dep);
                              setSelectedCategory('All');
                              setSelectedSubcategory('All');
                              setExpandedFooterChannel(null);
                              setShowFooterDeptMenu(false);
                              setShowFooterBranchMenu(false);
                            }}
                          >
                            <Text style={[styles.footerDropdownText, isSel && styles.footerDropdownTextActive]}>
                              {label}
                            </Text>
                            {isSel && <Text style={{ color: '#D9741F', fontSize: 12, fontWeight: '800' }}>✓</Text>}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  {/* 2. Department-Aware Channels (TikTok & Telegram with clean non-empty filtering) */}
                  <View style={styles.footerChannelsSection}>
                    <View style={styles.footerChannelsHeader}>
                      <Text style={styles.footerChannelsTitle}>
                        {department === 'All'
                          ? language === 'en'
                            ? 'OUR CHANNELS'
                            : 'የእኛ ቻናሎች'
                          : language === 'en'
                            ? `OUR ${department.toUpperCase()} CHANNELS`
                            : `የ${department} ቻናሎች`}
                      </Text>
                      <Text style={styles.footerChannelsSub}>
                        {department === 'All'
                          ? language === 'en'
                            ? 'Tap to unfold Women, Men & Kids'
                            : 'የሴቶች፣ የወንዶች እና የልጆች ለመክፈት ይንኩ'
                          : language === 'en'
                            ? `Direct ${department} links`
                            : `የ${department} ቀጥታ ሊንኮች`}
                      </Text>
                    </View>

                    <View style={styles.footerChannelsBtnsRow}>
                      {(department === 'All' ? showAllTikTok : showSingleTikTok) && (
                        <TouchableOpacity
                          style={[
                            styles.footerChannelBtn,
                            expandedFooterChannel === 'tiktok' && styles.footerChannelBtnActive,
                          ]}
                          onPress={() => {
                            if (department !== 'All' && footBranch.tiktokUrl) {
                              void openExternalUrl(footBranch.tiktokUrl, 'TikTok');
                            } else {
                              setExpandedFooterChannel((prev) => (prev === 'tiktok' ? null : 'tiktok'));
                            }
                          }}
                        >
                          <View style={styles.footerMonochromeNoteBadge}>
                            <Text style={styles.footerMonochromeNoteText}>♪</Text>
                          </View>
                          <Text style={styles.footerChannelBtnText}>TikTok</Text>
                        </TouchableOpacity>
                      )}

                      {(department === 'All' ? showAllTelegram : showSingleTelegram) && (
                        <TouchableOpacity
                          style={[
                            styles.footerChannelBtn,
                            styles.footerTelegramBtn,
                            expandedFooterChannel === 'telegram' && styles.footerTelegramBtnActive,
                          ]}
                          onPress={() => {
                            if (department !== 'All' && footBranch.telegramChannel) {
                              void openExternalUrl(footBranch.telegramChannel, 'Telegram');
                            } else {
                              setExpandedFooterChannel((prev) => (prev === 'telegram' ? null : 'telegram'));
                            }
                          }}
                        >
                          <BoutiqueSendIcon color="#38BDF8" />
                          <Text style={[styles.footerChannelBtnText, { color: '#38BDF8' }]}>Telegram</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {((department === 'All' && !showAllTikTok && !showAllTelegram) ||
                      (department !== 'All' && !showSingleTikTok && !showSingleTelegram)) && (
                      <Text style={styles.footerChannelsSub}>
                        {language === 'en' ? 'Social links coming soon.' : 'ማህበራዊ ሊንኮች በቅርቡ ይገኛሉ።'}
                      </Text>
                    )}

                    {/* Unfolded Channels Drawer for All Shops */}
                    {expandedFooterChannel && (() => {
                      const validDepts = (['Women', 'Men', 'Kids'] as const).filter((dep) => {
                        const rawUrl =
                          expandedFooterChannel === 'tiktok'
                            ? branches[dep]?.tiktokUrl
                            : branches[dep]?.telegramChannel;
                        return Boolean(rawUrl && rawUrl.trim());
                      });
                      return (
                        <View style={styles.footerUnfoldBox}>
                          {validDepts.length > 0 ? (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, flex: 1 }}>
                              {validDepts.map((dep) => {
                                const url =
                                  expandedFooterChannel === 'tiktok'
                                    ? branches[dep].tiktokUrl
                                    : branches[dep].telegramChannel;
                                return (
                                  <TouchableOpacity
                                    key={`unfold-link-${dep}`}
                                    style={styles.footerUnfoldChip}
                                    onPress={() => void openExternalUrl(url, `${dep} ${expandedFooterChannel}`)}
                                  >
                                    <Text style={styles.footerUnfoldChipText}>{dep} ↗</Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          ) : (
                            <Text style={[styles.footerChannelsSub, { flex: 1 }]}>
                              {language === 'en' ? 'No channel links set yet.' : 'ገና የተመዘገበ ሊንክ የለም።'}
                            </Text>
                          )}
                          <TouchableOpacity
                            style={styles.footerUnfoldCloseBtn}
                            onPress={() => setExpandedFooterChannel(null)}
                          >
                            <Text style={styles.footerUnfoldCloseText}>
                              ✕ {language === 'en' ? 'Close' : 'ዝጋ'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })()}
                  </View>

                  {/* 3. Admin-Synced Branch Location Card (Summary Drawer for All Shops, Inline Branch Selector + Map CTA for single dept) */}
                  {department === 'All' && allFooterBranches.length > 1 ? (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.footerBranchCard}
                      onPress={() => {
                        setBranchDrawerFilter('All');
                        setExpandedDrawerBranchId(activeStoreBranch?.id ?? allFooterBranches[0]?.id ?? 'megenagna');
                        setShowBranchDrawer(true);
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.footerBranchCardTitle}>
                            {activeBranchDisplay?.branchName || 'Megenagna Branch'}
                          </Text>
                          <View style={styles.footerBranchCountPill}>
                            <Text style={styles.footerBranchCountText}>
                              {language === 'en'
                                ? `${allFooterBranches.length} Branches`
                                : `${allFooterBranches.length} ቅርንጫፎች`}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.footerBranchCardSub} numberOfLines={1}>
                          {[activeBranchDisplay?.buildingLine, activeBranchDisplay?.secondaryLine]
                            .filter(Boolean)
                            .join(' · ') || 'Genet Commercial Ctr, 2F · Addis Ababa'}
                        </Text>
                      </View>

                      <View style={styles.footerBranchesCtaBtn}>
                        <BoutiquePinIcon color={COLORS.white} />
                        <Text style={styles.footerBranchesCtaText}>
                          {language === 'en' ? 'Branches >' : 'ቅርንጫፎች >'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={[styles.footerBranchCard, { flexDirection: 'column', alignItems: 'stretch' }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <TouchableOpacity
                            disabled={footerBranches.length <= 1}
                            onPress={() => setShowFooterBranchMenu((prev) => !prev)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                          >
                            <Text style={styles.footerBranchCardTitle}>
                              {activeBranchDisplay?.branchName || 'Megenagna Branch'}
                              {footerBranches.length > 1 ? ' ▾' : ''}
                            </Text>
                            {footerBranches.length > 1 && (
                              <View style={styles.footerBranchCountPill}>
                                <Text style={styles.footerBranchCountText}>
                                  {footerBranches.length}
                                </Text>
                              </View>
                            )}
                          </TouchableOpacity>
                          <Text style={styles.footerBranchCardSub} numberOfLines={2}>
                            {[activeBranchDisplay?.buildingLine, activeBranchDisplay?.secondaryLine]
                              .filter(Boolean)
                              .join(' · ') || 'Genet Commercial Ctr, 2F · Addis Ababa'}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={styles.footerBranchesCtaBtn}
                          onPress={() => {
                            if (activeBranchDisplay?.mapsUrl) {
                              void openExternalUrl(activeBranchDisplay.mapsUrl, activeBranchDisplay.branchName);
                            } else {
                              setBranchDrawerFilter(department === 'All' ? 'All' : department);
                              setExpandedDrawerBranchId(activeStoreBranch?.id ?? allFooterBranches[0]?.id ?? 'megenagna');
                              setShowBranchDrawer(true);
                            }
                          }}
                        >
                          <BoutiquePinIcon color={COLORS.white} />
                          <Text style={styles.footerBranchesCtaText}>
                            {language === 'en' ? 'Location' : 'አቅጣጫ'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {showFooterBranchMenu && footerBranches.length > 1 && (
                        <View style={[styles.footerDropdownBox, { marginTop: 8, marginBottom: 0 }]}>
                          {footerBranches.map((loc) => {
                            const disp = formatFooterBranchLines(loc, language);
                            const isSel = loc.id === activeStoreBranch?.id;
                            return (
                              <TouchableOpacity
                                key={`foot-br-${loc.id}`}
                                style={[styles.footerDropdownOption, isSel && styles.footerDropdownOptionActive]}
                                onPress={() => {
                                  setSelectedFooterBranchId(loc.id);
                                  setShowFooterBranchMenu(false);
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={[styles.footerDropdownText, isSel && styles.footerDropdownTextActive]}>
                                    {disp.branchName}
                                  </Text>
                                  {disp.buildingLine ? (
                                    <Text style={{ color: '#A1A1AA', fontSize: 10, marginTop: 1 }} numberOfLines={1}>
                                      {disp.buildingLine}
                                    </Text>
                                  ) : null}
                                </View>
                                {isSel && <Text style={{ color: '#D9741F', fontSize: 12, fontWeight: '800' }}>✓</Text>}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  )}

                  {/* 4. Call Store (hidden when phone empty) & Customer Support Buttons */}
                  <View style={styles.footerActionRow}>
                    {Boolean(footerCallPhone) && (
                      <TouchableOpacity
                        style={styles.footerCallStoreBtn}
                        onPress={() => void Linking.openURL(`tel:${footerCallPhone}`)}
                      >
                        <BoutiquePhoneIcon color={COLORS.ink} />
                        <Text style={styles.footerCallStoreText}>
                          {language === 'en' ? 'Call Store' : 'ወደ ሱቅ ይደውሉ'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.footerCustSupportBtn}
                      onPress={() => {
                        setSupportOrderId('');
                        setShowSupportModal(true);
                      }}
                    >
                      <BoutiqueMessageIcon color="#D9741F" />
                      <Text style={styles.footerCustSupportText}>
                        {language === 'en' ? 'Customer Support' : 'የደንበኛ ድጋፍ'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 5. Dynamic WE ACCEPT Payment Badges & Bottom Copyright */}
                  <View style={styles.footerWeAcceptRow}>
                    <Text style={styles.footerWeAcceptLabel}>
                      {language === 'en' ? 'WE ACCEPT' : 'ክፍያ'}
                    </Text>
                    <View style={styles.footerBadgesWrap}>
                      {activeFooterPayments.map((pm) => (
                        <View key={`foot-pm-${pm.id}`} style={styles.footerDynamicPaymentPill}>
                          <View style={[styles.footerDynamicPaymentDot, { backgroundColor: pm.badgeBg }]}>
                            <Text style={[styles.footerDynamicPaymentDotText, { color: pm.badgeAccent }]}>
                              {pm.badgeLabel.slice(0, 2)}
                            </Text>
                          </View>
                          <Text style={styles.footerPaymentBadgeText}>{pm.shortLabel}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={styles.footerBottomCopyright}>
                    <Text style={styles.footerBottomCopyrightText}>
                      © {new Date().getFullYear()} Belika Online Store · Same-Day Addis Ababa Delivery
                    </Text>
                  </View>
                </View>
              );
            })()}
                </View>
              }
            />
          </View>
        ) : (
          /* Cart Tab View + Local Order History */
          <View style={styles.cartTabContainer}>
            <View style={styles.cartSubHeader}>
              <TouchableOpacity
                style={styles.staffBackLink}
                onPress={() => setActiveTab('shop')}
              >
                <Text style={styles.staffBackLinkText}>
                  ← {t.backToShop}
                </Text>
              </TouchableOpacity>
              <Text style={styles.cartHeaderCount}>
                {cartCount} {language === 'en' ? 'items' : 'ዕቃዎች'}
              </Text>
            </View>
            {cartItems.length === 0 ? (
              <ScrollView contentContainerStyle={styles.cartContent}>
                <View style={styles.emptyCartBox}>
                  <View style={styles.emptyBadge}>
                    <BoutiqueBagIcon color={COLORS.terracotta} />
                  </View>
                  <Text style={styles.emptyText}>{t.emptyCart}</Text>
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => setActiveTab('shop')}
                  >
                    <Text style={styles.primaryButtonText}>{t.bannerButton}</Text>
                  </TouchableOpacity>
                </View>

                {orders.length > 0 && (
                  <View style={styles.historyBlock}>
                    <Text style={styles.sectionTitle}>{t.myOrders}</Text>
                    {orders.slice(0, 6).map((ord) => (
                      <TouchableOpacity
                        key={`hist-${ord.id}`}
                        style={styles.staffCard}
                        onPress={() => setTrackingOrder(ord)}
                      >
                        <Text style={styles.staffCardTitle}>
                          {ord.id} · {ord.status.toUpperCase()} ›
                        </Text>
                        <Text style={styles.staffMeta}>
                          ETB {ord.total.toLocaleString('en-US')} ·{' '}
                          {ord.paymentMethod ? `${formatPaymentMethodLabel(ord.paymentMethod, language)} · ` : ''}
                          {ord.fulfillment === 'pickup' ? t.pickup : ord.deliveryAddress}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </ScrollView>
            ) : (
              <>
                <ScrollView contentContainerStyle={styles.cartContent}>
                  <Text style={styles.sectionTitle}>{t.cartTitle}</Text>

                  {/* Collapsed-by-Default Bag Summary Bar */}
                  <View style={styles.bagSummaryCard}>
                    <TouchableOpacity
                      style={styles.bagSummaryHeader}
                      onPress={() => setIsBagSummaryExpanded((prev) => !prev)}
                      activeOpacity={0.85}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.bagSummaryTitle} numberOfLines={1}>
                          {language === 'en'
                            ? `Bag Summary (${cartCount} ${cartCount === 1 ? 'item' : 'items'}) · Total ETB ${discountedSubtotal.toLocaleString('en-US')}`
                            : `የኪስ ቦርሳ (${cartCount} እቃዎች) · ጠቅላላ ETB ${discountedSubtotal.toLocaleString('en-US')}`}
                        </Text>
                      </View>
                      <Text style={styles.bagSummaryToggle}>
                        {isBagSummaryExpanded
                          ? (language === 'en' ? 'Hide ▴' : 'ደብቅ ▴')
                          : (language === 'en' ? 'Show / Edit ▾' : 'አሳይ / ቀይር ▾')}
                      </Text>
                    </TouchableOpacity>

                    {isBagSummaryExpanded && (
                      <View style={styles.bagSummaryBody}>
                        {cartItems.map((item) => {
                          const product = products.find((candidate) => candidate.id === item.productId);
                          if (!product) return null;
                          return (
                            <View key={item.id} style={styles.cartItem}>
                              <View style={[styles.cartThumb, { backgroundColor: product.tint }]}>
                                {product.images && product.images.length > 0 ? (
                                  <Image
                                    source={resolveImageSource(product.images[0], apiBaseUrl)}
                                    style={styles.cartThumbImage}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <Text style={styles.placardMonogram}>
                                    {monogramFor(product.name)}
                                  </Text>
                                )}
                              </View>
                              <View style={styles.cartItemInfo}>
                                <Text style={styles.cartItemName}>
                                  {language === 'en' ? product.name : product.nameAm}
                                </Text>
                                <Text style={styles.cartItemMeta}>
                                  {`${t.sizes}: ${item.size} · ${item.color}`}
                                </Text>
                                {item.customNote ? (
                                  <Text style={styles.customNoteTag}>{item.customNote}</Text>
                                ) : null}
                                <Text style={styles.cartItemPrice}>
                                  ETB {(product.price * item.quantity).toLocaleString('en-US')}
                                </Text>
                                <View style={styles.cartControls}>
                                  <TouchableOpacity
                                    style={styles.quantityButton}
                                    onPress={() => changeCartQuantity(item.id, -1)}
                                  >
                                    <Text style={styles.quantityButtonText}>−</Text>
                                  </TouchableOpacity>
                                  <Text style={styles.quantityText}>{item.quantity}</Text>
                                  <TouchableOpacity
                                    style={styles.quantityButton}
                                    onPress={() => changeCartQuantity(item.id, 1)}
                                  >
                                    <Text style={styles.quantityButtonText}>+</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.removeButton}
                                    onPress={() => removeCartItem(item.id)}
                                  >
                                    <Text style={styles.removeText}>{t.remove}</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            </View>
                          );
                        })}

                        {/* Promo Code Box */}
                        <View style={styles.guidanceCard}>
                          <Text style={styles.guidanceTitle}>
                            {language === 'en' ? 'Promo Code & Savings' : 'የቅናሽ ኮድ'}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                            <TextInput
                              value={promoInput}
                              onChangeText={setPromoInput}
                              placeholder="BELIKA10"
                              placeholderTextColor={COLORS.muted}
                              autoCapitalize="characters"
                              style={[styles.inlineInput, { flex: 1 }]}
                            />
                            <TouchableOpacity
                              style={styles.primarySmallButton}
                              onPress={() => applyPromoCode()}
                            >
                              <Text style={styles.primarySmallButtonText}>
                                {language === 'en' ? 'Apply' : 'ተግብር'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                            {promos.filter((p) => p.active).map((p) => (
                              <TouchableOpacity
                                key={p.code}
                                onPress={() => applyPromoCode(p.code)}
                                style={[
                                  styles.miniChip,
                                  appliedPromoCode === p.code && styles.miniChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    appliedPromoCode === p.code && styles.miniChipTextActive,
                                  ]}
                                >
                                  {p.code}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                          {promoFeedback ? <Text style={styles.staffMeta}>{promoFeedback}</Text> : null}
                        </View>
                      </View>
                    )}
                  </View>

                  {/* Free Delivery Progress Bar */}
                  <View style={styles.freeDeliveryBar}>
                    <Text style={styles.freeDeliveryText}>
                      {qualifiesForFreeDelivery
                        ? language === 'en'
                          ? 'Unlocked: Free Addis Ababa Delivery (ETB 5,000+)'
                          : 'ነፃ የአዲስ አበባ ማድረስ ተከፍቷል'
                        : language === 'en'
                          ? `Add ETB ${(FREE_DELIVERY_THRESHOLD - discountedSubtotal).toLocaleString('en-US')} more for FREE Addis delivery`
                          : `ለነፃ ማድረስ ${(FREE_DELIVERY_THRESHOLD - discountedSubtotal).toLocaleString('en-US')} ብር ይጨምሩ`}
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.min(100, Math.round((discountedSubtotal / FREE_DELIVERY_THRESHOLD) * 100))}%` },
                        ]}
                      />
                    </View>
                  </View>
                </ScrollView>
                <View style={styles.cartFooter}>
                  <View style={styles.cartSubtotalRow}>
                    <Text style={styles.cartSubtotalLabel}>{t.subtotal}</Text>
                    <Text style={styles.cartSubtotalValue}>
                      ETB {discountedSubtotal.toLocaleString('en-US')}
                    </Text>
                  </View>
                  {promoDiscountAmount > 0 && (
                    <Text style={[styles.staffMeta, { color: COLORS.terracotta }]}>
                      Promo {appliedPromoCode}: −ETB {promoDiscountAmount.toLocaleString('en-US')}
                    </Text>
                  )}
                  <TouchableOpacity
                    style={styles.orderRequestButton}
                    onPress={openCheckoutModal}
                  >
                    <Text style={styles.orderRequestButtonText}>{t.orderRequest}</Text>
                  </TouchableOpacity>
                  <Text style={styles.checkoutNote}>{t.checkoutLater}</Text>
                </View>
              </>
            )}
          </View>
        )}

        {/* Floating Compare Tray */}
        {compareIds.length > 0 && activeTab !== 'cart' && (
          <View style={[styles.compareTray, cartCount > 0 && { bottom: 130 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.compareTrayTitle}>
                ⚖️ {language === 'en' ? `Compare (${compareIds.length}/3)` : `ንጽጽር (${compareIds.length}/3)`}
              </Text>
              <Text style={styles.compareTraySub} numberOfLines={1}>
                {compareProducts.map((p) => (language === 'en' ? p.name : p.nameAm)).join(' vs ')}
              </Text>
            </View>
            {compareIds.length >= 2 && (
              <TouchableOpacity
                style={styles.compareNowBtn}
                onPress={() => setShowCompareModal(true)}
              >
                <Text style={styles.compareNowText}>
                  {language === 'en' ? 'Compare' : 'አወዳድር'}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => setCompareIds([])} style={styles.compareClearBtn}>
              <Text style={styles.compareClearText}>×</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Sticky Mobile View Bag Summary Bar */}
        {cartCount > 0 && activeTab !== 'cart' && (
          <View style={styles.stickyBagBarWrap}>
            <TouchableOpacity
              style={styles.stickyBagBar}
              onPress={() => setActiveTab('cart')}
              activeOpacity={0.9}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.stickyBagIconTile}>
                  <BoutiqueBagIcon color={COLORS.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stickyBagTitle} numberOfLines={1}>
                    {language === 'en'
                      ? `${cartCount} ${cartCount === 1 ? 'item' : 'items'} · ETB ${cartSubtotal.toLocaleString('en-US')}`
                      : `${cartCount} ዕቃ · ETB ${cartSubtotal.toLocaleString('en-US')}`}
                  </Text>
                  <Text style={styles.stickyBagSub} numberOfLines={1}>
                    {qualifiesForFreeDelivery
                      ? language === 'en'
                        ? 'Free Addis Ababa delivery unlocked'
                        : 'ነጻ የአዲስ አበባ መላኪያ ተከፍቷል'
                      : language === 'en'
                        ? `Add ETB ${(FREE_DELIVERY_THRESHOLD - cartSubtotal).toLocaleString('en-US')} for free delivery`
                        : `ለነጻ መላኪያ ETB ${(FREE_DELIVERY_THRESHOLD - cartSubtotal).toLocaleString('en-US')} ይጨምሩ`}
                  </Text>
                </View>
              </View>
              <View style={styles.stickyBagCta}>
                <Text style={styles.stickyBagCtaText}>
                  {language === 'en' ? 'VIEW BAG →' : 'ቦርሳ እይ →'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* 5-Tab Mobile Bottom Navigation Bar (Matches Web Mobile Nav) */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => {
              setShowCategoryDrawer(false);
              setActiveTab('shop');
            }}
          >
            {activeTab === 'shop' && !showCategoryDrawer && selectedCategory === 'All' && (
              <View style={styles.bottomActiveIndicator} />
            )}
            <BoutiqueHomeIcon
              color={
                activeTab === 'shop' && !showCategoryDrawer && selectedCategory === 'All'
                  ? COLORS.ink
                  : COLORS.subtle
              }
            />
            <Text
              style={[
                styles.bottomTabLabel,
                activeTab === 'shop' && !showCategoryDrawer && selectedCategory === 'All' && styles.bottomTabActiveText,
              ]}
              numberOfLines={1}
            >
              {t.shop}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => {
              setDrawerBrowseDep(department);
              setDrawerCatQuery('');
              setShowCategoryDrawer(true);
            }}
          >
            {(showCategoryDrawer || (activeTab === 'shop' && selectedCategory !== 'All')) && (
              <View style={styles.bottomActiveIndicator} />
            )}
            <BoutiqueCategoriesIcon
              color={
                showCategoryDrawer || (activeTab === 'shop' && selectedCategory !== 'All')
                  ? COLORS.ink
                  : COLORS.subtle
              }
            />
            <Text
              style={[
                styles.bottomTabLabel,
                (showCategoryDrawer || (activeTab === 'shop' && selectedCategory !== 'All')) &&
                  styles.bottomTabActiveText,
              ]}
              numberOfLines={1}
            >
              {t.categories}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => {
              setShowCategoryDrawer(false);
              setShowCameraModal(true);
            }}
          >
            <BoutiqueCameraIcon color={COLORS.ink} />
            <Text style={[styles.bottomTabLabel, { color: COLORS.ink, fontWeight: '700' }]} numberOfLines={1}>
              {language === 'en' ? 'Visual' : 'ካሜራ'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => {
              setShowCategoryDrawer(false);
              setActiveTab('wishlist');
            }}
          >
            {activeTab === 'wishlist' && <View style={styles.bottomActiveIndicator} />}
            <View style={styles.tabIconWrap}>
              <Text
                style={[
                  styles.bottomHeartGlyph,
                  activeTab === 'wishlist' && { color: COLORS.gold },
                ]}
              >
                {activeTab === 'wishlist' ? '♥' : '♡'}
              </Text>
              {favorites.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{favorites.length}</Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.bottomTabLabel, activeTab === 'wishlist' && styles.bottomTabActiveText]}
              numberOfLines={1}
            >
              {t.wishlist}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bottomTab}
            onPress={() => {
              setShowCategoryDrawer(false);
              setAuthError(null);
              setResetStep(null);
              setShowAuthModal(true);
            }}
          >
            <View style={{ position: 'relative' }}>
              <BoutiqueUserIcon color={currentUser ? COLORS.ink : COLORS.subtle} />
              {unreadNotificationCount > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{unreadNotificationCount}</Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.bottomTabLabel, currentUser ? styles.bottomTabActiveText : null]}
              numberOfLines={1}
            >
              {currentUser
                ? currentUser.name.split(' ')[0]
                : language === 'en'
                  ? 'Account'
                  : 'መለያ'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Store Branches Slide-Up Modal */}
        {showBranchDrawer && (
        <Modal
          visible={showBranchDrawer}
          transparent
          animationType="slide"
          onRequestClose={() => setShowBranchDrawer(false)}
        >
          <View style={styles.sheetOverlay}>
            <View style={styles.branchDrawerCard}>
              <View style={styles.branchDrawerHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.branchDrawerTitle}>
                    {language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች'}
                  </Text>
                  <View style={styles.footerBranchCountPill}>
                    <Text style={styles.footerBranchCountText}>
                      {allFooterBranches.length}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setShowBranchDrawer(false)}
                  style={styles.branchDrawerCloseBtn}
                >
                  <Text style={{ color: COLORS.white, fontSize: 16, fontWeight: '700' }}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Department Filter Tabs */}
              <View style={styles.branchDrawerFiltersRow}>
                {(['All', 'Women', 'Men', 'Kids'] as const).map((filter) => {
                  const isActive = branchDrawerFilter === filter;
                  return (
                    <TouchableOpacity
                      key={`filter-branch-${filter}`}
                      style={[styles.branchFilterChip, isActive && styles.branchFilterChipActive]}
                      onPress={() => setBranchDrawerFilter(filter)}
                    >
                      <Text style={[styles.branchFilterChipText, isActive && styles.branchFilterChipTextActive]}>
                        {filter}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ScrollView style={{ maxHeight: 360, marginTop: 12 }}>
                {allFooterBranches
                  .filter((loc) => branchServesDepartment(loc, branchDrawerFilter))
                  .map((loc) => {
                    const disp = formatFooterBranchLines(loc, language);
                    const isSelected = loc.id === selectedFooterBranchId;
                    return (
                      <View
                        key={`modal-loc-${loc.id}`}
                        style={[styles.branchItemCard, isSelected && styles.branchItemCardSelected]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={[styles.branchDot, isSelected && { backgroundColor: '#D9741F' }]} />
                            <Text style={styles.branchItemName}>
                              {disp.branchName}
                            </Text>
                          </View>
                          {loc.departments && (
                            <Text style={styles.branchItemDeptTag}>
                              {loc.departments.join(' · ')}
                            </Text>
                          )}
                        </View>
                        <Text style={styles.branchItemAddress}>
                          {[disp.buildingLine, disp.secondaryLine].filter(Boolean).join(' · ')}
                        </Text>
                        <View style={styles.branchItemActions}>
                          {disp.phone ? (
                            <TouchableOpacity
                              style={styles.branchItemCallBtn}
                              onPress={() => void Linking.openURL(`tel:${disp.phone}`)}
                            >
                              <BoutiquePhoneIcon color={COLORS.ink} />
                              <Text style={styles.branchItemCallText}>
                                {disp.phone}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                          {disp.mapsUrl ? (
                            <TouchableOpacity
                              style={styles.branchItemMapBtn}
                              onPress={() => void openExternalUrl(disp.mapsUrl, disp.branchName)}
                            >
                              <BoutiquePinIcon color={COLORS.white} />
                              <Text style={styles.branchItemMapText}>
                                {language === 'en' ? 'Directions' : 'አቅጣጫ'}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            style={[styles.branchSelectBtn, isSelected && styles.branchSelectBtnActive]}
                            onPress={() => {
                              setSelectedFooterBranchId(loc.id);
                              setShowBranchDrawer(false);
                            }}
                          >
                            <Text style={[styles.branchSelectText, isSelected && { color: COLORS.white }]}>
                              {isSelected ? (language === 'en' ? 'Selected' : 'ተመርጧል') : (language === 'en' ? 'Select' : 'ምረጥ')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
              </ScrollView>
            </View>
          </View>
        </Modal>
        )}

        {/* Split-Rail Categories Directory Modal (Matches Web CategoryDrawer) */}
        {showCategoryDrawer && (
        <Modal
          visible={showCategoryDrawer}
          animationType="slide"
          onRequestClose={() => setShowCategoryDrawer(false)}
        >
          <View style={styles.modalSafe}>
            <View style={styles.catDrawerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <BoutiqueCategoriesIcon color={COLORS.ink} />
                  <Text style={styles.detailHeaderTitle}>{t.categories}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowCategoryDrawer(false)}
                  style={styles.backButton}
                  accessibilityLabel="Close categories"
                >
                  <Text style={styles.clearSearchText}>×</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.catDrawerSearchBox}>
                <BoutiqueSearchIcon color={COLORS.subtle} />
                <TextInput
                  value={drawerCatQuery}
                  onChangeText={setDrawerCatQuery}
                  placeholder={
                    language === 'en'
                      ? 'Search categories or styles (e.g. Polo, Kemis, Shoes)…'
                      : 'ምድቦችን ይፈልጉ (ለምሳሌ ቀሚስ፣ ጫማ)…'
                  }
                  placeholderTextColor={COLORS.subtle}
                  style={styles.searchInput}
                />
                {drawerCatQuery.trim().length > 0 && (
                  <TouchableOpacity onPress={() => setDrawerCatQuery('')}>
                    <Text style={styles.clearSearchText}>×</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View style={styles.catDrawerBody}>
              {/* Left Department Rail */}
              <View style={styles.catRail}>
                {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => {
                  const active = drawerBrowseDep === dep;
                  const depText =
                    dep === 'All'
                      ? language === 'en'
                        ? 'All'
                        : 'ሁሉም'
                      : dep === 'Women'
                        ? language === 'en'
                          ? 'Women'
                          : 'ሴቶች'
                        : dep === 'Men'
                          ? language === 'en'
                            ? 'Men'
                            : 'ወንዶች'
                          : language === 'en'
                            ? 'Kids'
                            : 'ልጆች';
                  return (
                    <TouchableOpacity
                      key={`cat-rail-${dep}`}
                      style={[styles.catRailBtn, active && styles.catRailBtnActive]}
                      onPress={() => setDrawerBrowseDep(dep)}
                    >
                      {active && <View style={styles.catRailActiveBar} />}
                      <Text style={[styles.catRailText, active && styles.catRailTextActive]}>
                        {depText}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Right Category Grid & Subcategories */}
              <ScrollView style={styles.catPane} contentContainerStyle={{ paddingBottom: 40 }}>
                {(() => {
                  const dq = drawerCatQuery.trim().toLowerCase();
                  const depCount = publishedProducts.filter(
                    (p) => p.status !== 'draft' && (drawerBrowseDep === 'All' || p.department === drawerBrowseDep),
                  ).length;
                  const visibleCats = getPopulatedCategories(categories, products, drawerBrowseDep, {
                    searchQuery: dq,
                  }).sort((a, b) => b.productCount - a.productCount);

                  const getExpoThumb = (cat: StoreCategory) => {
                    const liveSample = publishedProducts.find(
                      (p) =>
                        p.status !== 'draft' &&
                        (drawerBrowseDep === 'All' || p.department === drawerBrowseDep) &&
                        matchesCategoryFilter(p.category, cat.name) &&
                        (p.thumbnail || p.images?.[0]),
                    );
                    const liveUri = liveSample?.thumbnail || liveSample?.images?.[0];
                    return (
                      CATEGORY_THUMBNAILS[cat.name] ??
                      (liveUri ? { uri: liveUri } : undefined)
                    );
                  };

                  return (
                    <>
                      <TouchableOpacity
                        style={styles.catShopAllBanner}
                        onPress={() => {
                          setDepartment(drawerBrowseDep);
                          setSelectedCategory('All');
                          setSelectedSubcategory('All');
                          setDealsOnly(false);
                          setActiveTab('shop');
                          setShowCategoryDrawer(false);
                        }}
                      >
                        <Text style={styles.catShopAllText}>
                          {language === 'en'
                            ? `Shop All ${drawerBrowseDep === 'All' ? 'Belika' : departmentLabel(drawerBrowseDep)}`
                            : `ሁሉንም ${departmentLabel(drawerBrowseDep)} ይመልከቱ`}
                        </Text>
                        <Text style={styles.catShopAllCount}>{depCount} ›</Text>
                      </TouchableOpacity>

                      <View style={styles.filterPanelHead}>
                        <Text style={styles.categoryHeadingCaps}>
                          {language === 'en' ? 'SHOP BY CATEGORY' : 'በምድብ ይምረጡ'} ({visibleCats.length})
                        </Text>
                        <View style={styles.catViewToggleWrap}>
                          <TouchableOpacity
                            style={[
                              styles.catViewToggleBtn,
                              drawerViewMode === 'grid' && styles.catViewToggleBtnActive,
                            ]}
                            onPress={() => setDrawerViewMode('grid')}
                          >
                            <Text
                              style={[
                                styles.catViewToggleText,
                                drawerViewMode === 'grid' && styles.catViewToggleTextActive,
                              ]}
                            >
                              {language === 'en' ? 'Grid' : 'ግሪድ'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.catViewToggleBtn,
                              drawerViewMode === 'expanded' && styles.catViewToggleBtnActive,
                            ]}
                            onPress={() => setDrawerViewMode('expanded')}
                          >
                            <Text
                              style={[
                                styles.catViewToggleText,
                                drawerViewMode === 'expanded' && styles.catViewToggleTextActive,
                              ]}
                            >
                              {language === 'en' ? 'Expanded' : 'ሰፊ'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {visibleCats.length === 0 ? (
                        <View style={styles.emptyBox}>
                          <Text style={styles.emptyText}>
                            {dq
                              ? language === 'en'
                                ? `No active categories match "${drawerCatQuery}".`
                                : `"${drawerCatQuery}" የሚመሳሰል ምድብ አልተገኘም።`
                              : language === 'en'
                                ? 'No stocked categories in this department yet.'
                                : 'በዚህ ክፍል ውስጥ ገና የተጫነ ምድብ የለም።'}
                          </Text>
                          {Boolean(dq) && (
                            <TouchableOpacity
                              style={[styles.secondarySmallButton, { marginTop: 10 }]}
                              onPress={() => setDrawerCatQuery('')}
                            >
                              <Text style={styles.secondarySmallButtonText}>
                                {language === 'en' ? 'Reset Search' : 'ዳግም ጀምር'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ) : drawerViewMode === 'grid' ? (
                        <View style={styles.catGridWrap}>
                          {visibleCats.map((cat) => {
                            const thumb = getExpoThumb(cat);
                            const count = cat.productCount;
                            const activeCat = matchesCategoryFilter(cat.name, selectedCategory);
                            return (
                              <TouchableOpacity
                                key={`cat-grid-${cat.id}`}
                                style={styles.catGridCard}
                                onPress={() => {
                                  setDepartment(cat.department === 'All' ? drawerBrowseDep : cat.department);
                                  setSelectedCategory(cat.name);
                                  setSelectedSubcategory('All');
                                  setDealsOnly(false);
                                  setActiveTab('shop');
                                  setShowCategoryDrawer(false);
                                }}
                              >
                                <View
                                  style={[
                                    styles.catGridPhotoBox,
                                    activeCat && styles.catGridPhotoBoxActive,
                                  ]}
                                >
                                  {thumb ? (
                                    <Image source={thumb} style={styles.catGridImg} resizeMode="cover" />
                                  ) : (
                                    <Text style={styles.circularCatEmoji}>{categoryIcon(cat)}</Text>
                                  )}
                                  {count > 0 && (
                                    <View style={styles.catGridCountBadge}>
                                      <Text style={styles.catGridCountText}>{count}</Text>
                                    </View>
                                  )}
                                </View>
                                <Text
                                  style={[styles.catGridLabel, activeCat && { color: COLORS.goldDark }]}
                                  numberOfLines={2}
                                >
                                  {language === 'en' ? cat.name : cat.nameAm}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : (
                        <View style={{ gap: 10, marginTop: 8 }}>
                          {visibleCats.map((cat) => {
                            const thumb = getExpoThumb(cat);
                            const count = cat.productCount;
                            const activeCat = matchesCategoryFilter(cat.name, selectedCategory);
                            const populatedSubs = getPopulatedSubcategories(cat, products, drawerBrowseDep);
                            return (
                              <View key={`cat-exp-${cat.id}`} style={styles.catExpandedCard}>
                                <TouchableOpacity
                                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                                  onPress={() => {
                                    setDepartment(cat.department === 'All' ? drawerBrowseDep : cat.department);
                                    setSelectedCategory(cat.name);
                                    setSelectedSubcategory('All');
                                    setDealsOnly(false);
                                    setActiveTab('shop');
                                    setShowCategoryDrawer(false);
                                  }}
                                >
                                  <View style={styles.catGridPhotoBox}>
                                    {thumb ? (
                                      <Image source={thumb} style={styles.catGridImg} resizeMode="cover" />
                                    ) : (
                                      <Text style={styles.circularCatEmoji}>{categoryIcon(cat)}</Text>
                                    )}
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={[styles.staffCardTitle, activeCat && { color: COLORS.goldDark }]}>
                                      {language === 'en' ? cat.name : cat.nameAm}
                                    </Text>
                                    <Text style={styles.staffMeta}>
                                      {count} {language === 'en' ? 'styles available' : 'ቅጦች አሉ'}
                                    </Text>
                                  </View>
                                  <Text style={styles.wishlistBackText}>
                                    {language === 'en' ? 'View all ›' : 'ሁሉንም ›'}
                                  </Text>
                                </TouchableOpacity>
                                {populatedSubs.length > 0 && (
                                  <View style={[styles.sizeRow, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.line }]}>
                                    {populatedSubs.map((sub) => (
                                      <TouchableOpacity
                                        key={`exp-sub-${cat.id}-${sub}`}
                                        style={styles.catSubChip}
                                        onPress={() => {
                                          setDepartment(cat.department === 'All' ? drawerBrowseDep : cat.department);
                                          setSelectedCategory(cat.name);
                                          setSelectedSubcategory(sub);
                                          setDealsOnly(false);
                                          setActiveTab('shop');
                                          setShowCategoryDrawer(false);
                                        }}
                                      >
                                        <Text style={styles.catSubChipText}>{sub}</Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      )}

                      {/* Hairline Subcategory Directory (only populated subcategories) */}
                      {visibleCats.length > 0 && (
                        <View style={styles.catHairlineSection}>
                          {visibleCats
                            .map((cat) => ({
                              cat,
                              populatedSubs: getPopulatedSubcategories(cat, products, drawerBrowseDep),
                            }))
                            .filter(({ populatedSubs }) => populatedSubs.length > 0)
                            .map(({ cat, populatedSubs }) => {
                              const subsToShow = dq
                                ? populatedSubs.filter(
                                    (sub) =>
                                      sub.toLowerCase().includes(dq) ||
                                      cat.name.toLowerCase().includes(dq) ||
                                      cat.nameAm.toLowerCase().includes(dq),
                                  )
                                : populatedSubs;
                              if (subsToShow.length === 0) return null;
                              return (
                                <View
                                  key={`dir-sub-${cat.id}`}
                                  style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.line }}
                                >
                                  <View style={styles.filterPanelHead}>
                                    <Text style={styles.staffCardTitle}>
                                      {language === 'en' ? cat.name : cat.nameAm}
                                    </Text>
                                    <TouchableOpacity
                                      onPress={() => {
                                        setDepartment(cat.department === 'All' ? drawerBrowseDep : cat.department);
                                        setSelectedCategory(cat.name);
                                        setSelectedSubcategory('All');
                                        setDealsOnly(false);
                                        setActiveTab('shop');
                                        setShowCategoryDrawer(false);
                                      }}
                                    >
                                      <Text style={styles.staffMeta}>{language === 'en' ? 'All ›' : 'ሁሉም ›'}</Text>
                                    </TouchableOpacity>
                                  </View>
                                  <View style={styles.catSubGrid}>
                                    {subsToShow.map((sub) => (
                                      <TouchableOpacity
                                        key={`dir-sub-btn-${cat.id}-${sub}`}
                                        style={styles.catSubChip}
                                        onPress={() => {
                                          setDepartment(cat.department === 'All' ? drawerBrowseDep : cat.department);
                                          setSelectedCategory(cat.name);
                                          setSelectedSubcategory(sub);
                                          setDealsOnly(false);
                                          setActiveTab('shop');
                                          setShowCategoryDrawer(false);
                                        }}
                                      >
                                        <Text style={styles.catSubChipText} numberOfLines={1}>
                                          {sub}
                                        </Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                </View>
                              );
                            })}
                        </View>
                      )}
                    </>
                  );
                })()}
              </ScrollView>
            </View>
          </View>
        </Modal>
        )}

        {/* Quick-Add Sheet Modal */}
        {quickAddProduct !== null && (
        <Modal
          visible={quickAddProduct !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setQuickAddProduct(null)}
        >
          <View style={styles.quickModalOverlay}>
            {quickAddProduct && (
              <View style={styles.quickModalCard}>
                <View style={styles.filterPanelHead}>
                  <Text style={styles.detailName} numberOfLines={1}>
                    {language === 'en' ? quickAddProduct.name : quickAddProduct.nameAm}
                  </Text>
                  <TouchableOpacity onPress={() => setQuickAddProduct(null)}>
                    <Text style={styles.clearSearchText}>×</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.price}>ETB {quickAddProduct.price.toLocaleString('en-US')}</Text>

                <Text style={styles.filterSubLabel}>{t.chooseSize}</Text>
                <View style={styles.sizeRow}>
                  {sizeOptions(quickAddProduct).map((sz) => (
                    <TouchableOpacity
                      key={sz}
                      onPress={() => {
                        setSelectedSize(sz);
                        const c = colorOptions(quickAddProduct, sz);
                        if (!c.includes(selectedColor ?? '')) setSelectedColor(c[0] ?? null);
                      }}
                      style={[styles.sizeChip, selectedSize === sz && styles.sizeChipActive]}
                    >
                      <Text style={[styles.sizeChipText, selectedSize === sz && styles.sizeChipTextActive]}>
                        {sz}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.filterSubLabel}>{t.colors}</Text>
                <View style={styles.sizeRow}>
                  {colorOptions(quickAddProduct, selectedSize).map((col) => (
                    <TouchableOpacity
                      key={col}
                      onPress={() => setSelectedColor(col)}
                      style={[styles.colorChip, selectedColor === col && styles.sizeChipActive]}
                    >
                      <View style={[styles.colorSwatchDot, { backgroundColor: colorSwatchHex(col) }]} />
                      <Text style={[styles.sizeChipText, selectedColor === col && styles.sizeChipTextActive]}>
                        {col}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.staffActions}>
                  <TouchableOpacity
                    style={[styles.primaryButton, { flex: 1 }]}
                    onPress={() => {
                      if (addToCart(quickAddProduct, selectedSize, selectedColor, 1)) {
                        setQuickAddProduct(null);
                        setActiveTab('cart');
                      }
                    }}
                  >
                    <Text style={styles.primaryButtonText}>{t.addToCart}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondarySmallButton, { marginTop: 16, minHeight: 48 }]}
                    onPress={() => {
                      const prod = quickAddProduct;
                      setQuickAddProduct(null);
                      openProductDetails(prod);
                    }}
                  >
                    <Text style={styles.secondarySmallButtonText}>{t.viewDetails}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </Modal>
        )}

        {/* Side-by-Side Comparison Modal (up to 3 items, matches Web CompareModal) */}
        {showCompareModal && (
          <ExpoCompareModal
            visible={showCompareModal}
            language={language}
            products={compareProducts}
            apiBaseUrl={apiBaseUrl}
            onClose={() => setShowCompareModal(false)}
            onRemoveProduct={(id) =>
              setCompareIds((prev) => prev.filter((item) => item !== id))
            }
            onViewProduct={(product) => openProductDetails(product)}
          />
        )}

        {/* AI Camera Visual Search Modal */}
        {showCameraModal && (
        <Modal
          visible={showCameraModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowCameraModal(false)}
        >
          <View style={styles.sheetOverlay}>
            <View style={styles.cameraSheetCard}>
              <View style={styles.cameraSheetHeader}>
                <View style={styles.cameraSheetHeaderLeft}>
                  <View style={styles.cameraBadgeIcon}>
                    <BoutiqueCameraIcon color={COLORS.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cameraSheetTitle}>
                      {language === 'en' ? 'AI Camera & Visual Search' : 'የAI ካሜራ እና ፎቶ ፍለጋ'}
                    </Text>
                    <Text style={styles.cameraSheetSubtitle}>
                      {language === 'en'
                        ? 'Snap or upload an outfit to detect clothing type, fabric colors, and shop matches'
                        : 'ማንኛውንም ልብስ ፎቶ ያንሱ ወይም ይጫኑ፤ ቀለሙን እና ተመሳሳይ እቃዎችን ያግኙ'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setShowCameraModal(false)}
                  style={styles.sheetCloseButton}
                >
                  <Text style={styles.sheetCloseText}>×</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: Dimensions.get('window').height * 0.72 }}
                contentContainerStyle={{ padding: 16 }}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.cameraSheetActionRow}>
                  <TouchableOpacity
                    style={styles.cameraPrimaryBtn}
                    onPress={() => void pickImageForVisualSearch('camera')}
                  >
                    <BoutiqueCameraIcon color={COLORS.white} />
                    <Text style={styles.cameraPrimaryBtnText}>
                      {language === 'en' ? 'Open Live Camera' : 'ቀጥታ ካሜራ ክፈት'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cameraSecondaryBtn}
                    onPress={() => void pickImageForVisualSearch('gallery')}
                  >
                    <BoutiqueUploadIcon color={COLORS.ink} />
                    <Text style={styles.cameraSecondaryBtnText}>
                      {language === 'en' ? 'Upload Clothing Photo' : 'የልብስ ፎቶ ይጫኑ'}
                    </Text>
                  </TouchableOpacity>
                </View>

              {visualPreviewUri && (
                <Image
                  source={{ uri: visualPreviewUri }}
                  style={styles.visualSearchPreview}
                  resizeMode="cover"
                />
              )}

              {visualLoading && (
                <View style={styles.loadingBox}>
                  <ActivityIndicator color={COLORS.forest} />
                  <Text style={styles.staffMeta}>
                    {language === 'en'
                      ? 'Recognizing garment & identifying colors…'
                      : 'ልብሱንና ቀለሞቹን በመለየት ላይ…'}
                  </Text>
                </View>
              )}

              {visualError ? <Text style={styles.localWarning}>{visualError}</Text> : null}

              {visualResult && (
                <View style={styles.guidanceCard}>
                  <Text style={styles.detailEyebrow}>
                    {visualResult.department} · {visualResult.category}
                  </Text>
                  <Text style={styles.detailName}>
                    {language === 'en' ? visualResult.detectedItem : visualResult.detectedItemAm}
                  </Text>
                  <Text style={styles.filterSubLabel}>{t.colors}</Text>
                  <View style={styles.sizeRow}>
                    {visualResult.colors.map((c, idx) => (
                      <TouchableOpacity
                        key={`${c.name}-${idx}`}
                        style={styles.colorChip}
                        onPress={() => {
                          setColorFilter(c.name);
                          setShowFilters(true);
                          setShowCameraModal(false);
                        }}
                      >
                        <View style={[styles.colorSwatchDot, { backgroundColor: c.hex }]} />
                        <Text style={styles.sizeChipText}>
                          {language === 'en' ? c.name : c.nameAm}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.detailSizeLabel}>
                    {language === 'en' ? 'Matching Shop Items' : 'ተመሳሳይ የሱቅ እቃዎች'}
                  </Text>
                  {visualResult.matches.map((m) => {
                    const prod = publishedProducts.find((p) => p.id === m.id);
                    if (!prod) return null;
                    return (
                      <TouchableOpacity
                        key={m.id}
                        style={styles.matchRowCardHorizontal}
                        onPress={() => {
                          setShowCameraModal(false);
                          openProductDetails(prod);
                        }}
                      >
                        {prod.images?.[0] ? (
                          <Image
                            source={resolveImageSource(prod.images[0], apiBaseUrl)}
                            style={styles.matchThumbImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.matchThumbImage, { alignItems: 'center', justifyContent: 'center', backgroundColor: prod.tint }]}>
                            <Text style={styles.placardMonogram}>{monogramFor(prod.name)}</Text>
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.staffCardTitle} numberOfLines={2}>
                            {language === 'en' ? prod.name : prod.nameAm}
                          </Text>
                          <Text style={styles.price}>ETB {prod.price.toLocaleString('en-US')}</Text>
                          <Text style={styles.staffMeta} numberOfLines={2}>
                            {m.score}% match · {language === 'en' ? m.reason : m.reasonAm}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </ScrollView>
            </View>
          </View>
        </Modal>
        )}

        {/* Product Detail Modal */}
        {selectedProduct !== null && (
        <Modal
          visible={selectedProduct !== null}
          animationType="slide"
          onRequestClose={() => setSelectedProduct(null)}
        >
          <GestureHandlerRootView style={styles.gestureRoot}>
            <View style={styles.modalSafe}>
              {selectedProduct && (
                <>
                  <View style={styles.detailHeader}>
                    <TouchableOpacity
                      onPress={() => setSelectedProduct(null)}
                      style={styles.backButton}
                    >
                      <Text style={styles.backText}>‹</Text>
                    </TouchableOpacity>
                    <Text style={styles.detailHeaderTitle}>{t.details}</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => toggleCompare(selectedProduct.id)}
                        style={[
                          styles.backButton,
                          compareIds.includes(selectedProduct.id) && {
                            backgroundColor: '#24242C',
                            borderColor: '#24242C',
                          },
                        ]}
                        accessibilityLabel="Compare item"
                      >
                        <Text
                          style={[
                            styles.heartText,
                            compareIds.includes(selectedProduct.id) && { color: COLORS.white },
                          ]}
                        >
                          ⚖
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => void shareProduct(selectedProduct)}
                        style={styles.backButton}
                      >
                        <Text style={styles.heartText}>↗</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => toggleFavorite(selectedProduct.id)}
                        style={styles.backButton}
                      >
                        <Text
                          style={[
                            styles.heartText,
                            favorites.includes(selectedProduct.id) && styles.heartTextActive,
                          ]}
                        >
                          {favorites.includes(selectedProduct.id) ? '♥' : '♡'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {showPdpStickyBar && (
                    <View style={styles.pdpStickyMiniBar}>
                      {selectedProduct.images?.[selectedImageIndex] ? (
                        <Image
                          source={resolveImageSource(
                            selectedProduct.images[selectedImageIndex],
                            apiBaseUrl,
                          )}
                          style={styles.pdpStickyThumb}
                          resizeMode="cover"
                        />
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pdpStickyTitle} numberOfLines={1}>
                          {language === 'en' ? selectedProduct.name : selectedProduct.nameAm}
                        </Text>
                        <Text style={styles.pdpStickyMeta} numberOfLines={1}>
                          ETB {selectedProduct.price.toLocaleString('en-US')}
                          {selectedSize ? ` · ${getLocalizedSize(selectedSize, language)}` : ''}
                          {selectedColor
                            ? ` · ${getLocalizedColor(selectedProduct, selectedColor, language)}`
                            : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.pdpStickyAddBtn}
                        onPress={() => {
                          if (addToCart(selectedProduct, selectedSize, selectedColor, pdpQty)) {
                            setSelectedProduct(null);
                            setActiveTab('cart');
                          }
                        }}
                      >
                        <Text style={styles.pdpStickyAddText}>
                          {language === 'en' ? 'Add' : 'ጨምር'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <ScrollView
                    contentContainerStyle={styles.detailContent}
                    scrollEventThrottle={16}
                    onScroll={(e) => setShowPdpStickyBar(e.nativeEvent.contentOffset.y > 260)}
                  >
                    <View style={[styles.detailPhoto, { backgroundColor: selectedProduct.tint }]}>
                      {selectedProduct.images && selectedProduct.images.length > 0 ? (
                        <ScrollView
                          ref={galleryScrollRef}
                          horizontal
                          pagingEnabled
                          scrollEnabled={!isImageZoomed}
                          showsHorizontalScrollIndicator={false}
                          onMomentumScrollEnd={(event) => {
                            const index = Math.round(
                              event.nativeEvent.contentOffset.x / GALLERY_WIDTH,
                            );
                            setSelectedImageIndex(index);
                            setIsImageZoomed(false);
                          }}
                        >
                          {selectedProduct.images.map((img, idx) => (
                            <View
                              key={`${selectedProduct.id}-slide-${idx}`}
                              style={{
                                width: GALLERY_WIDTH,
                                height: PDP_SLIDE_HEIGHT,
                                backgroundColor: '#f8f8fa',
                              }}
                            >
                              <ZoomablePhoto
                                source={resolveImageSource(img, apiBaseUrl)}
                                resizeMode="contain"
                                slideHeight={PDP_SLIDE_HEIGHT}
                                resetKey={`${selectedProduct.id}-${selectedImageIndex}`}
                                language={language}
                                onZoomChange={setIsImageZoomed}
                              />
                            </View>
                          ))}
                        </ScrollView>
                      ) : (
                        <View style={styles.placardWrap}>
                          <View style={styles.placardHairline} />
                          <Text style={styles.placardDept}>
                            {departmentLabel(selectedProduct.department).toUpperCase()}
                          </Text>
                          <View style={styles.placardMonogramLarge}>
                            <Text style={styles.placardMonogramLargeText}>
                              {monogramFor(selectedProduct.name)}
                            </Text>
                          </View>
                          <Text style={styles.placardNote}>{t.samplePhoto}</Text>
                        </View>
                      )}

                      {selectedProduct.images && selectedProduct.images.length > 1 && (
                        <>
                          <View style={styles.dotsOverlay}>
                            {selectedProduct.images.map((_, dotIdx) => (
                              <View
                                key={`dot-${dotIdx}`}
                                style={[
                                  styles.galleryDot,
                                  selectedImageIndex === dotIdx && styles.galleryDotActive,
                                ]}
                              />
                            ))}
                          </View>
                          <View style={styles.photoCounter}>
                            <Text style={styles.photoCounterText}>
                              {selectedImageIndex + 1} / {selectedProduct.images.length}
                            </Text>
                          </View>
                        </>
                      )}
                    </View>

                    {selectedProduct.images && selectedProduct.images.length > 1 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.galleryRow}
                      >
                        {selectedProduct.images.map((image, index) => {
                          const rawLabel = selectedProduct.imageLabels?.[index] ?? '';
                          const displayCap =
                            language === 'am'
                              ? selectedProduct.imageLabelsAm?.[index] ??
                                (rawLabel
                                  ? getLocalizedColor(selectedProduct, rawLabel, language)
                                  : '')
                              : rawLabel;
                          return (
                            <TouchableOpacity
                              key={index}
                              onPress={() => {
                                setSelectedImageIndex(index);
                                setIsImageZoomed(false);
                                galleryScrollRef.current?.scrollTo({
                                  x: index * GALLERY_WIDTH,
                                  animated: true,
                                });
                              }}
                              style={[
                                styles.galleryThumb,
                                selectedImageIndex === index && styles.galleryThumbActive,
                              ]}
                            >
                              <Image
                                source={resolveImageSource(image, apiBaseUrl)}
                                style={styles.galleryThumbImage}
                                resizeMode="cover"
                              />
                              <Text style={styles.galleryCaption} numberOfLines={1}>
                                {displayCap}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    )}

                    {/* Tappable Boutique Breadcrumb */}
                    <View style={styles.pdpBreadcrumbRow}>
                      <TouchableOpacity
                        onPress={() => {
                          setDepartment(selectedProduct.department);
                          setSelectedCategory('All');
                          setSelectedSubcategory('All');
                          setSelectedProduct(null);
                        }}
                      >
                        <Text style={styles.pdpBreadcrumbText}>
                          {departmentLabel(selectedProduct.department)}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.pdpBreadcrumbSep}>›</Text>
                      <TouchableOpacity
                        onPress={() => {
                          setDepartment(selectedProduct.department);
                          setSelectedCategory(selectedProduct.category);
                          setSelectedSubcategory('All');
                          setSelectedProduct(null);
                        }}
                      >
                        <Text style={styles.pdpBreadcrumbText}>
                          {getLocalizedCategory(selectedProduct.category, language, categories)}
                        </Text>
                      </TouchableOpacity>
                      {selectedProduct.subcategory ? (
                        <>
                          <Text style={styles.pdpBreadcrumbSep}>›</Text>
                          <Text style={[styles.pdpBreadcrumbText, { color: COLORS.ink, fontWeight: '700' }]}>
                            {selectedProduct.subcategory}
                          </Text>
                        </>
                      ) : null}
                    </View>

                    <View style={styles.detailTitleRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailEyebrow}>
                          {selectedProduct.brand ? `${selectedProduct.brand.toUpperCase()} · ` : ''}
                          {departmentLabel(selectedProduct.department).toUpperCase()} ·{' '}
                          {getLocalizedCategory(selectedProduct.category, language, categories)}
                        </Text>
                        <Text style={styles.detailName}>
                          {language === 'en' ? selectedProduct.name : selectedProduct.nameAm}
                        </Text>
                        {(() => {
                          const discPct =
                            selectedProduct.compareAtPrice &&
                            selectedProduct.compareAtPrice > selectedProduct.price
                              ? Math.round(
                                  ((selectedProduct.compareAtPrice - selectedProduct.price) /
                                    selectedProduct.compareAtPrice) *
                                    100,
                                )
                              : null;
                          const totalProductStock = (selectedProduct.variants ?? []).reduce(
                            (sum, v) => sum + v.stock,
                            0,
                          );
                          const activeStock = selectedVariant
                            ? selectedVariant.stock
                            : totalProductStock;
                          const inStock = activeStock > 0;
                          return (
                            <>
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 8,
                                  marginTop: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <Text
                                  style={[
                                    styles.detailPriceInline,
                                    discPct ? { color: COLORS.goldDark } : null,
                                  ]}
                                >
                                  ETB {selectedProduct.price.toLocaleString('en-US')}
                                </Text>
                                {selectedProduct.compareAtPrice &&
                                selectedProduct.compareAtPrice > selectedProduct.price ? (
                                  <Text style={[styles.strikePrice, { fontSize: 13 }]}>
                                    ETB {selectedProduct.compareAtPrice.toLocaleString('en-US')}
                                  </Text>
                                ) : null}
                                {discPct ? (
                                  <View
                                    style={{
                                      backgroundColor: COLORS.goldDark,
                                      paddingHorizontal: 6,
                                      paddingVertical: 2,
                                      borderRadius: 2,
                                    }}
                                  >
                                    <Text style={{ color: COLORS.white, fontSize: 10, fontWeight: '800' }}>
                                      -{discPct}%
                                    </Text>
                                  </View>
                                ) : null}
                                <View style={[styles.stockPill, !inStock && styles.stockPillEmpty, { marginTop: 0 }]}>
                                  <Text style={[styles.stockPillText, !inStock && styles.stockPillEmptyText]}>
                                    {inStock
                                      ? language === 'en'
                                        ? `In Stock (${activeStock})`
                                        : `በክምችት አለ (${activeStock})`
                                      : t.outOfStock}
                                  </Text>
                                </View>
                              </View>
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginTop: 6,
                                }}
                              >
                                <Text style={styles.staffMeta}>
                                  ★ {selectedProduct.rating ?? 4.8} ({selectedProduct.reviewCount ?? 0})
                                </Text>
                                <Text style={styles.staffMeta}>
                                  SKU:{' '}
                                  {(selectedVariant ? selectedVariant.id : selectedProduct.id).toUpperCase()}
                                </Text>
                              </View>
                            </>
                          );
                        })()}
                      </View>
                    </View>

                    <Text style={styles.detailSizeLabel}>{t.chooseSize}</Text>
                    <View style={styles.sizeRow}>
                      {sizeOptions(selectedProduct).map((size) => {
                        const sizeHasStock =
                          !selectedProduct.variants?.length ||
                          selectedProduct.variants.some((v) => v.size === size && v.stock > 0);
                        return (
                          <TouchableOpacity
                            key={size}
                            onPress={() => {
                              setSelectedSize(size);
                              setPdpError(null);
                              const availableColors = colorOptions(selectedProduct, size);
                              if (availableColors.length === 1) {
                                const c = availableColors[0];
                                setSelectedColor(c);
                                const idx = resolveImageIndexForColor(selectedProduct, c);
                                setSelectedImageIndex(idx);
                                setIsImageZoomed(false);
                                galleryScrollRef.current?.scrollTo({
                                  x: idx * GALLERY_WIDTH,
                                  animated: true,
                                });
                              } else if (!availableColors.includes(selectedColor ?? '')) {
                                setSelectedColor(null);
                              }
                            }}
                            style={[
                              styles.sizeChip,
                              selectedSize === size && styles.sizeChipActive,
                              !sizeHasStock && { opacity: 0.45 },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sizeChipText,
                                selectedSize === size && styles.sizeChipTextActive,
                                !sizeHasStock && { textDecorationLine: 'line-through' },
                              ]}
                            >
                              {getLocalizedSize(size, language)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.detailSizeLabel}>{t.colors}</Text>
                    <View style={styles.sizeRow}>
                      {colorOptions(selectedProduct, selectedSize).map((color) => {
                        const swatchHex =
                          selectedProduct.colorSwatches?.find(
                            (s) => s.name.toLowerCase() === color.toLowerCase(),
                          )?.hex ?? colorSwatchHex(color);
                        const colorVariant = selectedSize
                          ? findVariant(selectedProduct, selectedSize, color)
                          : undefined;
                        const colorHasStock = colorVariant
                          ? colorVariant.stock > 0
                          : !selectedProduct.variants?.length ||
                            selectedProduct.variants.some((v) => v.color === color && v.stock > 0);
                        return (
                          <TouchableOpacity
                            key={color}
                            onPress={() => {
                              setSelectedColor(color);
                              setPdpError(null);
                              const imgIdx = resolveImageIndexForColor(selectedProduct, color);
                              setSelectedImageIndex(imgIdx);
                              setIsImageZoomed(false);
                              galleryScrollRef.current?.scrollTo({
                                x: imgIdx * GALLERY_WIDTH,
                                animated: true,
                              });
                            }}
                            style={[
                              styles.colorChip,
                              selectedColor === color && styles.sizeChipActive,
                              !colorHasStock && { opacity: 0.45 },
                            ]}
                          >
                            <View style={[styles.colorSwatchDot, { backgroundColor: swatchHex }]} />
                            <Text
                              style={[
                                styles.sizeChipText,
                                selectedColor === color && styles.sizeChipTextActive,
                                !colorHasStock && { textDecorationLine: 'line-through' },
                              ]}
                            >
                              {getLocalizedColor(selectedProduct, color, language)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View style={styles.pdpQtyRow}>
                      <View>
                        <Text style={styles.detailSizeLabel}>
                          {language === 'en' ? 'Quantity' : 'ብዛት'}
                        </Text>
                        {selectedVariant && (
                          <Text style={styles.staffMeta}>
                            {selectedVariant.stock > 0
                              ? `${selectedVariant.stock} ${t.remaining}`
                              : t.outOfStock}
                          </Text>
                        )}
                      </View>
                      <View style={styles.cartControls}>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() => setPdpQty((q) => Math.max(1, q - 1))}
                        >
                          <Text style={styles.quantityButtonText}>−</Text>
                        </TouchableOpacity>
                        <Text style={styles.quantityText}>{pdpQty}</Text>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() => setPdpQty((q) => Math.min(selectedVariant?.stock ?? 10, q + 1))}
                        >
                          <Text style={styles.quantityButtonText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {pdpError && (
                      <View style={styles.errorBannerBox}>
                        <Text style={styles.errorBannerText}>{pdpError}</Text>
                      </View>
                    )}

                    {/* Price Drop Watch Toggle */}
                    <TouchableOpacity
                      disabled={priceAlertBusyId === selectedProduct.id}
                      onPress={() => void togglePriceDropWatch(selectedProduct)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderWidth: 1,
                        borderColor: watchedPriceProductIds.includes(selectedProduct.id) ? '#BBF7D0' : COLORS.line,
                        backgroundColor: watchedPriceProductIds.includes(selectedProduct.id) ? '#ECFDF5' : COLORS.sand,
                        borderRadius: 9,
                        paddingHorizontal: 11,
                        paddingVertical: 9,
                        marginBottom: 10,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: watchedPriceProductIds.includes(selectedProduct.id) ? '#1F7A4D' : COLORS.ink,
                        }}
                      >
                        {watchedPriceProductIds.includes(selectedProduct.id)
                          ? language === 'en' ? '✓ Watching Price Drops' : '✓ የዋጋ ቅናሽ ክትትል ነቅቷል'
                          : language === 'en' ? '🔔 Watch Price Drop' : '🔔 ዋጋ ሲቀንስ አሳውቀኝ'}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: COLORS.muted }}>
                        {watchedPriceProductIds.includes(selectedProduct.id)
                          ? language === 'en' ? 'Tap to stop' : 'አቁም'
                          : language === 'en' ? 'Free alert' : 'ነጻ ማሳወቂያ'}
                      </Text>
                    </TouchableOpacity>

                    {/* Boutique Guarantee Strip */}
                    <View style={styles.pdpGuaranteeRow}>
                      <View style={[styles.pdpGuaranteeCell, { borderRightWidth: 1, borderRightColor: COLORS.line }]}>
                        <Text style={styles.pdpGuaranteeTitle}>
                          {language === 'en' ? 'Addis Delivery' : 'አዲስ አበባ ማድረስ'}
                        </Text>
                        <Text style={styles.pdpGuaranteeSub}>
                          {language === 'en'
                            ? 'Free on orders ETB 5,000+'
                            : 'ከ5,000 ብር በላይ ነጻ ማድረስ'}
                        </Text>
                      </View>
                      <View style={styles.pdpGuaranteeCell}>
                        <Text style={styles.pdpGuaranteeTitle}>
                          {language === 'en' ? '7-Day Exchange' : 'የ7 ቀን መቀየሪያ'}
                        </Text>
                        <Text style={styles.pdpGuaranteeSub}>
                          {language === 'en'
                            ? 'Megenagna Boutique fit swap'
                            : 'በመገናኛ ሱቃችን በቀላሉ ይቀይሩ'}
                        </Text>
                      </View>
                    </View>

                    {/* Frequently Bought Together Bundle Card */}
                    {(() => {
                      const partner =
                        publishedProducts.find(
                          (c) => c.id !== selectedProduct.id && c.department === selectedProduct.department,
                        ) ?? publishedProducts.find((c) => c.id !== selectedProduct.id);
                      if (!partner) return null;
                      const bundleTotal = includeBundlePartner
                        ? Math.max(0, selectedProduct.price + partner.price - 100)
                        : selectedProduct.price;
                      return (
                        <View style={styles.pdpBundleCard}>
                          <View style={styles.pdpBundleHead}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.ink }}>
                              {language === 'en'
                                ? 'Frequently Bought Together'
                                : 'ብዙ ጊዜ አብረው የሚገዙ'}
                            </Text>
                            <View
                              style={{
                                backgroundColor: COLORS.goldSoft,
                                borderWidth: 1,
                                borderColor: COLORS.goldBorder,
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 2,
                              }}
                            >
                              <Text style={{ fontSize: 9.5, fontWeight: '800', color: COLORS.goldDark }}>
                                {language === 'en' ? 'Save ETB 100' : '100 ብር ይቆጥቡ'}
                              </Text>
                            </View>
                          </View>
                          <TouchableOpacity
                            style={styles.pdpBundleBody}
                            activeOpacity={0.85}
                            onPress={() => setIncludeBundlePartner((prev) => !prev)}
                          >
                            <View
                              style={[
                                styles.pdpBundleCheck,
                                includeBundlePartner && { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
                              ]}
                            >
                              <Text style={{ color: COLORS.white, fontSize: 11, fontWeight: '800' }}>
                                {includeBundlePartner ? '✓' : ''}
                              </Text>
                            </View>
                            {partner.images?.[0] ? (
                              <Image
                                source={resolveImageSource(partner.images[0], apiBaseUrl)}
                                style={styles.pdpBundleThumb}
                                resizeMode="cover"
                              />
                            ) : null}
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }} numberOfLines={1}>
                                {language === 'en' ? partner.name : partner.nameAm}
                              </Text>
                              <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                                + ETB {partner.price.toLocaleString('en-US')}
                              </Text>
                            </View>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.pdpBundleBtn}
                            onPress={() => {
                              const okMain = addToCart(
                                selectedProduct,
                                selectedSize,
                                selectedColor,
                                1,
                              );
                              if (!okMain) return;
                              if (includeBundlePartner) {
                                const pVariant =
                                  (partner.variants ?? []).find((v) => v.stock > 0) ??
                                  partner.variants?.[0];
                                if (pVariant) {
                                  addToCart(partner, pVariant.size, pVariant.color, 1);
                                }
                              }
                              setBundleFeedback(
                                includeBundlePartner
                                  ? language === 'en'
                                    ? 'Bundle pair added to your bag!'
                                    : 'ሁለቱም ምርቶች ወደ ጋሪዎ ገብተዋል!'
                                  : language === 'en'
                                    ? 'Added item to bag!'
                                    : 'ወደ ጋሪዎ ተጨምሯል!',
                              );
                            }}
                          >
                            <Text style={styles.pdpBundleBtnText}>
                              {includeBundlePartner
                                ? language === 'en'
                                  ? `Add Both to Bag · ETB ${bundleTotal.toLocaleString('en-US')}`
                                  : `ሁለቱንም ጨምር · ETB ${bundleTotal.toLocaleString('en-US')}`
                                : language === 'en'
                                  ? `Add Item · ETB ${bundleTotal.toLocaleString('en-US')}`
                                  : `ይህን ጨምር · ETB ${bundleTotal.toLocaleString('en-US')}`}
                            </Text>
                          </TouchableOpacity>
                          {bundleFeedback ? (
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#1F7A4D', marginTop: 6 }}>
                              ✓ {bundleFeedback}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })()}

                    {((selectedVariant && selectedVariant.stock <= 0) ||
                      (selectedProduct.variants ?? []).reduce((s, v) => s + v.stock, 0) <= 0) && (
                      <View style={styles.waitlistNotifyBox}>
                        <Text style={styles.waitlistNotifyTitle}>
                          🔔 {language === 'en' ? 'Sold Out — Notify Me When Restocked' : 'አልቋል — ሲገባ አሳውቁኝ'}
                        </Text>
                        <Text style={styles.staffMeta}>
                          {language === 'en'
                            ? `Get alerted when ${selectedSize || 'your size'} / ${
                                getLocalizedColor(selectedProduct, selectedColor, language) || 'color'
                              } arrives.`
                            : 'ይህ መጠንና ቀለም ሲገባ ወዲያውኑ እናሳውቅዎታለን።'}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, alignItems: 'center' }}>
                          <TextInput
                            value={waitlistContact}
                            onChangeText={setWaitlistContact}
                            placeholder={
                              customerPhone ||
                              (language === 'en' ? 'Phone (+2519…) or email' : 'ስልክ ወይም ኢሜል')
                            }
                            placeholderTextColor={COLORS.muted}
                            style={[styles.inlineInput, { flex: 1, marginBottom: 0 }]}
                          />
                          <TouchableOpacity
                            style={styles.primarySmallButton}
                            onPress={() =>
                              void joinWaitlist(
                                selectedProduct,
                                selectedSize || 'Standard',
                                selectedColor || 'Default',
                                waitlistContact || customerPhone || currentUser?.identifier || '',
                              )
                            }
                          >
                            <Text style={styles.primarySmallButtonText}>
                              {language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {/* PDP 3 Tabs: Overview / Size & Fit Finder / Reviews */}
                    <View style={styles.pdpTabsBar}>
                      {(
                        [
                          { id: 'overview', label: language === 'en' ? 'Specs & Care' : 'ዝርዝር' },
                          { id: 'size-guide', label: language === 'en' ? 'Size & Fit Finder' : 'መጠን እና ልክ' },
                          {
                            id: 'reviews',
                            label: `${language === 'en' ? 'Reviews' : 'ግምገማ'} (${selectedProduct.reviews?.length ?? 0})`,
                          },
                        ] as const
                      ).map((tab) => (
                        <TouchableOpacity
                          key={tab.id}
                          onPress={() => setPdpTab(tab.id)}
                          style={[styles.pdpTabBtn, pdpTab === tab.id && styles.pdpTabBtnActive]}
                        >
                          <Text
                            style={[
                              styles.pdpTabText,
                              pdpTab === tab.id && styles.pdpTabTextActive,
                            ]}
                          >
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {pdpTab === 'overview' && (
                      <View style={styles.guidanceCard}>
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                          <View style={{ flex: 1, backgroundColor: COLORS.sand, padding: 8, borderRadius: 4, borderWidth: 1, borderColor: COLORS.line }}>
                            <Text style={{ fontSize: 9.5, fontWeight: '800', color: COLORS.muted, textTransform: 'uppercase' }}>
                              {language === 'en' ? 'Stretch Level' : 'መለጠጥ'}
                            </Text>
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.ink, marginTop: 2 }}>
                              {selectedProduct.category.toLowerCase().includes('jumpsuit') ||
                              selectedProduct.category.toLowerCase().includes('active')
                                ? language === 'en'
                                  ? 'High Stretch'
                                  : 'ከፍተኛ መለጠጥ'
                                : language === 'en'
                                  ? 'Comfort Stretch'
                                  : 'መካከለኛ መለጠጥ'}
                            </Text>
                          </View>
                          <View style={{ flex: 1, backgroundColor: COLORS.sand, padding: 8, borderRadius: 4, borderWidth: 1, borderColor: COLORS.line }}>
                            <Text style={{ fontSize: 9.5, fontWeight: '800', color: COLORS.muted, textTransform: 'uppercase' }}>
                              {language === 'en' ? 'Sheerness' : 'ግልጽነት'}
                            </Text>
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.ink, marginTop: 2 }}>
                              {language === 'en' ? '100% Non-Sheer' : '100% የማያሳይ'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.guidanceTitle}>{t.sizeGuidance}</Text>
                        <Text style={styles.detailNote}>
                          {language === 'en'
                            ? selectedProduct.sizeGuidance ?? t.sizeHelp
                            : selectedProduct.sizeGuidanceAm ?? t.sizeHelp}
                        </Text>
                        {selectedProduct.fabric ? (
                          <Text style={styles.detailNote}>🧵 {selectedProduct.fabric}</Text>
                        ) : null}
                        {selectedProduct.careInstructions ? (
                          <Text style={styles.detailNote}>🧼 {selectedProduct.careInstructions}</Text>
                        ) : null}
                        <Text style={styles.detailNote}>
                          {language === 'en'
                            ? '✓ 7-day Megenagna Boutique size exchange'
                            : '✓ በመገናኛ ሱቅ የ7 ቀን የመጠን መቀየሪያ'}
                        </Text>
                      </View>
                    )}

                    {pdpTab === 'size-guide' &&
                      (() => {
                        const opts = sizeOptions(selectedProduct);
                        const isShoe = selectedProduct.category.toLowerCase().includes('shoe');
                        const isKids = selectedProduct.department === 'Kids';
                        const isFreeSizeKemis = opts.includes('Free size');

                        const recSize = (() => {
                          if (isFreeSizeKemis) return 'Free size';
                          if (isShoe) {
                            const targetCm = Number(fitFootCm) || (isKids ? 20.0 : 24.5);
                            const chart = isKids
                              ? SIZE_GUIDE_CHARTS.kidsShoes
                              : SIZE_GUIDE_CHARTS.adultShoes;
                            let bestEu = chart[0].eu;
                            let minDiff = Infinity;
                            for (const row of chart) {
                              if (!opts.includes(row.eu)) continue;
                              const diff = Math.abs(Number(row.cm) - targetCm);
                              if (diff < minDiff) {
                                minDiff = diff;
                                bestEu = row.eu;
                              }
                            }
                            return opts.includes(bestEu) ? bestEu : opts[0];
                          }
                          if (isKids) {
                            const yrs = Number(fitChildAgeYrs) || 7;
                            let idealKid = '6Y';
                            if (yrs <= 3) idealKid = '2Y';
                            else if (yrs <= 5) idealKid = '4Y';
                            else if (yrs <= 7) idealKid = '6Y';
                            else if (yrs <= 9) idealKid = '8Y';
                            else if (yrs <= 11) idealKid = '10Y';
                            else idealKid = '12Y';
                            return opts.includes(idealKid)
                              ? idealKid
                              : opts[Math.floor(opts.length / 2)] ?? opts[0];
                          }
                          const h = Number(calcHeightCm) || 170;
                          const w = Number(calcWeightKg) || 65;
                          let score = (w - 50) * 0.6 + (h - 160) * 0.35;
                          if (calcFitPref === 'slim') score -= 4;
                          if (calcFitPref === 'relaxed') score += 5;
                          let ideal = 'M';
                          if (score < 8) ideal = opts.includes('S') ? 'S' : 'M';
                          else if (score < 16) ideal = 'M';
                          else if (score < 24) ideal = 'L';
                          else if (score < 32) ideal = 'XL';
                          else if (score < 40) ideal = 'XXL';
                          else ideal = opts.includes('3XL') ? '3XL' : 'XXL';
                          return opts.includes(ideal) ? ideal : opts[0];
                        })();

                        return (
                          <View style={styles.guidanceCard}>
                            <View
                              style={{
                                backgroundColor: COLORS.sand,
                                borderWidth: 1,
                                borderColor: COLORS.lineStrong,
                                borderRadius: 4,
                                padding: 10,
                                marginBottom: 12,
                              }}
                            >
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginBottom: 8,
                                }}
                              >
                                <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.ink }}>
                                  ✨ {language === 'en' ? 'Interactive Fit Finder' : 'የልክ አማካሪ'}
                                </Text>
                                <TouchableOpacity
                                  onPress={() => {
                                    if (recSize) {
                                      setSelectedSize(recSize);
                                      setPdpError(null);
                                    }
                                  }}
                                  style={{
                                    backgroundColor: COLORS.ink,
                                    paddingHorizontal: 9,
                                    paddingVertical: 4,
                                    borderRadius: 12,
                                  }}
                                >
                                  <Text style={{ color: COLORS.gold, fontSize: 10.5, fontWeight: '800' }}>
                                    {language === 'en'
                                      ? `Apply ${getLocalizedSize(recSize, language)}`
                                      : `${getLocalizedSize(recSize, language)} ይምረጡ`}
                                  </Text>
                                </TouchableOpacity>
                              </View>

                              {isFreeSizeKemis ? (
                                <Text style={{ fontSize: 11.5, color: COLORS.muted, lineHeight: 17 }}>
                                  {language === 'en'
                                    ? 'Tailored Free-Size drape fits EU 36–44 (88–112 cm bust) with adjustable sash belt.'
                                    : 'ነጻ መጠን ከEU 36–44 ለሚሆን ሁሉ ተስማሚ ሆኖ የተዘጋጀ።'}
                                </Text>
                              ) : isShoe ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                      {language === 'en' ? 'Foot Length (cm)' : 'የእግር ርዝመት (cm)'}
                                    </Text>
                                    <TextInput
                                      value={fitFootCm}
                                      onChangeText={setFitFootCm}
                                      keyboardType="numeric"
                                      style={[styles.inlineInput, { minHeight: 34, marginBottom: 0, textAlign: 'center' }]}
                                    />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                      {language === 'en' ? 'Best EU Size' : 'የሚመከር EU'}
                                    </Text>
                                    <Text style={{ fontSize: 14, fontWeight: '900', color: COLORS.ink, paddingTop: 6 }}>
                                      EU {recSize}
                                    </Text>
                                  </View>
                                </View>
                              ) : isKids ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                      {language === 'en' ? 'Child Age (Years)' : 'የልጁ ዕድሜ (ዓመት)'}
                                    </Text>
                                    <TextInput
                                      value={fitChildAgeYrs}
                                      onChangeText={setFitChildAgeYrs}
                                      keyboardType="numeric"
                                      style={[styles.inlineInput, { minHeight: 34, marginBottom: 0, textAlign: 'center' }]}
                                    />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                      {language === 'en' ? 'Recommended' : 'የሚመከር መጠን'}
                                    </Text>
                                    <Text style={{ fontSize: 14, fontWeight: '900', color: COLORS.ink, paddingTop: 6 }}>
                                      {recSize}
                                    </Text>
                                  </View>
                                </View>
                              ) : (
                                <>
                                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                                    <View style={{ flex: 1 }}>
                                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                        {language === 'en' ? 'Height (cm)' : 'ቁመት (cm)'}
                                      </Text>
                                      <TextInput
                                        value={calcHeightCm}
                                        onChangeText={setCalcHeightCm}
                                        keyboardType="numeric"
                                        style={[styles.inlineInput, { minHeight: 34, marginBottom: 0, textAlign: 'center' }]}
                                      />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '700', marginBottom: 3 }}>
                                        {language === 'en' ? 'Weight (kg)' : 'ክብደት (kg)'}
                                      </Text>
                                      <TextInput
                                        value={calcWeightKg}
                                        onChangeText={setCalcWeightKg}
                                        keyboardType="numeric"
                                        style={[styles.inlineInput, { minHeight: 34, marginBottom: 0, textAlign: 'center' }]}
                                      />
                                    </View>
                                  </View>
                                  <View style={{ flexDirection: 'row', gap: 6 }}>
                                    {(
                                      [
                                        { id: 'slim', label: language === 'en' ? 'Slim Fit' : 'ጠባብ ልክ' },
                                        { id: 'regular', label: language === 'en' ? 'Regular' : 'መደበኛ' },
                                        { id: 'relaxed', label: language === 'en' ? 'Relaxed' : 'ሰፊ ልክ' },
                                      ] as const
                                    ).map((fp) => (
                                      <TouchableOpacity
                                        key={fp.id}
                                        onPress={() => setCalcFitPref(fp.id)}
                                        style={[
                                          styles.miniChip,
                                          { flex: 1, justifyContent: 'center', marginRight: 0 },
                                          calcFitPref === fp.id && styles.miniChipActive,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.miniChipText,
                                            calcFitPref === fp.id && styles.miniChipTextActive,
                                          ]}
                                        >
                                          {fp.label}
                                        </Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                </>
                              )}
                            </View>

                            <View style={styles.filterPanelHead}>
                              <Text style={styles.guidanceTitle}>
                                {language === 'en' ? 'Belika Sizing Chart' : 'የቤሊካ የመጠን ሰንጠረዥ'}
                              </Text>
                              <View style={styles.langSwitch}>
                                {(['cm', 'in'] as const).map((u) => (
                                  <TouchableOpacity
                                    key={u}
                                    onPress={() => setSizeUnit(u)}
                                    style={[styles.langOption, sizeUnit === u && styles.langOptionActive]}
                                  >
                                    <Text style={[styles.languageText, sizeUnit === u && styles.languageTextActive]}>
                                      {u.toUpperCase()}
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            </View>

                            {isFreeSizeKemis
                              ? SIZE_GUIDE_CHARTS.freeSize.map((row) => (
                                  <View key={row.size} style={styles.summaryRow}>
                                    <Text style={styles.staffCardTitle}>
                                      {getLocalizedSize(row.size, language)}
                                    </Text>
                                    <Text style={styles.staffMeta}>
                                      {sizeUnit === 'cm'
                                        ? `Bust ${row.bustCm}cm · Waist ${row.waistCm}cm · Len ${row.drapeCm}cm`
                                        : `Bust ${convertCmTextToInches(row.bustCm)}in · Waist ${convertCmTextToInches(row.waistCm)}in · Len ${convertCmTextToInches(row.drapeCm)}in`}
                                    </Text>
                                  </View>
                                ))
                              : isShoe
                                ? (isKids
                                    ? SIZE_GUIDE_CHARTS.kidsShoes
                                    : SIZE_GUIDE_CHARTS.adultShoes
                                  ).map((row) => (
                                    <View key={row.eu} style={styles.summaryRow}>
                                      <Text style={styles.staffCardTitle}>EU {row.eu}</Text>
                                      <Text style={styles.staffMeta}>
                                        {sizeUnit === 'cm'
                                          ? `${row.cm} cm`
                                          : `${convertCmTextToInches(row.cm)} in`}{' '}
                                        · UK {row.uk} · US {row.us}
                                      </Text>
                                    </View>
                                  ))
                                : isKids
                                  ? SIZE_GUIDE_CHARTS.kidsApparel.map((row) => (
                                      <View key={row.size} style={styles.summaryRow}>
                                        <Text style={styles.staffCardTitle}>
                                          {row.size} ({row.age})
                                        </Text>
                                        <Text style={styles.staffMeta}>
                                          {sizeUnit === 'cm'
                                            ? `Ht ${row.heightCm}cm · Chest ${row.chestCm}cm · Waist ${row.waistCm}cm`
                                            : `Ht ${convertCmTextToInches(row.heightCm)}in · Chest ${convertCmTextToInches(row.chestCm)}in · Waist ${convertCmTextToInches(row.waistCm)}in`}
                                        </Text>
                                      </View>
                                    ))
                                  : SIZE_GUIDE_CHARTS.apparel.map((row) => (
                                      <View key={row.size} style={styles.summaryRow}>
                                        <Text style={styles.staffCardTitle}>{row.size}</Text>
                                        <Text style={styles.staffMeta}>
                                          {sizeUnit === 'cm'
                                            ? `Chest ${row.chestCm}cm · Waist ${row.waistCm}cm · Len ${row.lengthCm}cm`
                                            : `Chest ${convertCmTextToInches(row.chestCm)}in · Waist ${convertCmTextToInches(row.waistCm)}in · Len ${convertCmTextToInches(row.lengthCm)}in`}
                                        </Text>
                                      </View>
                                    ))}
                          </View>
                        );
                      })()}

                    {pdpTab === 'reviews' && (
                      <View style={styles.guidanceCard}>
                        <Text style={styles.guidanceTitle}>
                          {language === 'en' ? 'Customer Fit Feedback' : 'የደንበኞች አስተያየት'}
                        </Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                          {(
                            [
                              { id: 'all', label: t.all },
                              { id: 'true-to-size', label: language === 'en' ? 'True to Size' : 'ልክ ነው' },
                              { id: 'runs-small', label: language === 'en' ? 'Runs Small' : 'ጠባብ ነው' },
                              { id: 'runs-large', label: language === 'en' ? 'Runs Large' : 'ሰፊ ነው' },
                            ] as const
                          ).map((rf) => (
                            <TouchableOpacity
                              key={rf.id}
                              onPress={() => setReviewFilter(rf.id)}
                              style={[styles.miniChip, reviewFilter === rf.id && styles.miniChipActive]}
                            >
                              <Text
                                style={[
                                  styles.miniChipText,
                                  reviewFilter === rf.id && styles.miniChipTextActive,
                                ]}
                              >
                                {rf.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>

                        {(selectedProduct.reviews ?? [])
                          .filter((r) => reviewFilter === 'all' || r.fit === reviewFilter)
                          .map((r) => (
                            <View key={r.id} style={styles.reviewItemBox}>
                              <Text style={styles.staffCardTitle}>
                                {r.author} · {'★'.repeat(r.rating)} ·{' '}
                                {r.fit === 'true-to-size'
                                  ? language === 'en'
                                    ? 'True to Size'
                                    : 'ልክ ነው'
                                  : r.fit === 'runs-small'
                                    ? language === 'en'
                                      ? 'Runs Small'
                                      : 'ጠባብ ነው'
                                    : language === 'en'
                                      ? 'Runs Large'
                                      : 'ሰፊ ነው'}
                              </Text>
                              <Text style={styles.staffMeta}>{r.comment}</Text>
                            </View>
                          ))}

                        <TextInput
                          value={reviewAuthor}
                          onChangeText={setReviewAuthor}
                          placeholder={language === 'en' ? 'Your name' : 'ስምዎ'}
                          placeholderTextColor={COLORS.muted}
                          style={styles.formInput}
                        />
                        <TextInput
                          value={reviewComment}
                          onChangeText={setReviewComment}
                          placeholder={language === 'en' ? 'Share fit & fabric feedback…' : 'አስተያየት ይጻፉ…'}
                          placeholderTextColor={COLORS.muted}
                          style={styles.formInput}
                        />
                        <View style={styles.sizeRow}>
                          {(
                            [
                              { id: 'runs-small', label: language === 'en' ? 'Runs Small' : 'ጠባብ ነው' },
                              { id: 'true-to-size', label: language === 'en' ? 'True to Size' : 'ልክ ነው' },
                              { id: 'runs-large', label: language === 'en' ? 'Runs Large' : 'ሰፊ ነው' },
                            ] as const
                          ).map((fitOpt) => (
                            <TouchableOpacity
                              key={fitOpt.id}
                              onPress={() => setReviewFit(fitOpt.id)}
                              style={[styles.miniChip, reviewFit === fitOpt.id && styles.miniChipActive]}
                            >
                              <Text
                                style={[
                                  styles.miniChipText,
                                  reviewFit === fitOpt.id && styles.miniChipTextActive,
                                ]}
                              >
                                {fitOpt.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <TouchableOpacity style={styles.primarySmallButton} onPress={submitProductReview}>
                          <Text style={styles.primarySmallButtonText}>
                            {language === 'en' ? 'Post Review' : 'ግምገማ ላክ'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* You May Like This Similar Styles */}
                    {(() => {
                      const related = publishedProducts
                        .filter(
                          (cand) =>
                            cand.id !== selectedProduct.id &&
                            (cand.department === selectedProduct.department ||
                              cand.category === selectedProduct.category),
                        )
                        .slice(0, 6);
                      if (related.length === 0) return null;
                      return (
                        <View style={{ marginTop: 20 }}>
                          <Text style={styles.detailSizeLabel}>
                            {language === 'en' ? 'You May Like This' : 'ይህንን ሊወዱት ይችላሉ'}
                          </Text>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.featuredRow}
                          >
                            {related.map((rel) => (
                              <TouchableOpacity
                                key={`rel-${rel.id}`}
                                style={styles.featuredCard}
                                onPress={() => openProductDetails(rel)}
                              >
                                {rel.images?.[0] ? (
                                  <Image
                                    source={resolveImageSource(rel.images[0], apiBaseUrl)}
                                    style={styles.featuredImage}
                                    resizeMode="cover"
                                  />
                                ) : null}
                                <Text style={styles.featuredName} numberOfLines={1}>
                                  {language === 'en' ? rel.name : rel.nameAm}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 }}>
                                  <Text style={styles.featuredPrice}>
                                    ETB {rel.price.toLocaleString('en-US')}
                                  </Text>
                                  {rel.compareAtPrice && rel.compareAtPrice > rel.price ? (
                                    <Text style={[styles.strikePrice, { fontSize: 9.5 }]}>
                                      {rel.compareAtPrice.toLocaleString('en-US')}
                                    </Text>
                                  ) : null}
                                </View>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>
                      );
                    })()}

                    <ExpoProductRecommendations
                      apiBaseUrl={apiBaseUrl}
                      productId={selectedProduct.id}
                      language={language}
                      localProducts={products}
                      onOpenProductId={(pid) => {
                        const target = products.find((p) => p.id === pid);
                        if (target) openProductDetails(target);
                      }}
                    />
                  </ScrollView>

                  <View style={styles.detailFooter}>
                    <View>
                      <Text style={styles.detailFooterLabel}>{t.total}</Text>
                      <Text style={styles.detailFooterPrice}>
                        ETB {(selectedProduct.price * pdpQty).toLocaleString('en-US')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.detailAddButton, { backgroundColor: COLORS.forest }]}
                      onPress={() => {
                        if (
                          selectedProduct &&
                          addToCart(selectedProduct, selectedSize, selectedColor, pdpQty)
                        ) {
                          setSelectedProduct(null);
                          openCheckoutModal();
                        }
                      }}
                    >
                      <Text style={styles.detailAddButtonText} numberOfLines={1}>
                        {language === 'en'
                          ? `Buy Now · ETB ${(selectedProduct.price * pdpQty).toLocaleString('en-US')}`
                          : `አሁን ይዘዙ · ETB ${(selectedProduct.price * pdpQty).toLocaleString('en-US')}`}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.detailAddButton}
                      onPress={() => {
                        if (
                          selectedProduct &&
                          addToCart(selectedProduct, selectedSize, selectedColor, pdpQty)
                        ) {
                          setSelectedProduct(null);
                          setActiveTab('cart');
                        }
                      }}
                    >
                      <Text style={styles.detailAddButtonText} numberOfLines={1}>
                        {t.addToCart}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </GestureHandlerRootView>
        </Modal>
        )}

        {/* Two-Step Editorial Checkout Modal */}
        {showOrderRequest && (
        <Modal
          visible={showOrderRequest}
          animationType="slide"
          onRequestClose={() => setShowOrderRequest(false)}
        >
          <View style={styles.cartModalSafe}>
            <View style={styles.cartHeader}>
              <TouchableOpacity
                onPress={() => setShowOrderRequest(false)}
                style={styles.backButton}
              >
                <Text style={styles.backText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.cartHeaderTitle}>{t.orderRequest}</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowOrderRequest(false);
                  setShowSupportModal(true);
                }}
                style={styles.secondarySmallButton}
              >
                <Text style={styles.secondarySmallButtonText}>
                  {language === 'en' ? 'Help' : 'ድጋፍ'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Signed-In Banner or Auth Prompt */}
              {!currentUser ? (
                <TouchableOpacity
                  style={styles.authPromptBanner}
                  onPress={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                    setShowAuthModal(true);
                  }}
                >
                  <Text style={styles.authPromptTitle}>
                    {language === 'en'
                      ? 'Please Sign In or Create Account to Continue Checkout'
                      : 'ትዕዛዝ ለማስገባት እባክዎ ይግቡ ወይም መለያ ይፍጠሩ'}
                  </Text>
                  <Text style={styles.authPromptSub}>
                    {language === 'en'
                      ? 'Sign in to link your order, receive delivery updates, and view your tracking hub.'
                      : 'ትዕዛዝዎን ለመከታተል እና ማሻሻያዎችን ለማግኘት ይግቡ።'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.signedInBar}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.signedInText}>
                      ✓ {language === 'en' ? 'Signed in as' : 'ገብተዋል፦'} {currentUser.name}
                    </Text>
                    <Text style={styles.signedInSub}>
                      {customerName || currentUser.name} · {customerPhone || currentUser.phone || currentUser.identifier}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setIsEditingCheckoutContact((prev) => !prev)}
                    style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                  >
                    <Text style={styles.editContactLink}>
                      {isEditingCheckoutContact
                        ? (language === 'en' ? 'Done' : 'ተጠናቋል')
                        : (language === 'en' ? 'Edit Contact' : 'ቀይር')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Collapsible Bag Summary inside Checkout */}
              <View style={[styles.bagSummaryCard, { marginTop: 10 }]}>
                <TouchableOpacity
                  style={styles.bagSummaryHeader}
                  onPress={() => setIsBagSummaryExpanded((prev) => !prev)}
                  activeOpacity={0.85}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.bagSummaryTitle} numberOfLines={1}>
                      {language === 'en'
                        ? `Bag Summary (${cartCount} items) · ETB ${discountedSubtotal.toLocaleString('en-US')}`
                        : `የኪስ ቦርሳ (${cartCount} እቃዎች) · ETB ${discountedSubtotal.toLocaleString('en-US')}`}
                    </Text>
                  </View>
                  <Text style={styles.bagSummaryToggle}>
                    {isBagSummaryExpanded
                      ? (language === 'en' ? 'Hide ▴' : 'ደብቅ ▴')
                      : (language === 'en' ? 'Show / Edit ▾' : 'አሳይ ▾')}
                  </Text>
                </TouchableOpacity>
                {isBagSummaryExpanded && (
                  <View style={styles.bagSummaryBody}>
                    {cartItems.map((line) => {
                      const prod = products.find((p) => p.id === line.productId);
                      if (!prod) return null;
                      return (
                        <View key={`chk-bag-${line.id}`} style={styles.summaryRow}>
                          <Text style={styles.summaryItemText}>
                            {language === 'en' ? prod.name : prod.nameAm} ({line.size} · {line.color}) × {line.quantity}
                          </Text>
                          <Text style={styles.summaryItemPrice}>
                            ETB {(prod.price * line.quantity).toLocaleString('en-US')}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* 2-Step Navigation Tabs */}
              <View style={styles.checkoutStepBar}>
                <TouchableOpacity
                  style={[styles.checkoutStepTab, checkoutStep === 1 && styles.checkoutStepTabActive]}
                  onPress={() => setCheckoutStep(1)}
                >
                  <Text
                    style={[
                      styles.checkoutStepTabText,
                      checkoutStep === 1 && styles.checkoutStepTabTextActive,
                    ]}
                  >
                    {language === 'en' ? '1. Fulfillment & Address' : '1. አድራሻ እና ማድረሻ'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.checkoutStepTab, checkoutStep === 2 && styles.checkoutStepTabActive]}
                  onPress={() => setCheckoutStep(2)}
                >
                  <Text
                    style={[
                      styles.checkoutStepTabText,
                      checkoutStep === 2 && styles.checkoutStepTabTextActive,
                    ]}
                  >
                    {language === 'en' ? '2. Payment & Confirm' : '2. ክፍያ እና ማረጋገጫ'}
                  </Text>
                </TouchableOpacity>
              </View>

              {checkoutStep === 1 ? (
                <View style={{ marginTop: 12 }}>
                  {(isEditingCheckoutContact || !currentUser) && (
                    <View style={styles.deliveryBox}>
                      <Text style={styles.guidanceTitle}>
                        {language === 'en' ? 'Customer Contact' : 'የደንበኛ መረጃ'}
                      </Text>
                      <TextInput
                        value={customerName}
                        onChangeText={setCustomerName}
                        placeholder={t.customerName}
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />
                      <TextInput
                        value={customerPhone}
                        onChangeText={setCustomerPhone}
                        placeholder={t.customerPhone}
                        placeholderTextColor={COLORS.muted}
                        keyboardType="phone-pad"
                        style={styles.formInput}
                      />
                    </View>
                  )}

                  <Text style={styles.formLabel}>{t.fulfillment}</Text>
                  <View style={styles.sizeRow}>
                    {(['delivery', 'pickup'] as const).map((choice) => (
                      <TouchableOpacity
                        key={choice}
                        onPress={() => setFulfillment(choice)}
                        style={[styles.sizeChip, { flex: 1, alignItems: 'center' }, fulfillment === choice && styles.sizeChipActive]}
                      >
                        <Text
                          style={[
                            styles.sizeChipText,
                            fulfillment === choice && styles.sizeChipTextActive,
                          ]}
                        >
                          {choice === 'pickup'
                            ? (language === 'en' ? 'Store Pickup' : 'በሱቅ መውሰጃ')
                            : (language === 'en' ? 'Delivery' : 'ማድረሻ')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {fulfillment === 'pickup' && (
                    <View style={styles.deliveryBox}>
                      <Text style={styles.guidanceTitle}>
                        {language === 'en' ? 'Selected Branch for Pickup' : 'ለመውሰድ የተመረጠው ቅርንጫፍ'}
                      </Text>
                      <View style={styles.pickupBranchCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.staffCardTitle}>
                              {language === 'en' ? checkoutBranchInfo.title : checkoutBranchInfo.titleAm}
                            </Text>
                            <Text style={styles.staffMeta}>
                              {checkoutBranchInfo.address || checkoutBranchInfo.landmark}
                            </Text>
                          </View>
                          <View style={styles.activeGreenTag}>
                            <Text style={styles.activeGreenTagText}>Active</Text>
                          </View>
                        </View>
                        <Text style={[styles.staffMeta, { marginTop: 8, color: COLORS.ink, fontWeight: '700' }]}>
                          Branch Phone: {checkoutBranchInfo.salesPhone || checkoutBranchInfo.supportPhone}
                        </Text>
                      </View>
                    </View>
                  )}

                  {fulfillment === 'delivery' && (
                    <View style={styles.deliveryBox}>
                      {savedAddresses.length > 0 && (
                        <View style={{ marginBottom: 10 }}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.ink, marginBottom: 6 }}>
                            {language === 'en' ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች'}
                          </Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              {savedAddresses.map((addr) => {
                                const isActive =
                                  deliveryAddress.trim().toLowerCase() === addr.address.trim().toLowerCase() &&
                                  deliveryCity.trim().toLowerCase() === addr.city.trim().toLowerCase();
                                return (
                                  <TouchableOpacity
                                    key={addr.id}
                                    onPress={() => applySavedAddressToCheckout(addr, false)}
                                    style={{
                                      paddingHorizontal: 10,
                                      paddingVertical: 8,
                                      backgroundColor: isActive ? COLORS.ink : COLORS.white,
                                      borderWidth: 1,
                                      borderColor: isActive ? COLORS.ink : COLORS.line,
                                      maxWidth: 210,
                                    }}
                                  >
                                    <Text
                                      numberOfLines={1}
                                      style={{
                                        fontSize: 11,
                                        fontWeight: '800',
                                        color: isActive ? COLORS.white : COLORS.ink,
                                      }}
                                    >
                                      {addr.label}
                                      {addr.isDefault ? (language === 'en' ? ' · Default' : ' · ዋና') : ''}
                                    </Text>
                                    <Text
                                      numberOfLines={1}
                                      style={{
                                        fontSize: 10,
                                        color: isActive ? '#E4E4E7' : COLORS.muted,
                                        marginTop: 2,
                                      }}
                                    >
                                      {addr.city}
                                      {addr.subcity ? `, ${addr.subcity}` : ''} — {addr.address}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          </ScrollView>
                        </View>
                      )}
                      {/* Hidden-Map Location Search Bar + Use GPS */}
                      <Text style={styles.guidanceTitle}>
                        {language === 'en'
                          ? 'Search Neighborhood, Condominium, or Landmark'
                          : 'አካባቢ፣ ኮንዶሚኒየም ወይም መለያ ምልክት ፈልግ'}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
                        <View style={{ flex: 1, position: 'relative' }}>
                          <TextInput
                            value={locationSearchInput}
                            onChangeText={(txt) => {
                              setLocationSearchInput(txt);
                              setShowPlaceSuggestions(true);
                            }}
                            onFocus={() => {
                              if (locationSearchInput.trim().length >= 2 || placeSuggestions.length > 0) {
                                setShowPlaceSuggestions(true);
                              }
                            }}
                            placeholder={
                              language === 'en'
                                ? 'Search neighborhood or building...'
                                : 'አካባቢ ወይም ህንፃ ይፈልጉ...'
                            }
                            placeholderTextColor={COLORS.muted}
                            style={[styles.formInput, { marginTop: 0 }]}
                          />
                          {isSearchingPlaces && (
                            <Text style={styles.searchingPlacesDot}>...</Text>
                          )}
                        </View>
                        <TouchableOpacity
                          style={[styles.useGpsBtn, gpsLoading && { opacity: 0.6 }]}
                          onPress={shareMyCurrentLocation}
                          disabled={gpsLoading}
                        >
                          <Text style={styles.useGpsBtnText}>
                            {gpsLoading
                              ? (language === 'en' ? 'Locating…' : 'በመፈለግ…')
                              : 'Use GPS'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Dropdown Predictions */}
                      {showPlaceSuggestions && placeSuggestions.length > 0 && (
                        <View style={styles.placesDropdownCard}>
                          {placeSuggestions.map((item, idx) => (
                            <TouchableOpacity
                              key={`${item.description}-${idx}`}
                              style={[
                                styles.placesDropdownRow,
                                idx === placeSuggestions.length - 1 && { borderBottomWidth: 0 },
                              ]}
                              onPress={() => void handleSelectPlaceSuggestion(item)}
                            >
                              <Text style={styles.placesDropdownMain}>
                                {item.mainText || item.description}
                              </Text>
                              {item.secondaryText ? (
                                <Text style={styles.placesDropdownSub} numberOfLines={1}>
                                  {item.secondaryText}
                                </Text>
                              ) : null}
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}

                      {/* Green Location Confirmation Strip + Collapsible Map Pin */}
                      {confirmedLocationInfo && (
                        <View style={styles.confirmedLocationStrip}>
                          <Text style={styles.confirmedLocationArea} numberOfLines={1}>
                            ✓ {confirmedLocationInfo.area}
                          </Text>
                          <Text style={styles.confirmedLocationFee}>
                            {confirmedLocationInfo.fee === 0
                              ? (language === 'en' ? 'Delivery: Free' : 'ማድረሻ፡ ነፃ')
                              : confirmedLocationInfo.isExact
                                ? `${language === 'en' ? 'Fee' : 'ክፍያ'}: ETB ${confirmedLocationInfo.fee.toLocaleString('en-US')}`
                                : `${language === 'en' ? 'Est.' : 'ግምታዊ'}: ETB ${confirmedLocationInfo.fee.toLocaleString('en-US')}`}
                          </Text>
                        </View>
                      )}

                      {deliveryCoords && (
                        <View
                          style={{
                            marginTop: 8,
                            borderWidth: 1,
                            borderColor: COLORS.line,
                            borderRadius: 10,
                            backgroundColor: COLORS.sand,
                            padding: 9,
                            gap: 6,
                          }}
                        >
                          <TouchableOpacity
                            onPress={() => setShowCheckoutMapPin((prev) => !prev)}
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.ink, flex: 1 }}>
                              {showCheckoutMapPin
                                ? (language === 'en' ? '▾ Hide Delivery Pin Details' : '▾ የካርታ ዝርዝር ደብቅ')
                                : (language === 'en' ? '▸ Expand Map Pin Details' : '▸ የካርታ ፒን ይመልከቱ')}
                            </Text>
                            <Text style={{ fontSize: 10.5, fontWeight: '700', color: COLORS.forest }}>
                              {deliveryDistanceKm !== undefined ? `${deliveryDistanceKm.toFixed(1)} km` : 'GPS'}
                            </Text>
                          </TouchableOpacity>
                          {showCheckoutMapPin && (
                            <View style={{ gap: 6, paddingTop: 4 }}>
                              <Text style={{ fontSize: 11, color: COLORS.muted }}>
                                {language === 'en' ? 'Coordinates:' : 'መጋጠሚያ፡'} {deliveryCoords.lat.toFixed(5)}, {deliveryCoords.lng.toFixed(5)}
                              </Text>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                <TouchableOpacity
                                  onPress={() =>
                                    void openExternalUrl(
                                      `https://www.google.com/maps/search/?api=1&query=${deliveryCoords.lat},${deliveryCoords.lng}`,
                                      'Google Maps',
                                    )
                                  }
                                  style={styles.secondarySmallButton}
                                >
                                  <Text style={styles.secondarySmallButtonText}>
                                    {language === 'en' ? 'Open in Google Maps ↗' : 'በGoogle Maps ክፈት ↗'}
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  onPress={() => void shareMyCurrentLocation()}
                                  disabled={gpsLoading}
                                  style={styles.secondarySmallButton}
                                >
                                  <Text style={styles.secondarySmallButtonText}>
                                    {gpsLoading
                                      ? (language === 'en' ? 'Updating…' : 'በማደስ ላይ…')
                                      : (language === 'en' ? '↻ Refresh GPS Pin' : '↻ GPS አድስ')}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          )}
                        </View>
                      )}

                      {/* Addis Presets */}
                      <Text style={[styles.filterSubLabel, { marginTop: 10 }]}>
                        {language === 'en' ? 'Quick Area & Condominium Presets' : 'ቀልጣፋ አካባቢዎች እና ኮንዶሚኒየሞች'}
                      </Text>
                      <View style={styles.presetChipsWrap}>
                        {ADDIS_PRESETS.map((preset) => (
                          <TouchableOpacity
                            key={preset.label}
                            onPress={() => handleSelectPresetChip(preset)}
                            style={styles.presetChipBtn}
                          >
                            <Text style={styles.presetChipText}>+ {preset.label}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {/* Addis vs Regional Switch */}
                      <View style={[styles.sizeRow, { marginTop: 10 }]}>
                        <TouchableOpacity
                          onPress={() => {
                            setDeliveryCity('Addis Ababa');
                            setEstimatedDeliveryFee(140);
                          }}
                          style={[styles.miniChip, deliveryCity === 'Addis Ababa' && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, deliveryCity === 'Addis Ababa' && styles.miniChipTextActive]}>
                            Addis Ababa
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            setDeliveryCity('Adama / Nazret');
                            setEstimatedDeliveryFee(380);
                            setDeliveryProvider('regional-parcel');
                          }}
                          style={[styles.miniChip, deliveryCity !== 'Addis Ababa' && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, deliveryCity !== 'Addis Ababa' && styles.miniChipTextActive]}>
                            {language === 'en' ? 'Outside Addis / Region' : 'ከአዲስ አበባ ውጭ'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {deliveryCity === 'Addis Ababa' ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                          {ADDIS_SUBCITIES.map((sub) => {
                            const lbl = language === 'en' ? sub.en : sub.am;
                            const active = deliverySubcity === lbl || deliveryZone === lbl;
                            return (
                              <TouchableOpacity
                                key={sub.id}
                                onPress={() => selectAddisSubcity(sub)}
                                style={[styles.miniChip, active && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                                  {lbl} (ETB {sub.feeEtb})
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      ) : (
                        <>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                            {ETHIOPIA_REGIONAL_CITIES.map((rc) => {
                              const lbl = language === 'en' ? rc.en : rc.am;
                              const active = deliveryCity === lbl || (rc.id === 'other-city' && deliveryCity === 'Other');
                              return (
                                <TouchableOpacity
                                  key={rc.id}
                                  onPress={() => selectRegionalCity(rc)}
                                  style={[styles.miniChip, active && styles.miniChipActive]}
                                >
                                  <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                                    {lbl} (ETB {rc.feeEtb})
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                          {deliveryCity === 'Other' && (
                            <TextInput
                              value={customCityInput}
                              onChangeText={setCustomCityInput}
                              placeholder={language === 'en' ? 'Enter your city name' : 'የከተማ ስም ያስገቡ'}
                              placeholderTextColor={COLORS.muted}
                              style={styles.formInput}
                            />
                          )}
                        </>
                      )}

                      <Text style={[styles.filterSubLabel, { marginTop: 10 }]}>
                        {language === 'en' ? 'Delivery Partner' : 'የማድረስ አገልግሎት'}
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                        {DELIVERY_PROVIDERS.map((dp) => (
                          <TouchableOpacity
                            key={dp.id}
                            onPress={() => setDeliveryProvider(dp.id)}
                            style={[styles.miniChip, deliveryProvider === dp.id && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, deliveryProvider === dp.id && styles.miniChipTextActive]}>
                              {language === 'en' ? dp.en : dp.am}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>

                      <TextInput
                        value={deliveryAddress}
                        onChangeText={setDeliveryAddress}
                        placeholder={t.deliveryAddress}
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />
                      <TextInput
                        value={deliveryLandmark}
                        onChangeText={setDeliveryLandmark}
                        placeholder={t.deliveryLandmark}
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      {/* Collapsible International / Other Country Section */}
                      <View style={styles.internationalDivider}>
                        <TouchableOpacity
                          onPress={() => setShowInternationalDelivery((prev) => !prev)}
                          style={{ paddingVertical: 6 }}
                        >
                          <Text style={styles.internationalToggleText}>
                            {showInternationalDelivery ? '▾ ' : '▸ '}
                            {language === 'en'
                              ? 'Deliver Outside Ethiopia / Other Country'
                              : 'ከኢትዮጵያ ውጭ / ሌላ ሀገር ማድረስ'}
                          </Text>
                        </TouchableOpacity>
                        {showInternationalDelivery && (
                          <View style={styles.internationalCard}>
                            <Text style={styles.filterSubLabel}>
                              {language === 'en' ? 'Destination Country' : 'ሀገር'}
                            </Text>
                            <View style={styles.presetChipsWrap}>
                              {[
                                { code: 'US', label: 'United States' },
                                { code: 'CA', label: 'Canada' },
                                { code: 'GB', label: 'UK' },
                                { code: 'AE', label: 'UAE / Dubai' },
                                { code: 'OTHER', label: 'Other' },
                              ].map((c) => (
                                <TouchableOpacity
                                  key={c.code}
                                  onPress={() => setInternationalCountry(c.code)}
                                  style={[
                                    styles.miniChip,
                                    internationalCountry === c.code && styles.miniChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.miniChipText,
                                      internationalCountry === c.code && styles.miniChipTextActive,
                                    ]}
                                  >
                                    {c.label}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                            <TextInput
                              value={internationalAddress}
                              onChangeText={(txt) => {
                                setInternationalAddress(txt);
                                setDeliveryCity(`International (${internationalCountry})`);
                                setDeliveryAddress(txt);
                              }}
                              placeholder="City, State, Zip Code, Country"
                              placeholderTextColor={COLORS.muted}
                              style={styles.formInput}
                            />
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryButton, !currentUser && { opacity: 0.7 }]}
                    onPress={() => {
                      if (!currentUser) {
                        setAuthMode('signin');
                        setAuthError(null);
                        setShowAuthModal(true);
                        return;
                      }
                      setCheckoutStep(2);
                    }}
                  >
                    <Text style={styles.primaryButtonText}>
                      {language === 'en' ? 'Continue to Payment ›' : 'ወደ ክፍያ ቀጥል ›'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ marginTop: 12 }}>
                  {/* Compact Step 1 Summary Strip */}
                  <View style={styles.step1SummaryStrip}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.staffCardTitle} numberOfLines={1}>
                        {customerName || (language === 'en' ? 'Customer details pending' : 'ስም ያስገቡ')}
                        {customerPhone ? ` · ${customerPhone}` : ''}
                      </Text>
                      <Text style={styles.staffMeta} numberOfLines={2}>
                        {fulfillment === 'pickup'
                          ? `${language === 'en' ? 'Store Pickup' : 'በሱቅ መውሰጃ'} · ${checkoutBranchInfo.title}`
                          : `${deliveryCity}${deliverySubcity ? ` (${deliverySubcity})` : ''} · ${deliveryAddress || (language === 'en' ? 'Address pending' : 'አድራሻ ያስገቡ')}`}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setCheckoutStep(1)}>
                      <Text style={styles.editContactLink}>
                        {language === 'en' ? 'Edit' : 'አስተካክል'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Visual Payment Checklist Cards */}
                  <Text style={styles.formLabel}>
                    {language === 'en' ? 'Payment Method' : 'የመክፈያ ዘዴ'}
                  </Text>
                  {(() => {
                    const activeMethods = getActivePaymentMethods(checkoutBranchInfo, language, chapaConfigured);
                    const chosenPm = activeMethods.find((m) => m.id === paymentMethod) ?? activeMethods[0];
                    return (
                      <>
                        <View style={styles.paymentCardsGrid}>
                          {activeMethods.map((pm) => {
                            const active = paymentMethod === pm.id;
                            return (
                              <TouchableOpacity
                                key={pm.id}
                                onPress={() => setPaymentMethod(pm.id)}
                                style={[styles.paymentMethodCard, active && styles.paymentMethodCardActive]}
                                activeOpacity={0.85}
                              >
                                <View
                                  style={[
                                    styles.paymentBrandBadge,
                                    { backgroundColor: pm.badgeBg, borderColor: pm.badgeAccent },
                                  ]}
                                >
                                  {pm.customLogoUrl ? (
                                    <Image
                                      source={resolveImageSource(pm.customLogoUrl, apiBaseUrl)}
                                      style={{ width: '100%', height: '100%' }}
                                      resizeMode="contain"
                                    />
                                  ) : (
                                    <>
                                      <Text style={styles.paymentBadgeCode} numberOfLines={1}>
                                        {pm.badgeLabel}
                                      </Text>
                                      <Text style={[styles.paymentBadgeSub, { color: pm.badgeAccent }]}>
                                        {pm.badgeSublabel}
                                      </Text>
                                    </>
                                  )}
                                </View>
                                <Text
                                  style={[
                                    styles.paymentMethodCardLabel,
                                    active && { color: COLORS.white },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {pm.shortLabel}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        {chosenPm &&
                          chosenPm.id !== 'cod' &&
                          (chosenPm.account || chosenPm.id === 'chapa') && (
                            <View style={styles.deliveryBox}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                  <View
                                    style={[
                                      styles.paymentBrandBadgeSm,
                                      { backgroundColor: chosenPm.badgeBg, borderColor: chosenPm.badgeAccent },
                                    ]}
                                  >
                                    <Text style={styles.paymentBadgeCodeSm} numberOfLines={1}>
                                      {chosenPm.badgeLabel}
                                    </Text>
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.guidanceTitle}>
                                      {chosenPm.id === 'chapa'
                                        ? (language === 'en' ? 'Chapa Live Verification' : 'ቻፓ ቀጥታ ማረጋገጫ')
                                        : chosenPm.label}
                                    </Text>
                                    {chosenPm.account ? (
                                      <Text style={styles.accountDetailLine} selectable>
                                        Account #: <Text style={{ fontWeight: '900', color: COLORS.ink }}>{chosenPm.account}</Text>
                                      </Text>
                                    ) : null}
                                    {chosenPm.accountName ? (
                                      <Text style={styles.accountDetailLine} selectable>
                                        Account Name: <Text style={{ fontWeight: '800', color: COLORS.ink }}>{chosenPm.accountName}</Text>
                                      </Text>
                                    ) : null}
                                  </View>
                                </View>
                                {chosenPm.account ? (
                                  <TouchableOpacity
                                    style={styles.copyAccountBtn}
                                    onPress={() => void copyPaymentAccount(chosenPm.account, chosenPm.id)}
                                  >
                                    <Text style={styles.copyAccountBtnText}>
                                      {copiedPaymentKey === chosenPm.id ? 'Copied ✓' : 'Copy'}
                                    </Text>
                                  </TouchableOpacity>
                                ) : null}
                              </View>

                              {chosenPm.id === 'chapa' && (
                                <TouchableOpacity
                                  style={[styles.primarySmallButton, { marginTop: 10, backgroundColor: '#1F7A4D' }]}
                                  disabled={chapaInitializing}
                                  onPress={() => void launchChapaCheckout()}
                                >
                                  <Text style={styles.primarySmallButtonText}>
                                    {chapaInitializing
                                      ? (language === 'en' ? 'Opening Chapa...' : 'ቻፓ በመክፈት ላይ...')
                                      : (language === 'en' ? 'Pay with Chapa (Telebirr / CBE / Cards)' : 'በቻፓ ይክፈሉ')}
                                  </Text>
                                </TouchableOpacity>
                              )}

                              <TextInput
                                value={paymentReference}
                                onChangeText={(txt) => {
                                  setPaymentReference(txt);
                                  setPaymentVerifyFeedback(null);
                                }}
                                placeholder={
                                  language === 'en'
                                    ? 'Transfer / FT Reference ID (e.g. FT24...)'
                                    : 'የክፍያ ማረጋገጫ ቁጥር (ለምሳሌ FT24...)'
                                }
                                placeholderTextColor={COLORS.muted}
                                style={styles.formInput}
                              />
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
                                <TouchableOpacity
                                  style={[styles.secondarySmallButton, { flex: 1 }]}
                                  onPress={() => void pickPaymentProofImage()}
                                >
                                  <Text style={styles.secondarySmallButtonText}>
                                    {paymentProofImage
                                      ? (language === 'en' ? 'Change Screenshot' : 'ፎቶ ቀይር')
                                      : (language === 'en' ? 'Attach Screenshot' : 'ፎቶ አያይዝ')}
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.primarySmallButton, { flex: 1 }]}
                                  disabled={paymentVerifyChecking}
                                  onPress={() => void verifyExpoPaymentReference()}
                                >
                                  <Text style={styles.primarySmallButtonText}>
                                    {paymentVerifyChecking
                                      ? (language === 'en' ? 'Checking...' : 'በማረጋገጥ ላይ...')
                                      : (language === 'en' ? 'Check Reference' : 'ቁጥር አረጋግጥ')}
                                  </Text>
                                </TouchableOpacity>
                                {paymentProofImage && (
                                  <TouchableOpacity onPress={() => setPaymentProofImage(undefined)}>
                                    <Text style={styles.removeText}>✕</Text>
                                  </TouchableOpacity>
                                )}
                              </View>
                              {paymentVerifyFeedback && (
                                <Text
                                  style={[
                                    styles.serverStatusText,
                                    {
                                      marginTop: 8,
                                      color:
                                        paymentVerifyFeedback.status === 'verified'
                                          ? '#1F7A4D'
                                          : paymentVerifyFeedback.status === 'pending'
                                            ? '#92400E'
                                            : '#B91C1C',
                                    },
                                  ]}
                                >
                                  {paymentVerifyFeedback.message}
                                </Text>
                              )}
                              {paymentProofImage && (
                                <Image
                                  source={{ uri: paymentProofImage }}
                                  style={styles.proofPreviewThumb}
                                  resizeMode="cover"
                                />
                              )}
                            </View>
                          )}
                      </>
                    );
                  })()}

                  {/* Order Summary */}
                  <View style={styles.summaryCard}>
                    <Text style={styles.summaryTitle}>{t.orderSummary}</Text>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryItemText}>{t.subtotal}</Text>
                      <Text style={styles.summaryItemPrice}>
                        ETB {cartSubtotal.toLocaleString('en-US')}
                      </Text>
                    </View>
                    {promoDiscountAmount > 0 && (
                      <View style={styles.summaryRow}>
                        <Text style={[styles.summaryItemText, { color: COLORS.terracotta }]}>
                          Promo ({appliedPromoCode})
                        </Text>
                        <Text style={[styles.summaryItemPrice, { color: COLORS.terracotta }]}>
                          −ETB {promoDiscountAmount.toLocaleString('en-US')}
                        </Text>
                      </View>
                    )}
                    {fulfillment === 'delivery' && (
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryItemText}>
                          {deliveryProvider.toUpperCase()} {deliveryZone ? `(${deliveryZone})` : ''}
                        </Text>
                        <Text style={styles.summaryItemPrice}>
                          {effectiveDeliveryFee === 0 ? 'FREE' : `ETB ${effectiveDeliveryFee.toLocaleString('en-US')}`}
                        </Text>
                      </View>
                    )}
                    <View style={styles.summaryTotalRow}>
                      <Text style={styles.cartSubtotalLabel}>{t.total}</Text>
                      <Text style={styles.cartSubtotalValue}>
                        ETB {orderTotal.toLocaleString('en-US')}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryButton, submittingOrder && { opacity: 0.6 }]}
                    disabled={submittingOrder}
                    onPress={() => void requestOrder()}
                  >
                    <Text style={styles.primaryButtonText}>
                      {submittingOrder
                        ? (language === 'en' ? 'Submitting Order...' : 'ትዕዛዝ በመላክ ላይ...')
                        : t.submitRequest}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.checkoutNote}>{t.checkoutLater}</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </Modal>
        )}

        {/* Order Receipt & 4-Step Tracking Modal */}
        {trackingOrder !== null && (
        <Modal
          visible={trackingOrder !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setTrackingOrder(null)}
        >
          <View style={styles.sheetOverlay}>
            <View style={styles.cameraSheetCard}>
              {trackingOrder && (
                <>
                  <View style={styles.cameraSheetHeader}>
                    <View style={styles.cameraSheetHeaderLeft}>
                      <View style={styles.cameraBadgeIcon}>
                        <BoutiquePackageIcon color={COLORS.white} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cameraSheetTitle}>
                          {language === 'en' ? 'Order Status & Tracking' : 'የትዕዛዝ ሁኔታ እና ክትትል'}
                        </Text>
                        <Text style={styles.cameraSheetSubtitle}>
                          {language === 'en'
                            ? `Live order tracker for ${trackingOrder.id}`
                            : `ወቅታዊ የትዕዛዝ ሁኔታ ለ${trackingOrder.id}`}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => setTrackingOrder(null)}
                      style={styles.sheetCloseButton}
                    >
                      <Text style={styles.sheetCloseText}>×</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    style={{ maxHeight: Dimensions.get('window').height * 0.75 }}
                    contentContainerStyle={{ padding: 16 }}
                    keyboardShouldPersistTaps="handled"
                  >
                    <View style={styles.guidanceCard}>
                      <Text style={styles.detailEyebrow}>{trackingOrder.id}</Text>
                      <Text style={styles.detailName}>
                        ETB {trackingOrder.total.toLocaleString('en-US')}
                      </Text>
                      <Text style={styles.staffMeta}>
                        {trackingOrder.customerName} · {trackingOrder.customerPhone}
                      </Text>
                      {trackingOrder.deliveryCity && (
                        <Text style={styles.staffMeta}>
                          {trackingOrder.deliveryProvider?.toUpperCase() ?? 'DELIVERY'} ·{' '}
                          {trackingOrder.deliverySubcity
                            ? `${trackingOrder.deliverySubcity}, `
                            : ''}
                          {trackingOrder.deliveryCity}
                        </Text>
                      )}
                      {trackingOrder.paymentMethod && (
                        <Text style={styles.staffMeta}>
                          Payment: {formatPaymentMethodLabel(trackingOrder.paymentMethod, language)}
                          {trackingOrder.paymentReference ? ` (${trackingOrder.paymentReference})` : ''}
                        </Text>
                      )}
                      {trackingOrder.paymentProofImage && (
                        <Image
                          source={{ uri: trackingOrder.paymentProofImage }}
                          style={styles.proofPreviewThumb}
                          resizeMode="cover"
                        />
                      )}

                      <View style={styles.trackerStepsWrap}>
                        {(['requested', 'confirmed', 'out-for-delivery', 'completed'] as const).map(
                          (step, idx) => {
                            const orderRank =
                              trackingOrder.status === 'cancelled'
                                ? -1
                                : ['requested', 'confirmed', 'out-for-delivery', 'completed'].indexOf(
                                    trackingOrder.status,
                                  );
                            const done = orderRank >= idx;
                            const isCurrent =
                              trackingOrder.status !== 'cancelled' &&
                              trackingOrder.status !== 'completed' &&
                              orderRank === idx;
                            const stepLabel =
                              step === 'requested'
                                ? t.requested
                                : step === 'confirmed'
                                  ? t.confirmed
                                  : step === 'out-for-delivery'
                                    ? t.outForDelivery
                                    : t.completed;
                            return (
                              <TrackerStepRow
                                key={step}
                                label={stepLabel}
                                done={done}
                                isCurrent={isCurrent}
                              />
                            );
                          },
                        )}
                      </View>

                      {trackingOrder.status === 'out-for-delivery' &&
                        trackingOrder.deliveryPinRequired &&
                        trackingOrder.deliveryPin && (
                          <View
                            style={{
                              marginTop: 12,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: '#D9741F',
                              backgroundColor: '#FAF8F5',
                              padding: 12,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#D9741F' }}>
                                {language === 'en' ? 'Delivery Confirmation PIN' : 'የርክክብ ማረጋገጫ ፒን'}
                              </Text>
                              <Text style={{ fontSize: 11, color: '#52525B', marginTop: 2 }}>
                                {language === 'en'
                                  ? 'Share this code with the rider upon handoff.'
                                  : 'ዕቃዎን ሲረከቡ ይህን ኮድ ለአድራሹ ይስጡ።'}
                              </Text>
                            </View>
                            <View
                              style={{
                                backgroundColor: '#24242C',
                                borderRadius: 8,
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                              }}
                            >
                              <Text
                                style={{
                                  color: '#FFFFFF',
                                  fontSize: 16,
                                  fontWeight: '800',
                                  letterSpacing: 3,
                                }}
                              >
                                {trackingOrder.deliveryPin}
                              </Text>
                            </View>
                          </View>
                        )}

                      <ExpoOrderTimeline
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        orderId={trackingOrder.id}
                        language={language}
                      />

                      <View style={[styles.staffActions, { marginTop: 14, flexWrap: 'wrap' }]}>
                        {(trackingOrder.status === 'requested' || trackingOrder.status === 'confirmed') && (
                          <TouchableOpacity
                            style={styles.secondarySmallButton}
                            onPress={() => void cancelCustomerOrder(trackingOrder.id)}
                          >
                            <Text style={[styles.secondarySmallButtonText, { color: '#B91C1C' }]}>
                              ✕ {language === 'en' ? 'Cancel Order' : 'ትዕዛዝ ሰርዝ'}
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.primarySmallButton}
                          onPress={() => {
                            setSupportOrderId(trackingOrder.id);
                            setSupportTopic('Order & Payment');
                            setSupportFeedback(null);
                            setTrackingOrder(null);
                            setShowSupportModal(true);
                          }}
                        >
                          <Text style={styles.primarySmallButtonText}>
                            💬 {language === 'en' ? 'Message Support' : 'የደንበኞች ድጋፍ'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondarySmallButton}
                          onPress={() =>
                            void openExternalUrl(
                              `tel:${branches.Women.supportPhone.replace(/\s+/g, '')}`,
                              'Support Call',
                            )
                          }
                        >
                          <Text style={styles.secondarySmallButtonText}>
                            📞 {language === 'en' ? 'Call Support' : 'ይደውሉ'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <CustomerReturnsSection
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        language={language}
                        orders={[trackingOrder]}
                        products={products}
                        focusOrder={trackingOrder}
                        onRequireAuth={() => {
                          setTrackingOrder(null);
                          setShowAuthModal(true);
                        }}
                      />
                    </View>
                  </ScrollView>
                </>
              )}
            </View>
          </View>
        </Modal>
        )}

        {/* Role-Based Account Auth Modal (Customer / Merchant / Owner) */}
        {showAuthModal && (
        <Modal
          visible={showAuthModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAuthModal(false)}
        >
          {currentUser ? (() => {
            const isEn = language === 'en';
            const topInset = Platform.OS === 'ios' ? 48 : (StatusBar.currentHeight || 24) + 8;
            const userPhoneDigits = (currentUser.phone || currentUser.identifier)
              .replace(/\D/g, '')
              .slice(-9);
            const hubOrders = (
              isStaffUser
                ? orders
                : orders.filter((o) => {
                    if (o.userId && o.userId === currentUser.id) return true;
                    if (userPhoneDigits.length >= 9) {
                      const ordDigits = (o.customerPhone || '').replace(/\D/g, '').slice(-9);
                      if (ordDigits.length >= 9 && ordDigits === userPhoneDigits) return true;
                    }
                    return false;
                  })
            )
              .slice()
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            const latestHubOrder = hubOrders[0] ?? null;
            const sortedHubAddresses = savedAddresses
              .slice()
              .sort((a, b) => {
                if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
                return (
                  new Date(b.updatedAt || b.createdAt).getTime() -
                  new Date(a.updatedAt || a.createdAt).getTime()
                );
              });
            const hubWishlistProducts = products.filter((p) => favorites.includes(p.id));
            const securitySub = currentUser.lastLoginAt
              ? `${isEn ? 'Last login' : 'የመጨረሻ ግቢ'}: ${hubFormatDateTime(currentUser.lastLoginAt)}`
              : currentUser.lastSeenAt
                ? `${isEn ? 'Last active' : 'የመጨረሻ እንቅስቃሴ'}: ${hubFormatDateTime(currentUser.lastSeenAt)}`
                : currentUser.createdAt
                  ? `${isEn ? 'Member since' : 'አባል ከ'}: ${hubFormatShortDate(currentUser.createdAt)}`
                  : isEn
                    ? 'Manage your password and session'
                    : 'የይለፍ ቃልዎን ያስተዳድሩ';
            const goHubTab = (
              next: 'overview' | 'orders' | 'wishlist' | 'addresses' | 'security' | 'inbox' | 'profile' | 'rewards',
            ) => {
              setCustomerHubTab(next);
              hubScrollRef.current?.scrollTo({ y: 0, animated: true });
            };
            const tabTitle =
              customerHubTab === 'orders'
                ? isEn ? 'Order History' : 'የትዕዛዝ ታሪክ'
                : customerHubTab === 'rewards'
                  ? isEn ? 'Belika Rewards' : 'የቤሊካ ሽልማቶች'
                  : customerHubTab === 'addresses'
                  ? isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች'
                  : customerHubTab === 'wishlist'
                    ? isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች'
                    : customerHubTab === 'security'
                      ? isEn ? 'Account Security' : 'የመለያ ደህንነት'
                      : customerHubTab === 'inbox'
                        ? isEn ? 'Notifications' : 'ማሳወቂያዎች'
                        : isEn ? 'Edit Profile' : 'መገለጫ አርትዕ';

            const renderHubOrderStatus = (status: OrderStatus) => {
              if (status === 'completed') {
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: HUB_COLORS.greenBright,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>✓</Text>
                    </View>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.green }}>
                      {isEn ? 'Delivered' : 'ደርሷል'}
                    </Text>
                  </View>
                );
              }
              if (status === 'cancelled') {
                return (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.danger }}>
                    ✕ {isEn ? 'Cancelled' : 'ተሰርዟል'}
                  </Text>
                );
              }
              if (status === 'out-for-delivery') {
                return (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.wine }}>
                    ● {isEn ? 'Out for Delivery' : 'በመድረስ ላይ'}
                  </Text>
                );
              }
              if (status === 'confirmed') {
                return (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.green }}>
                    ✓ {isEn ? 'Confirmed' : 'ተረጋግጧል'}
                  </Text>
                );
              }
              return (
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.amber }}>
                  ◷ {isEn ? 'Pending Review' : 'በመጠባበቅ ላይ'}
                </Text>
              );
            };

            return (
              <View style={{ flex: 1, backgroundColor: HUB_COLORS.canvas }}>
                {/* Obsidian Brand Header with Signature BELIKA Orange Accent Hairline */}
                <View
                  style={{
                    backgroundColor: HUB_COLORS.wine,
                    borderBottomWidth: 2,
                    borderBottomColor: HUB_COLORS.accentBright,
                    paddingTop: topInset,
                    paddingBottom: 13,
                    paddingHorizontal: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  {customerHubTab === 'overview' ? (
                    <View style={{ gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View
                          style={{
                            backgroundColor: '#FFFFFF',
                            borderRadius: 4,
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                          }}
                        >
                          <Image
                            source={BELIKA_LOGO_TRANSPARENT}
                            style={{ width: 82, height: 20 }}
                            resizeMode="contain"
                            accessibilityLabel="BELIKA"
                          />
                        </View>
                        <View
                          style={{
                            width: 1,
                            height: 15,
                            backgroundColor: 'rgba(255,255,255,0.35)',
                            marginHorizontal: 8,
                          }}
                        />
                        <Text
                          style={{
                            color: '#FFFFFF',
                            fontSize: 9.5,
                            fontWeight: '700',
                            letterSpacing: 1.5,
                          }}
                        >
                          ONLINE STORE
                        </Text>
                      </View>
                      <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 10.5 }}>
                        {isEn ? 'Fashion for Everyone' : 'ፋሽን ለሁሉም'}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <TouchableOpacity
                        onPress={() => {
                          setShowAddressForm(false);
                          goHubTab('overview');
                        }}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          backgroundColor: 'rgba(255,255,255,0.14)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>←</Text>
                      </TouchableOpacity>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
                          {tabTitle}
                        </Text>
                        <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11 }}>
                          {currentUser.name}
                        </Text>
                      </View>
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <TouchableOpacity
                      onPress={() => goHubTab('inbox')}
                      accessibilityLabel="Notifications"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor:
                          customerHubTab === 'inbox' ? 'rgba(255,255,255,0.18)' : 'transparent',
                      }}
                    >
                      <HubBellIcon color="#FFFFFF" />
                      {unreadNotificationCount > 0 && (
                        <View
                          style={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            minWidth: 17,
                            height: 17,
                            borderRadius: 9,
                            backgroundColor: HUB_COLORS.badgeRed,
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingHorizontal: 3,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' }}>
                            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => goHubTab('profile')}
                      accessibilityLabel="Account settings"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor:
                          customerHubTab === 'profile' ? 'rgba(255,255,255,0.18)' : 'transparent',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 21, lineHeight: 23 }}>⚙</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Unified Executive | Personal Mode Bar (Owner & Branch Merchants only; standard customers unchanged) */}
                {isStaffUser && (
                  <View
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderBottomWidth: 1,
                      borderBottomColor: '#ECE8E2',
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        backgroundColor: '#FAF8F5',
                        borderWidth: 1,
                        borderColor: '#E7E1DA',
                        borderRadius: 8,
                        padding: 2,
                      }}
                    >
                      <TouchableOpacity
                        onPress={() => {
                          setProfileHubMode('executive');
                          goHubTab('overview');
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 6,
                          backgroundColor: profileHubMode === 'executive' ? '#24242C' : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: profileHubMode === 'executive' ? '#FFFFFF' : '#52525B',
                          }}
                        >
                          {isEn ? 'Executive' : 'አስተዳዳሪ'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setProfileHubMode('personal');
                          goHubTab('overview');
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 6,
                          backgroundColor: profileHubMode === 'personal' ? '#24242C' : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: profileHubMode === 'personal' ? '#FFFFFF' : '#52525B',
                          }}
                        >
                          {isEn ? 'Personal' : 'የግል ግዢ'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setShowAuthModal(false);
                        setShowStaff(true);
                      }}
                      style={{
                        backgroundColor: '#24242C',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                        {isEn ? 'Admin Studio →' : 'ስቱዲዮ →'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Scrollable Hub Content */}
                <ScrollView
                  ref={hubScrollRef}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 26 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {isStaffUser && profileHubMode === 'executive' && customerHubTab !== 'inbox' ? (
                    <View style={{ gap: 12 }}>
                      {/* Executive Identity Sheet */}
                      <View
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#ECE8E2',
                          borderRadius: 12,
                          overflow: 'hidden',
                        }}
                      >
                        <View style={{ height: 4, backgroundColor: '#D9741F' }} />
                        <View style={{ padding: 14, gap: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                            <TouchableOpacity
                              disabled={avatarUploading}
                              onPress={() => void pickAndSaveCustomerAvatar()}
                              style={{ width: 68, height: 68, position: 'relative' }}
                            >
                              {currentUser.avatarUrl ? (
                                <Image
                                  source={resolveImageSource(currentUser.avatarUrl, apiBaseUrl)}
                                  style={{ width: 68, height: 68, borderRadius: 10, borderWidth: 1, borderColor: '#ECE8E2' }}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View
                                  style={{
                                    width: 68,
                                    height: 68,
                                    borderRadius: 10,
                                    backgroundColor: '#24242C',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800' }}>
                                    {(currentUser.name || 'BL').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
                                  </Text>
                                </View>
                              )}
                              <View
                                style={{
                                  position: 'absolute',
                                  right: -4,
                                  bottom: -4,
                                  width: 26,
                                  height: 26,
                                  borderRadius: 7,
                                  backgroundColor: '#24242C',
                                  borderWidth: 2,
                                  borderColor: '#FFFFFF',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Text style={{ color: '#FFFFFF', fontSize: 11 }}>📷</Text>
                              </View>
                            </TouchableOpacity>
                            <View style={{ flex: 1 }}>
                              <Text
                                numberOfLines={1}
                                style={{
                                  fontSize: 20,
                                  fontWeight: '700',
                                  color: '#24242C',
                                }}
                              >
                                {currentUser.name}
                              </Text>
                              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: '#D9741F', marginTop: 2 }}>
                                {currentUser.jobTitle || (currentUser.role === 'owner' ? 'Store Owner' : 'Branch Merchant')}
                                {' · '}
                                {currentUser.assignedBranch === 'All' ? (isEn ? 'All Shops' : 'ሁሉም') : `Belika ${currentUser.assignedBranch}`}
                              </Text>
                              <Text numberOfLines={1} style={{ fontSize: 11, color: '#52525B', marginTop: 2 }}>
                                {currentUser.email || currentUser.identifier}
                                {currentUser.phone ? ` · ${currentUser.phone}` : ''}
                              </Text>
                              <Text style={{ fontSize: 10.5, color: currentUser.emailVerified ? '#16A34A' : '#71717A', marginTop: 3, fontWeight: '600' }}>
                                {currentUser.emailVerified ? (isEn ? 'Verified email' : 'የተረጋገጠ ኢሜይል') : (isEn ? 'Email unverified' : 'ያልተረጋገጠ ኢሜይል')}
                              </Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TouchableOpacity
                              onPress={() => {
                                setShowAuthModal(false);
                                setShowStaff(true);
                              }}
                              style={{
                                flex: 1,
                                backgroundColor: '#24242C',
                                borderRadius: 8,
                                paddingVertical: 11,
                                alignItems: 'center',
                              }}
                            >
                              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
                                {isEn ? 'Open Admin Studio →' : 'ስቱዲዮ ክፈት →'}
                              </Text>
                            </TouchableOpacity>
                            {currentUser.avatarUrl ? (
                              <TouchableOpacity
                                disabled={avatarUploading}
                                onPress={() => void removeCustomerAvatar()}
                                style={{
                                  borderWidth: 1,
                                  borderColor: '#FECACA',
                                  backgroundColor: '#FEF2F2',
                                  borderRadius: 8,
                                  paddingHorizontal: 12,
                                  justifyContent: 'center',
                                }}
                              >
                                <Text style={{ color: '#DC2626', fontSize: 11.5, fontWeight: '700' }}>
                                  {isEn ? 'Remove' : 'አስወግድ'}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        </View>
                      </View>

                      {profileFeedback ? (
                        <View style={{ backgroundColor: '#FEF3E8', borderWidth: 1, borderColor: '#F8D4B0', borderRadius: 8, padding: 10 }}>
                          <Text style={{ fontSize: 11.5, color: '#D9741F', fontWeight: '600' }}>{profileFeedback}</Text>
                        </View>
                      ) : null}

                      {/* Personal & Contact Form */}
                      <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E1DA', borderRadius: 12, padding: 14, gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: '#24242C', marginBottom: 4 }}>
                          {isEn ? 'Personal & Contact Details' : 'የግል እና የመገናኛ መረጃ'}
                        </Text>
                        <Text style={styles.filterSubLabel}>{isEn ? 'Full Name' : 'ሙሉ ስም'}</Text>
                        <TextInput value={profileName} onChangeText={setProfileName} style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>{isEn ? 'Role Title' : 'የስራ መደብ'}</Text>
                        <TextInput value={profileJobTitle} onChangeText={setProfileJobTitle} placeholder="Store Owner" style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>{isEn ? 'Email Address' : 'ኢሜይል'}</Text>
                        <TextInput value={profileEmail} onChangeText={setProfileEmail} autoCapitalize="none" keyboardType="email-address" style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>{isEn ? 'Phone Number' : 'ስልክ ቁጥር'}</Text>
                        <TextInput value={profilePhone} onChangeText={setProfilePhone} keyboardType="phone-pad" style={styles.formInput} />
                        <TouchableOpacity
                          disabled={profileSaving}
                          onPress={() => void saveProfileDetails()}
                          style={{
                            marginTop: 6,
                            backgroundColor: '#24242C',
                            borderRadius: 8,
                            paddingVertical: 11,
                            alignItems: 'center',
                            opacity: profileSaving ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
                            {profileSaving ? (isEn ? 'Saving…' : 'በማስቀመጥ ላይ…') : (isEn ? 'Save Profile' : 'መገለጫ አስቀምጥ')}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Password & Security */}
                      <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E1DA', borderRadius: 12, padding: 14, gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: '#24242C' }}>
                          {isEn ? 'Password & Security' : 'የይለፍ ቃል እና ደህንነት'}
                        </Text>
                        <Text style={{ fontSize: 11, color: '#71717A', marginBottom: 4 }}>
                          {currentUser.role === 'owner'
                            ? isEn ? 'Minimum 6 characters required for Owner credentials.' : 'ቢያንስ 6 ቁምፊ ያስፈልጋል።'
                            : isEn ? 'Minimum 4 characters for quick staff PIN.' : 'ቢያንስ 4 ቁምፊ።'}
                        </Text>
                        <Text style={styles.filterSubLabel}>{isEn ? 'Current Password' : 'የአሁኑ የይለፍ ቃል'}</Text>
                        <TextInput value={profileCurrentPw} onChangeText={setProfileCurrentPw} secureTextEntry style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>{isEn ? 'New Password' : 'አዲስ የይለፍ ቃል'}</Text>
                        <TextInput value={profileNewPw} onChangeText={setProfileNewPw} secureTextEntry style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>{isEn ? 'Confirm New Password' : 'አዲሱን ያረጋግጡ'}</Text>
                        <TextInput value={profileConfirmPw} onChangeText={setProfileConfirmPw} secureTextEntry style={styles.formInput} />
                        <TouchableOpacity
                          disabled={profileSaving}
                          onPress={() => void changeProfilePassword()}
                          style={{
                            marginTop: 6,
                            borderWidth: 1,
                            borderColor: '#24242C',
                            backgroundColor: '#FAF8F5',
                            borderRadius: 8,
                            paddingVertical: 11,
                            alignItems: 'center',
                            opacity: profileSaving ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#24242C', fontSize: 12.5, fontWeight: '700' }}>
                            {isEn ? 'Update Password' : 'የይለፍ ቃል ቀይር'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Access & Permissions Summary */}
                      <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E1DA', borderRadius: 12, padding: 14, gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: '#24242C' }}>
                          {isEn ? 'Access & Permissions' : 'ፈቃዶች እና መዳረሻ'}
                        </Text>
                        {(currentUser.role === 'owner'
                          ? ['All branches (Men, Women, Kids)', 'Approve & publish catalog items', 'Verify bank, Telebirr & Chapa payments', 'Manage staff roles & permissions', 'Configure store banks, hero & promos', 'Export CSV reports & audit downloads']
                          : Object.entries(currentUser.permissions ?? {}).filter(([, ok]) => Boolean(ok)).map(([perm]) => perm.replace(/_/g, ' '))
                        ).map((cap) => (
                          <Text key={`exec-cap-${cap}`} style={{ fontSize: 12, color: '#24242C', paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: '#F1ECE6' }}>
                            ✓  {cap}
                          </Text>
                        ))}
                      </View>

                      <TouchableOpacity
                        onPress={handleLogout}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#FECACA',
                          borderRadius: 10,
                          paddingVertical: 12,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#DC2626', fontSize: 12.5, fontWeight: '700' }}>
                          {isEn ? 'Sign Out of Account' : 'ከመለያ ውጣ'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                  <>
                  {customerHubTab === 'overview' && (
                    <>
                      {/* 1. Soft Pink Customer Identity Card */}
                      <TouchableOpacity
                        activeOpacity={0.88}
                        onPress={() => goHubTab('profile')}
                        style={{
                          backgroundColor: HUB_COLORS.pinkSoft,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.pinkBorder,
                          borderRadius: 14,
                          padding: 15,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 13,
                        }}
                      >
                        <View style={{ width: 78, height: 78, position: 'relative' }}>
                          {currentUser.avatarUrl ? (
                            <Image
                              source={resolveImageSource(currentUser.avatarUrl, apiBaseUrl)}
                              style={{
                                width: 78,
                                height: 78,
                                borderRadius: 39,
                                borderWidth: 2,
                                borderColor: '#FFFFFF',
                              }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={{
                                width: 78,
                                height: 78,
                                borderRadius: 39,
                                backgroundColor: HUB_COLORS.wine,
                                borderWidth: 2,
                                borderColor: '#FFFFFF',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text
                                style={{
                                  color: '#FFFFFF',
                                  fontSize: 26,
                                  fontWeight: '800',
                                }}
                              >
                                {hubGetInitials(currentUser.name)}
                              </Text>
                            </View>
                          )}
                          <TouchableOpacity
                            onPress={() => void pickAndSaveCustomerAvatar()}
                            disabled={avatarUploading}
                            style={{
                              position: 'absolute',
                              right: -2,
                              bottom: -2,
                              width: 28,
                              height: 28,
                              borderRadius: 14,
                              backgroundColor: '#FFFFFF',
                              borderWidth: 1,
                              borderColor: '#E5E7EB',
                              alignItems: 'center',
                              justifyContent: 'center',
                              elevation: 2,
                            }}
                          >
                            <BoutiqueCameraIcon color={HUB_COLORS.ink} />
                          </TouchableOpacity>
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={{ fontSize: 19, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {currentUser.name}
                          </Text>
                          {/* Honest verification status — NEVER fabricated */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                            {currentUser.emailVerified ? (
                              <>
                                <View
                                  style={{
                                    width: 15,
                                    height: 15,
                                    borderRadius: 8,
                                    backgroundColor: HUB_COLORS.greenBright,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text style={{ color: '#FFFFFF', fontSize: 9.5, fontWeight: '900' }}>✓</Text>
                                </View>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: HUB_COLORS.green }}>
                                  {isEn ? 'Verified Customer' : 'የተረጋገጠ ደንበኛ'}
                                </Text>
                              </>
                            ) : isStaffUser ? (
                              <Text style={{ fontSize: 12, fontWeight: '700', color: HUB_COLORS.wine }}>
                                {currentUser.role === 'owner'
                                  ? isEn ? 'Store Owner' : 'የሱቅ ባለቤት'
                                  : isEn ? 'Branch Merchant' : 'የቅርንጫፍ ነጋዴ'}
                              </Text>
                            ) : (
                              <Text style={{ fontSize: 11.5, fontWeight: '600', color: HUB_COLORS.muted }}>
                                {currentUser.email
                                  ? isEn ? 'Customer Account · Email unverified' : 'የደንበኛ መለያ'
                                  : isEn ? 'Customer Account' : 'የደንበኛ መለያ'}
                              </Text>
                            )}
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                            <BoutiquePhoneIcon color={HUB_COLORS.body} />
                            <Text
                              numberOfLines={1}
                              style={{
                                fontSize: 12,
                                color: currentUser.phone ? HUB_COLORS.body : HUB_COLORS.muted,
                              }}
                            >
                              {currentUser.phone || (isEn ? 'Add phone number' : 'ስልክ ያክሉ')}
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                            <Text style={{ fontSize: 12, color: HUB_COLORS.body }}>✉</Text>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontSize: 12,
                                color: currentUser.email ? HUB_COLORS.body : HUB_COLORS.muted,
                                flex: 1,
                              }}
                            >
                              {currentUser.email || (isEn ? 'Add email address' : 'ኢሜይል ያክሉ')}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 22, color: HUB_COLORS.body, fontWeight: '400' }}>›</Text>
                      </TouchableOpacity>

                      {/* 2. Four Quick-Access Tiles */}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => goHubTab('orders')}
                          style={{
                            flex: 1,
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            paddingVertical: 11,
                            paddingHorizontal: 4,
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minHeight: 86,
                          }}
                        >
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              backgroundColor: HUB_COLORS.pinkSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <HubSolidBagIcon color={HUB_COLORS.accent} size={18} />
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 10.5, fontWeight: '700', color: HUB_COLORS.ink, textAlign: 'center' }}
                          >
                            {isEn ? `Orders\n(${hubOrders.length})` : `ትዕዛዞች\n(${hubOrders.length})`}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => goHubTab('wishlist')}
                          style={{
                            flex: 1,
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            paddingVertical: 11,
                            paddingHorizontal: 4,
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minHeight: 86,
                          }}
                        >
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              backgroundColor: HUB_COLORS.pinkSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 18, color: HUB_COLORS.accent, lineHeight: 20 }}>♥</Text>
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 10.5, fontWeight: '700', color: HUB_COLORS.ink, textAlign: 'center' }}
                          >
                            {isEn ? `Wishlist\n(${hubWishlistProducts.length})` : `ምወዳቸው\n(${hubWishlistProducts.length})`}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => goHubTab('addresses')}
                          style={{
                            flex: 1,
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            paddingVertical: 11,
                            paddingHorizontal: 4,
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minHeight: 86,
                          }}
                        >
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              backgroundColor: HUB_COLORS.pinkSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <BoutiquePinIcon color={HUB_COLORS.accent} />
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 10.5, fontWeight: '700', color: HUB_COLORS.ink, textAlign: 'center' }}
                          >
                            {isEn ? `Addresses\n(${sortedHubAddresses.length})` : `አድራሻዎች\n(${sortedHubAddresses.length})`}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => goHubTab('security')}
                          style={{
                            flex: 1,
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            paddingVertical: 11,
                            paddingHorizontal: 4,
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minHeight: 86,
                          }}
                        >
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              backgroundColor: HUB_COLORS.pinkSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <HubShieldCheckIcon size={18} color={HUB_COLORS.accent} />
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 10.5, fontWeight: '700', color: HUB_COLORS.ink, textAlign: 'center' }}
                          >
                            {isEn ? 'Security\nActive' : 'ደህንነት\nንቁ'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* 3. Quick Access List Card with Soft Pink Header */}
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 12,
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.pinkBand,
                            borderBottomWidth: 1,
                            borderBottomColor: HUB_COLORS.pinkBorder,
                            paddingHorizontal: 15,
                            paddingVertical: 10,
                          }}
                        >
                          <Text style={{ fontSize: 14.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {isEn ? 'Quick Access' : 'ፈጣን መዳረሻ'}
                          </Text>
                        </View>
                        {[
                          {
                            key: 'orders' as const,
                            title: isEn ? 'Order History & Tracking' : 'የትዕዛዝ ታሪክ እና ክትትል',
                            sub: isEn ? 'View your past and current orders' : 'ያለፉ እና የአሁን ትዕዛዞችዎን ይመልከቱ',
                            icon: <BoutiquePackageIcon color={HUB_COLORS.wine} />,
                          },
                          {
                            key: 'rewards' as const,
                            title: isEn ? 'Belika Rewards & Vouchers' : 'የቤሊካ ሽልማቶች እና ቫውቸሮች',
                            sub: isEn ? 'Earn points, redeem ETB vouchers & share invite code' : 'ነጥብ ይሰብስቡ እና በቅናሽ ይለውጡ',
                            icon: <Text style={{ fontSize: 19, color: '#D9741F' }}>★</Text>,
                          },
                          {
                            key: 'addresses' as const,
                            title: isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች',
                            sub: isEn ? 'Manage your delivery addresses' : 'የማድረስ አድራሻዎችዎን ያስተዳድሩ',
                            icon: <BoutiquePinIcon color={HUB_COLORS.wine} />,
                          },
                          {
                            key: 'wishlist' as const,
                            title: isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች',
                            sub: isEn ? 'Your favorite products' : 'የወደዷቸው ምርቶች',
                            icon: <Text style={{ fontSize: 21, color: HUB_COLORS.wine }}>♥</Text>,
                          },
                          {
                            key: 'security' as const,
                            title: isEn ? 'Account Security' : 'የመለያ ደህንነት',
                            sub: isEn ? 'Change password and settings' : 'የይለፍ ቃል እና ቅንብሮችን ይቀይሩ',
                            icon: <HubLockIcon color={HUB_COLORS.wine} />,
                          },
                          {
                            key: 'inbox' as const,
                            title: isEn ? 'Notifications' : 'ማሳወቂያዎች',
                            sub:
                              unreadNotificationCount > 0
                                ? isEn
                                  ? `${unreadNotificationCount} unread notification${unreadNotificationCount > 1 ? 's' : ''}`
                                  : `${unreadNotificationCount} ያልተነበቡ`
                                : isEn
                                  ? 'View your notifications'
                                  : 'ማሳወቂያዎችዎን ይመልከቱ',
                            icon: <HubBellIcon color={HUB_COLORS.wine} filled />,
                          },
                        ].map((row, idx) => (
                          <TouchableOpacity
                            key={row.key}
                            onPress={() => goHubTab(row.key)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 13,
                              paddingHorizontal: 15,
                              paddingVertical: 13,
                              borderTopWidth: idx === 0 ? 0 : 1,
                              borderTopColor: '#F4F4F5',
                            }}
                          >
                            <View style={{ width: 26, alignItems: 'center', justifyContent: 'center' }}>
                              {row.icon}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '700', color: HUB_COLORS.ink }}>
                                {row.title}
                              </Text>
                              <Text style={{ fontSize: 11.5, color: HUB_COLORS.muted, marginTop: 1 }}>
                                {row.sub}
                              </Text>
                            </View>
                            <Text style={{ fontSize: 20, color: HUB_COLORS.body }}>›</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {/* 4. Promo Banner ("Shop Smart with BELIKA") */}
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.wine,
                          borderRadius: 12,
                          overflow: 'hidden',
                          minHeight: 138,
                          justifyContent: 'center',
                          position: 'relative',
                        }}
                      >
                        <Image
                          source={HERO_PREVIEW_PHOTO}
                          style={{
                            position: 'absolute',
                            right: 0,
                            top: 0,
                            bottom: 0,
                            width: '56%',
                            height: '100%',
                            opacity: 0.72,
                          }}
                          resizeMode="cover"
                        />
                        <View
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            bottom: 0,
                            width: '68%',
                            backgroundColor: 'rgba(112, 36, 58, 0.90)',
                          }}
                        />
                        <View style={{ padding: 18, maxWidth: '72%' }}>
                          <View
                            style={{
                              width: 28,
                              height: 2,
                              backgroundColor: HUB_COLORS.accentBright,
                              marginBottom: 8,
                            }}
                          />
                          <Text
                            style={{
                              color: '#FFFFFF',
                              fontSize: 21,
                              fontWeight: '800',
                              lineHeight: 24,
                            }}
                          >
                            {isEn ? 'Shop Smart\nwith BELIKA' : 'በበሊካ በብልሃት ይግዙ'}
                          </Text>
                          <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 11, marginTop: 5 }}>
                            {isEn ? 'Fashion · Quality · Better Life' : 'ፋሽን · ጥራት · የተሻለ ሕይወት'}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setShowAuthModal(false);
                              setActiveTab('shop');
                            }}
                            style={{
                              marginTop: 12,
                              backgroundColor: '#FFFFFF',
                              borderRadius: 8,
                              paddingHorizontal: 14,
                              paddingVertical: 8,
                              alignSelf: 'flex-start',
                            }}
                          >
                            <Text style={{ color: HUB_COLORS.ink, fontSize: 11.5, fontWeight: '800' }}>
                              {isEn ? 'Browse Store  →' : 'ሱቁን ይጎብኙ  →'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* 5. Order History Preview Card */}
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 12,
                          padding: 15,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <HubSolidBagIcon color={HUB_COLORS.accent} size={19} />
                            <Text style={{ fontSize: 15.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                              {isEn ? 'Order History' : 'የትዕዛዝ ታሪክ'}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => goHubTab('orders')}>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.accent }}>
                              {isEn ? 'View All →' : 'ሁሉንም ይዩ →'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {latestHubOrder ? (() => {
                          const firstIt = latestHubOrder.items[0];
                          const matchedP = firstIt ? products.find((p) => p.id === firstIt.productId) : undefined;
                          const thumbUri = matchedP?.images?.[0];
                          return (
                            <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, alignItems: 'center' }}>
                              <View
                                style={{
                                  width: 82,
                                  height: 98,
                                  borderRadius: 14,
                                  backgroundColor: '#F4F4F5',
                                  overflow: 'hidden',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                {thumbUri ? (
                                  <Image
                                    source={resolveImageSource(thumbUri, apiBaseUrl)}
                                    style={{ width: '100%', height: '100%' }}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <HubSolidBagIcon color="#A1A1AA" size={28} />
                                )}
                              </View>
                              <View style={{ flex: 1, gap: 4 }}>
                                <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                                  {isEn ? 'Order' : 'ትዕዛዝ'} #{latestHubOrder.id}
                                </Text>
                                {renderHubOrderStatus(latestHubOrder.status)}
                                <Text style={{ fontSize: 12, color: HUB_COLORS.body }}>
                                  {hubFormatShortDate(latestHubOrder.createdAt)} • ETB{' '}
                                  {latestHubOrder.total.toLocaleString('en-US', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </Text>
                                <TouchableOpacity
                                  onPress={() => {
                                    setShowAuthModal(false);
                                    setTrackingOrder(latestHubOrder);
                                  }}
                                  style={{
                                    marginTop: 5,
                                    alignSelf: 'flex-start',
                                    borderWidth: 1.2,
                                    borderColor: HUB_COLORS.wine,
                                    borderRadius: 10,
                                    paddingHorizontal: 18,
                                    paddingVertical: 7,
                                  }}
                                >
                                  <Text style={{ fontSize: 12, fontWeight: '700', color: HUB_COLORS.wine }}>
                                    {isEn ? 'Track Order' : 'ትዕዛዝ ተከታተል'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })() : (
                          <View
                            style={{
                              marginTop: 12,
                              backgroundColor: '#FAF8F5',
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              borderColor: '#E5E7EB',
                              borderRadius: 14,
                              padding: 14,
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <Text style={{ fontSize: 12.5, fontWeight: '600', color: HUB_COLORS.body }}>
                              {isEn ? 'No orders placed yet.' : 'እስካሁን ትዕዛዝ አላደረጉም።'}
                            </Text>
                            <TouchableOpacity
                              onPress={() => {
                                setShowAuthModal(false);
                                setTrackLookupResult(null);
                                setTrackLookupError(null);
                                setShowTrackLookupModal(true);
                              }}
                              style={{
                                borderWidth: 1,
                                borderColor: HUB_COLORS.wine,
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 6,
                              }}
                            >
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: HUB_COLORS.wine }}>
                                {isEn ? 'Track by Order ID + Phone' : 'በመለያ ተከታተል'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>

                      {/* 6. Saved Addresses Preview Card */}
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 12,
                          padding: 15,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <BoutiquePinIcon color={HUB_COLORS.accent} />
                            <Text style={{ fontSize: 15.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                              {isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች'}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => goHubTab('addresses')}>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.accent }}>
                              {isEn ? 'View All →' : 'ሁሉንም ይዩ →'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {sortedHubAddresses.length > 0 ? (
                          <View
                            style={{
                              marginTop: 12,
                              borderWidth: 1,
                              borderColor: HUB_COLORS.border,
                              borderRadius: 14,
                              overflow: 'hidden',
                            }}
                          >
                            {sortedHubAddresses.slice(0, 2).map((addr, idx) => (
                              <View
                                key={addr.id}
                                style={{
                                  padding: 12,
                                  borderTopWidth: idx === 0 ? 0 : 1,
                                  borderTopColor: HUB_COLORS.border,
                                  flexDirection: 'row',
                                  alignItems: 'flex-start',
                                  gap: 8,
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    {addr.isDefault && (
                                      <View
                                        style={{
                                          backgroundColor: HUB_COLORS.wine,
                                          borderRadius: 12,
                                          paddingHorizontal: 9,
                                          paddingVertical: 2.5,
                                        }}
                                      >
                                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>
                                          {isEn ? 'Default' : 'ዋና'}
                                        </Text>
                                      </View>
                                    )}
                                    <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                                      {hubFormatAddressTitle(addr)}
                                    </Text>
                                  </View>
                                  <Text numberOfLines={1} style={{ fontSize: 12, color: HUB_COLORS.body, marginTop: 3 }}>
                                    {addr.address}
                                    {addr.landmark ? `, ${addr.landmark}` : ''}
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                                    <Text style={{ fontSize: 11, color: HUB_COLORS.body }}>📍</Text>
                                    <Text style={{ fontSize: 11.5, color: HUB_COLORS.muted }}>{addr.city}</Text>
                                  </View>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <TouchableOpacity
                                    onPress={() => {
                                      openEditAddressForm(addr);
                                      goHubTab('addresses');
                                    }}
                                    style={{ padding: 5 }}
                                  >
                                    <Text style={{ fontSize: 15, color: HUB_COLORS.wine }}>✎</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={() => void deleteCustomerAddress(addr.id)}
                                    style={{ padding: 5 }}
                                  >
                                    <Text style={{ fontSize: 14, color: HUB_COLORS.wine }}>🗑</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ))}
                          </View>
                        ) : (
                          <View
                            style={{
                              marginTop: 12,
                              backgroundColor: '#FAF8F5',
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              borderColor: '#E5E7EB',
                              borderRadius: 14,
                              padding: 13,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 12, color: HUB_COLORS.muted, textAlign: 'center' }}>
                              {isEn
                                ? 'No saved addresses yet. Coordinates are optional.'
                                : 'ምንም የተቀመጠ አድራሻ የለም።'}
                            </Text>
                          </View>
                        )}

                        <TouchableOpacity
                          onPress={() => {
                            resetAddressForm();
                            setShowAddressForm(true);
                            goHubTab('addresses');
                          }}
                          style={{
                            marginTop: 12,
                            backgroundColor: HUB_COLORS.wine,
                            borderRadius: 12,
                            paddingVertical: 12,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                            +  {isEn ? 'Add New Address' : 'አዲስ አድራሻ ጨምር'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* 7. My Wishlist Product Grid Card */}
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 12,
                          padding: 15,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                            <Text style={{ fontSize: 18, color: HUB_COLORS.accent }}>♥</Text>
                            <Text style={{ fontSize: 15.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                              {isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች'}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => goHubTab('wishlist')}>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: HUB_COLORS.accent }}>
                              {isEn ? 'View All →' : 'ሁሉንም ይዩ →'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {hubWishlistNotice ? (
                          <View
                            style={{
                              marginTop: 8,
                              backgroundColor: HUB_COLORS.pinkSoft,
                              borderRadius: 10,
                              paddingVertical: 6,
                              paddingHorizontal: 10,
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: HUB_COLORS.wine, textAlign: 'center' }}>
                              {hubWishlistNotice}
                            </Text>
                          </View>
                        ) : null}

                        {hubWishlistProducts.length > 0 ? (
                          <>
                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                              {hubWishlistProducts.slice(0, 4).map((prod) => (
                                <View key={prod.id} style={{ flex: 1, alignItems: 'center' }}>
                                  <TouchableOpacity
                                    onPress={() => {
                                      setShowAuthModal(false);
                                      openProductDetails(prod);
                                    }}
                                    style={{
                                      width: '100%',
                                      aspectRatio: 0.78,
                                      borderRadius: 12,
                                      backgroundColor: '#F4F4F5',
                                      overflow: 'hidden',
                                      position: 'relative',
                                    }}
                                  >
                                    {prod.images?.[0] ? (
                                      <Image
                                        source={resolveImageSource(prod.images[0], apiBaseUrl)}
                                        style={{ width: '100%', height: '100%' }}
                                        resizeMode="cover"
                                      />
                                    ) : null}
                                    <TouchableOpacity
                                      onPress={() => toggleFavorite(prod.id)}
                                      style={{
                                        position: 'absolute',
                                        top: 4,
                                        right: 4,
                                        width: 21,
                                        height: 21,
                                        borderRadius: 11,
                                        backgroundColor: 'rgba(255,255,255,0.95)',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      <Text style={{ fontSize: 11, color: HUB_COLORS.ink }}>♥</Text>
                                    </TouchableOpacity>
                                  </TouchableOpacity>
                                  <Text
                                    numberOfLines={1}
                                    style={{ fontSize: 10.5, fontWeight: '800', color: HUB_COLORS.ink, marginTop: 5 }}
                                  >
                                    ETB {prod.price.toLocaleString('en-US')}
                                  </Text>
                                </View>
                              ))}
                              {hubWishlistProducts.length < 4 &&
                                Array.from({ length: 4 - hubWishlistProducts.length }).map((_, fillerIdx) => (
                                  <View key={`filler-${fillerIdx}`} style={{ flex: 1 }} />
                                ))}
                            </View>

                            <TouchableOpacity
                              onPress={addAllWishlistToBagExpo}
                              style={{
                                marginTop: 12,
                                borderWidth: 1.2,
                                borderColor: HUB_COLORS.wine,
                                borderRadius: 12,
                                paddingVertical: 10,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 7,
                              }}
                            >
                              <HubSolidBagIcon color={HUB_COLORS.wine} size={17} />
                              <Text style={{ color: HUB_COLORS.wine, fontSize: 12.5, fontWeight: '700' }}>
                                {isEn ? 'Add All to Bag' : 'ሁሉንም ወደ ቦርሳ ጨምር'}
                              </Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <View
                            style={{
                              marginTop: 12,
                              backgroundColor: '#FAF8F5',
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              borderColor: '#E5E7EB',
                              borderRadius: 14,
                              padding: 13,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 12, color: HUB_COLORS.muted, textAlign: 'center' }}>
                              {isEn
                                ? 'Your wishlist is empty. Tap ♥ on any item to save it here.'
                                : 'የተቀመጠ ዕቃ የለም።'}
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* 8. Soft Mint Security Status Panel — Real Data Only */}
                      <TouchableOpacity
                        onPress={() => goHubTab('security')}
                        style={{
                          backgroundColor: HUB_COLORS.mintBg,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.mintBorder,
                          borderRadius: 12,
                          padding: 14,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <HubShieldCheckIcon size={28} color={HUB_COLORS.green} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {currentUser.emailVerified
                              ? isEn ? 'Your account is secure' : 'መለያዎ ደህንነቱ የተጠበቀ ነው'
                              : isEn ? 'Account security active' : 'የመለያ ደህንነት'}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600', color: HUB_COLORS.green, marginTop: 2 }}>
                            {securitySub}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 20, color: HUB_COLORS.green }}>›</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {/* SUB-VIEW: ORDERS */}
                  {customerHubTab === 'orders' && (
                    <View style={{ gap: 10 }}>
                      {hubOrders.length === 0 ? (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            padding: 24,
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <HubSolidBagIcon color="#A1A1AA" size={32} />
                          <Text style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {isEn ? 'No orders yet' : 'ምንም ትዕዛዝ የለም'}
                          </Text>
                          <Text style={{ fontSize: 12, color: HUB_COLORS.muted, textAlign: 'center' }}>
                            {isEn
                              ? 'Orders placed on this account appear here automatically.'
                              : 'በዚህ መለያ ያደረጓቸው ትዕዛዞች እዚህ ይታያሉ።'}
                          </Text>
                        </View>
                      ) : (
                        hubOrders.slice(0, 20).map((ord) => {
                          const firstP = ord.items[0] ? products.find((p) => p.id === ord.items[0].productId) : undefined;
                          return (
                            <TouchableOpacity
                              key={ord.id}
                              onPress={() => {
                                setShowAuthModal(false);
                                setTrackingOrder(ord);
                              }}
                              style={{
                                backgroundColor: HUB_COLORS.card,
                                borderWidth: 1,
                                borderColor: HUB_COLORS.border,
                                borderRadius: 16,
                                padding: 13,
                                flexDirection: 'row',
                                gap: 12,
                                alignItems: 'center',
                              }}
                            >
                              <View
                                style={{
                                  width: 60,
                                  height: 74,
                                  borderRadius: 10,
                                  backgroundColor: '#F4F4F5',
                                  overflow: 'hidden',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                {firstP?.images?.[0] ? (
                                  <Image
                                    source={resolveImageSource(firstP.images[0], apiBaseUrl)}
                                    style={{ width: '100%', height: '100%' }}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <HubSolidBagIcon color="#A1A1AA" size={22} />
                                )}
                              </View>
                              <View style={{ flex: 1, gap: 3 }}>
                                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '800', color: HUB_COLORS.ink }}>
                                  {isEn ? 'Order' : 'ትዕዛዝ'} #{ord.id}
                                </Text>
                                {renderHubOrderStatus(ord.status)}
                                <Text style={{ fontSize: 11.5, color: HUB_COLORS.body }}>
                                  {hubFormatShortDate(ord.createdAt)} • {ord.items.length}{' '}
                                  {isEn ? 'item(s)' : 'ዕቃ'} • ETB {ord.total.toLocaleString('en-US')}
                                </Text>
                                {ord.status === 'out-for-delivery' &&
                                  ord.deliveryPinRequired &&
                                  ord.deliveryPin && (
                                    <View
                                      style={{
                                        alignSelf: 'flex-start',
                                        marginTop: 2,
                                        backgroundColor: '#ECFDF5',
                                        borderWidth: 1,
                                        borderColor: '#BBF7D0',
                                        borderRadius: 6,
                                        paddingHorizontal: 7,
                                        paddingVertical: 2,
                                      }}
                                    >
                                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#1F7A4D', letterSpacing: 1 }}>
                                        {isEn ? `DELIVERY PIN: ${ord.deliveryPin}` : `የመረከቢያ ፒን: ${ord.deliveryPin}`}
                                      </Text>
                                    </View>
                                  )}
                              </View>
                              <Text style={{ fontSize: 18, color: HUB_COLORS.wine }}>›</Text>
                            </TouchableOpacity>
                          );
                        })
                      )}
                      <TouchableOpacity
                        onPress={() => {
                          setShowAuthModal(false);
                          setTrackLookupResult(null);
                          setTrackLookupError(null);
                          setShowTrackLookupModal(true);
                        }}
                        style={{
                          borderWidth: 1.2,
                          borderColor: HUB_COLORS.wine,
                          backgroundColor: HUB_COLORS.card,
                          borderRadius: 12,
                          paddingVertical: 11,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: HUB_COLORS.wine, fontSize: 12.5, fontWeight: '700' }}>
                          {isEn ? 'Track Order by ID + Phone' : 'በመለያ ተከታተል'}
                        </Text>
                      </TouchableOpacity>
                      <CustomerReturnsSection
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        language={language}
                        orders={hubOrders}
                        products={products}
                      />
                    </View>
                  )}

                  {/* SUB-VIEW: SAVED ADDRESSES */}
                  {customerHubTab === 'addresses' && (
                    <View style={{ gap: 10 }}>
                      <TouchableOpacity
                        onPress={() => {
                          if (showAddressForm) {
                            setShowAddressForm(false);
                            setEditingAddressId(null);
                          } else {
                            resetAddressForm();
                            setShowAddressForm(true);
                          }
                        }}
                        style={{
                          backgroundColor: HUB_COLORS.wine,
                          borderRadius: 12,
                          paddingVertical: 12,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                          {showAddressForm
                            ? isEn ? 'Close Form' : 'ዝጋ'
                            : isEn ? '+  Add New Address' : '+  አዲስ አድራሻ ጨምር'}
                        </Text>
                      </TouchableOpacity>

                      {addrFeedback ? (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.pinkSoft,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.pinkBorder,
                            borderRadius: 12,
                            padding: 10,
                          }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '600', color: HUB_COLORS.wine }}>
                            {addrFeedback}
                          </Text>
                        </View>
                      ) : null}

                      {showAddressForm && (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.pinkBorder,
                            borderRadius: 16,
                            padding: 14,
                            gap: 8,
                          }}
                        >
                          <Text style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {editingAddressId
                              ? isEn ? 'Edit Delivery Address' : 'አድራሻ አርትዕ'
                              : isEn ? 'New Delivery Address' : 'አዲስ አድራሻ'}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            {(['Home', 'Office', 'Other'] as const).map((preset) => (
                              <TouchableOpacity
                                key={preset}
                                onPress={() => setAddrLabel(preset)}
                                style={{
                                  paddingHorizontal: 12,
                                  paddingVertical: 5,
                                  borderRadius: 14,
                                  backgroundColor: addrLabel === preset ? HUB_COLORS.wine : '#FAF8F5',
                                  borderWidth: 1,
                                  borderColor: addrLabel === preset ? HUB_COLORS.wine : HUB_COLORS.border,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '700',
                                    color: addrLabel === preset ? '#FFFFFF' : HUB_COLORS.body,
                                  }}
                                >
                                  {preset}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                          <TextInput
                            value={addrLabel}
                            onChangeText={setAddrLabel}
                            placeholder={isEn ? 'Label (Home, Office)' : 'ስያሜ'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrRecipientName}
                            onChangeText={setAddrRecipientName}
                            placeholder={isEn ? 'Recipient Name (optional)' : 'የተቀባይ ስም'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrRecipientPhone}
                            onChangeText={setAddrRecipientPhone}
                            placeholder={isEn ? 'Recipient Phone (optional)' : 'የተቀባይ ስልክ'}
                            placeholderTextColor={HUB_COLORS.muted}
                            keyboardType="phone-pad"
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrCity}
                            onChangeText={setAddrCity}
                            placeholder={isEn ? 'City * (e.g. Addis Ababa)' : 'ከተማ *'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrSubcity}
                            onChangeText={setAddrSubcity}
                            placeholder={isEn ? 'Subcity / Area (optional)' : 'ክፍለ ከተማ'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrLine}
                            onChangeText={setAddrLine}
                            placeholder={isEn ? 'Street / Building / Neighborhood *' : 'ዝርዝር አድራሻ *'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <TextInput
                            value={addrLandmark}
                            onChangeText={setAddrLandmark}
                            placeholder={isEn ? 'Nearby Landmark (optional)' : 'መለያ ምልክት'}
                            placeholderTextColor={HUB_COLORS.muted}
                            style={[styles.formInput, { borderRadius: 10 }]}
                          />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TextInput
                              value={addrLat}
                              onChangeText={setAddrLat}
                              placeholder="Lat (optional)"
                              placeholderTextColor={HUB_COLORS.muted}
                              keyboardType="numeric"
                              style={[styles.formInput, { flex: 1, borderRadius: 10 }]}
                            />
                            <TextInput
                              value={addrLng}
                              onChangeText={setAddrLng}
                              placeholder="Lng (optional)"
                              placeholderTextColor={HUB_COLORS.muted}
                              keyboardType="numeric"
                              style={[styles.formInput, { flex: 1, borderRadius: 10 }]}
                            />
                          </View>
                          <TouchableOpacity
                            onPress={() => setAddrIsDefault((v) => !v)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                          >
                            <View
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: 4,
                                borderWidth: 1.5,
                                borderColor: HUB_COLORS.wine,
                                backgroundColor: addrIsDefault ? HUB_COLORS.wine : '#FFFFFF',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {addrIsDefault ? (
                                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✓</Text>
                              ) : null}
                            </View>
                            <Text style={{ fontSize: 12, color: HUB_COLORS.ink, fontWeight: '600' }}>
                              {isEn ? 'Set as default delivery address' : 'ዋና አድራሻ አድርግ'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            disabled={addrSaving}
                            onPress={() => void saveCustomerAddress()}
                            style={{
                              backgroundColor: HUB_COLORS.wine,
                              borderRadius: 12,
                              paddingVertical: 12,
                              alignItems: 'center',
                              opacity: addrSaving ? 0.6 : 1,
                            }}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                              {addrSaving
                                ? isEn ? 'Saving…' : 'በማስቀመጥ ላይ…'
                                : isEn ? 'Save Address' : 'አድራሻ አስቀምጥ'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {sortedHubAddresses.map((addr) => (
                        <View
                          key={addr.id}
                          style={{
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: addr.isDefault ? HUB_COLORS.wine : HUB_COLORS.border,
                            borderRadius: 16,
                            padding: 14,
                            gap: 4,
                          }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                              {addr.isDefault && (
                                <View
                                  style={{
                                    backgroundColor: HUB_COLORS.wine,
                                    borderRadius: 12,
                                    paddingHorizontal: 9,
                                    paddingVertical: 2.5,
                                  }}
                                >
                                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>
                                    {isEn ? 'Default' : 'ዋና'}
                                  </Text>
                                </View>
                              )}
                              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                                {hubFormatAddressTitle(addr)}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <TouchableOpacity onPress={() => openEditAddressForm(addr)}>
                                <Text style={{ fontSize: 16, color: HUB_COLORS.wine }}>✎</Text>
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => void deleteCustomerAddress(addr.id)}>
                                <Text style={{ fontSize: 15, color: HUB_COLORS.wine }}>🗑</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                          <Text style={{ fontSize: 12.5, color: HUB_COLORS.body }}>
                            {addr.address}
                            {addr.landmark ? `, ${addr.landmark}` : ''}
                          </Text>
                          <Text style={{ fontSize: 11.5, color: HUB_COLORS.muted }}>
                            📍 {addr.city}
                            {addr.coords ? ` · GPS ${addr.coords.lat.toFixed(4)}, ${addr.coords.lng.toFixed(4)}` : ''}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                            <TouchableOpacity
                              onPress={() => applySavedAddressToCheckout(addr, true)}
                              style={{
                                backgroundColor: HUB_COLORS.wine,
                                borderRadius: 10,
                                paddingHorizontal: 12,
                                paddingVertical: 7,
                              }}
                            >
                              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                                {isEn ? 'Use for Delivery' : 'ለማድረስ ተጠቀም'}
                              </Text>
                            </TouchableOpacity>
                            {!addr.isDefault && (
                              <TouchableOpacity
                                onPress={() => void setDefaultCustomerAddress(addr.id)}
                                style={{
                                  borderWidth: 1,
                                  borderColor: HUB_COLORS.wine,
                                  borderRadius: 10,
                                  paddingHorizontal: 12,
                                  paddingVertical: 7,
                                }}
                              >
                                <Text style={{ color: HUB_COLORS.wine, fontSize: 11, fontWeight: '700' }}>
                                  {isEn ? 'Set Default' : 'ዋና አድርግ'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* SUB-VIEW: FULL WISHLIST */}
                  {customerHubTab === 'wishlist' && (
                    <View style={{ gap: 10 }}>
                      {hubWishlistNotice ? (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.pinkSoft,
                            borderRadius: 12,
                            padding: 9,
                          }}
                        >
                          <Text style={{ color: HUB_COLORS.wine, fontSize: 11.5, fontWeight: '700', textAlign: 'center' }}>
                            {hubWishlistNotice}
                          </Text>
                        </View>
                      ) : null}
                      {hubWishlistProducts.length > 0 && (
                        <TouchableOpacity
                          onPress={addAllWishlistToBagExpo}
                          style={{
                            borderWidth: 1.2,
                            borderColor: HUB_COLORS.wine,
                            backgroundColor: HUB_COLORS.card,
                            borderRadius: 12,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 7,
                          }}
                        >
                          <HubSolidBagIcon color={HUB_COLORS.wine} size={17} />
                          <Text style={{ color: HUB_COLORS.wine, fontSize: 12.5, fontWeight: '700' }}>
                            {isEn ? `Add All to Bag (${hubWishlistProducts.length})` : `ሁሉንም ወደ ቦርሳ ጨምር`}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {hubWishlistProducts.length === 0 ? (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            padding: 24,
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Text style={{ fontSize: 28, color: '#A1A1AA' }}>♥</Text>
                          <Text style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {isEn ? 'Your wishlist is empty' : 'የተቀመጠ ዕቃ የለም'}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setShowAuthModal(false);
                              setActiveTab('shop');
                            }}
                            style={{
                              backgroundColor: HUB_COLORS.wine,
                              borderRadius: 12,
                              paddingHorizontal: 18,
                              paddingVertical: 10,
                              marginTop: 4,
                            }}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
                              {isEn ? 'Browse Store' : 'ሱቁን ይጎብኙ'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                          {hubWishlistProducts.map((prod) => (
                            <View
                              key={prod.id}
                              style={{
                                width: '48.3%',
                                backgroundColor: HUB_COLORS.card,
                                borderWidth: 1,
                                borderColor: HUB_COLORS.border,
                                borderRadius: 16,
                                padding: 8,
                              }}
                            >
                              <TouchableOpacity
                                onPress={() => {
                                  setShowAuthModal(false);
                                  openProductDetails(prod);
                                }}
                                style={{
                                  width: '100%',
                                  aspectRatio: 0.8,
                                  borderRadius: 12,
                                  backgroundColor: '#F4F4F5',
                                  overflow: 'hidden',
                                  position: 'relative',
                                }}
                              >
                                {prod.images?.[0] ? (
                                  <Image
                                    source={resolveImageSource(prod.images[0], apiBaseUrl)}
                                    style={{ width: '100%', height: '100%' }}
                                    resizeMode="cover"
                                  />
                                ) : null}
                                <TouchableOpacity
                                  onPress={() => toggleFavorite(prod.id)}
                                  style={{
                                    position: 'absolute',
                                    top: 6,
                                    right: 6,
                                    width: 26,
                                    height: 26,
                                    borderRadius: 13,
                                    backgroundColor: '#FFFFFF',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text style={{ fontSize: 13, color: HUB_COLORS.wine }}>♥</Text>
                                </TouchableOpacity>
                              </TouchableOpacity>
                              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: HUB_COLORS.ink, marginTop: 7 }}>
                                {isEn ? prod.name : prod.nameAm || prod.name}
                              </Text>
                              <Text style={{ fontSize: 12, fontWeight: '800', color: HUB_COLORS.wine, marginTop: 2 }}>
                                ETB {prod.price.toLocaleString('en-US')}
                              </Text>
                              <TouchableOpacity
                                onPress={() => addSingleWishlistToBagExpo(prod)}
                                style={{
                                  marginTop: 7,
                                  backgroundColor: HUB_COLORS.wine,
                                  borderRadius: 9,
                                  paddingVertical: 7,
                                  alignItems: 'center',
                                }}
                              >
                                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                                  {isEn ? 'Add to Bag' : 'ወደ ቦርሳ ጨምር'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}
                      <ExpoWishlistShareAndAlerts
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        language={language}
                        products={products}
                        onOpenProductId={(pid) => {
                          setShowAuthModal(false);
                          const target = products.find((p) => p.id === pid);
                          if (target) openProductDetails(target);
                        }}
                        onOpenSharedToken={(tok) => {
                          setShowAuthModal(false);
                          setSharedWishlistModalToken(tok);
                        }}
                      />
                    </View>
                  )}

                  {customerHubTab === 'rewards' && (
                    <ExpoLoyaltyPanel
                      apiBaseUrl={apiBaseUrl}
                      authToken={authToken}
                      language={language}
                      onApplyVoucherCode={(code) => {
                        applyPromoCode(code);
                        setShowAuthModal(false);
                        setActiveTab('cart');
                        openCheckoutModal();
                      }}
                    />
                  )}

                  {/* SUB-VIEW: SECURITY */}
                  {customerHubTab === 'security' && (
                    <View style={{ gap: 11 }}>
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.mintBg,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.mintBorder,
                          borderRadius: 16,
                          padding: 14,
                          flexDirection: 'row',
                          gap: 12,
                          alignItems: 'flex-start',
                        }}
                      >
                        <HubShieldCheckIcon size={28} color={HUB_COLORS.green} />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={{ fontSize: 14, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {currentUser.emailVerified
                              ? isEn ? 'Your account is secure' : 'መለያዎ ደህንነቱ የተጠበቀ ነው'
                              : isEn ? 'Session & Account Status' : 'የመለያ ሁኔታ'}
                          </Text>
                          <Text style={{ fontSize: 11.5, color: HUB_COLORS.green }}>{securitySub}</Text>
                          <Text style={{ fontSize: 11.5, color: HUB_COLORS.green }}>
                            {isEn ? 'Email status: ' : 'ኢሜይል: '}
                            {currentUser.emailVerified
                              ? isEn ? 'Verified' : 'ተረጋግጧል'
                              : currentUser.email
                                ? isEn ? 'Not verified' : 'አልተረጋገጠም'
                                : isEn ? 'Not provided' : 'አልተጨመረም'}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 16,
                          padding: 15,
                          gap: 9,
                        }}
                      >
                        <Text style={{ fontSize: 14.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                          {isEn ? 'Change Password' : 'የይለፍ ቃል ቀይር'}
                        </Text>
                        {profileFeedback ? (
                          <View style={{ backgroundColor: HUB_COLORS.pinkSoft, borderRadius: 10, padding: 9 }}>
                            <Text style={{ fontSize: 11.5, color: HUB_COLORS.wine, fontWeight: '600' }}>
                              {profileFeedback}
                            </Text>
                          </View>
                        ) : null}
                        <TextInput
                          value={profileCurrentPw}
                          onChangeText={setProfileCurrentPw}
                          placeholder={isEn ? 'Current Password' : 'የአሁኑ የይለፍ ቃል'}
                          placeholderTextColor={HUB_COLORS.muted}
                          secureTextEntry
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TextInput
                          value={profileNewPw}
                          onChangeText={setProfileNewPw}
                          placeholder={
                            currentUser.role === 'customer'
                              ? isEn ? 'New Password (6+ characters)' : 'አዲስ የይለፍ ቃል (6+)'
                              : 'New Password / PIN (4+ characters)'
                          }
                          placeholderTextColor={HUB_COLORS.muted}
                          secureTextEntry
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TextInput
                          value={profileConfirmPw}
                          onChangeText={setProfileConfirmPw}
                          placeholder={isEn ? 'Confirm New Password' : 'ያረጋግጡ'}
                          placeholderTextColor={HUB_COLORS.muted}
                          secureTextEntry
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TouchableOpacity
                          disabled={profileSaving}
                          onPress={() => void changeProfilePassword()}
                          style={{
                            backgroundColor: HUB_COLORS.wine,
                            borderRadius: 12,
                            paddingVertical: 12,
                            alignItems: 'center',
                            opacity: profileSaving ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                            {profileSaving
                              ? isEn ? 'Updating…' : 'በማዘመን ላይ…'
                              : isEn ? 'Update Password' : 'የይለፍ ቃል አዘምን'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <ActiveSessionsCard
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        language={language}
                        onRevokedCurrent={handleLogout}
                      />

                      <TouchableOpacity
                        onPress={handleLogout}
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: '#FECACA',
                          borderRadius: 14,
                          paddingVertical: 12,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: HUB_COLORS.danger, fontSize: 13, fontWeight: '700' }}>
                          {isEn ? 'Sign Out of This Device' : 'ከመለያ ውጣ'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* SUB-VIEW: INBOX / NOTIFICATIONS */}
                  {customerHubTab === 'inbox' && (
                    <View style={{ gap: 9 }}>
                      {unreadNotificationCount > 0 && (
                        <TouchableOpacity
                          onPress={() => void markNotificationsRead()}
                          style={{ alignSelf: 'flex-end', paddingVertical: 4 }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: HUB_COLORS.wine }}>
                            {isEn ? 'Mark all read' : 'ሁሉንም አንብብ'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {notifications.length === 0 ? (
                        <View
                          style={{
                            backgroundColor: HUB_COLORS.card,
                            borderWidth: 1,
                            borderColor: HUB_COLORS.border,
                            borderRadius: 12,
                            padding: 24,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 12.5, color: HUB_COLORS.muted, textAlign: 'center' }}>
                            {isEn
                              ? 'Order updates, support replies & restock alerts appear here.'
                              : 'የትዕዛዝ ሁኔታ እና የድጋፍ መልሶች እዚህ ይታያሉ።'}
                          </Text>
                        </View>
                      ) : (
                        notifications.slice(0, 20).map((item) => (
                          <TouchableOpacity
                            key={item.id}
                            onPress={() => handleCustomerNotificationPress(item)}
                            style={{
                              backgroundColor: item.isRead ? HUB_COLORS.card : HUB_COLORS.pinkSoft,
                              borderWidth: 1,
                              borderColor: item.isRead ? HUB_COLORS.border : HUB_COLORS.pinkBorder,
                              borderRadius: 14,
                              padding: 12,
                              flexDirection: 'row',
                              gap: 10,
                              alignItems: 'center',
                            }}
                          >
                            {item.itemSummary?.thumbnail ? (
                              <Image
                                source={resolveImageSource(item.itemSummary.thumbnail, apiBaseUrl)}
                                style={{ width: 44, height: 44, borderRadius: 8 }}
                                resizeMode="cover"
                              />
                            ) : null}
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                                {isEn ? item.title : item.titleAm}
                              </Text>
                              <Text style={{ fontSize: 11.5, color: HUB_COLORS.body, marginTop: 2 }}>
                                {isEn ? item.body : item.bodyAm}
                              </Text>
                              {item.createdAt ? (
                                <Text style={{ fontSize: 10, color: HUB_COLORS.muted, marginTop: 4 }}>
                                  {hubFormatDateTime(item.createdAt)}
                                </Text>
                              ) : null}
                            </View>
                            {(item.orderId || item.productId) ? (
                              <Text style={{ fontSize: 18, color: HUB_COLORS.accent }}>›</Text>
                            ) : null}
                          </TouchableOpacity>
                        ))
                      )}
                    </View>
                  )}

                  {/* SUB-VIEW: EDIT PROFILE */}
                  {customerHubTab === 'profile' && (
                    <View style={{ gap: 11 }}>
                      <View
                        style={{
                          backgroundColor: HUB_COLORS.pinkSoft,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.pinkBorder,
                          borderRadius: 12,
                          padding: 14,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 13,
                        }}
                      >
                        {currentUser.avatarUrl ? (
                          <Image
                            source={resolveImageSource(currentUser.avatarUrl, apiBaseUrl)}
                            style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#FFFFFF' }}
                          />
                        ) : (
                          <View
                            style={{
                              width: 64,
                              height: 64,
                              borderRadius: 32,
                              backgroundColor: HUB_COLORS.wine,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800' }}>
                              {hubGetInitials(currentUser.name)}
                            </Text>
                          </View>
                        )}
                        <View style={{ flex: 1, gap: 6 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                            {isEn ? 'Profile Photo' : 'የመገለጫ ፎቶ'}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TouchableOpacity
                              disabled={avatarUploading}
                              onPress={() => void pickAndSaveCustomerAvatar()}
                              style={{
                                backgroundColor: HUB_COLORS.wine,
                                borderRadius: 10,
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                              }}
                            >
                              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                                {avatarUploading
                                  ? isEn ? 'Uploading…' : 'በመጫን ላይ…'
                                  : isEn ? 'Upload Photo' : 'ፎቶ ጫን'}
                              </Text>
                            </TouchableOpacity>
                            {currentUser.avatarUrl ? (
                              <TouchableOpacity
                                disabled={avatarUploading}
                                onPress={() => void removeCustomerAvatar()}
                                style={{
                                  backgroundColor: '#FFFFFF',
                                  borderWidth: 1,
                                  borderColor: HUB_COLORS.pinkBorder,
                                  borderRadius: 10,
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                }}
                              >
                                <Text style={{ color: HUB_COLORS.wine, fontSize: 11, fontWeight: '700' }}>
                                  {isEn ? 'Remove' : 'አስወግድ'}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        </View>
                      </View>

                      <View
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: HUB_COLORS.border,
                          borderRadius: 12,
                          padding: 15,
                          gap: 9,
                        }}
                      >
                        <Text style={{ fontSize: 14.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                          {isEn ? 'Personal Information' : 'የግል መረጃ'}
                        </Text>
                        {profileFeedback ? (
                          <View style={{ backgroundColor: HUB_COLORS.pinkSoft, borderRadius: 10, padding: 9 }}>
                            <Text style={{ fontSize: 11.5, color: HUB_COLORS.wine, fontWeight: '600' }}>
                              {profileFeedback}
                            </Text>
                          </View>
                        ) : null}
                        <TextInput
                          value={profileName}
                          onChangeText={setProfileName}
                          placeholder={isEn ? 'Full Name' : 'ሙሉ ስም'}
                          placeholderTextColor={HUB_COLORS.muted}
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TextInput
                          value={profilePhone}
                          onChangeText={setProfilePhone}
                          placeholder={isEn ? 'Phone Number' : 'ስልክ ቁጥር'}
                          placeholderTextColor={HUB_COLORS.muted}
                          keyboardType="phone-pad"
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TextInput
                          value={profileEmail}
                          onChangeText={setProfileEmail}
                          placeholder={isEn ? 'Email Address' : 'ኢሜይል'}
                          placeholderTextColor={HUB_COLORS.muted}
                          keyboardType="email-address"
                          autoCapitalize="none"
                          style={[styles.formInput, { borderRadius: 10 }]}
                        />
                        <TouchableOpacity
                          disabled={profileSaving}
                          onPress={() => void saveProfileDetails()}
                          style={{
                            backgroundColor: HUB_COLORS.wine,
                            borderRadius: 12,
                            paddingVertical: 12,
                            alignItems: 'center',
                            opacity: profileSaving ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                            {profileSaving
                              ? isEn ? 'Saving…' : 'በማስቀመጥ ላይ…'
                              : isEn ? 'Save Changes' : 'ለውጦችን አስቀምጥ'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        onPress={handleLogout}
                        style={{
                          backgroundColor: HUB_COLORS.card,
                          borderWidth: 1,
                          borderColor: '#FECACA',
                          borderRadius: 14,
                          paddingVertical: 12,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: HUB_COLORS.danger, fontSize: 13, fontWeight: '700' }}>
                          {isEn ? 'Sign Out' : 'ውጣ'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  </>
                  )}
                </ScrollView>

                {/* Fixed 5-Item Bottom Navigation Bar */}
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderTopWidth: 1,
                    borderTopColor: HUB_COLORS.border,
                    flexDirection: 'row',
                    paddingTop: 8,
                    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
                    paddingHorizontal: 4,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => {
                      setShowAuthModal(false);
                      setActiveTab('shop');
                    }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}
                  >
                    <BoutiqueHomeIcon color={HUB_COLORS.body} />
                    <Text style={{ fontSize: 10, fontWeight: '600', color: HUB_COLORS.body }}>
                      {isEn ? 'Home' : 'መነሻ'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setShowAuthModal(false);
                      setActiveTab('shop');
                      setShowCategoryDrawer(true);
                    }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}
                  >
                    <BoutiqueCategoriesIcon color={HUB_COLORS.body} />
                    <Text style={{ fontSize: 10, fontWeight: '600', color: HUB_COLORS.body }}>
                      {isEn ? 'Categories' : 'ምድቦች'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setShowAuthModal(false);
                      setActiveTab('shop');
                      mainScrollRef.current?.scrollToOffset({ offset: 0, animated: true });
                    }}
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}
                  >
                    <BoutiqueSearchIcon color={HUB_COLORS.body} />
                    <Text style={{ fontSize: 10, fontWeight: '600', color: HUB_COLORS.body }}>
                      {isEn ? 'Search' : 'ፈልግ'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => goHubTab('wishlist')}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 1,
                      borderTopWidth: 2,
                      borderTopColor:
                        customerHubTab === 'wishlist' ? HUB_COLORS.accentBright : 'transparent',
                      marginTop: -8,
                      paddingTop: 6,
                    }}
                  >
                    <View style={{ position: 'relative' }}>
                      <Text
                        style={{
                          fontSize: 19,
                          lineHeight: 21,
                          color:
                            customerHubTab === 'wishlist' ? HUB_COLORS.accent : HUB_COLORS.body,
                        }}
                      >
                        {customerHubTab === 'wishlist' ? '♥' : '♡'}
                      </Text>
                      {hubWishlistProducts.length > 0 && (
                        <View
                          style={{
                            position: 'absolute',
                            top: -4,
                            right: -10,
                            minWidth: 16,
                            height: 16,
                            borderRadius: 8,
                            backgroundColor: HUB_COLORS.badgeRed,
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingHorizontal: 3,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 8.5, fontWeight: '800' }}>
                            {hubWishlistProducts.length > 99 ? '99+' : hubWishlistProducts.length}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: customerHubTab === 'wishlist' ? '800' : '600',
                        color: customerHubTab === 'wishlist' ? HUB_COLORS.ink : HUB_COLORS.body,
                      }}
                    >
                      {isEn ? 'Wishlist' : 'ምወዳቸው'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => goHubTab('overview')}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      borderTopWidth: 2,
                      borderTopColor:
                        customerHubTab !== 'wishlist' ? HUB_COLORS.accentBright : 'transparent',
                      marginTop: -8,
                      paddingTop: 6,
                    }}
                  >
                    <BoutiqueUserIcon
                      color={customerHubTab !== 'wishlist' ? HUB_COLORS.ink : HUB_COLORS.body}
                    />
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: customerHubTab !== 'wishlist' ? '800' : '600',
                        color: customerHubTab !== 'wishlist' ? HUB_COLORS.ink : HUB_COLORS.body,
                      }}
                    >
                      {isEn ? 'Profile' : 'መገለጫ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })() : (
          <View style={styles.sheetOverlay}>
            <View style={styles.cameraSheetCard}>
              <View style={styles.cameraSheetHeader}>
                <View style={styles.cameraSheetHeaderLeft}>
                  <View style={styles.cameraBadgeIcon}>
                    <BoutiqueUserIcon color={COLORS.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cameraSheetTitle}>
                      {currentUser
                        ? (language === 'en' ? 'Your Belika Account' : 'የበሊካ መለያዎ')
                        : resetStep
                          ? (language === 'en' ? 'Reset Password' : 'የይለፍ ቃል ቀይር')
                          : showOtpStep
                            ? (language === 'en' ? 'Verify Email Address' : 'ኢሜይልዎን ያረጋግጡ')
                            : authMode === 'signup'
                              ? (language === 'en' ? 'Create Customer Account' : 'የደንበኛ መለያ ይፍጠሩ')
                              : authMode === 'claim-owner'
                                ? (language === 'en' ? 'Setup Store Owner Account' : 'የባለቤት መለያ አዘጋጅ')
                                : (language === 'en' ? 'Sign In' : 'ወደ መለያ ይግቡ')}
                    </Text>
                    <Text style={styles.cameraSheetSubtitle}>
                      {resetStep === 'passcode'
                        ? (language === 'en' ? 'Reset Owner password with Admin Setup Passcode' : 'የባለቤት የይለፍ ቃልዎን በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ')
                        : resetStep
                          ? (language === 'en' ? 'Verify with the 6-digit code sent to your email' : 'በኢሜይል የተላከውን የ6 አሃዝ ኮድ ያስገቡ')
                          : showOtpStep
                            ? (language === 'en' ? 'Enter the 6-digit code sent to your email' : 'ወደ ኢሜይልዎ የተላከውን የ6 አሃዝ ኮድ ያስገቡ')
                            : (language === 'en' ? 'Customers & Belika Staff use the same sign-in' : 'ደንበኞች እና የበሊካ ሰራተኞች በአንድ መለያ ይገባሉ')}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setShowAuthModal(false);
                    setResetStep(null);
                    setShowOtpStep(false);
                  }}
                  style={styles.sheetCloseButton}
                >
                  <Text style={styles.sheetCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                style={{ maxHeight: Dimensions.get('window').height * 0.78 }}
                contentContainerStyle={{ padding: 18 }}
                keyboardShouldPersistTaps="handled"
              >
              {/* Server Status & URL Switcher — visible to Owner Admin or if server offline */}
              {(currentUser?.role === 'owner' || serverReachable !== 'online') && (
                <>
                  <View style={styles.serverPillBox}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.serverPillText}>
                        {serverReachable === 'online'
                          ? '● Server Online · Cloud Sync Ready'
                          : serverReachable === 'not-published'
                            ? '⚠ Shared URL Returned 404 (Not Published)'
                            : serverReachable === 'checking'
                              ? 'Checking Belika server…'
                              : '● Server Unreachable (Offline Mode)'}
                      </Text>
                      <Text style={styles.staffMeta} numberOfLines={1}>
                        {apiBaseUrl}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.foldToggleBadge}
                      onPress={() => setShowServerConfigInAuth((v) => !v)}
                    >
                      <Text style={styles.foldToggleText}>
                        {showServerConfigInAuth ? 'Hide URL' : 'Server URL'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {(showServerConfigInAuth || serverReachable === 'not-published') && (
                    <View style={styles.serverConfigCard}>
                      <Text style={styles.filterSubLabel}>
                        {serverReachable === 'not-published'
                          ? 'Tip: Click "Share / Publish App" in AI Studio for the Shared URL, or switch to Dev URL while testing:'
                          : 'Belika Server URL'}
                      </Text>
                      <TextInput
                        value={apiBaseUrl}
                        onChangeText={setApiBaseUrl}
                        placeholder="https://..."
                        placeholderTextColor={COLORS.subtle}
                        autoCapitalize="none"
                        style={styles.formInput}
                      />
                      <View style={styles.staffActions}>
                        <TouchableOpacity
                          style={styles.primarySmallButton}
                          onPress={() => void testServerConnection()}
                        >
                          <Text style={styles.primarySmallButtonText}>Test Server</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondarySmallButton}
                          onPress={() => {
                            setApiBaseUrl(PUBLISHED_API_BASE);
                            setServerTestMsg(null);
                          }}
                        >
                          <Text style={styles.secondarySmallButtonText}>Published (ai.studio)</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondarySmallButton}
                          onPress={() => {
                            setApiBaseUrl(SHARED_API_BASE);
                            setServerTestMsg(null);
                          }}
                        >
                          <Text style={styles.secondarySmallButtonText}>Shared URL</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondarySmallButton}
                          onPress={() => {
                            setApiBaseUrl(DEV_API_BASE);
                            setServerTestMsg(null);
                          }}
                        >
                          <Text style={styles.secondarySmallButtonText}>Dev URL</Text>
                        </TouchableOpacity>
                      </View>
                      {serverTestMsg ? <Text style={styles.serverStatusText}>{serverTestMsg}</Text> : null}
                    </View>
                  )}
                </>
              )}

              {resetStep === 'request' ? (
                <View style={{ gap: 12, marginTop: 10 }}>
                  {authError ? (
                    <View style={styles.errorBannerBox}>
                      <Text style={styles.errorBannerText}>{authError}</Text>
                    </View>
                  ) : null}
                  <Text style={{ fontSize: 12, color: COLORS.muted }}>
                    {language === 'en'
                      ? 'Enter the email address or phone linked to your account to receive a 6-digit reset code.'
                      : 'የ6 አሃዝ የይለፍ ቃል መቀየሪያ ኮድ ለማግኘት ኢሜይል ወይም ስልክ ያስገቡ።'}
                  </Text>
                  <TextInput
                    value={resetIdentifier}
                    onChangeText={setResetIdentifier}
                    placeholder={language === 'en' ? 'Email or registered phone' : 'ኢሜይል ወይም ስልክ'}
                    placeholderTextColor={COLORS.subtle}
                    autoCapitalize="none"
                    style={styles.formInput}
                  />
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => void requestResetOtp()}
                    disabled={authSubmitting}
                  >
                    <Text style={styles.primaryButtonText}>
                      {authSubmitting
                        ? 'Sending…'
                        : language === 'en'
                          ? 'Send Reset Code'
                          : 'ኮድ ላክ'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setResetStep(null);
                      setAuthError(null);
                    }}
                    style={{ alignSelf: 'center', marginTop: 4 }}
                  >
                    <Text style={{ fontSize: 12, color: '#52525B', textDecorationLine: 'underline' }}>
                      {language === 'en' ? 'Back to Sign In' : 'ወደ መግቢያ ተመለስ'}
                    </Text>
                  </TouchableOpacity>
                  {hasOwnerSetup && passcodeRequired ? (
                    <TouchableOpacity
                      onPress={() => {
                        setAuthError(null);
                        if (!resetIdentifier.trim() && ownerLoginHint) {
                          setResetIdentifier(ownerLoginHint);
                        }
                        setResetStep('passcode');
                      }}
                      style={{
                        marginTop: 4,
                        borderWidth: 1,
                        borderColor: '#ECE8E2',
                        backgroundColor: '#FEF3E8',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#D9741F', textAlign: 'center' }}>
                        {language === 'en'
                          ? 'Store Owner? Reset instantly with Admin Passcode'
                          : 'የመደብሩ ባለቤት ነዎት? በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : resetStep === 'passcode' ? (
                <View style={{ gap: 12, marginTop: 10 }}>
                  {authError ? (
                    <View style={styles.errorBannerBox}>
                      <Text style={styles.errorBannerText}>{authError}</Text>
                    </View>
                  ) : null}
                  <View style={{ backgroundColor: '#FEF3E8', borderWidth: 1, borderColor: '#F8D4B0', padding: 11 }}>
                    <Text style={{ fontSize: 12, color: '#7C2D12', lineHeight: 17 }}>
                      {language === 'en'
                        ? 'Enter your Owner email, Admin Setup Passcode, and a new password to sign in immediately.'
                        : 'የባለቤት ኢሜይልዎን፣ የአስተዳዳሪ ሚስጥር ቃልን እና አዲስ የይለፍ ቃል ያስገቡ።'}
                    </Text>
                  </View>
                  <TextInput
                    value={resetIdentifier}
                    onChangeText={setResetIdentifier}
                    placeholder={ownerLoginHint || (language === 'en' ? 'Owner email' : 'የባለቤት ኢሜይል')}
                    placeholderTextColor={COLORS.subtle}
                    autoCapitalize="none"
                    style={styles.formInput}
                  />
                  <View style={{ position: 'relative' }}>
                    <TextInput
                      value={resetOwnerPasscode}
                      onChangeText={setResetOwnerPasscode}
                      placeholder={language === 'en' ? 'Admin Setup Passcode' : 'የአስተዳዳሪ ሚስጥር ቃል'}
                      placeholderTextColor={COLORS.subtle}
                      secureTextEntry={!showOwnerResetPasscode}
                      style={[styles.formInput, { marginTop: 0, paddingRight: 60 }]}
                    />
                    <TouchableOpacity
                      onPress={() => setShowOwnerResetPasscode((v) => !v)}
                      style={{ position: 'absolute', right: 12, top: 12 }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B' }}>
                        {showOwnerResetPasscode ? (language === 'en' ? 'Hide' : 'ደብቅ') : (language === 'en' ? 'Show' : 'አሳይ')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ position: 'relative' }}>
                    <TextInput
                      value={resetNewPassword}
                      onChangeText={setResetNewPassword}
                      placeholder={language === 'en' ? 'New Owner Password (6+ chars)' : 'አዲስ የይለፍ ቃል (6+)'}
                      placeholderTextColor={COLORS.subtle}
                      secureTextEntry={!showResetPassword}
                      style={[styles.formInput, { marginTop: 0, paddingRight: 60 }]}
                    />
                    <TouchableOpacity
                      onPress={() => setShowResetPassword((v) => !v)}
                      style={{ position: 'absolute', right: 12, top: 12 }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B' }}>
                        {showResetPassword ? (language === 'en' ? 'Hide' : 'ደብቅ') : (language === 'en' ? 'Show' : 'አሳይ')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => void completeOwnerPasscodeReset()}
                    disabled={authSubmitting}
                  >
                    <Text style={styles.primaryButtonText}>
                      {authSubmitting
                        ? 'Updating…'
                        : language === 'en'
                          ? 'Reset Owner Password & Sign In'
                          : 'የባለቤት የይለፍ ቃል ቀይርና ግባ'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setAuthError(null);
                      setResetStep('request');
                    }}
                    style={{ alignSelf: 'center', marginTop: 4 }}
                  >
                    <Text style={{ fontSize: 12, color: '#52525B', textDecorationLine: 'underline' }}>
                      {language === 'en' ? 'Use Email Reset Code instead' : 'በኢሜይል ኮድ ተጠቀም'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : resetStep === 'verify' ? (
                <View style={{ gap: 12, marginTop: 10 }}>
                  {authError ? (
                    <View style={styles.errorBannerBox}>
                      <Text style={styles.errorBannerText}>{authError}</Text>
                    </View>
                  ) : null}
                  <View style={{ backgroundColor: '#F4F4F5', padding: 12, borderRadius: 2 }}>
                    <Text style={{ fontSize: 12, color: COLORS.ink, fontWeight: '600' }}>
                      {language === 'en'
                        ? `Reset code sent to ${resetEmail}`
                        : `ኮድ ወደ ${resetEmail} ተልኳል`}
                    </Text>
                    {devResetHint ? (
                      <Text style={{ fontSize: 11, color: '#DC2626', marginTop: 6, fontWeight: '700' }}>
                        {language === 'en' ? `[Dev/Demo Code]: ${devResetHint}` : `[የሙከራ ኮድ]: ${devResetHint}`}
                      </Text>
                    ) : null}
                  </View>
                  <TextInput
                    value={resetCode}
                    onChangeText={setResetCode}
                    placeholder="123456"
                    placeholderTextColor={COLORS.subtle}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.formInput, { textAlign: 'center', fontSize: 18, letterSpacing: 6, fontWeight: 'bold' }]}
                  />
                  <View style={{ position: 'relative' }}>
                    <TextInput
                      value={resetNewPassword}
                      onChangeText={setResetNewPassword}
                      placeholder={language === 'en' ? 'New Password (6+ chars)' : 'አዲስ የይለፍ ቃል (6+)'}
                      placeholderTextColor={COLORS.subtle}
                      secureTextEntry={!showResetPassword}
                      style={[styles.formInput, { marginTop: 0, paddingRight: 60 }]}
                    />
                    <TouchableOpacity
                      onPress={() => setShowResetPassword((v) => !v)}
                      style={{ position: 'absolute', right: 12, top: 12 }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B' }}>
                        {showResetPassword ? (language === 'en' ? 'Hide' : 'ደብቅ') : (language === 'en' ? 'Show' : 'አሳይ')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => void completeResetPassword()}
                    disabled={authSubmitting}
                  >
                    <Text style={styles.primaryButtonText}>
                      {authSubmitting
                        ? 'Updating…'
                        : language === 'en'
                          ? 'Update Password & Sign In'
                          : 'የይለፍ ቃል ቀይርና ግባ'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setResetStep(null);
                      setAuthError(null);
                    }}
                    style={{ alignSelf: 'center', marginTop: 4 }}
                  >
                    <Text style={{ fontSize: 12, color: '#52525B', textDecorationLine: 'underline' }}>
                      {language === 'en' ? 'Cancel' : 'ሰርዝ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.studioUnderlineBar}>
                    {(
                      [
                        { id: 'signin', label: language === 'en' ? 'Sign In' : 'ግባ' },
                        { id: 'signup', label: language === 'en' ? 'Create Account' : 'ተመዝገብ' },
                        ...(!hasOwnerSetup
                          ? [{ id: 'claim-owner' as const, label: language === 'en' ? 'Owner Setup' : 'ባለቤት' }]
                          : []),
                      ] as Array<{ id: 'signin' | 'signup' | 'claim-owner'; label: string }>
                    ).map((m) => {
                      const active = authMode === m.id;
                      return (
                        <TouchableOpacity
                          key={m.id}
                          onPress={() => {
                            setAuthMode(m.id);
                            setAuthError(null);
                          }}
                          style={[styles.studioUnderlineTab, active && styles.studioUnderlineTabActive]}
                        >
                          <Text style={[styles.studioUnderlineText, active && styles.studioUnderlineTextActive]}>
                            {m.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {hasOwnerSetup && authMode === 'signin' && (
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: '#E5E7EB',
                        backgroundColor: '#FAF8F5',
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        marginTop: 8,
                      }}
                    >
                      <Text style={{ fontSize: 11, color: '#4A4A48', lineHeight: 16 }}>
                        {language === 'en'
                          ? 'Owner Admin is active on this store.'
                          : 'የባለቤት መለያ ቀድሞውኑ ነቅቷል።'}
                      </Text>
                      {ownerLoginHint && (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C', marginTop: 2 }}>
                          Owner login: {ownerLoginHint}
                        </Text>
                      )}
                    </View>
                  )}

                  {serverReachable !== 'online' && (
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: '#ECE8E2',
                        backgroundColor: '#FEF3E8',
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        marginTop: 8,
                      }}
                    >
                      <Text style={{ fontSize: 11, color: '#D9741F', lineHeight: 16 }}>
                        {language === 'en'
                          ? 'Shared server unreachable or private. In AI Studio, click Share / Publish App and set visibility to "Anyone with the link".'
                          : 'ሰርቨሩ አልተገኘም። በAI Studio ውስጥ "Share / Publish App" የሚለውን "Anyone with the link" ያድርጉት።'}
                      </Text>
                    </View>
                  )}

                  {authError ? (
                    <View style={styles.errorBannerBox}>
                      <Text style={styles.errorBannerText}>{authError}</Text>
                    </View>
                  ) : null}

                  {showOtpStep ? (
                    <View style={{ gap: 12, marginTop: 10 }}>
                      <View style={{ backgroundColor: '#F4F4F5', padding: 12, borderRadius: 2 }}>
                        <Text style={{ fontSize: 13, color: '#111', fontWeight: '600' }}>
                          {language === 'en' ? 'Check your email' : 'ኢሜይልዎን ይፈትሹ'}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#52525B', marginTop: 4 }}>
                          {language === 'en'
                            ? `We sent a 6-digit verification code to ${pendingOtpEmail}.`
                            : `የ6 አሃዝ ማረጋገጫ ኮድ ወደ ${pendingOtpEmail} ልከናል።`}
                        </Text>
                        {devOtpHint ? (
                          <Text style={{ fontSize: 11, color: '#DC2626', marginTop: 6, fontWeight: '700' }}>
                            {language === 'en' ? `[Dev/Demo Code]: ${devOtpHint}` : `[የሙከራ ኮድ]: ${devOtpHint}`}
                          </Text>
                        ) : null}
                      </View>
                      <TextInput
                        value={otpCode}
                        onChangeText={setOtpCode}
                        placeholder="123456"
                        placeholderTextColor={COLORS.subtle}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={[styles.formInput, { textAlign: 'center', fontSize: 18, letterSpacing: 6, fontWeight: 'bold' }]}
                      />
                      <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={() => void verifyAndCompleteOtp()}
                        disabled={authSubmitting}
                      >
                        <Text style={styles.primaryButtonText}>
                          {authSubmitting ? 'Verifying…' : (language === 'en' ? 'Verify & Complete Account' : 'ኮዱን አረጋግጥ')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setShowOtpStep(false)}
                        style={{ alignSelf: 'center', marginTop: 4 }}
                      >
                        <Text style={{ fontSize: 12, color: '#52525B', textDecorationLine: 'underline' }}>
                          {language === 'en' ? 'Back to registration details' : 'ወደ መለያ መሙያ ተመለስ'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      {(authMode === 'signup' || authMode === 'claim-owner') && (
                        <TextInput
                          value={authName}
                          onChangeText={setAuthName}
                          placeholder={language === 'en' ? 'Full Name' : 'ሙሉ ስም'}
                          placeholderTextColor={COLORS.subtle}
                          style={styles.formInput}
                        />
                      )}
                      <TextInput
                        value={authIdentifier}
                        onChangeText={setAuthIdentifier}
                        placeholder={
                          language === 'en'
                            ? 'Phone (+2519…) or Email Address'
                            : 'ስልክ ቁጥር ወይም ኢሜል'
                        }
                        placeholderTextColor={COLORS.subtle}
                        autoCapitalize="none"
                        style={styles.formInput}
                      />
                      {authMode === 'signup' && (
                        <TextInput
                          value={authPhone}
                          onChangeText={setAuthPhone}
                          placeholder={language === 'en' ? 'Phone number (for delivery)' : 'ስልክ ቁጥር'}
                          placeholderTextColor={COLORS.subtle}
                          keyboardType="phone-pad"
                          style={styles.formInput}
                        />
                      )}
                      <View style={{ position: 'relative', marginTop: 10 }}>
                        <TextInput
                          value={authPassword}
                          onChangeText={setAuthPassword}
                          placeholder={
                            authMode === 'claim-owner'
                              ? 'New Owner Password / PIN'
                              : language === 'en'
                                ? 'Password or Staff PIN'
                                : 'የይለፍ ቃል / ፒን'
                          }
                          placeholderTextColor={COLORS.subtle}
                          secureTextEntry={!showPassword}
                          style={[styles.formInput, { marginTop: 0, paddingRight: 60 }]}
                        />
                        <TouchableOpacity
                          onPress={() => setShowPassword(!showPassword)}
                          style={{ position: 'absolute', right: 12, top: 12 }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B' }}>
                            {showPassword ? (language === 'en' ? 'Hide' : 'ደብቅ') : (language === 'en' ? 'Show' : 'አሳይ')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      {authMode === 'signin' && (
                        <TouchableOpacity
                          onPress={() => {
                            setAuthError(null);
                            setResetIdentifier(authIdentifier);
                            setResetCode('');
                            setResetNewPassword('');
                            setDevResetHint(null);
                            setResetStep('request');
                          }}
                          style={{ alignSelf: 'flex-end', marginTop: 8 }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B', textDecorationLine: 'underline' }}>
                            {language === 'en' ? 'Forgot password?' : 'የይለፍ ቃል ረሱ?'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {authMode === 'claim-owner' && passcodeRequired && (
                        <TextInput
                          value={authOwnerPin}
                          onChangeText={setAuthOwnerPin}
                          placeholder="Admin setup passcode"
                          placeholderTextColor={COLORS.subtle}
                          secureTextEntry
                          style={styles.formInput}
                        />
                      )}
                      <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={() => void submitAuth()}
                        disabled={authSubmitting}
                      >
                        <Text style={styles.primaryButtonText}>
                          {authSubmitting
                            ? 'Please wait…'
                            : authMode === 'signup'
                              ? language === 'en'
                                ? 'Create Customer Account'
                                : 'መለያ ፍጠር'
                              : authMode === 'claim-owner'
                                ? 'Claim Owner Admin'
                                : language === 'en'
                                  ? 'Sign In'
                                  : 'ግባ'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {(serverReachable !== 'online' || authError) && (
                    <TouchableOpacity
                      style={styles.offlineProfileBtn}
                      onPress={continueOfflineCustomer}
                    >
                      <Text style={styles.offlineProfileBtnText}>
                        {language === 'en'
                          ? 'Continue with Offline Customer Profile (Local Checkout)'
                          : 'ያለ ሰርቨር በስልክ መለያ ይቀጥሉ'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View
                    style={{
                      marginTop: 14,
                      borderTopWidth: 1,
                      borderTopColor: COLORS.line,
                      paddingTop: 12,
                    }}
                  >
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        borderWidth: 1,
                        borderColor: COLORS.lineStrong,
                        backgroundColor: '#FAF8F5',
                        paddingVertical: 11,
                        borderRadius: 2,
                      }}
                      onPress={() => {
                        setShowAuthModal(false);
                        setTrackLookupResult(null);
                        setTrackLookupError(null);
                        setShowTrackLookupModal(true);
                      }}
                    >
                      <BoutiquePackageIcon color={COLORS.ink} />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }}>
                        {language === 'en'
                          ? 'Track an Order (Order ID + Phone)'
                          : 'ትዕዛዝ ተከታተል'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
            </View>
          </View>
          )}
        </Modal>
        )}

        {/* Direct Customer Support Modal */}
        {showSupportModal && (
        <Modal
          visible={showSupportModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowSupportModal(false)}
        >
          <View style={styles.sheetOverlay}>
            <View style={styles.cameraSheetCard}>
              <View style={styles.cameraSheetHeader}>
                <View style={styles.cameraSheetHeaderLeft}>
                  <View style={styles.cameraBadgeIcon}>
                    <BoutiqueMessageIcon color={COLORS.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cameraSheetTitle}>
                      {language === 'en' ? 'Belika Customer Support' : 'የቤሊካ ደንበኞች ድጋፍ'}
                    </Text>
                    <Text style={styles.cameraSheetSubtitle}>
                      {language === 'en'
                        ? 'Direct help for orders, payments, and branch delivery'
                        : 'ፈጣን ድጋፍ ለትዕዛዝ፣ ክፍያ እና ማድረሻ'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setShowSupportModal(false)}
                  style={styles.sheetCloseButton}
                >
                  <Text style={styles.sheetCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                style={{ maxHeight: Dimensions.get('window').height * 0.78 }}
                contentContainerStyle={{ padding: 18 }}
                keyboardShouldPersistTaps="handled"
              >
              <View style={styles.guidanceCard}>
                <Text style={styles.guidanceTitle}>
                  {language === 'en' ? 'Need urgent payment or delivery help?' : 'ፈጣን እገዛ ይፈልጋሉ?'}
                </Text>
                {(() => {
                  const supBranch = branches[department === 'All' ? 'Women' : department];
                  return (
                    <View style={styles.branchActionRow}>
                      <TouchableOpacity
                        style={styles.branchActionBtn}
                        onPress={() =>
                          void openExternalUrl(`tel:${supBranch.supportPhone.replace(/\s+/g, '')}`, 'Call Support')
                        }
                      >
                        <Text style={styles.branchActionText}>📞 {supBranch.supportPhone}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.branchActionBtn}
                        onPress={() => void openExternalUrl(supBranch.telegramSupport, 'Telegram Support')}
                      >
                        <Text style={styles.branchActionText}>✈️ Telegram</Text>
                      </TouchableOpacity>
                      {Boolean(supBranch.tiktokUrl?.trim()) && (
                        <TouchableOpacity
                          style={styles.branchActionBtn}
                          onPress={() => void openExternalUrl(supBranch.tiktokUrl, 'TikTok')}
                        >
                          <Text style={styles.branchActionText}>🎵 TikTok</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.branchActionBtn}
                        onPress={() => void openExternalUrl(INSTAGRAM_URL, 'Instagram')}
                      >
                        <Text style={styles.branchActionText}>📸 Instagram</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })()}
              </View>

              <Text style={styles.formLabel}>{language === 'en' ? 'Topic' : 'ርዕስ'}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                {['Order & Payment', 'Delivery / Location', 'Size Exchange', 'Product Question'].map((top) => (
                  <TouchableOpacity
                    key={top}
                    onPress={() => setSupportTopic(top)}
                    style={[styles.miniChip, supportTopic === top && styles.miniChipActive]}
                  >
                    <Text style={[styles.miniChipText, supportTopic === top && styles.miniChipTextActive]}>
                      {top}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TextInput
                value={supportOrderId}
                onChangeText={setSupportOrderId}
                placeholder={language === 'en' ? 'Order ID (optional, e.g. BL-123456)' : 'የትዕዛዝ መለያ (አማራጭ)'}
                placeholderTextColor={COLORS.muted}
                style={styles.formInput}
              />
              <TextInput
                value={supportMessageText}
                onChangeText={setSupportMessageText}
                placeholder={
                  language === 'en'
                    ? 'Explain your issue (e.g. payment approval delay, location change)…'
                    : 'መልዕክትዎን እዚህ ይጻፉ…'
                }
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.formInput, { minHeight: 96, textAlignVertical: 'top' }]}
              />
              {supportFeedback ? <Text style={styles.serverStatusText}>{supportFeedback}</Text> : null}

              <TouchableOpacity style={styles.primaryButton} onPress={() => void submitSupportMessage()}>
                <Text style={styles.primaryButtonText}>
                  {language === 'en' ? 'Send to Support Team' : 'መልዕክት ላክ'}
                </Text>
              </TouchableOpacity>

              {supportMessages.length > 0 && (
                <View style={{ marginTop: 18 }}>
                  <Text style={styles.staffSectionTitle}>
                    {language === 'en' ? 'Your Recent Messages' : 'የቅርብ መልዕክቶች'}
                  </Text>
                  {supportMessages.slice(0, 6).map((msg) => (
                    <View key={msg.id} style={styles.staffCard}>
                      <Text style={styles.staffCardTitle}>
                        {msg.topic} · {msg.status.toUpperCase()}
                      </Text>
                      <Text style={styles.staffMeta}>{msg.message}</Text>
                      {msg.reply ? (
                        <Text style={[styles.staffMeta, { color: COLORS.forest, fontWeight: '700' }]}>
                          Belika Reply: {msg.reply}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
            </View>
          </View>
        </Modal>
        )}

        {/* Staff Tools Modal */}
        {showStaff && (
        <Modal
          visible={showStaff}
          animationType="slide"
          onRequestClose={() => setShowStaff(false)}
        >
          <View style={styles.staffSafe}>
            <ScrollView
              ref={staffScrollRef}
              contentContainerStyle={styles.staffContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Compact Single Charcoal Brand Header + Inline Command Title & 4-Segment Branch Switcher */}
              <View
                style={{
                  backgroundColor: COLORS.ink,
                  borderBottomWidth: 1.5,
                  borderBottomColor: COLORS.accentStrong,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginHorizontal: -12,
                  marginTop: -12,
                  marginBottom: 12,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <TouchableOpacity
                    onPress={() => setShowStaff(false)}
                    accessibilityLabel={language === 'en' ? 'Back to shop' : 'ወደ መደብር ተመለስ'}
                    style={{ width: 38, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }}>←</Text>
                  </TouchableOpacity>
                  <View style={{ backgroundColor: '#FFFFFF', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2.5 }}>
                    <Image
                      source={BELIKA_LOGO_TRANSPARENT}
                      style={{ width: 76, height: 18 }}
                      resizeMode="contain"
                      accessibilityLabel="BELIKA"
                    />
                  </View>
                  <View style={{ width: 1, height: 14, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                  <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '700', letterSpacing: 1.3 }}>
                    ONLINE STORE
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setStaffSection('profile')}
                  accessibilityLabel={language === 'en' ? 'My Executive Profile' : 'የግል መገለጫ'}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 7,
                    overflow: 'hidden',
                    backgroundColor: '#FFFFFF',
                    borderWidth: staffSection === 'profile' ? 2 : 1,
                    borderColor: staffSection === 'profile' ? '#C5A46D' : 'rgba(255,255,255,0.45)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {currentUser?.avatarUrl ? (
                    <Image
                      source={resolveImageSource(currentUser.avatarUrl, apiBaseUrl)}
                      style={{ width: 34, height: 34 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={{ color: '#D9741F', fontSize: 11, fontWeight: '800' }}>
                      {(currentUser?.name || 'BL').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.staffWebHeaderWrap}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#D9741F' }}>
                      {isOwnerUser ? (language === 'en' ? 'Store Owner' : 'ባለቤት') : (language === 'en' ? 'Branch Merchant' : 'ነጋዴ')}
                      {' · '}
                      <Text style={{ color: '#52525B', fontWeight: '500' }}>
                        {effectiveAdminBranch ? `Belika ${effectiveAdminBranch}` : (language === 'en' ? 'All Shops (ETB)' : 'ሁሉም (ETB)')}
                      </Text>
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 21,
                        fontWeight: '700',
                        color: '#24242C',
                        marginTop: 1,
                      }}
                    >
                      {isOwnerUser ? (language === 'en' ? 'Owner Command Center' : 'የባለቤት መቆጣጠሪያ') : t.staffTitle}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                      disabled={exportingCsvType !== null}
                      onPress={() => void exportCsvReport('sales')}
                      style={{
                        minHeight: 36,
                        paddingHorizontal: 10,
                        borderRadius: 7,
                        borderWidth: 1,
                        borderColor: '#E7E1DA',
                        backgroundColor: '#FFFFFF',
                        justifyContent: 'center',
                        opacity: exportingCsvType === 'sales' ? 0.6 : 1,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
                        {exportingCsvType === 'sales' ? '…' : '↓ Sales'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={exportingCsvType !== null}
                      onPress={() => void exportCsvReport('inventory')}
                      style={{
                        minHeight: 36,
                        paddingHorizontal: 10,
                        borderRadius: 7,
                        borderWidth: 1,
                        borderColor: '#E7E1DA',
                        backgroundColor: '#FFFFFF',
                        justifyContent: 'center',
                        opacity: exportingCsvType === 'inventory' ? 0.6 : 1,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
                        {exportingCsvType === 'inventory' ? '…' : '↓ Stock'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Single-Row 4-Segment Branch Scope Switcher (Zero orphan wrap) */}
                {isOwnerUser && (
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E7E1DA',
                      borderRadius: 8,
                      padding: 3,
                      gap: 3,
                      marginBottom: 10,
                    }}
                  >
                    {(['All', 'Men', 'Women', 'Kids'] as Department[]).map((dep) => {
                      const activeScope = ownerAdminBranchFilter === dep;
                      return (
                        <TouchableOpacity
                          key={`owner-scope-${dep}`}
                          onPress={() => setOwnerAdminBranchFilter(dep)}
                          style={{
                            flex: 1,
                            minHeight: 36,
                            borderRadius: 6,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: activeScope ? '#24242C' : 'transparent',
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: 11.5,
                              fontWeight: '700',
                              color: activeScope ? '#FFFFFF' : '#52525B',
                            }}
                          >
                            {dep === 'All' ? (language === 'en' ? 'All' : 'ሁሉም') : departmentLabel(dep)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.studioUnderlineBar}
                >
                  {(
                    [
                      { id: 'hub', label: language === 'en' ? 'HUB' : 'ዳሽቦርድ', count: merchantMetrics.openOrders + pendingApprovalCount },
                      {
                        id: 'workspace',
                        label: language === 'en' ? 'TASKS' : 'ተግባራት',
                        count: workspaceTasks.filter((tk) => tk.status !== 'completed').length,
                      },
                      { id: 'orders', label: t.orders.toUpperCase(), count: scopedOrders.length },
                      { id: 'catalog', label: language === 'en' ? 'UPLOAD & AI' : 'ዕቃ ይጫኑ', count: scopedStaffProducts.length },
                      {
                        id: 'stock',
                        label: language === 'en' ? 'STOCK' : 'ክምችት',
                        count: pendingApprovalCount > 0 ? pendingApprovalCount : scopedStaffProducts.length,
                      },
                      { id: 'sales', label: language === 'en' ? 'WALK-IN POS' : 'የመደብር ሽያጭ', count: scopedShopSales.length },
                      { id: 'categories', label: t.categories.toUpperCase(), count: scopedCategories.length },
                      {
                        id: 'waitlist',
                        label: language === 'en' ? 'WAITLIST' : 'ተጠባባቂ',
                        count: waitlistEntries.filter((w) => w.status === 'pending').length,
                      },
                      { id: 'promos', label: language === 'en' ? 'PROMOS' : 'ቅናሾች', count: promos.length },
                      { id: 'customers', label: language === 'en' ? 'CUSTOMERS' : 'ደንበኞች', count: registeredCustomers.length },
                      ...(isOwnerUser
                        ? [
                            { id: 'staff' as const, label: language === 'en' ? 'STAFF' : 'ሰራተኞች', count: staffAccounts.length },
                            { id: 'store' as const, label: language === 'en' ? 'STORE' : 'መደብር', count: undefined },
                            { id: 'audit' as const, label: language === 'en' ? 'AUDIT' : 'ኦዲት', count: undefined },
                          ]
                        : []),
                      { id: 'profile', label: language === 'en' ? 'PROFILE' : 'መገለጫ', count: undefined },
                    ] as Array<{ id: StaffSection; label: string; count?: number }>
                  ).map((tab) => {
                    const isActive = staffSection === tab.id;
                    return (
                      <TouchableOpacity
                        key={tab.id}
                        onPress={() => {
                          setStaffSection(tab.id);
                          if (tab.id === 'customers') void loadCustomers();
                          if (tab.id === 'workspace') void loadWorkspaceOverview();
                          if (tab.id === 'staff') void loadOwnerDirectory();
                          if (tab.id === 'store') void loadSystemCapacity();
                          if (tab.id === 'audit') void loadAuditReport();
                        }}
                        style={[styles.studioUnderlineTab, isActive && styles.studioUnderlineTabActive]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Text style={[styles.studioUnderlineText, isActive && styles.studioUnderlineTextActive]}>
                            {tab.label}
                          </Text>
                          {typeof tab.count === 'number' && (
                            <View style={[styles.studioCountBadge, isActive && styles.studioCountBadgeActive]}>
                              <Text style={[styles.studioCountBadgeText, isActive && { color: COLORS.white }]}>
                                {tab.count}
                              </Text>
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Crisp Light Live Store Alerts Bar (Ref-linked to Order / Product / Sale / Support) */}
              <View style={styles.adminAlertsBar}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: unreadNotificationCount > 0 ? '#D9741F' : '#A1A1AA',
                      }}
                    />
                    <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.7, color: '#24242C' }}>
                      {language === 'en'
                        ? `LIVE STORE ALERTS (${unreadNotificationCount} UNREAD)`
                        : `ቀጥታ ማሳወቂያዎች (${unreadNotificationCount})`}
                    </Text>
                  </View>
                  {unreadNotificationCount > 0 && (
                    <TouchableOpacity onPress={() => void markNotificationsRead()}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#B85D12' }}>
                        {language === 'en' ? 'Mark all read' : 'ሁሉንም አንብብ'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                {notifications.length === 0 ? (
                  <Text style={{ fontSize: 11.5, color: COLORS.muted }}>
                    {language === 'en'
                      ? 'Order, payment, walk-in sale, stock & approval alerts appear here. Tap any alert to jump straight to it.'
                      : 'የትዕዛዝ፣ የክፍያ እና የክምችት ማሳወቂያዎች እዚህ ይታያሉ።'}
                  </Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {notifications.slice(0, 8).map((notif) => (
                      <TouchableOpacity
                        key={`staff-alert-${notif.id}`}
                        onPress={() => handleStaffNotificationPress(notif)}
                        style={[
                          styles.adminAlertCard,
                          !notif.isRead && styles.adminAlertCardUnread,
                        ]}
                      >
                        {notif.itemSummary?.thumbnail ? (
                          <Image
                            source={resolveImageSource(notif.itemSummary.thumbnail, apiBaseUrl)}
                            style={{ width: 42, height: 42, borderRadius: 6 }}
                            resizeMode="cover"
                          />
                        ) : null}
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color: !notif.isRead ? '#D9741F' : '#24242C',
                            }}
                          >
                            {!notif.isRead ? '● ' : ''}
                            {language === 'en' ? notif.title : notif.titleAm}
                          </Text>
                          {notif.itemSummary ? (
                            <Text numberOfLines={1} style={{ fontSize: 10.5, color: COLORS.muted, marginTop: 2 }}>
                              {notif.itemSummary.productName}
                              {notif.itemSummary.color ? ` · ${notif.itemSummary.color}` : ''}
                              {notif.itemSummary.quantity ? ` ×${notif.itemSummary.quantity}` : ''}
                            </Text>
                          ) : (
                            <Text numberOfLines={1} style={{ fontSize: 10.5, color: COLORS.muted, marginTop: 2 }}>
                              {language === 'en' ? notif.body : notif.bodyAm}
                            </Text>
                          )}
                          <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#D9741F', marginTop: 3 }}>
                            {notif.department && notif.department !== 'All' ? `${notif.department.toUpperCase()} · ` : ''}
                            {notif.orderId ? `${notif.orderId} · ` : ''}
                            Tap to open ›
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>

              {staffSection === 'hub' && (() => {
                const pendingApprovalProducts = scopedStaffProducts.filter((p) => p.approvalStatus === 'pending_approval');
                const pendingPaymentOrders = scopedOrders.filter(
                  (o) =>
                    o.status !== 'cancelled' &&
                    Boolean(o.paymentMethod) &&
                    o.paymentMethod !== 'cod' &&
                    o.paymentStatus !== 'merchant_verified' &&
                    o.paymentStatus !== 'gateway_verified' &&
                    o.paymentStatus !== 'rejected',
                );
                const openSupportList = scopedSupportMessages.filter((m) => m.status === 'open');
                const lowStockList = scopedStaffProducts.flatMap((p) =>
                  (p.variants ?? [])
                    .filter((v) => v.stock <= 2)
                    .map((v) => ({ product: p, variant: v })),
                );
                const stockConflictList = scopedOrders.filter(
                  (o) =>
                    o.status === 'requested' &&
                    o.paymentStatus === 'gateway_verified' &&
                    typeof (o as StoreOrder & { note?: string }).note === 'string' &&
                    String((o as StoreOrder & { note?: string }).note).includes('STOCK CONFLICT'),
                );
                const actionTotal =
                  pendingApprovalProducts.length +
                  pendingPaymentOrders.length +
                  stockConflictList.length +
                  openSupportList.length +
                  lowStockList.length;

                return (
                  <View style={{ gap: 12 }}>
                    {/* Sub-view segmented toggle inside Hub */}
                    <View
                      style={{
                        flexDirection: 'row',
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#E7E1DA',
                        borderRadius: 10,
                        padding: 4,
                        gap: 4,
                      }}
                    >
                      <TouchableOpacity
                        onPress={() => setHubSubTab('queue')}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 7,
                          backgroundColor: hubSubTab === 'queue' ? '#24242C' : 'transparent',
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: hubSubTab === 'queue' ? '#FFFFFF' : '#24242C' }}>
                          {language === 'en' ? `Action Queue (${actionTotal})` : `ተግባራት (${actionTotal})`}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setHubSubTab('analytics')}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 7,
                          backgroundColor: hubSubTab === 'analytics' ? '#24242C' : 'transparent',
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: hubSubTab === 'analytics' ? '#FFFFFF' : '#24242C' }}>
                          {language === 'en' ? 'Analytics & Targets' : 'ትንተና እና ግቦች'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {hubSubTab === 'analytics' ? (
                      <ExpoAnalyticsIntelligencePanel
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken ?? ''}
                        language={language}
                        isOwner={isOwnerUser}
                        staffBranch={scopedBranch ?? 'All'}
                        onJumpToStockIntel={() => {
                          setStaffSection('stock');
                          setStockSubTab('intel');
                        }}
                        onNotify={(msg, tone) =>
                          Alert.alert(
                            tone === 'error' ? (language === 'en' ? 'Notice' : 'ማሳሰቢያ') : 'Belika Studio',
                            msg,
                          )
                        }
                      />
                    ) : (
                      <>
                    {/* Hairline-Ruled 2x2 Executive KPI Grid (Zero Clipping) */}
                    <View
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#E7E1DA',
                        borderRadius: 12,
                        overflow: 'hidden',
                      }}
                    >
                      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#ECE8E2' }}>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setStaffSection('sales')}
                          style={{ flex: 1, padding: 13, borderRightWidth: 1, borderRightColor: '#ECE8E2', minHeight: 96, justifyContent: 'space-between' }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#52525B' }}>
                              {language === 'en' ? 'Gross Revenue' : 'ጠቅላላ ሽያጭ'}
                            </Text>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#1F7A4D' }}>
                              {language === 'en' ? 'Live' : 'ቀጥታ'}
                            </Text>
                          </View>
                          <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: '#24242C', marginTop: 6, fontVariant: ['tabular-nums'] }}>
                            ETB {merchantMetrics.activeRevenue.toLocaleString('en-US')}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 10.5, color: '#71717A', marginTop: 4, fontVariant: ['tabular-nums'] }}>
                            Onl {merchantMetrics.onlineRevenue.toLocaleString('en-US')} · POS {merchantMetrics.walkInRevenue.toLocaleString('en-US')}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setStaffSection('orders')}
                          style={{ flex: 1, padding: 13, minHeight: 96, justifyContent: 'space-between' }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#52525B' }}>
                              {language === 'en' ? 'Active Orders' : 'ንቁ ትዕዛዞች'}
                            </Text>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: merchantMetrics.requestedCount > 0 ? '#D97706' : '#1F7A4D' }}>
                              {merchantMetrics.requestedCount > 0 ? `${merchantMetrics.requestedCount} new` : (language === 'en' ? 'On track' : 'በጥሩ')}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 18, fontWeight: '800', color: '#24242C', marginTop: 6, fontVariant: ['tabular-nums'] }}>
                            {merchantMetrics.openOrders}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 10.5, color: '#71717A', marginTop: 4, fontVariant: ['tabular-nums'] }}>
                            {merchantMetrics.confirmedCount} pack · {merchantMetrics.outForDeliveryCount} transit
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ flexDirection: 'row' }}>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setHubQueueFilter('payments')}
                          style={{ flex: 1, padding: 13, borderRightWidth: 1, borderRightColor: '#ECE8E2', minHeight: 96, justifyContent: 'space-between' }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#52525B' }}>
                              {language === 'en' ? 'Pending Payouts' : 'ክፍያ ማጣሪያ'}
                            </Text>
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color: stockConflictList.length > 0 ? '#DC2626' : pendingPaymentOrders.length > 0 ? '#D97706' : '#1F7A4D',
                              }}
                            >
                              {stockConflictList.length > 0
                                ? `${stockConflictList.length} conflict`
                                : pendingPaymentOrders.length > 0
                                  ? `${pendingPaymentOrders.length} checks`
                                  : (language === 'en' ? 'Clear' : 'ንጹህ')}
                            </Text>
                          </View>
                          <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: '#24242C', marginTop: 6, fontVariant: ['tabular-nums'] }}>
                            ETB {merchantMetrics.pendingPayoutAmount.toLocaleString('en-US')}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 10.5, color: '#71717A', marginTop: 4 }}>
                            {stockConflictList.length > 0
                              ? (language === 'en' ? 'Paid Chapa stock check' : 'የቻፓ ክምችት ማጣሪያ')
                              : pendingPaymentOrders.length > 0
                                ? (language === 'en' ? 'Transfers awaiting review' : 'ማረጋገጫ የሚጠብቁ')
                                : (language === 'en' ? 'All transfers reconciled' : 'ሁሉም ተረጋግጠዋል')}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setStaffSection('customers')}
                          style={{ flex: 1, padding: 13, minHeight: 96, justifyContent: 'space-between' }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#52525B' }}>
                              {language === 'en' ? 'Fulfillment' : 'የማድረስ ምጣኔ'}
                            </Text>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: COLORS.accentStrong, fontVariant: ['tabular-nums'] }}>
                              {merchantMetrics.publishedCount} live
                            </Text>
                          </View>
                          <Text style={{ fontSize: 18, fontWeight: '800', color: '#24242C', marginTop: 6, fontVariant: ['tabular-nums'] }}>
                            {merchantMetrics.fulfillmentRate}%
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 10.5, color: '#71717A', marginTop: 4, fontVariant: ['tabular-nums'] }}>
                            {merchantMetrics.completedCount} done · {registeredCustomers.length} acc
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Collapsible Fulfillment Pipeline */}
                    <View style={styles.adminSectionCard}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => setHubFulfillmentOpen((prev) => !prev)}
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                      >
                        <View>
                          <Text style={styles.adminCardTitle}>
                            {language === 'en' ? 'Fulfillment Pipeline' : 'የትዕዛዝ ሂደት'}
                          </Text>
                          <Text style={styles.kpiSub}>
                            {language === 'en'
                              ? 'Tap stage to manage orders · Tap header to expand/collapse'
                              : 'ትዕዛዞችን ለማየት ይንኩ'}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.ink }}>
                          {hubFulfillmentOpen ? 'Hide ▴' : 'Show ▾'}
                        </Text>
                      </TouchableOpacity>

                      {hubFulfillmentOpen && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                          {(
                            [
                              { label: t.requested, count: merchantMetrics.requestedCount, bg: '#FFFBEB', border: '#FDE68A', color: '#B45309' },
                              { label: t.confirmed, count: merchantMetrics.confirmedCount, bg: '#EFF6FF', border: '#BFDBFE', color: '#1D4ED8' },
                              { label: t.outForDelivery, count: merchantMetrics.outForDeliveryCount, bg: '#FEFCE8', border: '#FDE047', color: '#A16207' },
                              { label: t.completed, count: merchantMetrics.completedCount, bg: '#F0FDF4', border: '#BBF7D0', color: '#1F7A4D' },
                            ]
                          ).map((st) => (
                            <TouchableOpacity
                              key={`pipe-${st.label}`}
                              onPress={() => setStaffSection('orders')}
                              style={{
                                width: '48%',
                                backgroundColor: st.bg,
                                borderWidth: 1,
                                borderColor: st.border,
                                borderRadius: 8,
                                padding: 10,
                              }}
                            >
                              <Text style={{ fontSize: 10, fontWeight: '800', color: st.color }}>{st.label.toUpperCase()}</Text>
                              <Text style={{ fontSize: 18, fontWeight: '900', color: COLORS.ink, marginTop: 2 }}>{st.count}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>

                    {/* Action Queue Section */}
                    <View style={styles.adminSectionCard}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Text style={styles.adminCardTitle}>
                          {language === 'en' ? `Action Queue (${actionTotal})` : `አፋጣኝ ተግባራት (${actionTotal})`}
                        </Text>
                        {merchantMetrics.pendingPayoutAmount > 0 && (
                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: COLORS.accentStrong }}>
                            Pending: ETB {merchantMetrics.pendingPayoutAmount.toLocaleString('en-US')}
                          </Text>
                        )}
                      </View>

                      {/* Single-Row 5-Tab Underline Filter Bar (Zero clipping) */}
                      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#ECE8E2', marginBottom: 10 }}>
                        {(
                          [
                            { id: 'all', label: 'All', count: actionTotal },
                            { id: 'approvals', label: 'Appr', count: pendingApprovalProducts.length },
                            { id: 'payments', label: 'Pay', count: pendingPaymentOrders.length + stockConflictList.length },
                            { id: 'support', label: 'Disp', count: openSupportList.length },
                            { id: 'stock', label: 'Stock', count: lowStockList.length },
                          ] as const
                        ).map((qf) => {
                          const activeQ = hubQueueFilter === qf.id;
                          return (
                            <TouchableOpacity
                              key={`hq-${qf.id}`}
                              onPress={() => setHubQueueFilter(qf.id)}
                              style={{
                                flex: 1,
                                minHeight: 36,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderBottomWidth: activeQ ? 2 : 0,
                                borderBottomColor: COLORS.accentStrong,
                              }}
                            >
                              <Text
                                numberOfLines={1}
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: activeQ ? COLORS.accentStrong : '#71717A',
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {qf.label}{qf.count > 0 ? ` ${qf.count}` : ''}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {actionTotal === 0 ? (
                        <View
                          style={{
                            backgroundColor: COLORS.sand,
                            borderColor: '#ECE8E2',
                            borderWidth: 1,
                            borderRadius: 8,
                            paddingHorizontal: 12,
                            paddingVertical: 10,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#24242C' }}>
                              ✓  {language === 'en' ? 'All clear' : 'ሁሉም ንጹህ ነው'}
                            </Text>
                            <Text numberOfLines={1} style={{ fontSize: 11, color: '#71717A', marginTop: 1 }}>
                              {language === 'en'
                                ? 'No pending approvals, transfers, disputes, or low stock.'
                                : 'ምንም የሚጠበቅ አፋጣኝ ስራ የለም።'}
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => setStaffSection('catalog')} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                            <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.accentStrong }}>
                              {language === 'en' ? 'Add item →' : 'እቃ ጨምር →'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={{ gap: 8 }}>
                          {(hubQueueFilter === 'all' || hubQueueFilter === 'payments') &&
                            stockConflictList.map((ord) => (
                              <View
                                key={`hq-sc-${ord.id}`}
                                style={{
                                  backgroundColor: '#FEF2F2',
                                  borderWidth: 1,
                                  borderColor: '#FECACA',
                                  borderRadius: 8,
                                  padding: 11,
                                  gap: 4,
                                }}
                              >
                                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#DC2626' }}>
                                  {language === 'en' ? 'Paid · Stock conflict · Review required' : 'ተከፍሏል · የክምችት ግጭት'} · #{ord.id}
                                </Text>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#24242C', fontVariant: ['tabular-nums'] }}>
                                  {ord.customerName} · ETB {ord.total.toLocaleString('en-US')}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#52525B' }}>
                                  {(ord as StoreOrder & { note?: string }).note}
                                </Text>
                                <TouchableOpacity
                                  onPress={() => setStaffSection('orders')}
                                  style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: '#24242C', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 }}
                                >
                                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                                    {language === 'en' ? 'Review Order →' : 'ትዕዛዝ እይ →'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            ))}
                          {(hubQueueFilter === 'all' || hubQueueFilter === 'approvals') &&
                            pendingApprovalProducts.map((prod) => (
                              <View key={`hq-ap-${prod.id}`} style={styles.adminQueueItemCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Text style={styles.adminQueueBadge}>APPROVAL NEEDED</Text>
                                  <Text style={{ fontSize: 10.5, color: COLORS.muted }}>{prod.department}</Text>
                                </View>
                                <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>
                                  {language === 'en' ? prod.name : prod.nameAm} · ETB {prod.price.toLocaleString('en-US')}
                                </Text>
                                <Text style={styles.staffMeta}>
                                  {prod.submittedBy ? `Submitted by ${prod.submittedBy}` : prod.category}
                                </Text>
                                {isOwnerUser ? (
                                  <View style={styles.staffActions}>
                                    <TouchableOpacity
                                      style={[styles.primarySmallButton, { backgroundColor: '#1F7A4D', borderRadius: 6 }]}
                                      onPress={() => void approveProductOnServer(prod.id, 'approved')}
                                    >
                                      <Text style={styles.primarySmallButtonText}>✓ Approve</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={[styles.secondarySmallButton, { borderRadius: 6, borderColor: '#FECACA' }]}
                                      onPress={() => void approveProductOnServer(prod.id, 'rejected', 'Needs catalog review')}
                                    >
                                      <Text style={[styles.secondarySmallButtonText, { color: '#DC2626' }]}>✕ Reject</Text>
                                    </TouchableOpacity>
                                  </View>
                                ) : (
                                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#B85D12', marginTop: 6 }}>
                                    Waiting Owner Review
                                  </Text>
                                )}
                              </View>
                            ))}

                          {(hubQueueFilter === 'all' || hubQueueFilter === 'payments') &&
                            pendingPaymentOrders.map((ord) => (
                              <View key={`hq-pay-${ord.id}`} style={styles.adminQueueItemCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Text style={[styles.adminQueueBadge, { backgroundColor: '#EFF6FF', color: '#1D4ED8' }]}>
                                    PAYMENT VERIFICATION
                                  </Text>
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.ink }}>
                                    ETB {ord.total.toLocaleString('en-US')}
                                  </Text>
                                </View>
                                <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>
                                  {ord.id} · {ord.customerName}
                                </Text>
                                <Text style={styles.staffMeta}>
                                  {formatPaymentMethodLabel(ord.paymentMethod, language)}
                                  {ord.paymentReference ? ` · Ref: ${ord.paymentReference}` : ''}
                                </Text>
                                <View style={styles.staffActions}>
                                  <TouchableOpacity
                                    style={[styles.primarySmallButton, { backgroundColor: '#1F7A4D', borderRadius: 6 }]}
                                    onPress={() => void verifyOrderPayment(ord.id, 'verified')}
                                  >
                                    <Text style={styles.primarySmallButtonText}>Confirm Payment</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                                    onPress={() => void verifyOrderPayment(ord.id, 'rejected')}
                                  >
                                    <Text style={[styles.secondarySmallButtonText, { color: '#DC2626' }]}>Reject</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                                    onPress={() => {
                                      setFocusedOrderId(ord.id);
                                      setStaffSection('orders');
                                    }}
                                  >
                                    <Text style={styles.secondarySmallButtonText}>Inspect ›</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ))}

                          {(hubQueueFilter === 'all' || hubQueueFilter === 'support') &&
                            openSupportList.map((msg) => (
                              <View key={`hq-sup-${msg.id}`} style={styles.adminQueueItemCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Text style={[styles.adminQueueBadge, { backgroundColor: '#FEF2F2', color: '#DC2626' }]}>
                                    OPEN SUPPORT TICKET
                                  </Text>
                                  <Text style={{ fontSize: 10.5, color: COLORS.muted }}>{msg.topic}</Text>
                                </View>
                                <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>
                                  {msg.customerName} · {msg.contact}
                                </Text>
                                <Text style={styles.staffMeta}>{msg.message}</Text>
                                {hubReplyMsgId === msg.id ? (
                                  <View style={{ marginTop: 8, gap: 6 }}>
                                    <TextInput
                                      value={hubReplyDrafts[msg.id] ?? ''}
                                      onChangeText={(txt) =>
                                        setHubReplyDrafts((prev) => ({ ...prev, [msg.id]: txt }))
                                      }
                                      placeholder={language === 'en' ? 'Type quick reply…' : 'መልስ ይጻፉ…'}
                                      placeholderTextColor={COLORS.muted}
                                      style={[styles.formInput, { marginTop: 0 }]}
                                    />
                                    <View style={{ flexDirection: 'row', gap: 6 }}>
                                      <TouchableOpacity
                                        style={[styles.primarySmallButton, { borderRadius: 6 }]}
                                        onPress={() => {
                                          const draft = (hubReplyDrafts[msg.id] ?? '').trim();
                                          if (!draft) return;
                                          void replySupportMessage(msg.id, draft);
                                          setHubReplyMsgId(null);
                                        }}
                                      >
                                        <Text style={styles.primarySmallButtonText}>Send Reply</Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                                        onPress={() => setHubReplyMsgId(null)}
                                      >
                                        <Text style={styles.secondarySmallButtonText}>Cancel</Text>
                                      </TouchableOpacity>
                                    </View>
                                  </View>
                                ) : (
                                  <View style={styles.staffActions}>
                                    <TouchableOpacity
                                      style={[styles.primarySmallButton, { borderRadius: 6 }]}
                                      onPress={() => setHubReplyMsgId(msg.id)}
                                    >
                                      <Text style={styles.primarySmallButtonText}>Quick Reply</Text>
                                    </TouchableOpacity>
                                  </View>
                                )}
                              </View>
                            ))}

                          {(hubQueueFilter === 'all' || hubQueueFilter === 'stock') &&
                            lowStockList.slice(0, 12).map(({ product, variant }) => (
                              <View key={`hq-stk-${product.id}-${variant.id}`} style={styles.adminQueueItemCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <View style={{ flex: 1, paddingRight: 8 }}>
                                    <Text style={styles.staffCardTitle} numberOfLines={1}>
                                      {language === 'en' ? product.name : product.nameAm}
                                    </Text>
                                    <Text style={styles.staffMeta}>
                                      {variant.size} · {variant.color} · Remaining:{' '}
                                      <Text style={{ fontWeight: '800', color: variant.stock <= 0 ? '#DC2626' : '#B85D12' }}>
                                        {variant.stock}
                                      </Text>
                                    </Text>
                                  </View>
                                  <View style={{ flexDirection: 'row', gap: 6 }}>
                                    <TouchableOpacity
                                      style={[styles.stockAdjustButton, { borderRadius: 6 }]}
                                      onPress={() => adjustStock(product.id, variant.id, 1, 'restock')}
                                    >
                                      <Text style={styles.stockAdjustText}>+1</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={[styles.stockAdjustButton, { borderRadius: 6, paddingHorizontal: 8 }]}
                                      onPress={() => adjustStock(product.id, variant.id, 5, 'restock')}
                                    >
                                      <Text style={styles.stockAdjustText}>+5</Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              </View>
                            ))}
                        </View>
                      )}
                    </View>
                      </>
                    )}
                  </View>
                );
              })()}

              {staffSection === 'workspace' && (() => {
                const filteredTasks = workspaceTasks.filter((tk) => {
                  const matchesSeg =
                    workspaceSegment === 'all' ||
                    (workspaceSegment === 'urgent' && (tk.priority === 'urgent' || tk.status === 'urgent')) ||
                    (workspaceSegment === 'in_progress' && tk.status === 'in_progress') ||
                    (workspaceSegment === 'completed' && tk.status === 'completed');
                  const matchesDept = workspaceDeptFilter === 'All' || tk.department === workspaceDeptFilter;
                  return matchesSeg && matchesDept;
                });

                return (
                  <View style={{ gap: 12 }}>
                    <View style={styles.adminSectionCard}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.adminCardTitle}>
                            {language === 'en' ? 'Team Workspace & Tasks' : 'የቡድን ተግባራት'}
                          </Text>
                          <Text style={styles.kpiSub}>
                            {workspaceLoading
                              ? 'Syncing workspace…'
                              : `${workspaceTasks.filter((tItem) => tItem.status !== 'completed').length} active tasks · ${workspaceAudit.length} audit logs`}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                            onPress={() => void loadWorkspaceOverview()}
                          >
                            <Text style={styles.secondarySmallButtonText}>↻ Sync</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.primarySmallButton, { borderRadius: 6, backgroundColor: '#24242C' }]}
                            onPress={() => setShowTaskCreator((prev) => !prev)}
                          >
                            <Text style={styles.primarySmallButtonText}>
                              {showTaskCreator ? '✕ Close' : '+ New Task'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {showTaskCreator && (
                        <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.line }}>
                          <Text style={styles.filterSubLabel}>Task Title</Text>
                          <TextInput
                            value={newTaskTitle}
                            onChangeText={setNewTaskTitle}
                            placeholder="e.g. Confirm Telebirr receipt & dispatch Bole order"
                            placeholderTextColor={COLORS.muted}
                            style={styles.formInput}
                          />
                          <Text style={styles.filterSubLabel}>Notes / Instructions</Text>
                          <TextInput
                            value={newTaskDesc}
                            onChangeText={setNewTaskDesc}
                            placeholder="Optional details…"
                            placeholderTextColor={COLORS.muted}
                            multiline
                            style={[styles.formInput, { minHeight: 62, textAlignVertical: 'top' }]}
                          />
                          <Text style={[styles.filterSubLabel, { marginTop: 10 }]}>Department</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                            {STAFF_DEPARTMENTS.map((dep) => (
                              <TouchableOpacity
                                key={`nt-dep-${dep}`}
                                onPress={() => setNewTaskDept(dep)}
                                style={[styles.miniChip, newTaskDept === dep && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, newTaskDept === dep && styles.miniChipTextActive]}>{dep}</Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                          <Text style={[styles.filterSubLabel, { marginTop: 6 }]}>Priority</Text>
                          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                            {(['low', 'medium', 'high', 'urgent'] as const).map((prio) => (
                              <TouchableOpacity
                                key={`nt-pr-${prio}`}
                                onPress={() => setNewTaskPriority(prio)}
                                style={[styles.miniChip, newTaskPriority === prio && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, newTaskPriority === prio && styles.miniChipTextActive]}>
                                  {prio.toUpperCase()}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                          {workspaceTeam.length > 0 && (
                            <>
                              <Text style={[styles.filterSubLabel, { marginTop: 8 }]}>Assign To</Text>
                              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                                <TouchableOpacity
                                  onPress={() => setNewTaskAssigneeId('')}
                                  style={[styles.miniChip, newTaskAssigneeId === '' && styles.miniChipActive]}
                                >
                                  <Text style={[styles.miniChipText, newTaskAssigneeId === '' && styles.miniChipTextActive]}>Unassigned</Text>
                                </TouchableOpacity>
                                {workspaceTeam.map((tm) => (
                                  <TouchableOpacity
                                    key={`nt-as-${tm.id}`}
                                    onPress={() => setNewTaskAssigneeId(tm.id)}
                                    style={[styles.miniChip, newTaskAssigneeId === tm.id && styles.miniChipActive]}
                                  >
                                    <Text style={[styles.miniChipText, newTaskAssigneeId === tm.id && styles.miniChipTextActive]}>
                                      {tm.name}
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </ScrollView>
                            </>
                          )}
                          <TouchableOpacity
                            style={[styles.primaryButton, { borderRadius: 6, marginTop: 10 }]}
                            onPress={() => void createWorkspaceTask()}
                          >
                            <Text style={styles.primaryButtonText}>Create Task</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* Task Segment & Department Filters */}
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
                        {(
                          [
                            { id: 'all', label: `All (${workspaceTasks.length})` },
                            { id: 'urgent', label: 'Urgent' },
                            { id: 'in_progress', label: 'In Progress' },
                            { id: 'completed', label: 'Completed' },
                          ] as const
                        ).map((seg) => (
                          <TouchableOpacity
                            key={`ws-seg-${seg.id}`}
                            onPress={() => setWorkspaceSegment(seg.id)}
                            style={[styles.miniChip, { borderRadius: 6 }, workspaceSegment === seg.id && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, workspaceSegment === seg.id && styles.miniChipTextActive]}>
                              {seg.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>

                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
                        {(['All', ...STAFF_DEPARTMENTS] as const).map((dep) => (
                          <TouchableOpacity
                            key={`ws-dep-${dep}`}
                            onPress={() => setWorkspaceDeptFilter(dep)}
                            style={[
                              styles.miniChip,
                              { borderRadius: 6 },
                              workspaceDeptFilter === dep && { backgroundColor: '#FEF3E8', borderColor: '#D9741F' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                workspaceDeptFilter === dep && { color: '#D9741F' },
                              ]}
                            >
                              {dep}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>

                    {filteredTasks.length === 0 ? (
                      <View style={styles.adminSectionCard}>
                        <Text style={styles.emptyText}>
                          {language === 'en' ? 'No tasks in this view. Tap "+ New Task" to create one.' : 'በዚህ ክፍል ምንም ተግባር የለም።'}
                        </Text>
                      </View>
                    ) : (
                      filteredTasks.map((tk) => {
                        const statusBg =
                          tk.status === 'completed'
                            ? '#DCFCE7'
                            : tk.status === 'in_progress'
                              ? '#EFF6FF'
                              : tk.status === 'urgent' || tk.priority === 'urgent'
                                ? '#FEF2F2'
                                : '#F4F4F5';
                        const statusColor =
                          tk.status === 'completed'
                            ? '#1F7A4D'
                            : tk.status === 'in_progress'
                              ? '#1D4ED8'
                              : tk.status === 'urgent' || tk.priority === 'urgent'
                                ? '#DC2626'
                                : '#24242C';
                        return (
                          <View key={tk.id} style={styles.adminSectionCard}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <TouchableOpacity
                                onPress={() => void cycleWorkspaceTaskStatus(tk)}
                                style={{ backgroundColor: statusBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: '800', color: statusColor }}>
                                  {tk.status.replace('_', ' ').toUpperCase()} ↻
                                </Text>
                              </TouchableOpacity>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#B85D12' }}>
                                  {tk.priority.toUpperCase()} · {tk.department}
                                </Text>
                                <TouchableOpacity onPress={() => void deleteWorkspaceTask(tk.id)}>
                                  <Text style={styles.deleteIconText}>🗑</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                            <Text style={[styles.staffCardTitle, { marginTop: 6, textDecorationLine: tk.status === 'completed' ? 'line-through' : 'none' }]}>
                              {tk.title}
                            </Text>
                            {tk.description ? <Text style={styles.staffMeta}>{tk.description}</Text> : null}
                            <Text style={{ fontSize: 10.5, color: COLORS.subtle, marginTop: 5 }}>
                              {tk.assigneeName ? `Assignee: ${tk.assigneeName} · ` : ''}
                              Branch: {tk.branch || 'All'} · Tap status pill to cycle
                            </Text>
                          </View>
                        );
                      })
                    )}

                    {/* Team Audit Activity Feed */}
                    <View style={styles.adminSectionCard}>
                      <Text style={styles.adminCardTitle}>
                        {language === 'en' ? 'Recent Team Activity' : 'የቡድን እንቅስቃሴ መዝገብ'}
                      </Text>
                      {workspaceAudit.length === 0 ? (
                        <Text style={[styles.staffMeta, { marginTop: 6 }]}>No recent team activity logged yet.</Text>
                      ) : (
                        workspaceAudit.slice(0, 12).map((act) => (
                          <View
                            key={act.id}
                            style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.line, marginTop: 6 }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }}>
                              {act.actorName} · {act.action}
                            </Text>
                            {act.detail ? (
                              <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 1 }}>{act.detail}</Text>
                            ) : null}
                            <Text style={{ fontSize: 10, color: COLORS.subtle, marginTop: 2 }}>
                              {act.department ? `${act.department} · ` : ''}
                              {new Date(act.createdAt).toLocaleString()}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                );
              })()}

              {staffSection === 'orders' && (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.staffSectionTitle}>{t.orders}</Text>
                    {focusedOrderId && (
                      <TouchableOpacity
                        onPress={() => setFocusedOrderId(null)}
                        style={styles.foldToggleBadge}
                      >
                        <Text style={styles.foldToggleText}>Focused: {focusedOrderId} × Show All</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {scopedOrders.length === 0 ? (
                    <Text style={styles.emptyText}>{t.noOrders}</Text>
                  ) : (
                    (focusedOrderId
                      ? scopedOrders.filter((o) => o.id === focusedOrderId)
                      : scopedOrders
                    ).map((order) => (
                      <View
                        key={order.id}
                        style={[
                          styles.staffCard,
                          focusedOrderId === order.id && { borderColor: COLORS.gold, borderWidth: 2 },
                        ]}
                      >
                        <Text style={styles.staffCardTitle}>
                          {order.id} ·{' '}
                          {order.status === 'requested'
                            ? t.requested
                            : order.status === 'confirmed'
                              ? t.confirmed
                              : order.status === 'out-for-delivery'
                                ? t.outForDelivery
                                : order.status === 'completed'
                                  ? t.completed
                                  : t.cancelled}
                        </Text>
                        <Text style={styles.staffMeta}>
                          {order.customerName} · {order.customerPhone}
                        </Text>
                        <Text style={styles.staffMeta}>
                          {order.fulfillment === 'pickup'
                            ? t.pickup
                            : `${order.deliveryProvider?.toUpperCase() ?? 'DELIVERY'} · ${order.deliverySubcity ? `${order.deliverySubcity}, ` : ''}${order.deliveryCity ?? 'Addis Ababa'}`}{' '}
                          · ETB {order.total.toLocaleString('en-US')}
                          {order.paymentMethod ? ` · ${formatPaymentMethodLabel(order.paymentMethod, language)}` : ''}
                          {order.promoCode ? ` · ${order.promoCode}` : ''}
                        </Text>
                        {order.fulfillment === 'delivery' && order.deliveryAddress ? (
                          <Text style={styles.staffMeta}>
                            {order.deliveryAddress}
                            {order.deliveryLandmark ? ` (${order.deliveryLandmark})` : ''}
                          </Text>
                        ) : null}
                        {order.paymentMethod && order.paymentMethod !== 'cod' ? (
                          <Text style={styles.staffMeta}>
                            {order.paymentReference ? `Ref: ${order.paymentReference} · ` : ''}
                            {order.paymentStatus === 'merchant_verified' ||
                            order.paymentStatus === 'gateway_verified'
                              ? 'Payment Verified'
                              : order.paymentStatus === 'rejected'
                                ? 'Payment Rejected'
                                : 'Payment Pending Review'}
                          </Text>
                        ) : null}
                        {order.paymentProofImage && (
                          <Image
                            source={{ uri: order.paymentProofImage }}
                            style={styles.proofPreviewThumb}
                            resizeMode="cover"
                          />
                        )}
                        {order.deliveryCoords && (
                          <TouchableOpacity
                            style={styles.compareLink}
                            onPress={() =>
                              void openExternalUrl(
                                `https://www.google.com/maps/search/?api=1&query=${order.deliveryCoords!.lat},${order.deliveryCoords!.lng}`,
                                'Google Maps',
                              )
                            }
                          >
                            <Text style={styles.compareLinkText}>📍 Open Pin in Google Maps ↗</Text>
                          </TouchableOpacity>
                        )}
                        {order.items.map((line) => {
                          const product = products.find((item) => item.id === line.productId);
                          const lineImg = product?.images?.[0];
                          return (
                            <View
                              key={`${order.id}-${line.id}`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 8,
                                marginTop: 6,
                                borderWidth: 1,
                                borderColor: COLORS.line,
                                backgroundColor: '#FAF8F5',
                                padding: 6,
                                borderRadius: 2,
                              }}
                            >
                              {lineImg ? (
                                <Image
                                  source={resolveImageSource(lineImg, apiBaseUrl)}
                                  style={{ width: 36, height: 36, borderRadius: 2 }}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View
                                  style={{
                                    width: 36,
                                    height: 36,
                                    backgroundColor: product?.tint || COLORS.sand,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: 2,
                                  }}
                                >
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: COLORS.ink }}>
                                    {monogramFor(product?.name ?? 'Item')}
                                  </Text>
                                </View>
                              )}
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }}>
                                  {product ? (language === 'en' ? product.name : product.nameAm) : line.productId}
                                </Text>
                                <Text style={{ fontSize: 11, color: COLORS.muted }}>
                                  Size: {line.size} · Color: {line.color} · Qty: {line.quantity}
                                  {product ? ` · ETB ${(product.price * line.quantity).toLocaleString('en-US')}` : ''}
                                </Text>
                                {line.customNote ? (
                                  <Text style={{ fontSize: 11, color: COLORS.crimson, marginTop: 2 }}>
                                    Note: {line.customNote}
                                  </Text>
                                ) : null}
                              </View>
                            </View>
                          );
                        })}
                        {order.paymentMethod &&
                          order.paymentMethod !== 'cod' &&
                          order.status !== 'cancelled' &&
                          order.paymentStatus !== 'merchant_verified' &&
                          order.paymentStatus !== 'gateway_verified' && (
                            <View style={styles.staffActions}>
                              <TouchableOpacity
                                style={[styles.primarySmallButton, { backgroundColor: '#1F7A4D' }]}
                                onPress={() => void verifyOrderPayment(order.id, 'verified')}
                              >
                                <Text style={styles.primarySmallButtonText}>
                                  {language === 'en' ? 'Confirm Payment' : 'ክፍያ አረጋግጥ'}
                                </Text>
                              </TouchableOpacity>
                              {order.paymentStatus !== 'rejected' && (
                                <TouchableOpacity
                                  style={styles.secondarySmallButton}
                                  onPress={() => void verifyOrderPayment(order.id, 'rejected')}
                                >
                                  <Text style={styles.secondarySmallButtonText}>
                                    {language === 'en' ? 'Reject Payment' : 'ክፍያ ውድቅ አድርግ'}
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          )}
                        {order.status === 'requested' && (
                          <View style={styles.staffActions}>
                            <TouchableOpacity
                              style={styles.primarySmallButton}
                              onPress={() => void updateOrderStatus(order.id, 'confirmed')}
                            >
                              <Text style={styles.primarySmallButtonText}>{t.confirmOrder}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.secondarySmallButton}
                              onPress={() => void updateOrderStatus(order.id, 'cancelled')}
                            >
                              <Text style={styles.secondarySmallButtonText}>{t.cancelOrder}</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {order.status === 'confirmed' && (
                          <View style={styles.staffActions}>
                            <TouchableOpacity
                              style={[styles.primarySmallButton, { backgroundColor: COLORS.terracotta }]}
                              onPress={() => void updateOrderStatus(order.id, 'out-for-delivery')}
                            >
                              <Text style={styles.primarySmallButtonText}>{t.outForDelivery}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.primarySmallButton}
                              onPress={() => void updateOrderStatus(order.id, 'completed')}
                            >
                              <Text style={styles.primarySmallButtonText}>{t.completeOrder}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.secondarySmallButton}
                              onPress={() => void updateOrderStatus(order.id, 'cancelled')}
                            >
                              <Text style={styles.secondarySmallButtonText}>{t.cancelOrder}</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {order.status === 'out-for-delivery' && (
                          <View style={{ marginTop: 8, gap: 8 }}>
                            {order.deliveryPinRequired ? (
                              <View
                                style={{
                                  backgroundColor: COLORS.goldSoft,
                                  borderWidth: 1,
                                  borderColor: COLORS.goldBorder,
                                  borderRadius: 8,
                                  padding: 9,
                                  gap: 6,
                                }}
                              >
                                <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.ink }}>
                                  {language === 'en'
                                    ? '4-Digit Customer Delivery PIN Required'
                                    : 'የደንበኛው ባለ 4 አሃዝ የመረከቢያ ፒን ያስፈልጋል'}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <TextInput
                                    value={staffDeliveryPins[order.id] ?? ''}
                                    onChangeText={(txt) =>
                                      setStaffDeliveryPins((prev) => ({
                                        ...prev,
                                        [order.id]: txt.replace(/\D/g, '').slice(0, 4),
                                      }))
                                    }
                                    keyboardType="number-pad"
                                    maxLength={4}
                                    placeholder="0000"
                                    placeholderTextColor={COLORS.subtle}
                                    style={{
                                      width: 92,
                                      borderWidth: 1,
                                      borderColor: COLORS.lineStrong,
                                      borderRadius: 6,
                                      backgroundColor: COLORS.white,
                                      paddingHorizontal: 10,
                                      paddingVertical: 7,
                                      fontSize: 15,
                                      fontWeight: '800',
                                      letterSpacing: 3,
                                      color: COLORS.ink,
                                      textAlign: 'center',
                                    }}
                                  />
                                  <TouchableOpacity
                                    style={[
                                      styles.primarySmallButton,
                                      { backgroundColor: COLORS.emerald },
                                    ]}
                                    onPress={() => {
                                      const pin = (staffDeliveryPins[order.id] ?? '').trim();
                                      if (!/^\d{4}$/.test(pin)) {
                                        Alert.alert(
                                          language === 'en' ? 'PIN Required' : 'ፒን ያስፈልጋል',
                                          language === 'en'
                                            ? 'Ask the customer for their 4-digit delivery PIN before marking delivered.'
                                            : 'ትዕዛዙን ከማጠናቀቅዎ በፊት የደንበኛውን ባለ 4 አሃዝ ፒን ያስገቡ።',
                                        );
                                        return;
                                      }
                                      void updateOrderStatus(order.id, 'completed', { deliveryPin: pin });
                                    }}
                                  >
                                    <Text style={styles.primarySmallButtonText}>
                                      {language === 'en' ? 'Verify PIN & Complete' : 'ፒን አረጋግጥ'}
                                    </Text>
                                  </TouchableOpacity>
                                  {isOwnerUser && (
                                    <TouchableOpacity
                                      style={styles.secondarySmallButton}
                                      onPress={() => {
                                        Alert.alert(
                                          language === 'en' ? 'Owner PIN Override' : 'የባለቤት ፒን ማለፊያ',
                                          language === 'en'
                                            ? `Mark order #${order.id} delivered without the customer PIN? This action is recorded in the audit log.`
                                            : `ትዕዛዝ #${order.id} ያለ ደንበኛ ፒን ተጠናቋል ይባል? ይህ በኦዲት መዝገብ ይቀመጣል።`,
                                          [
                                            { text: language === 'en' ? 'Cancel' : 'ሰርዝ', style: 'cancel' },
                                            {
                                              text: language === 'en' ? 'Override & Complete' : 'አለፍና አጠናቅቅ',
                                              style: 'destructive',
                                              onPress: () =>
                                                void updateOrderStatus(order.id, 'completed', {
                                                  bypassDeliveryPin: true,
                                                }),
                                            },
                                          ],
                                        );
                                      }}
                                    >
                                      <Text style={styles.secondarySmallButtonText}>
                                        {language === 'en' ? 'Owner Override' : 'ያለ ፒን (ባለቤት)'}
                                      </Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              </View>
                            ) : (
                              <View style={styles.staffActions}>
                                <TouchableOpacity
                                  style={styles.primarySmallButton}
                                  onPress={() => void updateOrderStatus(order.id, 'completed')}
                                >
                                  <Text style={styles.primarySmallButtonText}>{t.completeOrder}</Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        )}
                      </View>
                    ))
                  )}

                  <Text style={[styles.staffSectionTitle, { marginTop: 20 }]}>
                    {language === 'en' ? 'Customer Support Inbox' : 'የደንበኞች ድጋፍ መልዕክቶች'} ({scopedSupportMessages.length})
                  </Text>
                  {scopedSupportMessages.length === 0 ? (
                    <Text style={styles.emptyText}>No support inquiries yet.</Text>
                  ) : (
                    scopedSupportMessages.map((msg) => (
                      <View key={msg.id} style={styles.staffCard}>
                        <Text style={styles.staffCardTitle}>
                          {msg.topic} · {msg.customerName} ({msg.status.toUpperCase()})
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <Text style={styles.staffMeta}>{msg.contact}</Text>
                          {msg.orderId ? (
                            <TouchableOpacity onPress={() => setFocusedOrderId(msg.orderId!)}>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: '#D9741F', textDecorationLine: 'underline' }}>
                                Order: {msg.orderId} ↗
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                        <Text style={styles.staffMeta}>{msg.message}</Text>
                        {msg.reply ? (
                          <Text style={[styles.staffMeta, { color: COLORS.forest, fontWeight: '700', marginTop: 4 }]}>
                            Merchant Reply: {msg.reply}
                          </Text>
                        ) : null}
                        {msg.status === 'open' && (
                          <View style={{ marginTop: 8, gap: 6 }}>
                            <TextInput
                              placeholder={language === 'en' ? 'Type reply for customer…' : 'መልስ ይጻፉ…'}
                              placeholderTextColor={COLORS.subtle}
                              style={styles.formInput}
                              onSubmitEditing={(e) => {
                                const text = e.nativeEvent.text.trim();
                                if (!text) return;
                                void replySupportMessage(msg.id, text);
                              }}
                            />
                            <Text style={{ fontSize: 10, color: COLORS.muted }}>
                              Type reply and press enter to send message.
                            </Text>
                          </View>
                        )}
                      </View>
                    ))
                  )}

                  <StaffReturnsPanel
                    apiBaseUrl={apiBaseUrl}
                    authToken={authToken}
                    language={language}
                    onProductsUpdated={(rawProducts) =>
                      setProducts(mergeExpoServerProducts(rawProducts))
                    }
                  />
                </>
              )}

              {staffSection === 'sales' && (() => {
                const posSelectedProduct = scopedStaffProducts.find((p) => p.id === posProductId) ?? null;
                const posVariants = (posSelectedProduct?.variants ?? []).filter((v) => v.stock > 0);
                return (
                  <>
                    <Text style={styles.staffSectionTitle}>
                      {language === 'en' ? 'Walk-In Store Sales & POS' : 'የመደብር ሽያጭ (Walk-In POS)'}
                    </Text>
                    <View style={styles.staffCard}>
                      <Text style={styles.staffCardTitle}>
                        {language === 'en' ? 'Record Physical Sale & Deduct Stock' : 'የመደብር ሽያጭ መዝግብ'}
                      </Text>
                      <Text style={styles.staffMeta}>
                        {language === 'en'
                          ? 'Every walk-in sale atomically deducts live online inventory and logs a receipt.'
                          : 'ሽያጭ ሲመዘገብ የመጋዘን ክምችት በቀጥታ ይቀነሳል።'}
                      </Text>

                      <Text style={[styles.filterSubLabel, { marginTop: 10 }]}>1) Select Item</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                        {scopedStaffProducts
                          .filter((p) => (p.variants ?? []).some((v) => v.stock > 0))
                          .slice(0, 30)
                          .map((p) => (
                            <TouchableOpacity
                              key={`pos-prod-${p.id}`}
                              onPress={() => {
                                setPosProductId(p.id);
                                const firstAvail = (p.variants ?? []).find((v) => v.stock > 0);
                                setPosVariantId(firstAvail?.id ?? '');
                                setPosFeedback(null);
                              }}
                              style={[styles.miniChip, posProductId === p.id && styles.miniChipActive]}
                            >
                              <Text
                                style={[
                                  styles.miniChipText,
                                  posProductId === p.id && styles.miniChipTextActive,
                                ]}
                              >
                                {p.name} (ETB {p.price})
                              </Text>
                            </TouchableOpacity>
                          ))}
                      </ScrollView>

                      {posSelectedProduct && (
                        <>
                          <Text style={[styles.filterSubLabel, { marginTop: 8 }]}>
                            2) Pick Size & Color Variant
                          </Text>
                          <View style={styles.sizeRow}>
                            {posVariants.map((v) => (
                              <TouchableOpacity
                                key={`pos-var-${v.id}`}
                                onPress={() => setPosVariantId(v.id)}
                                style={[styles.miniChip, posVariantId === v.id && styles.miniChipActive]}
                              >
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    posVariantId === v.id && styles.miniChipTextActive,
                                  ]}
                                >
                                  {v.size} / {v.color} ({v.stock})
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </>
                      )}

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <TextInput
                          value={posQty}
                          onChangeText={setPosQty}
                          placeholder="Qty"
                          keyboardType="numeric"
                          style={[styles.inlineInput, { width: 64, textAlign: 'center' }]}
                        />
                        <TextInput
                          value={posNotes}
                          onChangeText={setPosNotes}
                          placeholder={language === 'en' ? 'Customer / receipt note (optional)' : 'ማስታወሻ'}
                          placeholderTextColor={COLORS.muted}
                          style={[styles.inlineInput, { flex: 1 }]}
                        />
                      </View>

                      <View style={[styles.sizeRow, { marginTop: 8 }]}>
                        {PAYMENT_CATALOG.map((pm) => (
                          <TouchableOpacity
                            key={`pos-pm-${pm.id}`}
                            onPress={() => setPosPayment(pm.id)}
                            style={[styles.miniChip, posPayment === pm.id && styles.miniChipActive]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                posPayment === pm.id && styles.miniChipTextActive,
                              ]}
                            >
                              {pm.id === 'cod' ? 'Cash (In-Shop)' : pm.shortName}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {posFeedback ? (
                        <Text style={[styles.serverStatusText, { marginTop: 6 }]}>{posFeedback}</Text>
                      ) : null}

                      <TouchableOpacity
                        style={[styles.primaryButton, { marginTop: 10 }]}
                        disabled={posSubmitting}
                        onPress={() => void recordShopSaleOnServer()}
                      >
                        <Text style={styles.primaryButtonText}>
                          {posSubmitting
                            ? 'Recording Sale…'
                            : language === 'en'
                              ? 'Record Sale & Deduct Stock'
                              : 'ሽያጭ መዝግብ እና ክምችት ቀንስ'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {isOwnerUser && (
                      <View style={[styles.staffCard, { marginTop: 8 }]}>
                        <Text style={styles.staffCardTitle}>Department Walk-In Totals</Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => {
                            const depTotal = shopSales
                              .filter((s) => !s.voided && s.department === dep)
                              .reduce((sum, s) => sum + s.totalAmount, 0);
                            return (
                              <View
                                key={`dep-sale-${dep}`}
                                style={{
                                  flex: 1,
                                  padding: 8,
                                  backgroundColor: COLORS.sand,
                                  borderWidth: 1,
                                  borderColor: COLORS.line,
                                  borderRadius: 2,
                                }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: '800', color: COLORS.muted }}>
                                  {dep.toUpperCase()}
                                </Text>
                                <Text style={{ fontSize: 12, fontWeight: '900', color: COLORS.ink, marginTop: 2 }}>
                                  ETB {depTotal.toLocaleString('en-US')}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    <Text style={[styles.staffSectionTitle, { marginTop: 14 }]}>
                      {language === 'en' ? 'Recent Walk-In Sales' : 'የቅርብ ጊዜ የመደብር ሽያጮች'} ({scopedShopSales.length})
                    </Text>
                    {scopedShopSales.length === 0 ? (
                      <Text style={styles.emptyText}>No walk-in sales recorded yet.</Text>
                    ) : (
                      scopedShopSales.slice(0, 25).map((sale) => (
                        <View
                          key={sale.id}
                          style={[
                            styles.staffCard,
                            sale.voided && { opacity: 0.78, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
                          ]}
                        >
                          <View style={[styles.filterPanelHead, { flexWrap: 'wrap', gap: 6 }]}>
                            <Text style={[styles.staffCardTitle, { flex: 1 }]}>
                              {sale.productName} ({sale.size}/{sale.color}) × {sale.quantity}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {sale.voided && (
                                <View style={{ backgroundColor: '#B91C1C', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                  <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#FFFFFF' }}>
                                    VOIDED
                                  </Text>
                                </View>
                              )}
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '900',
                                  color: sale.voided ? '#B91C1C' : COLORS.forest,
                                  textDecorationLine: sale.voided ? 'line-through' : 'none',
                                }}
                              >
                                ETB {sale.totalAmount.toLocaleString('en-US')}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.staffMeta}>
                            {sale.department} · {formatPaymentMethodLabel(sale.paymentMethod, language)} · Sold by {sale.staffName} ·{' '}
                            {new Date(sale.createdAt).toLocaleString()}
                          </Text>
                          {sale.customerNote ? <Text style={styles.staffMeta}>Note: {sale.customerNote}</Text> : null}
                          {sale.voided && (
                            <Text style={[styles.staffMeta, { color: '#B91C1C', fontWeight: '700', marginTop: 3 }]}>
                              Voided{sale.voidedBy ? ` by ${sale.voidedBy}` : ''}
                              {sale.voidReason ? ` · Reason: ${sale.voidReason}` : ''}
                            </Text>
                          )}
                          {isOwnerUser && !sale.voided && (
                            <View style={{ marginTop: 8 }}>
                              {voidTargetSaleId === sale.id ? (
                                <View style={{ gap: 6 }}>
                                  <TextInput
                                    value={voidReasonInput}
                                    onChangeText={setVoidReasonInput}
                                    placeholder={language === 'en' ? 'Reason for voiding (optional)…' : 'የመሰረዣ ምክንያት…'}
                                    placeholderTextColor={COLORS.muted}
                                    style={styles.formInput}
                                  />
                                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                    <TouchableOpacity
                                      disabled={voidingSaleId === sale.id}
                                      style={[styles.primarySmallButton, { backgroundColor: '#B91C1C' }]}
                                      onPress={() => void voidShopSaleOnServer(sale.id, voidReasonInput)}
                                    >
                                      <Text style={styles.primarySmallButtonText}>
                                        {voidingSaleId === sale.id
                                          ? 'Voiding…'
                                          : language === 'en'
                                            ? 'Confirm Void & Restock'
                                            : 'ሰርዝ እና ክምችት መልስ'}
                                      </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={styles.secondarySmallButton}
                                      onPress={() => {
                                        setVoidTargetSaleId(null);
                                        setVoidReasonInput('');
                                      }}
                                    >
                                      <Text style={styles.secondarySmallButtonText}>
                                        {language === 'en' ? 'Cancel' : 'ይቅር'}
                                      </Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              ) : (
                                <TouchableOpacity
                                  style={[styles.secondarySmallButton, { alignSelf: 'flex-start', borderColor: '#FECACA' }]}
                                  onPress={() => {
                                    setVoidTargetSaleId(sale.id);
                                    setVoidReasonInput('');
                                  }}
                                >
                                  <Text style={[styles.secondarySmallButtonText, { color: '#B91C1C' }]}>
                                    {language === 'en' ? 'Void Sale' : 'ሽያጭ ሰርዝ'}
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          )}
                        </View>
                      ))
                    )}
                  </>
                );
              })()}

              {staffSection === 'waitlist' && (
                <>
                  <View style={styles.filterPanelHead}>
                    <Text style={styles.staffSectionTitle}>
                      {language === 'en' ? 'Restock Waitlist' : 'የክምችት ተጠባባቂ ዝርዝር'} ({waitlistEntries.length})
                    </Text>
                    {waitlistEntries.some((w) => w.status === 'pending') && (
                      <TouchableOpacity
                        style={styles.primarySmallButton}
                        onPress={() =>
                          void notifyWaitlistEntries(
                            waitlistEntries.filter((w) => w.status === 'pending').map((w) => w.id),
                          )
                        }
                      >
                        <Text style={styles.primarySmallButtonText}>
                          {language === 'en' ? 'Notify All Pending' : 'ሁሉንም አሳውቅ'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {waitlistEntries.length === 0 ? (
                    <Text style={styles.emptyText}>
                      {language === 'en'
                        ? 'No out-of-stock notifications requested yet.'
                        : 'ገና የተጠባባቂ ጥያቄ የለም።'}
                    </Text>
                  ) : (
                    waitlistEntries.map((wl) => (
                      <View key={wl.id} style={styles.staffCard}>
                        <View style={styles.filterPanelHead}>
                          <Text style={styles.staffCardTitle} numberOfLines={1}>
                            {wl.productName} · {wl.size}/{wl.color}
                          </Text>
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: '800',
                              color: wl.status === 'notified' ? '#1F7A4D' : '#D9741F',
                            }}
                          >
                            {wl.status.toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.staffMeta}>
                          {wl.phone || wl.email} · {new Date(wl.createdAt).toLocaleDateString()}
                        </Text>
                        <View style={[styles.staffActions, { marginTop: 8 }]}>
                          {wl.status === 'pending' && (
                            <TouchableOpacity
                              style={styles.primarySmallButton}
                              onPress={() => void notifyWaitlistEntries([wl.id])}
                            >
                              <Text style={styles.primarySmallButtonText}>
                                {language === 'en' ? 'Send Restock Alert' : 'አሳውቅ'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={styles.secondarySmallButton}
                            onPress={() => void removeWaitlistEntry(wl.id)}
                          >
                            <Text style={styles.secondarySmallButtonText}>{t.remove}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </>
              )}

              {staffSection === 'categories' && (
                <>
                  <Text style={styles.staffSectionTitle}>
                    {language === 'en' ? 'Department Categories' : 'የክፍል ምድቦች'}
                  </Text>
                  {scopedBranch ? (
                    <View style={styles.signedInPill}>
                      <Text style={styles.signedInText}>
                        Scoped to {scopedBranch} Department
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.sizeRow}>
                      {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => (
                        <TouchableOpacity
                          key={`cat-view-${dep}`}
                          onPress={() => {
                            setCatViewDept(dep);
                            setCatDepartment(dep);
                          }}
                          style={[styles.sizeChip, catViewDept === dep && styles.sizeChipActive]}
                        >
                          <Text
                            style={[
                              styles.sizeChipText,
                              catViewDept === dep && styles.sizeChipTextActive,
                            ]}
                          >
                            {departmentLabel(dep)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {scopedCategories
                    .filter((cat) => catViewDept === 'All' || cat.department === catViewDept || cat.department === 'All')
                    .map((cat) => (
                      <View key={cat.id} style={[styles.staffCard, { marginTop: 8 }]}>
                        <Text style={styles.staffCardTitle}>
                          {categoryIcon(cat)} {language === 'en' ? cat.name : cat.nameAm} ({cat.department})
                        </Text>
                        {cat.subcategories.length > 0 && (
                          <Text style={styles.staffMeta}>{cat.subcategories.join(' · ')}</Text>
                        )}
                      </View>
                    ))}

                  <Text style={styles.staffSectionTitle}>
                    {language === 'en' ? 'Add Category' : 'አዲስ ምድብ ይጨምሩ'}
                  </Text>
                  <TextInput
                    value={catName}
                    onChangeText={setCatName}
                    placeholder={language === 'en' ? 'Category name' : 'የምድብ ስም'}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={catNameAm}
                    onChangeText={setCatNameAm}
                    placeholder={language === 'en' ? 'Amharic name' : 'የአማርኛ ስም'}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={catSubcategories}
                    onChangeText={setCatSubcategories}
                    placeholder="Subcategories (comma separated)"
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TouchableOpacity style={styles.primaryButton} onPress={addCustomCategory}>
                    <Text style={styles.primaryButtonText}>
                      {language === 'en' ? `Add to ${departmentLabel(catDepartment)}` : 'ምድብ ጨምር'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {staffSection === 'promos' && (
                <>
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E7E1DA',
                      borderRadius: 10,
                      padding: 4,
                      gap: 4,
                      marginBottom: 10,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => setPromosSubTab('codes')}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 7,
                        backgroundColor: promosSubTab === 'codes' ? '#24242C' : 'transparent',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: promosSubTab === 'codes' ? '#FFFFFF' : '#24242C' }}>
                        {language === 'en' ? `Promo Codes (${promos.length})` : `የቅናሽ ኮዶች (${promos.length})`}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setPromosSubTab('marketing')}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 7,
                        backgroundColor: promosSubTab === 'marketing' ? '#24242C' : 'transparent',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: promosSubTab === 'marketing' ? '#FFFFFF' : '#24242C' }}>
                        {language === 'en' ? 'Marketing & Carts' : 'ማርኬቲንግ እና ቦርሳ'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {promosSubTab === 'marketing' ? (
                    <ExpoMarketingPanel
                      apiBaseUrl={apiBaseUrl}
                      authToken={authToken ?? ''}
                      language={language}
                      promos={promos}
                      staffBranch={scopedBranch ?? 'All'}
                      onNotify={(msg, tone) =>
                        Alert.alert(
                          tone === 'error' ? (language === 'en' ? 'Notice' : 'ማሳሰቢያ') : 'Belika Studio',
                          msg,
                        )
                      }
                    />
                  ) : (
                    <>
                  <Text style={styles.staffSectionTitle}>
                    {language === 'en' ? 'Promo Codes Manager' : 'የቅናሽ ኮዶች'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TextInput
                      value={newPromoCode}
                      onChangeText={setNewPromoCode}
                      placeholder="CODE (BELIKA15)"
                      placeholderTextColor={COLORS.muted}
                      autoCapitalize="characters"
                      style={[styles.inlineInput, { flex: 1 }]}
                    />
                    <TextInput
                      value={newPromoValue}
                      onChangeText={setNewPromoValue}
                      placeholder={newPromoType === 'percent' ? '%' : 'ETB'}
                      placeholderTextColor={COLORS.muted}
                      keyboardType="numeric"
                      style={[styles.inlineInput, { width: 65, textAlign: 'center' }]}
                    />
                    <TouchableOpacity
                      style={styles.secondarySmallButton}
                      onPress={() => setNewPromoType((pt) => (pt === 'percent' ? 'fixed' : 'percent'))}
                    >
                      <Text style={styles.secondarySmallButtonText}>
                        {newPromoType === 'percent' ? '%' : 'ETB'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                    <TextInput
                      value={newPromoMin}
                      onChangeText={setNewPromoMin}
                      placeholder="Min order ETB (optional)"
                      placeholderTextColor={COLORS.muted}
                      keyboardType="numeric"
                      style={[styles.inlineInput, { flex: 1 }]}
                    />
                    <TouchableOpacity style={styles.primarySmallButton} onPress={createPromoCode}>
                      <Text style={styles.primarySmallButtonText}>+ Promo</Text>
                    </TouchableOpacity>
                  </View>
                  {promos.map((pr) => (
                    <View key={pr.code} style={[styles.staffCard, { marginTop: 8 }]}>
                      <View style={styles.filterPanelHead}>
                        <Text style={styles.staffCardTitle}>
                          {pr.code} · {pr.type === 'percent' ? `${pr.value}%` : `ETB ${pr.value}`}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={styles.foldToggleBadge}
                            onPress={() =>
                              setPromos((prev) => {
                                const next = prev.map((x) =>
                                  x.code === pr.code ? { ...x, active: !x.active } : x,
                                );
                                syncPromosToServer(next);
                                return next;
                              })
                            }
                          >
                            <Text style={styles.foldToggleText}>{pr.active ? 'Active' : 'Paused'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.deleteIconBtn}
                            onPress={() =>
                              setPromos((prev) => {
                                const next = prev.filter((x) => x.code !== pr.code);
                                syncPromosToServer(next);
                                return next;
                              })
                            }
                          >
                            <Text style={styles.deleteIconText}>🗑</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.staffMeta}>{pr.label}</Text>
                    </View>
                  ))}
                    </>
                  )}
                </>
              )}

              {staffSection === 'customers' && (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={styles.staffSectionTitle}>
                      {language === 'en' ? 'Registered Customer Directory' : 'የተመዘገቡ ደንበኞች ማውጫ'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => void loadCustomers()}
                      disabled={customersLoading}
                      style={[styles.secondarySmallButton, { minHeight: 30, paddingHorizontal: 10 }]}
                    >
                      <Text style={styles.secondarySmallButtonText}>
                        {customersLoading
                          ? (language === 'en' ? 'Loading…' : 'በመጫን ላይ…')
                          : (language === 'en' ? '↻ Refresh' : '↻ አድስ')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.staffMeta, { marginBottom: 10 }]}>
                    {language === 'en'
                      ? 'Review customer accounts, login phones/emails, registration dates, and purchase totals.'
                      : 'የደንበኞች መረጃ፣ የተመዘገቡበት ቀን፣ ስልክና ኢሜይል እንዲሁም ያዘዟቸው ትዕዛዞች ድምር።'}
                  </Text>

                  {/* 4 Summary Stats Tiles in a 2x2 grid */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    <View style={{ flex: 1, minWidth: '47%', backgroundColor: COLORS.surface, borderColor: COLORS.line, borderWidth: 1, padding: 8 }}>
                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '600', textTransform: 'uppercase' }}>
                        {language === 'en' ? 'Total Customers' : 'ጠቅላላ ደንበኞች'}
                      </Text>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.ink, marginTop: 2 }}>
                        {registeredCustomers.length}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: '47%', backgroundColor: COLORS.surface, borderColor: COLORS.line, borderWidth: 1, padding: 8 }}>
                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '600', textTransform: 'uppercase' }}>
                        {language === 'en' ? 'Active Accounts' : 'ንቁ አካውንቶች'}
                      </Text>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.ink, marginTop: 2 }}>
                        {registeredCustomers.filter((c) => c.active !== false).length}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: '47%', backgroundColor: COLORS.surface, borderColor: COLORS.line, borderWidth: 1, padding: 8 }}>
                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '600', textTransform: 'uppercase' }}>
                        {language === 'en' ? 'Repeat Buyers' : 'ተደጋጋሚ ገዢዎች'}
                      </Text>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.ink, marginTop: 2 }}>
                        {registeredCustomers.filter((c) => (customerStatsMap.get(c.id)?.orderCount ?? 0) >= 2).length}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: '47%', backgroundColor: COLORS.surface, borderColor: COLORS.line, borderWidth: 1, padding: 8 }}>
                      <Text style={{ fontSize: 10, color: COLORS.muted, fontWeight: '600', textTransform: 'uppercase' }}>
                        {language === 'en' ? 'Customer Gross LTV' : 'ጠቅላላ ሽያጭ'}
                      </Text>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.gold, marginTop: 2 }}>
                        ETB {Array.from(customerStatsMap.values()).reduce((sum, s) => sum + s.totalSpent, 0).toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  {/* Search Bar */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderColor: COLORS.line, borderWidth: 1, backgroundColor: COLORS.white, paddingHorizontal: 10, marginBottom: 10 }}>
                    <Text style={{ fontSize: 14, color: COLORS.muted, marginRight: 6 }}>🔍</Text>
                    <TextInput
                      value={customerSearch}
                      onChangeText={setCustomerSearch}
                      placeholder={language === 'en' ? 'Search customers by name, phone, email…' : 'በስም፣ በስልክ ወይም በኢሜይል ይፈልጉ…'}
                      placeholderTextColor={COLORS.muted}
                      style={[styles.formInput, { flex: 1, borderWidth: 0, paddingHorizontal: 0, height: 38, fontSize: 12, marginBottom: 0 }]}
                    />
                    {Boolean(customerSearch) && (
                      <TouchableOpacity onPress={() => setCustomerSearch('')} style={{ padding: 4 }}>
                        <Text style={{ fontSize: 13, color: COLORS.muted }}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Customer Cards */}
                  {filteredCustomers.length === 0 ? (
                    <View style={[styles.staffCard, { alignItems: 'center', padding: 24 }]}>
                      <Text style={{ fontSize: 28, marginBottom: 6 }}>👥</Text>
                      <Text style={[styles.staffCardTitle, { textAlign: 'center' }]}>
                        {customerSearch
                          ? (language === 'en' ? 'No matching customer accounts found.' : 'ምንም ተዛማጅ ደንበኛ አልተገኘም።')
                          : (language === 'en' ? 'No registered customers yet.' : 'እስካሁን ምንም የተመዘገበ ደንበኛ የለም።')}
                      </Text>
                      <Text style={[styles.staffMeta, { textAlign: 'center', marginTop: 4 }]}>
                        {customerSearch
                          ? (language === 'en' ? 'Try adjusting your search query.' : 'የፍለጋ ቃሉን ይቀይሩ።')
                          : (language === 'en' ? 'Customer accounts will appear here automatically when shoppers register.' : 'ደንበኞች ሲመዘገቡ እዚህ ይታያሉ።')}
                      </Text>
                    </View>
                  ) : (
                    filteredCustomers.map((cust) => {
                      const stats = customerStatsMap.get(cust.id) ?? {
                        orderCount: 0,
                        totalSpent: 0,
                        lastOrderDate: null,
                      };
                      const initials = (cust.name || 'CU')
                        .trim()
                        .split(/\s+/)
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <View key={cust.id} style={[styles.staffCard, { marginTop: 8 }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                              <View
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: 18,
                                  backgroundColor: COLORS.surface,
                                  borderColor: COLORS.line,
                                  borderWidth: 1,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.ink }}>
                                  {initials}
                                </Text>
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.staffCardTitle} numberOfLines={1}>
                                  {cust.name || (language === 'en' ? 'Customer' : 'ደንበኛ')}
                                </Text>
                                <Text style={{ fontSize: 10, color: COLORS.muted }}>
                                  ID: {cust.id}
                                </Text>
                              </View>
                            </View>
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '700',
                                color: cust.active !== false ? COLORS.forest : COLORS.muted,
                              }}
                            >
                              {cust.active !== false
                                ? (language === 'en' ? 'ACTIVE' : 'ንቁ')
                                : (language === 'en' ? 'INACTIVE' : 'የተዘጋ')}
                            </Text>
                          </View>

                          <View style={{ marginTop: 8, paddingTop: 8, borderColor: COLORS.line, borderTopWidth: 1, gap: 3 }}>
                            {Boolean(cust.email) && (
                              <Text style={{ fontSize: 11, color: COLORS.ink }}>
                                ✉ {cust.email}
                              </Text>
                            )}
                            {Boolean(cust.phone || (!cust.email && cust.identifier)) && (
                              <Text style={{ fontSize: 11, color: COLORS.ink }}>
                                📞 {cust.phone || cust.identifier}
                              </Text>
                            )}
                          </View>

                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginTop: 8,
                              backgroundColor: COLORS.surface,
                              padding: 8,
                            }}
                          >
                            <View>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }}>
                                {stats.orderCount} {stats.orderCount === 1 ? 'order' : 'orders'} · ETB {stats.totalSpent.toLocaleString()}
                              </Text>
                              {Boolean(stats.lastOrderDate) && (
                                <Text style={{ fontSize: 10, color: COLORS.muted, marginTop: 1 }}>
                                  {language === 'en' ? 'Latest order: ' : 'የቅርብ ትዕዛዝ፦ '}
                                  {new Date(stats.lastOrderDate!).toLocaleDateString()}
                                </Text>
                              )}
                            </View>
                            {Boolean(cust.createdAt) && (
                              <Text style={{ fontSize: 10, color: COLORS.muted }}>
                                {language === 'en' ? 'Joined ' : 'የተመዘገበው '}
                                {new Date(cust.createdAt!).toLocaleDateString()}
                              </Text>
                            )}
                          </View>
                        </View>
                      );
                    })
                  )}
                </>
              )}

              {staffSection === 'staff' && currentUser?.role === 'owner' && (() => {
                const filteredStaff = staffAccounts.filter((st) => {
                  const q = staffSearch.trim().toLowerCase();
                  const matchesQ =
                    !q ||
                    st.name.toLowerCase().includes(q) ||
                    st.identifier.toLowerCase().includes(q) ||
                    (st.jobTitle ?? '').toLowerCase().includes(q);
                  const matchesDept = staffDeptFilter === 'All' || st.department === staffDeptFilter;
                  return matchesQ && matchesDept;
                });

                return (
                  <View style={{ gap: 12 }}>
                    <View style={styles.adminSectionCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.adminCardTitle}>
                          {language === 'en' ? 'Team & Staff Directory' : 'የሰራተኞች ማውጫ'} ({staffAccounts.length})
                        </Text>
                        <TouchableOpacity
                          style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                          onPress={() => void loadOwnerDirectory()}
                        >
                          <Text style={styles.secondarySmallButtonText}>↻ Refresh</Text>
                        </TouchableOpacity>
                      </View>
                      {adminFeedback ? <Text style={[styles.serverStatusText, { marginTop: 8 }]}>{adminFeedback}</Text> : null}

                      <TextInput
                        value={staffSearch}
                        onChangeText={setStaffSearch}
                        placeholder={language === 'en' ? 'Search team by name, login, role…' : 'ሰራተኛ ይፈልጉ…'}
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
                        {(['All', ...STAFF_DEPARTMENTS] as const).map((dep) => (
                          <TouchableOpacity
                            key={`sf-dep-${dep}`}
                            onPress={() => setStaffDeptFilter(dep)}
                            style={[styles.miniChip, { borderRadius: 6 }, staffDeptFilter === dep && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, staffDeptFilter === dep && styles.miniChipTextActive]}>{dep}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>

                    {/* Add / Invite Merchant & Staff Form */}
                    <View style={styles.adminSectionCard}>
                      <Text style={styles.adminCardTitle}>
                        {language === 'en' ? '+ Add Merchant / Staff Login' : '+ አዲስ ሰራተኛ ይጨምሩ'}
                      </Text>
                      <TextInput
                        value={newStaffName}
                        onChangeText={setNewStaffName}
                        placeholder="Full Name"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />
                      <TextInput
                        value={newStaffIdentifier}
                        onChangeText={setNewStaffIdentifier}
                        placeholder="Login Email or Phone (+2519…)"
                        placeholderTextColor={COLORS.muted}
                        autoCapitalize="none"
                        style={styles.formInput}
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={newStaffJobTitle}
                          onChangeText={setNewStaffJobTitle}
                          placeholder="Job Title (e.g. Branch Merchant)"
                          placeholderTextColor={COLORS.muted}
                          style={[styles.formInput, { flex: 1 }]}
                        />
                        <TextInput
                          value={newStaffPassword}
                          onChangeText={setNewStaffPassword}
                          placeholder="PIN / Password"
                          placeholderTextColor={COLORS.muted}
                          secureTextEntry
                          style={[styles.formInput, { flex: 1 }]}
                        />
                      </View>
                      <Text style={[styles.filterSubLabel, { marginTop: 10 }]}>Assigned Branch</Text>
                      <View style={styles.sizeRow}>
                        {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => (
                          <TouchableOpacity
                            key={`st-dep-${dep}`}
                            onPress={() => setNewStaffBranch(dep)}
                            style={[styles.miniChip, newStaffBranch === dep && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, newStaffBranch === dep && styles.miniChipTextActive]}>{dep}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <Text style={[styles.filterSubLabel, { marginTop: 8 }]}>Department</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                        {STAFF_DEPARTMENTS.map((dep) => (
                          <TouchableOpacity
                            key={`new-sd-${dep}`}
                            onPress={() => setNewStaffDept(dep)}
                            style={[styles.miniChip, newStaffDept === dep && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, newStaffDept === dep && styles.miniChipTextActive]}>{dep}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                      <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void createStaffAccount()}>
                        <Text style={styles.primaryButtonText}>Create Staff Login</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Staff Directory Cards */}
                    {filteredStaff.map((st) => (
                      <View key={st.id} style={styles.adminSectionCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.staffCardTitle}>
                              {st.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: '#B85D12', fontWeight: '700', marginTop: 1 }}>
                              {st.jobTitle || st.role.toUpperCase()} · {st.department ?? 'Operations'} · {st.assignedBranch}
                            </Text>
                          </View>
                          <View
                            style={{
                              backgroundColor: st.active !== false ? '#DCFCE7' : '#FEF2F2',
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 6,
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '800', color: st.active !== false ? '#1F7A4D' : '#DC2626' }}>
                              {st.active !== false ? 'ACTIVE' : 'SUSPENDED'}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.staffMeta, { marginTop: 4 }]}>{st.identifier}</Text>
                        <View style={styles.staffActions}>
                          <TouchableOpacity
                            style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                            onPress={() => {
                              setEditingStaffMember(st);
                              setEditStaffName(st.name);
                              setEditStaffJobTitle(st.jobTitle ?? '');
                              setEditStaffDept(st.department ?? 'Operations');
                              setEditStaffBranch(st.assignedBranch ?? 'All');
                              setEditStaffPin('');
                            }}
                          >
                            <Text style={styles.secondarySmallButtonText}>✎ Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                            onPress={() => void updateStaffMemberOnServer(st.id, { active: st.active === false })}
                          >
                            <Text style={styles.secondarySmallButtonText}>
                              {st.active !== false ? 'Suspend' : 'Activate'}
                            </Text>
                          </TouchableOpacity>
                          {st.id !== currentUser?.id && (
                            <TouchableOpacity
                              style={[styles.secondarySmallButton, { borderRadius: 6, borderColor: '#FECACA' }]}
                              onPress={() =>
                                Alert.alert('Remove Staff Account?', `Remove ${st.name} from Belika team?`, [
                                  { text: 'Cancel', style: 'cancel' },
                                  { text: 'Remove', style: 'destructive', onPress: () => void deleteStaffMemberOnServer(st.id) },
                                ])
                              }
                            >
                              <Text style={[styles.secondarySmallButtonText, { color: '#DC2626' }]}>Remove</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    ))}
                    {isOwnerUser && (
                      <StaffPermissionsMatrixCard
                        apiBaseUrl={apiBaseUrl}
                        authToken={authToken}
                        language={language}
                      />
                    )}
                  </View>
                );
              })()}

              {staffSection === 'store' && currentUser?.role === 'owner' && (
                <>
                  <Text style={styles.staffSectionTitle}>
                    {language === 'en' ? 'Store Settings & Control' : 'የመደብር መቆጣጠሪያ'}
                  </Text>
                  {adminFeedback ? <Text style={styles.serverStatusText}>{adminFeedback}</Text> : null}

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginBottom: 12 }}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {(
                      [
                        { id: 'locations', label: language === 'en' ? 'Locations & Branches' : 'አድራሻ እና ቅርንጫፎች' },
                        { id: 'delivery', label: language === 'en' ? 'Delivery Pricing' : 'የማድረሻ ዋጋ' },
                        { id: 'payments', label: language === 'en' ? 'Payments' : 'ክፍያዎች' },
                        { id: 'social', label: language === 'en' ? 'Social & Phones' : 'ማህበራዊ እና ስልክ' },
                        { id: 'hero', label: language === 'en' ? 'Hero Curation' : 'ዋና ገጽ ምርጫ' },
                        { id: 'promos', label: language === 'en' ? 'Promos' : 'ቅናሾች' },
                        { id: 'system', label: language === 'en' ? 'System' : 'ሲስተም' },
                      ] as const
                    ).map((sub) => (
                      <TouchableOpacity
                        key={sub.id}
                        onPress={() => {
                          setStoreSubTab(sub.id);
                          if (sub.id === 'system') void loadSystemCapacity();
                        }}
                        style={[styles.sizeChip, { borderRadius: 6 }, storeSubTab === sub.id && styles.sizeChipActive]}
                      >
                        <Text
                          style={[
                            styles.sizeChipText,
                            storeSubTab === sub.id && styles.sizeChipTextActive,
                          ]}
                        >
                          {sub.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {storeSubTab !== 'promos' && storeSubTab !== 'system' && (
                    <View style={styles.sizeRow}>
                      {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((bDept) => (
                        <TouchableOpacity
                          key={`br-edit-${bDept}`}
                          onPress={() => setEditingBranchDept(bDept)}
                          style={[styles.sizeChip, { borderRadius: 6 }, editingBranchDept === bDept && styles.sizeChipActive]}
                        >
                          <Text
                            style={[
                              styles.sizeChipText,
                              editingBranchDept === bDept && styles.sizeChipTextActive,
                            ]}
                          >
                            {departmentLabel(bDept)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {storeSubTab === 'locations' && (() => {
                    const br = branches[editingBranchDept];
                    const storeLocs = br.storeLocations && br.storeLocations.length > 0 ? br.storeLocations : DEFAULT_STORE_LOCATIONS;
                    const updateBr = (field: keyof BranchInfo, val: string) =>
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], [field]: val },
                      }));
                    const updateCoord = (axis: 'lat' | 'lng', rawVal: string) => {
                      const num = Number(rawVal);
                      if (!Number.isFinite(num)) return;
                      setBranches((prev) => {
                        const nextCoords = { ...prev[editingBranchDept].coords, [axis]: num };
                        return {
                          ...prev,
                          [editingBranchDept]: {
                            ...prev[editingBranchDept],
                            coords: nextCoords,
                            mapsUrl: `https://www.google.com/maps/search/?api=1&query=${nextCoords.lat},${nextCoords.lng}`,
                          },
                        };
                      });
                    };
                    const applyLocationAll = () => {
                      const src = branches[editingBranchDept];
                      setBranches((prev) => ({
                        Women: {
                          ...prev.Women,
                          address: src.address,
                          addressAm: src.addressAm,
                          landmark: src.landmark,
                          landmarkAm: src.landmarkAm,
                          hours: src.hours,
                          mapsUrl: src.mapsUrl,
                          coords: { ...src.coords },
                          storeLocations: src.storeLocations ? [...src.storeLocations] : prev.Women.storeLocations,
                        },
                        Men: {
                          ...prev.Men,
                          address: src.address,
                          addressAm: src.addressAm,
                          landmark: src.landmark,
                          landmarkAm: src.landmarkAm,
                          hours: src.hours,
                          mapsUrl: src.mapsUrl,
                          coords: { ...src.coords },
                          storeLocations: src.storeLocations ? [...src.storeLocations] : prev.Men.storeLocations,
                        },
                        Kids: {
                          ...prev.Kids,
                          address: src.address,
                          addressAm: src.addressAm,
                          landmark: src.landmark,
                          landmarkAm: src.landmarkAm,
                          hours: src.hours,
                          mapsUrl: src.mapsUrl,
                          coords: { ...src.coords },
                          storeLocations: src.storeLocations ? [...src.storeLocations] : prev.Kids.storeLocations,
                        },
                      }));
                      setAdminFeedback('Copied address, branches & Google Map pin to all 3 departments. Tap Save to publish.');
                    };
                    const updateStoreLocField = (idx: number, patch: Partial<StoreBranchLocation>) => {
                      const nextLocs = storeLocs.map((item, i) => (i === idx ? { ...item, ...patch } : item));
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], storeLocations: nextLocs },
                      }));
                    };
                    const addPhysicalBranch = () => {
                      const newBranch: StoreBranchLocation = {
                        id: `branch-${Date.now()}`,
                        name: `New Branch ${storeLocs.length + 1}`,
                        nameAm: `አዲስ ቅርንጫፍ ${storeLocs.length + 1}`,
                        buildingFloor: 'Commercial Ctr, 1F',
                        shopNumber: '',
                        cityArea: 'Addis Ababa',
                        mapsUrl: br.mapsUrl || 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
                        phone: br.salesPhone || '',
                        coords: { ...br.coords },
                        departments: ['Women', 'Men', 'Kids'],
                      };
                      const nextLocs = [...storeLocs, newBranch];
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], storeLocations: nextLocs },
                      }));
                      setExpandedAdminBranchIdx(nextLocs.length - 1);
                    };
                    const removePhysicalBranch = (idx: number) => {
                      const nextLocs = storeLocs.filter((_, i) => i !== idx);
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], storeLocations: nextLocs },
                      }));
                      setExpandedAdminBranchIdx(null);
                    };

                    return (
                      <View style={{ gap: 12 }}>
                        <View style={styles.adminSectionCard}>
                          <Text style={styles.adminCardTitle}>{editingBranchDept} Primary Address & Map Pin</Text>
                          <Text style={styles.filterSubLabel}>Branch Address (English)</Text>
                          <TextInput value={br.address} onChangeText={(v) => updateBr('address', v)} style={styles.formInput} />
                          <Text style={styles.filterSubLabel}>Branch Address (Amharic)</Text>
                          <TextInput value={br.addressAm} onChangeText={(v) => updateBr('addressAm', v)} style={styles.formInput} />
                          <Text style={styles.filterSubLabel}>Landmark</Text>
                          <TextInput value={br.landmark} onChangeText={(v) => updateBr('landmark', v)} style={styles.formInput} />
                          <Text style={styles.filterSubLabel}>Opening Hours</Text>
                          <TextInput value={br.hours} onChangeText={(v) => updateBr('hours', v)} style={styles.formInput} />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.filterSubLabel}>Map Latitude</Text>
                              <TextInput
                                value={String(br.coords.lat)}
                                onChangeText={(v) => updateCoord('lat', v)}
                                keyboardType="numeric"
                                style={styles.formInput}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.filterSubLabel}>Map Longitude</Text>
                              <TextInput
                                value={String(br.coords.lng)}
                                onChangeText={(v) => updateCoord('lng', v)}
                                keyboardType="numeric"
                                style={styles.formInput}
                              />
                            </View>
                          </View>
                          <Text style={styles.filterSubLabel}>Exact Google Maps URL</Text>
                          <TextInput value={br.mapsUrl} onChangeText={(v) => updateBr('mapsUrl', v)} autoCapitalize="none" style={styles.formInput} />
                          <View style={[styles.staffActions, { marginTop: 10 }]}>
                            <TouchableOpacity
                              style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                              onPress={() => void openExternalUrl(br.mapsUrl, 'Google Maps')}
                            >
                              <Text style={styles.secondarySmallButtonText}>Open Google Map ↗</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                              onPress={applyLocationAll}
                            >
                              <Text style={styles.secondarySmallButtonText}>Apply to All 3</Text>
                            </TouchableOpacity>
                          </View>
                        </View>

                        {/* Multi-Branch Store Locations Manager */}
                        <View style={styles.adminSectionCard}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                            <Text style={styles.adminCardTitle}>Physical Store Branches ({storeLocs.length})</Text>
                            <TouchableOpacity
                              style={[styles.primarySmallButton, { borderRadius: 6, backgroundColor: '#24242C' }]}
                              onPress={addPhysicalBranch}
                            >
                              <Text style={styles.primarySmallButtonText}>+ Add Branch</Text>
                            </TouchableOpacity>
                          </View>
                          {storeLocs.map((loc, idx) => {
                            const isOpen = expandedAdminBranchIdx === idx;
                            return (
                              <View
                                key={loc.id || `br-loc-${idx}`}
                                style={{
                                  borderWidth: 1,
                                  borderColor: COLORS.line,
                                  borderRadius: 8,
                                  backgroundColor: '#FAF8F5',
                                  marginBottom: 8,
                                  overflow: 'hidden',
                                }}
                              >
                                <TouchableOpacity
                                  onPress={() => setExpandedAdminBranchIdx(isOpen ? null : idx)}
                                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10 }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.ink }}>{loc.name || 'Branch'}</Text>
                                    <Text style={{ fontSize: 11, color: COLORS.muted }}>
                                      {[loc.buildingFloor, loc.shopNumber, loc.cityArea].filter(Boolean).join(' · ')}
                                    </Text>
                                  </View>
                                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#D9741F' }}>{isOpen ? 'Hide ▴' : 'Edit ▾'}</Text>
                                </TouchableOpacity>
                                {isOpen && (
                                  <View style={{ padding: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: COLORS.line }}>
                                    <Text style={styles.filterSubLabel}>Branch Name (EN)</Text>
                                    <TextInput value={loc.name} onChangeText={(v) => updateStoreLocField(idx, { name: v })} style={styles.formInput} />
                                    <Text style={styles.filterSubLabel}>Branch Name (AM)</Text>
                                    <TextInput value={loc.nameAm ?? ''} onChangeText={(v) => updateStoreLocField(idx, { nameAm: v })} style={styles.formInput} />
                                    <View style={{ flexDirection: 'row', gap: 8 }}>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.filterSubLabel}>Building & Floor</Text>
                                        <TextInput value={loc.buildingFloor} onChangeText={(v) => updateStoreLocField(idx, { buildingFloor: v })} style={styles.formInput} />
                                      </View>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.filterSubLabel}>Shop No.</Text>
                                        <TextInput value={loc.shopNumber} onChangeText={(v) => updateStoreLocField(idx, { shopNumber: v })} style={styles.formInput} />
                                      </View>
                                    </View>
                                    <View style={{ flexDirection: 'row', gap: 8 }}>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.filterSubLabel}>City / Area</Text>
                                        <TextInput value={loc.cityArea} onChangeText={(v) => updateStoreLocField(idx, { cityArea: v })} style={styles.formInput} />
                                      </View>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.filterSubLabel}>Phone</Text>
                                        <TextInput value={loc.phone} onChangeText={(v) => updateStoreLocField(idx, { phone: v })} style={styles.formInput} />
                                      </View>
                                    </View>
                                    <Text style={styles.filterSubLabel}>Google Maps URL</Text>
                                    <TextInput value={loc.mapsUrl} onChangeText={(v) => updateStoreLocField(idx, { mapsUrl: v })} autoCapitalize="none" style={styles.formInput} />
                                    <Text style={[styles.filterSubLabel, { marginTop: 8 }]}>Departments Served</Text>
                                    <View style={styles.sizeRow}>
                                      {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dOpt) => {
                                        const hasD = (loc.departments ?? ['Women', 'Men', 'Kids']).includes(dOpt);
                                        return (
                                          <TouchableOpacity
                                            key={`loc-d-${idx}-${dOpt}`}
                                            onPress={() => {
                                              const curDeps = loc.departments ?? ['Women', 'Men', 'Kids'];
                                              const nextDeps = hasD ? curDeps.filter((x) => x !== dOpt) : [...curDeps, dOpt];
                                              updateStoreLocField(idx, { departments: nextDeps.length > 0 ? nextDeps : [dOpt] });
                                            }}
                                            style={[styles.miniChip, hasD && styles.miniChipActive]}
                                          >
                                            <Text style={[styles.miniChipText, hasD && styles.miniChipTextActive]}>{dOpt}</Text>
                                          </TouchableOpacity>
                                        );
                                      })}
                                    </View>
                                    {storeLocs.length > 1 && (
                                      <TouchableOpacity
                                        style={[styles.secondarySmallButton, { marginTop: 10, borderColor: '#FECACA', alignSelf: 'flex-start' }]}
                                        onPress={() => removePhysicalBranch(idx)}
                                      >
                                        <Text style={[styles.secondarySmallButtonText, { color: '#DC2626' }]}>Delete Branch</Text>
                                      </TouchableOpacity>
                                    )}
                                  </View>
                                )}
                              </View>
                            );
                          })}
                          <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void saveBranchesToServer()}>
                            <Text style={styles.primaryButtonText}>Save & Publish Directory</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })()}

                  {storeSubTab === 'delivery' && (() => {
                    const br = branches[editingBranchDept];
                    const dp = br.deliveryPricing ?? DEFAULT_DELIVERY_PRICING;
                    const updateDeliveryPricing = (patch: Partial<BranchDeliveryPricing>) => {
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: {
                          ...prev[editingBranchDept],
                          deliveryPricing: {
                            ...(prev[editingBranchDept].deliveryPricing ?? DEFAULT_DELIVERY_PRICING),
                            ...patch,
                          },
                        },
                      }));
                    };
                    const addAreaRate = () => {
                      const cleanArea = newAreaName.trim();
                      const feeNum = Number(newAreaRate);
                      if (!cleanArea || !Number.isFinite(feeNum) || feeNum < 0) return;
                      updateDeliveryPricing({ areaRates: { ...(dp.areaRates ?? {}), [cleanArea]: feeNum } });
                      setNewAreaName('');
                      setNewAreaRate('');
                    };
                    const copyDeliveryAll = () => {
                      const snapshot = {
                        flatRate: dp.flatRate,
                        freeThreshold: dp.freeThreshold,
                        areaRates: { ...(dp.areaRates ?? {}) },
                      };
                      setBranches((prev) => ({
                        Women: { ...prev.Women, deliveryPricing: { ...snapshot, areaRates: { ...snapshot.areaRates } } },
                        Men: { ...prev.Men, deliveryPricing: { ...snapshot, areaRates: { ...snapshot.areaRates } } },
                        Kids: { ...prev.Kids, deliveryPricing: { ...snapshot, areaRates: { ...snapshot.areaRates } } },
                      }));
                      setAdminFeedback('Copied delivery fees & area rates to all 3 departments. Tap Save to publish.');
                    };
                    return (
                      <View style={styles.adminSectionCard}>
                        <Text style={styles.adminCardTitle}>{editingBranchDept} Delivery Fees & Thresholds</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.filterSubLabel}>Flat Delivery Fee (ETB)</Text>
                            <TextInput
                              value={String(dp.flatRate ?? 200)}
                              keyboardType="numeric"
                              onChangeText={(v) => updateDeliveryPricing({ flatRate: Math.max(0, Number(v.replace(/[^0-9]/g, '')) || 0) })}
                              style={styles.formInput}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.filterSubLabel}>Free Above (ETB)</Text>
                            <TextInput
                              value={String(dp.freeThreshold ?? 6500)}
                              keyboardType="numeric"
                              onChangeText={(v) => updateDeliveryPricing({ freeThreshold: Math.max(0, Number(v.replace(/[^0-9]/g, '')) || 0) })}
                              style={styles.formInput}
                            />
                          </View>
                        </View>
                        <Text style={[styles.filterSubLabel, { marginTop: 12 }]}>Custom Sub-City / Area Rates</Text>
                        {Object.entries(dp.areaRates ?? {}).map(([area, fee]) => (
                          <View
                            key={`area-${area}`}
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.line }}
                          >
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.ink }}>{area}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#B85D12' }}>ETB {fee}</Text>
                              <TouchableOpacity
                                onPress={() => {
                                  const nextRates = { ...(dp.areaRates ?? {}) };
                                  delete nextRates[area];
                                  updateDeliveryPricing({ areaRates: nextRates });
                                }}
                              >
                                <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 14 }}>×</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ))}
                        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                          <TextInput
                            value={newAreaName}
                            onChangeText={setNewAreaName}
                            placeholder="Area (e.g. Bole)"
                            placeholderTextColor={COLORS.muted}
                            style={[styles.inlineInput, { flex: 1 }]}
                          />
                          <TextInput
                            value={newAreaRate}
                            onChangeText={setNewAreaRate}
                            placeholder="ETB"
                            placeholderTextColor={COLORS.muted}
                            keyboardType="numeric"
                            style={[styles.inlineInput, { width: 70, textAlign: 'center' }]}
                          />
                          <TouchableOpacity style={[styles.primarySmallButton, { borderRadius: 6 }]} onPress={addAreaRate}>
                            <Text style={styles.primarySmallButtonText}>+ Add</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={[styles.staffActions, { marginTop: 12 }]}>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={copyDeliveryAll}>
                            <Text style={styles.secondarySmallButtonText}>Copy Delivery to All 3</Text>
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void saveBranchesToServer()}>
                          <Text style={styles.primaryButtonText}>Save Delivery Pricing</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {storeSubTab === 'payments' && (() => {
                    const br = branches[editingBranchDept];
                    const toggleMethodActive = (id: PaymentMethod) =>
                      setBranches((prev) => {
                        const cur = prev[editingBranchDept];
                        const curActive = isPaymentMethodActive(cur, id);
                        return {
                          ...prev,
                          [editingBranchDept]: {
                            ...cur,
                            paymentActive: { ...(cur.paymentActive ?? {}), [id]: !curActive },
                          },
                        };
                      });
                    const updateMethodAccount = (id: PaymentMethod, val: string) =>
                      setBranches((prev) => {
                        const cur = prev[editingBranchDept];
                        const nextBanks = { ...createDefaultBankAccounts(), ...(cur.bankAccounts ?? {}) };
                        if (id === 'cbe' || id === 'boa' || id === 'apollo' || id === 'awash' || id === 'dashen') {
                          nextBanks[id] = val;
                        }
                        return {
                          ...prev,
                          [editingBranchDept]: {
                            ...cur,
                            telebirrAccount: id === 'telebirr' ? val : cur.telebirrAccount,
                            cbeAccount: id === 'cbe' ? val : cur.cbeAccount,
                            bankAccounts: nextBanks,
                            paymentAccounts: { ...(cur.paymentAccounts ?? {}), [id]: val },
                          },
                        };
                      });
                    const updateMethodHolder = (id: PaymentMethod, val: string) =>
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: {
                          ...prev[editingBranchDept],
                          paymentAccountNames: { ...(prev[editingBranchDept].paymentAccountNames ?? {}), [id]: val },
                        },
                      }));
                    const copyPaymentsAll = () => {
                      const src = branches[editingBranchDept];
                      const nextBanks = { ...createDefaultBankAccounts(), ...(src.bankAccounts ?? {}) };
                      const nextActive = { ...(src.paymentActive ?? {}) };
                      const nextAccts = { ...(src.paymentAccounts ?? {}) };
                      const nextNames = { ...(src.paymentAccountNames ?? {}) };
                      setBranches((prev) => ({
                        Women: { ...prev.Women, telebirrAccount: src.telebirrAccount, cbeAccount: nextBanks.cbe ?? '', bankAccounts: { ...nextBanks }, paymentActive: { ...nextActive }, paymentAccounts: { ...nextAccts }, paymentAccountNames: { ...nextNames } },
                        Men: { ...prev.Men, telebirrAccount: src.telebirrAccount, cbeAccount: nextBanks.cbe ?? '', bankAccounts: { ...nextBanks }, paymentActive: { ...nextActive }, paymentAccounts: { ...nextAccts }, paymentAccountNames: { ...nextNames } },
                        Kids: { ...prev.Kids, telebirrAccount: src.telebirrAccount, cbeAccount: nextBanks.cbe ?? '', bankAccounts: { ...nextBanks }, paymentActive: { ...nextActive }, paymentAccounts: { ...nextAccts }, paymentAccountNames: { ...nextNames } },
                      }));
                      setAdminFeedback('Copied all payment toggles, account numbers & holder names to all 3 branches. Tap Save to publish.');
                    };

                    return (
                      <View style={styles.adminSectionCard}>
                        <Text style={styles.staffMeta}>
                          Toggle which payment methods appear in Checkout and the Storefront Footer. Non-COD/non-Chapa channels also need an account number to appear.
                        </Text>
                        {PAYMENT_CATALOG.map((pm) => {
                          const enabled = isPaymentMethodActive(br, pm.id);
                          const acctVal = getPaymentAccountNumber(br, pm.id);
                          const holderVal = br.paymentAccountNames?.[pm.id] ?? '';
                          return (
                            <View
                              key={`pm-cfg-${pm.id}`}
                              style={{
                                marginTop: 10,
                                padding: 10,
                                borderWidth: 1,
                                borderColor: enabled ? '#ECE8E2' : COLORS.line,
                                backgroundColor: enabled ? '#FEF3E8' : '#FAF8F5',
                                borderRadius: 8,
                              }}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.ink }}>{pm.name}</Text>
                                <TouchableOpacity
                                  onPress={() => toggleMethodActive(pm.id)}
                                  style={{
                                    backgroundColor: enabled ? '#1F7A4D' : '#E5E7EB',
                                    paddingHorizontal: 10,
                                    paddingVertical: 4,
                                    borderRadius: 999,
                                  }}
                                >
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: enabled ? '#FFFFFF' : '#52525B' }}>
                                    {enabled ? 'ACTIVE' : 'HIDDEN'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              {pm.id !== 'cod' && pm.id !== 'chapa' && (
                                <View style={{ marginTop: 6, gap: 6 }}>
                                  <TextInput
                                    value={acctVal}
                                    onChangeText={(v) => updateMethodAccount(pm.id, v)}
                                    placeholder="Account / Phone Number"
                                    placeholderTextColor={COLORS.muted}
                                    style={[styles.formInput, { marginTop: 2, backgroundColor: '#FFFFFF' }]}
                                  />
                                  <TextInput
                                    value={holderVal}
                                    onChangeText={(v) => updateMethodHolder(pm.id, v)}
                                    placeholder="Account Holder Name (Belika Online Store PLC)"
                                    placeholderTextColor={COLORS.muted}
                                    style={[styles.formInput, { marginTop: 0, backgroundColor: '#FFFFFF' }]}
                                  />
                                </View>
                              )}
                            </View>
                          );
                        })}
                        <View style={[styles.staffActions, { marginTop: 12 }]}>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={copyPaymentsAll}>
                            <Text style={styles.secondarySmallButtonText}>Copy Settings to All 3</Text>
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void saveBranchesToServer()}>
                          <Text style={styles.primaryButtonText}>Save Payment Settings</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {storeSubTab === 'social' && (() => {
                    const br = branches[editingBranchDept];
                    const updateBr = (field: keyof BranchInfo, val: string) =>
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], [field]: val },
                      }));
                    const copyPhonesAll = () => {
                      const src = branches[editingBranchDept];
                      setBranches((prev) => ({
                        Women: { ...prev.Women, salesPhone: src.salesPhone, supportPhone: src.supportPhone },
                        Men: { ...prev.Men, salesPhone: src.salesPhone, supportPhone: src.supportPhone },
                        Kids: { ...prev.Kids, salesPhone: src.salesPhone, supportPhone: src.supportPhone },
                      }));
                      setAdminFeedback('Copied Sales & Support phone numbers to all 3 branches. Tap Save to publish.');
                    };
                    return (
                      <View style={styles.adminSectionCard}>
                        <Text style={styles.filterSubLabel}>Sales Phone</Text>
                        <TextInput value={br.salesPhone} onChangeText={(v) => updateBr('salesPhone', v)} style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>Customer Support Phone</Text>
                        <TextInput value={br.supportPhone} onChangeText={(v) => updateBr('supportPhone', v)} style={styles.formInput} />
                        <Text style={styles.filterSubLabel}>Telegram Channel URL</Text>
                        <TextInput
                          value={br.telegramChannel}
                          onChangeText={(v) => {
                            updateBr('telegramChannel', v);
                            updateBr('telegramSupport', v);
                          }}
                          autoCapitalize="none"
                          style={styles.formInput}
                        />
                        <Text style={styles.filterSubLabel}>TikTok URL (leave empty to hide)</Text>
                        <TextInput
                          value={br.tiktokUrl}
                          onChangeText={(v) => updateBr('tiktokUrl', v)}
                          placeholder="https://www.tiktok.com/@..."
                          placeholderTextColor={COLORS.muted}
                          autoCapitalize="none"
                          style={styles.formInput}
                        />
                        <View style={[styles.staffActions, { marginTop: 10 }]}>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={copyPhonesAll}>
                            <Text style={styles.secondarySmallButtonText}>Copy Phones to All 3</Text>
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void saveBranchesToServer()}>
                          <Text style={styles.primaryButtonText}>Save Social & Phones</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {storeSubTab === 'hero' && (() => {
                    const br = branches[editingBranchDept];
                    const deptItems = publishedProducts.filter((p) => p.department === editingBranchDept);
                    const toggleHeroArrayId = (field: 'heroTrendingIds' | 'heroPairingIds', prodId: string) => {
                      const current = br[field] ?? [];
                      const exists = current.includes(prodId);
                      const next = exists ? current.filter((x) => x !== prodId) : [...current, prodId].slice(0, 3);
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: { ...prev[editingBranchDept], [field]: next },
                      }));
                    };
                    const resetHeroAuto = () => {
                      setBranches((prev) => ({
                        ...prev,
                        [editingBranchDept]: {
                          ...prev[editingBranchDept],
                          heroFeaturedProductId: undefined,
                          heroTrendingIds: [],
                          heroPairingIds: [],
                        },
                      }));
                      setAdminFeedback(`Reset ${editingBranchDept} Hero curation to automatic top-sellers. Tap Save to apply.`);
                    };

                    return (
                      <View style={styles.adminSectionCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <Text style={styles.adminCardTitle}>{editingBranchDept} Hero & Shelves</Text>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={resetHeroAuto}>
                            <Text style={styles.secondarySmallButtonText}>Reset Auto</Text>
                          </TouchableOpacity>
                        </View>

                        <Text style={styles.filterSubLabel}>1. Featured Spotlight Banner Item</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
                          {deptItems.map((p) => {
                            const sel = br.heroFeaturedProductId === p.id;
                            return (
                              <TouchableOpacity
                                key={`hero-f-${p.id}`}
                                onPress={() =>
                                  setBranches((prev) => ({
                                    ...prev,
                                    [editingBranchDept]: { ...prev[editingBranchDept], heroFeaturedProductId: p.id },
                                  }))
                                }
                                style={[styles.miniChip, { borderRadius: 6 }, sel && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, sel && styles.miniChipTextActive]} numberOfLines={1}>
                                  {p.name}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>

                        <Text style={[styles.filterSubLabel, { marginTop: 12 }]}>
                          2. Trending Shelf (Select up to 3: {(br.heroTrendingIds ?? []).length}/3)
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {deptItems.map((p) => {
                            const sel = (br.heroTrendingIds ?? []).includes(p.id);
                            return (
                              <TouchableOpacity
                                key={`hero-tr-${p.id}`}
                                onPress={() => toggleHeroArrayId('heroTrendingIds', p.id)}
                                style={[styles.miniChip, { borderRadius: 6 }, sel && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, sel && styles.miniChipTextActive]}>
                                  {sel ? '✓ ' : ''}{p.name}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        <Text style={[styles.filterSubLabel, { marginTop: 12 }]}>
                          3. Complete The Look Pairings (Up to 3: {(br.heroPairingIds ?? []).length}/3)
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {deptItems.map((p) => {
                            const sel = (br.heroPairingIds ?? []).includes(p.id);
                            return (
                              <TouchableOpacity
                                key={`hero-pr-${p.id}`}
                                onPress={() => toggleHeroArrayId('heroPairingIds', p.id)}
                                style={[styles.miniChip, { borderRadius: 6 }, sel && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, sel && styles.miniChipTextActive]}>
                                  {sel ? '✓ ' : ''}{p.name}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        <TouchableOpacity style={[styles.primaryButton, { borderRadius: 6 }]} onPress={() => void saveBranchesToServer()}>
                          <Text style={styles.primaryButtonText}>Save Hero Curation</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {storeSubTab === 'promos' && (
                    <View style={styles.adminSectionCard}>
                      <Text style={styles.adminCardTitle}>
                        {language === 'en' ? 'Promo Codes Manager' : 'የቅናሽ ኮዶች'}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                        <TextInput
                          value={newPromoCode}
                          onChangeText={setNewPromoCode}
                          placeholder="CODE (BELIKA15)"
                          placeholderTextColor={COLORS.muted}
                          autoCapitalize="characters"
                          style={[styles.inlineInput, { flex: 1 }]}
                        />
                        <TextInput
                          value={newPromoValue}
                          onChangeText={setNewPromoValue}
                          placeholder={newPromoType === 'percent' ? '%' : 'ETB'}
                          placeholderTextColor={COLORS.muted}
                          keyboardType="numeric"
                          style={[styles.inlineInput, { width: 65, textAlign: 'center' }]}
                        />
                        <TouchableOpacity
                          style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                          onPress={() => setNewPromoType((pt) => (pt === 'percent' ? 'fixed' : 'percent'))}
                        >
                          <Text style={styles.secondarySmallButtonText}>{newPromoType === 'percent' ? '%' : 'ETB'}</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                        <TextInput
                          value={newPromoMin}
                          onChangeText={setNewPromoMin}
                          placeholder="Min order ETB (optional)"
                          placeholderTextColor={COLORS.muted}
                          keyboardType="numeric"
                          style={[styles.inlineInput, { flex: 1 }]}
                        />
                        <TouchableOpacity style={[styles.primarySmallButton, { borderRadius: 6 }]} onPress={createPromoCode}>
                          <Text style={styles.primarySmallButtonText}>+ Promo</Text>
                        </TouchableOpacity>
                      </View>
                      {promos.map((pr) => (
                        <View key={`st-pr-${pr.code}`} style={[styles.staffCard, { marginTop: 8, borderRadius: 8 }]}>
                          <View style={styles.filterPanelHead}>
                            <Text style={styles.staffCardTitle}>
                              {pr.code} · {pr.type === 'percent' ? `${pr.value}%` : `ETB ${pr.value}`}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              <TouchableOpacity
                                style={styles.foldToggleBadge}
                                onPress={() =>
                                  setPromos((prev) => {
                                    const next = prev.map((x) => (x.code === pr.code ? { ...x, active: !x.active } : x));
                                    syncPromosToServer(next);
                                    return next;
                                  })
                                }
                              >
                                <Text style={styles.foldToggleText}>{pr.active ? 'Active' : 'Paused'}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.deleteIconBtn}
                                onPress={() =>
                                  setPromos((prev) => {
                                    const next = prev.filter((x) => x.code !== pr.code);
                                    syncPromosToServer(next);
                                    return next;
                                  })
                                }
                              >
                                <Text style={styles.deleteIconText}>🗑</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                          <Text style={styles.staffMeta}>{pr.label}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {storeSubTab === 'system' && (
                    <View style={{ gap: 12 }}>
                      <View style={styles.adminSectionCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                          <Text style={styles.adminCardTitle}>System Capacity & Database</Text>
                          <TouchableOpacity
                            style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                            onPress={() => void loadSystemCapacity()}
                          >
                            <Text style={styles.secondarySmallButtonText}>↻ Refresh</Text>
                          </TouchableOpacity>
                        </View>
                        {systemCapacity ? (
                          <View style={{ gap: 8 }}>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                              <View style={[styles.kpiCard, { width: '48%', borderRadius: 8 }]}>
                                <Text style={styles.kpiLabel}>SQLITE SIZE</Text>
                                <Text style={styles.kpiVal}>{(systemCapacity.sqliteBytes / 1024).toFixed(1)} KB</Text>
                              </View>
                              <View style={[styles.kpiCard, { width: '48%', borderRadius: 8 }]}>
                                <Text style={styles.kpiLabel}>PRODUCTS</Text>
                                <Text style={styles.kpiVal}>{systemCapacity.productsCount}</Text>
                              </View>
                              <View style={[styles.kpiCard, { width: '48%', borderRadius: 8 }]}>
                                <Text style={styles.kpiLabel}>ORDERS</Text>
                                <Text style={styles.kpiVal}>{systemCapacity.ordersCount}</Text>
                              </View>
                              <View style={[styles.kpiCard, { width: '48%', borderRadius: 8 }]}>
                                <Text style={styles.kpiLabel}>ACCOUNTS</Text>
                                <Text style={styles.kpiVal}>{systemCapacity.accountsCount}</Text>
                              </View>
                            </View>
                            <Text style={styles.staffMeta}>
                              Notifications: {systemCapacity.notificationsCount} · Support: {systemCapacity.supportCount} · Waitlist: {systemCapacity.waitlistCount}
                            </Text>
                          </View>
                        ) : (
                          <Text style={styles.staffMeta}>Tap Refresh to query server SQLite capacity.</Text>
                        )}
                      </View>

                      <View style={styles.adminSectionCard}>
                        <Text style={styles.adminCardTitle}>Exports & Backend Diagnostics</Text>
                        <View style={[styles.staffActions, { marginTop: 10 }]}>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={() => void exportCsvReport('sales')}>
                            <Text style={styles.secondarySmallButtonText}>↓ Export Sales CSV</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.secondarySmallButton, { borderRadius: 6 }]} onPress={() => void exportCsvReport('inventory')}>
                            <Text style={styles.secondarySmallButtonText}>↓ Export Stock CSV</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.primarySmallButton, { borderRadius: 6 }]} onPress={() => void testServerConnection()}>
                            <Text style={styles.primarySmallButtonText}>Test API Connection</Text>
                          </TouchableOpacity>
                          {isOwnerUser && (
                            <TouchableOpacity
                              style={[styles.secondarySmallButton, { borderRadius: 6, borderColor: '#D9741F', backgroundColor: '#FEF3E8' }]}
                              onPress={() => {
                                setStaffSection('audit');
                                void loadAuditReport();
                              }}
                            >
                              <Text style={[styles.secondarySmallButtonText, { color: '#D9741F' }]}>
                                Project Audit &amp; Upgrade Center
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        {serverTestMsg ? <Text style={[styles.serverStatusText, { marginTop: 8 }]}>{serverTestMsg}</Text> : null}
                      </View>
                      {isOwnerUser && (
                        <EncryptedBackupsCard
                          apiBaseUrl={apiBaseUrl}
                          authToken={authToken}
                          language={language}
                        />
                      )}
                    </View>
                  )}
                </>
              )}

              {isOwnerUser && staffSection === 'audit' && (
                <View style={{ gap: 12 }}>
                  <View style={styles.adminSectionCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={{ fontSize: 10, fontWeight: '800', color: '#D9741F', letterSpacing: 0.6 }}>
                        OWNER-ONLY CONFIDENTIAL
                      </Text>
                      <TouchableOpacity
                        style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                        onPress={() => void loadAuditReport()}
                      >
                        <Text style={styles.secondarySmallButtonText}>↻ Sync</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.adminCardTitle}>PROJECT AUDIT &amp; UPGRADE CENTER</Text>
                    {auditReportData ? (
                      <>
                        <Text style={[styles.kpiSub, { marginTop: 4 }]}>
                          {auditReportData.version} · {auditReportData.auditDate} · Stage: {auditReportData.maturityStage} · Score: {auditReportData.overallScore}/100
                        </Text>
                        <Text style={[styles.staffMeta, { marginTop: 8, lineHeight: 18 }]}>
                          {auditReportData.executiveSummary}
                        </Text>
                        <View style={[styles.staffActions, { marginTop: 12 }]}>
                          <TouchableOpacity
                            disabled={auditDownloading !== null}
                            style={[styles.secondarySmallButton, { borderRadius: 6 }]}
                            onPress={() => void downloadAuditReport('md')}
                          >
                            <Text style={styles.secondarySmallButtonText}>
                              {auditDownloading === 'md' ? 'Preparing…' : '↓ Download .md'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            disabled={auditDownloading !== null}
                            style={[styles.primarySmallButton, { borderRadius: 6 }]}
                            onPress={() => void downloadAuditReport('pdf')}
                          >
                            <Text style={styles.primarySmallButtonText}>
                              {auditDownloading === 'pdf' ? 'Building PDF…' : '↓ Download .pdf'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </>
                    ) : auditReportLoading ? (
                      <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                        <ActivityIndicator color="#D9741F" />
                        <Text style={[styles.staffMeta, { marginTop: 6 }]}>Loading Owner audit report…</Text>
                      </View>
                    ) : (
                      <View style={{ marginTop: 8, gap: 8 }}>
                        <Text style={styles.staffMeta}>
                          {auditReportError || 'Tap Sync to fetch the latest Project Audit & Upgrade Center report from the server.'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {auditReportData && (
                    <>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {(
                            [
                              { id: 'scorecard', label: 'Scorecard' },
                              { id: 'gaps', label: 'Gaps' },
                              { id: 'customer', label: 'Customer Profile' },
                              { id: 'parity', label: 'Web vs Expo' },
                              { id: 'security', label: 'Security & Tech' },
                              { id: 'roadmap', label: 'Roadmap' },
                            ] as const
                          ).map((pill) => {
                            const active = auditSubTab === pill.id;
                            return (
                              <TouchableOpacity
                                key={pill.id}
                                onPress={() => setAuditSubTab(pill.id)}
                                style={[
                                  styles.miniChip,
                                  { borderRadius: 8 },
                                  active && styles.miniChipActive,
                                ]}
                              >
                                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                                  {pill.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </ScrollView>

                      {auditSubTab === 'scorecard' && (
                        <View style={{ gap: 8 }}>
                          {auditReportData.scorecard.map((row) => (
                            <View key={row.id} style={styles.adminSectionCard}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={[styles.staffCardTitle, { flex: 1 }]}>{row.category}</Text>
                                <Text style={{ fontWeight: '800', fontSize: 13, color: row.score >= 75 ? '#1F7A4D' : row.score >= 55 ? '#D9741F' : '#DC2626' }}>
                                  {row.score}/100
                                </Text>
                              </View>
                              <Text style={[styles.kpiSub, { marginTop: 2 }]}>{row.status}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 6, lineHeight: 17 }]}>{row.evidence}</Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {auditSubTab === 'gaps' && (
                        <View style={{ gap: 8 }}>
                          {auditReportData.missingAndGapReport.map((gap) => (
                            <View key={gap.id} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#DC2626' }}>
                                [{gap.severity.toUpperCase()}] {gap.domain}
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{gap.title}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                                State: {gap.currentState}
                              </Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17, color: '#24242C' }]}>
                                Fix: {gap.recommendedFix}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {auditSubTab === 'customer' && (
                        <View style={{ gap: 8 }}>
                          <View style={styles.adminSectionCard}>
                            <Text style={styles.adminCardTitle}>Customer Profile Gap Summary</Text>
                            <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                              {auditReportData.customerProfileSpec.summary}
                            </Text>
                          </View>
                          {auditReportData.customerProfileSpec.capabilities.map((cap, idx) => (
                            <View key={`aud-cp-${idx}`} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#D9741F' }}>
                                {cap.releaseTarget} · {cap.currentState}
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{cap.capability}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                                {cap.specification}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {auditSubTab === 'parity' && (
                        <View style={{ gap: 8 }}>
                          <View style={styles.adminSectionCard}>
                            <Text style={styles.adminCardTitle}>Cross-Platform Architecture</Text>
                            <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                              {auditReportData.webVsExpoComparison.architectureRecommendation}
                            </Text>
                          </View>
                          {auditReportData.webVsExpoComparison.rows.map((row) => (
                            <View key={row.area} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>
                                {row.parityStatus}
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{row.area}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4 }]}>Web: {row.webState}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 2 }]}>Expo: {row.expoState}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, color: '#24242C' }]}>
                                Action: {row.recommendation}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {auditSubTab === 'security' && (
                        <View style={{ gap: 8 }}>
                          {auditReportData.technicalFindings.map((tf) => (
                            <View key={tf.id} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#DC2626' }}>
                                [{tf.severity.toUpperCase()}] {tf.category}
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{tf.title}</Text>
                              <Text style={[styles.kpiSub, { marginTop: 2 }]}>{tf.location}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                                Cause: {tf.rootCause}
                              </Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17, color: '#24242C' }]}>
                                Fix: {tf.remediation}
                              </Text>
                            </View>
                          ))}
                          {auditReportData.discoveredFeatures.map((df) => (
                            <View key={df.id} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#D9741F' }}>
                                DISCOVERED · {df.tier.toUpperCase()} ({df.priority})
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{df.title}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17 }]}>
                                {df.problemSolved}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {auditSubTab === 'roadmap' && (
                        <View style={{ gap: 8 }}>
                          {auditReportData.upgradeRoadmap.map((ph) => (
                            <View key={ph.phaseNumber} style={styles.adminSectionCard}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#D9741F' }}>
                                PHASE {ph.phaseNumber} · {ph.priority.toUpperCase()} · {ph.layers.join(', ')}
                              </Text>
                              <Text style={[styles.staffCardTitle, { marginTop: 4 }]}>{ph.title}</Text>
                              <Text style={[styles.staffMeta, { marginTop: 4, lineHeight: 17, color: '#24242C' }]}>
                                {ph.objective}
                              </Text>
                              <Text style={[styles.kpiSub, { marginTop: 4 }]}>
                                Dependencies: {ph.dependencies}
                              </Text>
                              {ph.acceptanceCriteria.map((ac, idx) => (
                                <Text key={`ph-ac-${ph.phaseNumber}-${idx}`} style={[styles.staffMeta, { marginTop: 3 }]}>
                                  • {ac}
                                </Text>
                              ))}
                            </View>
                          ))}
                          <View style={styles.adminSectionCard}>
                            <Text style={styles.adminCardTitle}>Test Results &amp; Unverified Areas</Text>
                            {auditReportData.testResultsAndLimitations.verifiedCommands.map((vc, idx) => (
                              <Text key={`vc-${idx}`} style={[styles.staffMeta, { marginTop: 4, color: '#1F7A4D' }]}>
                                ✓ {vc.command}: {vc.result}
                              </Text>
                            ))}
                            {auditReportData.testResultsAndLimitations.unverifiableAreas.map((ua, idx) => (
                              <Text key={`ua-${idx}`} style={[styles.staffMeta, { marginTop: 4 }]}>
                                ⚠ {ua}
                              </Text>
                            ))}
                          </View>
                        </View>
                      )}
                    </>
                  )}
                </View>
              )}

              {staffSection === 'profile' && (
                <View style={{ gap: 12 }}>
                  {/* Executive Identity Banner */}
                  <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#ECE8E2', borderRadius: 12, overflow: 'hidden' }}>
                    <View style={{ height: 4, backgroundColor: '#D9741F' }} />
                    <View style={{ padding: 14, gap: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <TouchableOpacity
                          disabled={avatarUploading}
                          onPress={() => void pickAndSaveCustomerAvatar()}
                          style={{ width: 68, height: 68, position: 'relative' }}
                        >
                          {currentUser?.avatarUrl ? (
                            <Image
                              source={resolveImageSource(currentUser.avatarUrl, apiBaseUrl)}
                              style={{ width: 68, height: 68, borderRadius: 10, borderWidth: 1, borderColor: '#ECE8E2' }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={{ width: 68, height: 68, borderRadius: 10, backgroundColor: '#24242C', alignItems: 'center', justifyContent: 'center' }}>
                              <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800' }}>
                                {(profileName || currentUser?.name || 'BL').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
                              </Text>
                            </View>
                          )}
                          <View style={{ position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 7, backgroundColor: '#24242C', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 11 }}>📷</Text>
                          </View>
                        </TouchableOpacity>
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: '700', color: '#24242C' }}>
                            {profileName || currentUser?.name || 'Admin'}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: '#D9741F', marginTop: 2 }}>
                            {profileJobTitle || (isOwnerUser ? 'Store Owner' : 'Branch Merchant')}
                            {' · '}
                            {currentUser?.assignedBranch === 'All' ? (language === 'en' ? 'All Shops' : 'ሁሉም') : `Belika ${currentUser?.assignedBranch}`}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 11, color: '#52525B', marginTop: 2 }}>
                            {currentUser?.email || currentUser?.identifier}
                            {currentUser?.phone ? ` · ${currentUser.phone}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => {
                            setShowStaff(false);
                            setProfileHubMode('personal');
                            setCustomerHubTab('overview');
                            setShowAuthModal(true);
                          }}
                          style={{ flex: 1, borderWidth: 1, borderColor: '#E7E1DA', backgroundColor: '#FAF8F5', borderRadius: 8, paddingVertical: 9, alignItems: 'center' }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
                            {language === 'en' ? 'Personal Shopping Mode →' : 'የግል ግዢ ሁኔታ →'}
                          </Text>
                        </TouchableOpacity>
                        {currentUser?.avatarUrl ? (
                          <TouchableOpacity
                            disabled={avatarUploading}
                            onPress={() => void removeCustomerAvatar()}
                            style={{ borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2', borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center' }}
                          >
                            <Text style={{ color: '#DC2626', fontSize: 11.5, fontWeight: '700' }}>
                              {language === 'en' ? 'Remove' : 'አስወግድ'}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  <View style={styles.adminSectionCard}>
                    <Text style={styles.adminCardTitle}>
                      {language === 'en' ? 'Personal & Contact Details' : 'የግል መገለጫ'}
                    </Text>
                    <Text style={styles.kpiSub}>
                      {currentUser?.department ?? 'Operations'} · {currentUser?.emailVerified ? (language === 'en' ? 'Verified email' : 'የተረጋገጠ ኢሜይል') : (language === 'en' ? 'Email unverified' : 'ያልተረጋገጠ ኢሜይል')}
                    </Text>
                    {profileFeedback ? <Text style={[styles.serverStatusText, { marginTop: 8 }]}>{profileFeedback}</Text> : null}

                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Display Name' : 'ሙሉ ስም'}</Text>
                    <TextInput value={profileName} onChangeText={setProfileName} style={styles.formInput} />
                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Role Title' : 'የስራ መደብ'}</Text>
                    <TextInput value={profileJobTitle} onChangeText={setProfileJobTitle} placeholder="e.g. Store Owner" style={styles.formInput} />
                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Email Address' : 'ኢሜይል'}</Text>
                    <TextInput value={profileEmail} onChangeText={setProfileEmail} autoCapitalize="none" keyboardType="email-address" style={styles.formInput} />
                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Phone Number' : 'ስልክ ቁጥር'}</Text>
                    <TextInput value={profilePhone} onChangeText={setProfilePhone} keyboardType="phone-pad" style={styles.formInput} />

                    <TouchableOpacity
                      disabled={profileSaving}
                      style={[styles.primaryButton, { borderRadius: 8, opacity: profileSaving ? 0.6 : 1 }]}
                      onPress={() => void saveProfileDetails()}
                    >
                      <Text style={styles.primaryButtonText}>
                        {profileSaving ? (language === 'en' ? 'Saving…' : 'በማስቀመጥ ላይ…') : (language === 'en' ? 'Save Profile' : 'መገለጫ አስቀምጥ')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.adminSectionCard}>
                    <Text style={styles.adminCardTitle}>
                      {language === 'en' ? 'Password & Security' : 'የይለፍ ቃል ለውጥ'}
                    </Text>
                    <Text style={styles.kpiSub}>
                      {isOwnerUser
                        ? language === 'en' ? 'Minimum 6 characters required for Owner credentials.' : 'ቢያንስ 6 ቁምፊ ያስፈልጋል።'
                        : language === 'en' ? 'Update password or quick merchant PIN (4+ chars).' : 'ቢያንስ 4 ቁምፊ።'}
                    </Text>
                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Current Password / PIN' : 'የአሁኑ የይለፍ ቃል'}</Text>
                    <TextInput value={profileCurrentPw} onChangeText={setProfileCurrentPw} secureTextEntry style={styles.formInput} />
                    <Text style={styles.filterSubLabel}>
                      {isOwnerUser ? (language === 'en' ? 'New Password (6+ chars)' : 'አዲስ የይለፍ ቃል (6+)') : (language === 'en' ? 'New Password / PIN (4+ chars)' : 'አዲስ የይለፍ ቃል (4+)')}
                    </Text>
                    <TextInput value={profileNewPw} onChangeText={setProfileNewPw} secureTextEntry style={styles.formInput} />
                    <Text style={styles.filterSubLabel}>{language === 'en' ? 'Confirm New Password / PIN' : 'አዲሱን ያረጋግጡ'}</Text>
                    <TextInput value={profileConfirmPw} onChangeText={setProfileConfirmPw} secureTextEntry style={styles.formInput} />

                    <TouchableOpacity
                      disabled={profileSaving}
                      style={[styles.primaryButton, { borderRadius: 8, backgroundColor: '#24242C', opacity: profileSaving ? 0.6 : 1 }]}
                      onPress={() => void changeProfilePassword()}
                    >
                      <Text style={styles.primaryButtonText}>{language === 'en' ? 'Update Password' : 'የይለፍ ቃል ቀይር'}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Clean Access & Permissions Ledger */}
                  <View style={styles.adminSectionCard}>
                    <Text style={styles.adminCardTitle}>
                      {language === 'en' ? 'Access & Permissions' : 'ፈቃዶች እና መዳረሻ'}
                    </Text>
                    <View style={{ marginTop: 6 }}>
                      {(isOwnerUser
                        ? ['All branches (Men, Women, Kids)', 'Approve & publish catalog items', 'Verify bank, Telebirr & Chapa payments', 'Manage staff roles & permissions', 'Configure store banks, hero & promos', 'Export CSV reports & audit downloads']
                        : Object.entries(currentUser?.permissions ?? {}).filter(([, ok]) => Boolean(ok)).map(([perm]) => perm.replace(/_/g, ' '))
                      ).map((cap) => (
                        <Text key={`st-cap-${cap}`} style={{ fontSize: 12, color: '#24242C', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#F1ECE6' }}>
                          ✓  {cap}
                        </Text>
                      ))}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleLogout}
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#FECACA',
                      borderRadius: 10,
                      paddingVertical: 12,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: '#DC2626', fontSize: 12.5, fontWeight: '700' }}>
                      {language === 'en' ? 'Sign Out of Account' : 'ከመለያ ውጣ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {staffSection === 'catalog' && (
                <>
                  <View style={styles.studioUploadCard}>
                    <View style={styles.filterPanelHead}>
                      <Text style={styles.studioUploadHeading}>
                        + {language === 'en' ? 'UPLOAD NEW ITEM (WITH AI)' : 'አዲስ እቃ ይጫኑ (በAI)'}
                      </Text>
                      <View style={styles.studioCountBadge}>
                        <Text style={styles.studioCountBadgeText}>{uploadedPhotoUris.length}/8</Text>
                      </View>
                    </View>
                    <Text style={styles.staffMeta}>{t.addProductHelp}</Text>

                    <View style={styles.studioUploadDashedZone}>
                      <TouchableOpacity
                        style={styles.studioOutlineBtn}
                        onPress={() => void pickImageForStaffUpload('gallery')}
                      >
                        <Text style={styles.studioOutlineBtnText}>
                          {language === 'en' ? `Select Photos (${uploadedPhotoUris.length}/8)` : `ፎቶ ይምረጡ (${uploadedPhotoUris.length}/8)`}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.studioOutlineBtn}
                        onPress={() => void pickImageForStaffUpload('camera')}
                      >
                        <Text style={styles.studioOutlineBtnText}>
                          {language === 'en' ? 'Take Outfit Photo' : 'በካሜራ አንሳ'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.studioBlackBtn}
                        disabled={aiAnalyzing || batchAiAnalyzing}
                        onPress={() => void runAiRecognizeUpload()}
                      >
                        <Text style={styles.studioBlackBtnText}>
                          {aiAnalyzing
                            ? language === 'en'
                              ? 'Analyzing…'
                              : 'በመለየት ላይ…'
                            : language === 'en'
                              ? 'AI Recognize & Detect Colors'
                              : 'በAI ይለዩ'}
                        </Text>
                      </TouchableOpacity>
                      {uploadedBase64Images.length > 1 && (
                        <TouchableOpacity
                          style={styles.studioOutlineBtn}
                          disabled={aiAnalyzing || batchAiAnalyzing}
                          onPress={() => void runBatchCreateSeparateProducts()}
                        >
                          <Text style={styles.studioOutlineBtnText}>
                            {batchAiAnalyzing
                              ? 'Creating separate products…'
                              : `Batch AI: Create ${uploadedBase64Images.length} Separate Products`}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {serverReachable !== 'online' && (
                      <View
                        style={{
                          marginTop: 10,
                          borderWidth: 1,
                          borderColor: '#ECE8E2',
                          backgroundColor: '#FEF3E8',
                          padding: 10,
                          gap: 6,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#D9741F' }}>
                          {language === 'en'
                            ? 'AI Server Not Connected to Expo Go'
                            : 'የAI ሰርቨር ከExpo Go ጋር አልተገናኘም'}
                        </Text>
                        <Text style={{ fontSize: 11, color: '#D9741F', lineHeight: 16 }}>
                          {language === 'en'
                            ? 'This AI Studio preview URL is behind Google login/cookie checks. Paste a public Cloud Run URL below (or run AI photo upload in Chrome Web Preview).'
                            : 'ይህ የAI Studio ሊንክ የGoogle መግቢያ ይጠይቃል። የCloud Run URL ከታች ያስገቡ ወይም በChrome Web Preview ይጠቀሙ።'}
                        </Text>
                        <TextInput
                          value={apiBaseUrl}
                          onChangeText={setApiBaseUrl}
                          placeholder="https://..."
                          placeholderTextColor={COLORS.muted}
                          autoCapitalize="none"
                          style={[styles.formInput, { marginTop: 2, backgroundColor: COLORS.white }]}
                        />
                        <View style={styles.staffActions}>
                          <TouchableOpacity
                            style={styles.primarySmallButton}
                            onPress={() => void testServerConnection()}
                          >
                            <Text style={styles.primarySmallButtonText}>
                              {language === 'en' ? 'Test Server URL' : 'ሰርቨር ሞክር'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.secondarySmallButton}
                            onPress={() => {
                              setApiBaseUrl(PUBLISHED_API_BASE);
                              setServerTestMsg(null);
                            }}
                          >
                            <Text style={styles.secondarySmallButtonText}>Published (ai.studio)</Text>
                          </TouchableOpacity>
                        </View>
                        {serverTestMsg ? (
                          <Text style={styles.serverStatusText}>{serverTestMsg}</Text>
                        ) : null}
                      </View>
                    )}
                  </View>

                  {uploadedPhotoUris.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.galleryRow}>
                      {uploadedPhotoUris.map((uri, idx) => (
                        <View key={`staff-up-${idx}`} style={styles.uploadThumbWrap}>
                          <Image
                            source={{ uri }}
                            style={styles.galleryThumbImage}
                            resizeMode="cover"
                          />
                          <TouchableOpacity
                            style={styles.uploadRemoveBadge}
                            onPress={() => removeUploadedPhotoAt(idx)}
                          >
                            <Text style={styles.uploadRemoveText}>×</Text>
                          </TouchableOpacity>
                          {perImageColors[idx] ? (
                            <Text style={styles.uploadColorTag} numberOfLines={1}>
                              {perImageColors[idx]}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </ScrollView>
                  )}

                  {detectedSwatches.length > 0 && (
                    <View style={styles.sizeRow}>
                      {detectedSwatches.map((sw, idx) => (
                        <View key={`${sw.name}-${idx}`} style={styles.colorChip}>
                          <View style={[styles.colorSwatchDot, { backgroundColor: sw.hex }]} />
                          <Text style={styles.sizeChipText}>{sw.name}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {aiStatusMsg ? (
                    <View style={styles.aiBannerBox}>
                      <Text style={styles.aiBannerText}>{aiStatusMsg}</Text>
                    </View>
                  ) : null}

                  <TextInput
                    value={newName}
                    onChangeText={setNewName}
                    placeholder={t.productName}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={newNameAm}
                    onChangeText={setNewNameAm}
                    placeholder={t.productNameAm}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={newBrand}
                    onChangeText={setNewBrand}
                    placeholder={language === 'en' ? 'Brand (AI detected, e.g. Jeep, Belika Select)' : 'ብራንድ (በAI የተለየ)'}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>
                    {t.department}
                    {scopedBranch ? ` (Locked to ${scopedBranch})` : ''}
                  </Text>
                  {scopedBranch ? (
                    <View style={styles.signedInPill}>
                      <Text style={styles.signedInText}>
                        {scopedBranch} Branch · New items stay Pending Approval until Owner approves
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.sizeRow}>
                      {(['Men', 'Women', 'Kids'] as const).map((choice) => (
                        <TouchableOpacity
                          key={choice}
                          onPress={() => {
                            setNewDepartment(choice);
                            const deptCats = categories.filter((c) => c.department === choice);
                            if (deptCats.length > 0 && !deptCats.some((c) => c.name === newCategory)) {
                              setNewCategory(deptCats[0].name);
                            }
                            setNewSubcategory('');
                          }}
                          style={[styles.sizeChip, newDepartment === choice && styles.sizeChipActive]}
                        >
                          <Text
                            style={[
                              styles.sizeChipText,
                              newDepartment === choice && styles.sizeChipTextActive,
                            ]}
                          >
                            {departmentLabel(choice)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <Text style={styles.formLabel}>{t.categories}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                    {categories
                      .filter((c) => c.department === (scopedBranch ?? newDepartment))
                      .map((cat) => (
                        <TouchableOpacity
                          key={cat.id}
                          onPress={() => {
                            setNewCategory(cat.name);
                            if (
                              newSubcategory &&
                              !cat.subcategories.some(
                                (s) => s.toLowerCase() === newSubcategory.trim().toLowerCase(),
                              )
                            ) {
                              setNewSubcategory('');
                            }
                          }}
                          style={[styles.miniChip, newCategory === cat.name && styles.miniChipActive]}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              newCategory === cat.name && styles.miniChipTextActive,
                            ]}
                          >
                            {language === 'en' ? cat.name : cat.nameAm}
                          </Text>
                        </TouchableOpacity>
                      ))}
                  </ScrollView>

                  {(() => {
                    const activeCatForUpload = categories.find(
                      (c) =>
                        c.department === (scopedBranch ?? newDepartment) &&
                        matchesCategoryFilter(c.name, newCategory),
                    );
                    if (!activeCatForUpload || activeCatForUpload.subcategories.length === 0) {
                      return null;
                    }
                    return (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                        {activeCatForUpload.subcategories.map((sub) => (
                          <TouchableOpacity
                            key={`expo-up-sub-${sub}`}
                            onPress={() => setNewSubcategory(newSubcategory === sub ? '' : sub)}
                            style={[
                              styles.miniChip,
                              newSubcategory === sub && styles.miniChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                newSubcategory === sub && styles.miniChipTextActive,
                              ]}
                            >
                              {sub}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    );
                  })()}

                  <TextInput
                    value={newSubcategory}
                    onChangeText={setNewSubcategory}
                    placeholder={language === 'en' ? 'Subcategory / Collection (optional)' : 'ንዑስ ምድብ (አማራጭ)'}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={newFabric}
                    onChangeText={setNewFabric}
                    placeholder={language === 'en' ? 'Material / Fabric (AI detected, e.g. 100% Cotton)' : 'የጨርቅ አይነት (በAI የተለየ)'}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />
                  <TextInput
                    value={newColors}
                    onChangeText={setNewColors}
                    placeholder={t.colorsInput}
                    placeholderTextColor={COLORS.muted}
                    style={styles.formInput}
                  />

                  <View style={styles.manualSectionBox}>
                    <Text style={styles.manualSectionLabel}>
                      {language === 'en'
                        ? 'Manual Entry: Price & Color → Size → Quantity Matrix'
                        : 'በእጅ የሚገባ፦ ዋጋ እና ቀለም → መጠን → ብዛት'}
                    </Text>
                    <TextInput
                      value={newPrice}
                      onChangeText={setNewPrice}
                      placeholder={t.priceETB}
                      placeholderTextColor={COLORS.muted}
                      keyboardType="numeric"
                      style={styles.formInput}
                    />

                    <Text style={styles.filterSubLabel}>
                      {language === 'en' ? '1) Pick Size Preset' : '1) የመጠን ዓይነት ይምረጡ'}
                    </Text>
                    <View style={styles.sizeRow}>
                      {(
                        [
                          { id: 'apparel', label: 'Apparel (XS–3XL)' },
                          { id: 'kidsApparel', label: 'Kids (2Y–12Y)' },
                          { id: 'shoes', label: 'Shoes (28–43)' },
                          { id: 'free', label: 'Free Size' },
                        ] as const
                      ).map((pr) => (
                        <TouchableOpacity
                          key={pr.id}
                          onPress={() => {
                            setMatrixPreset(pr.id);
                            setMatrixPickedSizes([]);
                          }}
                          style={[styles.miniChip, matrixPreset === pr.id && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, matrixPreset === pr.id && styles.miniChipTextActive]}>
                            {pr.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.filterSubLabel}>
                      {language === 'en' ? '2) Select or Enter Color' : '2) ቀለም ይምረጡ'}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.miniChipRow}>
                      {[...new Set([
                        ...detectedSwatches.map((s) => s.name),
                        'Black',
                        'White',
                        'Olive',
                        'Navy',
                        'Beige',
                        'Terracotta',
                      ])].map((colName) => (
                        <TouchableOpacity
                          key={`mat-col-${colName}`}
                          onPress={() => {
                            setMatrixSelectedColor(colName);
                            setMatrixCustomColor('');
                          }}
                          style={[
                            styles.miniChip,
                            matrixSelectedColor === colName && styles.miniChipActive,
                          ]}
                        >
                          <View style={[styles.miniDot, { backgroundColor: colorSwatchHex(colName) }]} />
                          <Text
                            style={[
                              styles.miniChipText,
                              matrixSelectedColor === colName && styles.miniChipTextActive,
                            ]}
                          >
                            {colName}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <TextInput
                      value={matrixCustomColor}
                      onChangeText={(v) => {
                        setMatrixCustomColor(v);
                        if (v.trim()) setMatrixSelectedColor('');
                      }}
                      placeholder={language === 'en' ? 'Or custom color name…' : 'ወይም ሌላ ቀለም ይጻፉ…'}
                      placeholderTextColor={COLORS.muted}
                      style={styles.formInput}
                    />

                    <Text style={styles.filterSubLabel}>
                      {language === 'en' ? '3) Tap Available Sizes & Qty' : '3) መጠኖችንና ብዛት ይምረጡ'}
                    </Text>
                    <View style={styles.sizeRow}>
                      {SIZE_PRESETS[matrixPreset].map((sz) => {
                        const active = matrixPickedSizes.includes(sz);
                        return (
                          <TouchableOpacity
                            key={`mat-sz-${sz}`}
                            onPress={() =>
                              setMatrixPickedSizes((prev) =>
                                prev.includes(sz) ? prev.filter((x) => x !== sz) : [...prev, sz],
                              )
                            }
                            style={[styles.miniChip, active && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                              {sz}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
                      <TextInput
                        value={matrixQtyInput}
                        onChangeText={setMatrixQtyInput}
                        keyboardType="numeric"
                        placeholder="Qty"
                        placeholderTextColor={COLORS.muted}
                        style={[styles.inlineInput, { width: 64, textAlign: 'center', minHeight: 38 }]}
                      />
                      <TouchableOpacity
                        style={[styles.primarySmallButton, { flex: 1 }]}
                        onPress={addMatrixToUpload}
                      >
                        <Text style={styles.primarySmallButtonText}>
                          + Add Sizes for {matrixCustomColor.trim() || matrixSelectedColor || 'Color'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {uploadMatrix.length > 0 && (
                      <View style={{ marginTop: 10 }}>
                        {uploadMatrix.map((row, rIdx) => (
                          <View key={`${row.color}-${row.size}-${rIdx}`} style={styles.matrixSummaryRow}>
                            <View style={[styles.miniDot, { backgroundColor: colorSwatchHex(row.color) }]} />
                            <Text style={[styles.staffCardTitle, { flex: 1 }]}>
                              {row.color} · {row.size}
                            </Text>
                            <Text style={styles.staffMeta}>Qty: {row.stock}</Text>
                            <TouchableOpacity
                              onPress={() =>
                                setUploadMatrix((prev) => prev.filter((_, i) => i !== rIdx))
                              }
                            >
                              <Text style={styles.removeText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}

                    <TextInput
                      value={newSizes}
                      onChangeText={setNewSizes}
                      placeholder={language === 'en' ? 'Or quick comma sizes (optional)' : t.sizesInput}
                      placeholderTextColor={COLORS.muted}
                      style={styles.formInput}
                    />
                  </View>

                  <View style={styles.staffActions}>
                    <TouchableOpacity
                      style={styles.secondarySmallButton}
                      onPress={() => void saveProductFromStaff(false)}
                    >
                      <Text style={styles.secondarySmallButtonText}>{t.addDraft}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.primarySmallButton}
                      onPress={() => void saveProductFromStaff(true)}
                    >
                      <Text style={styles.primarySmallButtonText}>
                        {isOwnerUser
                          ? t.publishNow
                          : language === 'en'
                            ? 'Submit for Approval'
                            : 'ለፍቃድ ላክ'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.formLabel}>Belika AI & Maps Server URL</Text>
                  <TextInput
                    value={apiBaseUrl}
                    onChangeText={setApiBaseUrl}
                    placeholder="https://..."
                    placeholderTextColor={COLORS.muted}
                    autoCapitalize="none"
                    style={styles.formInput}
                  />
                  <View style={styles.staffActions}>
                    <TouchableOpacity
                      style={styles.primarySmallButton}
                      onPress={() => void testServerConnection()}
                    >
                      <Text style={styles.primarySmallButtonText}>Test Server</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondarySmallButton}
                      onPress={() => {
                        setApiBaseUrl(PUBLISHED_API_BASE);
                        setServerTestMsg(null);
                      }}
                    >
                      <Text style={styles.secondarySmallButtonText}>Published (ai.studio)</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondarySmallButton}
                      onPress={() => {
                        setApiBaseUrl(SHARED_API_BASE);
                        setServerTestMsg(null);
                      }}
                    >
                      <Text style={styles.secondarySmallButtonText}>Shared URL</Text>
                    </TouchableOpacity>
                  </View>
                  {serverTestMsg ? (
                    <Text style={styles.serverStatusText}>{serverTestMsg}</Text>
                  ) : null}
                </>
              )}

              {staffSection === 'stock' && (
                <>
                  <Text style={styles.staffSectionTitle}>{t.stock}</Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E7E1DA',
                      borderRadius: 10,
                      padding: 4,
                      gap: 4,
                      marginBottom: 10,
                    }}
                  >
                    {(
                      [
                        { id: 'list', label: language === 'en' ? 'Live Stock' : 'ክምችት' },
                        { id: 'intel', label: language === 'en' ? 'Restock AI' : 'ትንበያ' },
                        { id: 'supply', label: language === 'en' ? 'Transfers & POs' : 'ዝውውር/PO' },
                      ] as const
                    ).map((stTab) => {
                      const active = stockSubTab === stTab.id;
                      return (
                        <TouchableOpacity
                          key={`stk-st-${stTab.id}`}
                          onPress={() => setStockSubTab(stTab.id)}
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: 7,
                            backgroundColor: active ? '#24242C' : 'transparent',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: active ? '#FFFFFF' : '#24242C' }}>
                            {stTab.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {stockSubTab === 'intel' || stockSubTab === 'supply' ? (
                    <ExpoSupplyChainPanel
                      mode={stockSubTab}
                      apiBaseUrl={apiBaseUrl}
                      authToken={authToken ?? ''}
                      language={language}
                      products={products}
                      staffBranch={scopedBranch ?? 'All'}
                      onProductsUpdated={(raw) => setProducts(mergeExpoServerProducts(raw))}
                      onRefreshCatalog={refreshExpoCatalogFromServer}
                      onNotify={(msg, tone) =>
                        Alert.alert(
                          tone === 'error' ? (language === 'en' ? 'Notice' : 'ማሳሰቢያ') : 'Belika Studio',
                          msg,
                        )
                      }
                    />
                  ) : (
                    <>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                    <TextInput
                      value={stockQuery}
                      onChangeText={setStockQuery}
                      placeholder={language === 'en' ? 'Search stock by name/brand…' : 'ክምችት ይፈልጉ…'}
                      placeholderTextColor={COLORS.muted}
                      style={[styles.inlineInput, { flex: 1 }]}
                    />
                    <TouchableOpacity
                      onPress={() => setLowStockOnly((v) => !v)}
                      style={[styles.foldToggleBadge, lowStockOnly && styles.staffTabBtnActive]}
                    >
                      <Text style={[styles.foldToggleText, lowStockOnly && { color: COLORS.white }]}>
                        Low ≤2
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }} contentContainerStyle={{ gap: 6 }}>
                    {(
                      [
                        { id: 'all', label: `All (${scopedStaffProducts.length})` },
                        { id: 'pending_approval', label: `Pending (${pendingApprovalCount})` },
                        { id: 'approved', label: 'Approved' },
                        { id: 'rejected', label: 'Rejected' },
                      ] as const
                    ).map((af) => (
                      <TouchableOpacity
                        key={`appr-${af.id}`}
                        onPress={() => setApprovalFilter(af.id)}
                        style={[styles.miniChip, approvalFilter === af.id && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, approvalFilter === af.id && styles.miniChipTextActive]}>
                          {af.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                  <Text style={styles.demoNote}>{t.sampleWarning}</Text>
                  {filteredStockProducts.map((product) => {
                    const isProductExpanded = Boolean(expandedExpoProducts[product.id]);
                    const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                    const apprStatus = product.approvalStatus ?? 'approved';

                    return (
                      <View key={product.id} style={styles.staffCard}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() =>
                            setExpandedExpoProducts((prev) => ({
                              ...prev,
                              [product.id]: !prev[product.id],
                            }))
                          }
                          style={styles.staffProductHeading}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={styles.staffCardTitle}>
                                {language === 'en' ? product.name : product.nameAm}
                              </Text>
                              <View style={styles.stockCountPill}>
                                <Text style={styles.stockCountPillText}>Stock: {totalStock}</Text>
                              </View>
                              {apprStatus !== 'approved' && (
                                <View
                                  style={[
                                    styles.stockCountPill,
                                    {
                                      backgroundColor: apprStatus === 'rejected' ? COLORS.crimsonSoft : '#FFFBEB',
                                      borderColor: apprStatus === 'rejected' ? COLORS.crimsonBorder : COLORS.gold,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.stockCountPillText,
                                      { color: apprStatus === 'rejected' ? COLORS.crimson : '#B45309' },
                                    ]}
                                  >
                                    {apprStatus === 'pending_approval' ? 'PENDING APPROVAL' : 'REJECTED'}
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.staffMeta}>
                              {product.department} · {product.category} ·{' '}
                              {product.status === 'draft' ? t.draft : t.published} · ETB{' '}
                              {product.price.toLocaleString('en-US')}
                              {product.submittedBy ? ` · By ${product.submittedBy}` : ''}
                            </Text>
                            {product.approvalNote ? (
                              <Text style={[styles.staffMeta, { color: COLORS.crimson }]}>
                                Note: {product.approvalNote}
                              </Text>
                            ) : null}
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <TouchableOpacity
                              style={styles.foldToggleBadge}
                              onPress={() => setEditingProduct({ ...product })}
                            >
                              <Text style={styles.foldToggleText}>✎</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.deleteIconBtn}
                              onPress={() => handleDeleteProduct(product)}
                            >
                              <Text style={styles.deleteIconText}>🗑</Text>
                            </TouchableOpacity>
                            <View style={styles.foldToggleBadge}>
                              <Text style={styles.foldToggleText}>
                                {isProductExpanded ? '▲ Fold' : '▼ Sizes'}
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>

                        {isOwnerUser && (apprStatus === 'pending_approval' || apprStatus === 'rejected' || product.status === 'draft') && (
                          <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.line, gap: 6 }}>
                            <TextInput
                              value={rejectionDrafts[product.id] ?? ''}
                              onChangeText={(val) =>
                                setRejectionDrafts((prev) => ({ ...prev, [product.id]: val }))
                              }
                              placeholder="Optional note for staff (e.g. Retake front photo)"
                              placeholderTextColor={COLORS.muted}
                              style={styles.inlineInput}
                            />
                            <View style={styles.staffActions}>
                              <TouchableOpacity
                                style={[styles.primarySmallButton, { backgroundColor: COLORS.forest }]}
                                onPress={() => void approveProductOnServer(product.id, 'approved')}
                              >
                                <Text style={styles.primarySmallButtonText}>Approve & Publish</Text>
                              </TouchableOpacity>
                              {apprStatus !== 'rejected' && (
                                <TouchableOpacity
                                  style={styles.secondarySmallButton}
                                  onPress={() =>
                                    void approveProductOnServer(
                                      product.id,
                                      'rejected',
                                      rejectionDrafts[product.id]?.trim(),
                                    )
                                  }
                                >
                                  <Text style={[styles.secondarySmallButtonText, { color: COLORS.crimson }]}>
                                    Reject
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        )}

                        {/* Expanded Product: Size Accordions + Add Size */}
                        {isProductExpanded && (() => {
                          const variants = product.variants ?? [];
                          const sizeGroups: Record<string, ProductVariant[]> = {};
                          variants.forEach((v) => {
                            const s = v.size?.trim() || 'Standard';
                            if (!sizeGroups[s]) sizeGroups[s] = [];
                            sizeGroups[s].push(v);
                          });
                          const sizeNames = Object.keys(sizeGroups);

                          return (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.line }}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink }}>
                                  {language === 'en'
                                    ? `Sizes (${sizeNames.length}) · Tap size for colors`
                                    : `መጠኖች (${sizeNames.length}) · ቀለሞችን ለማየት መጠንን ይንኩ`}
                                </Text>
                                <TouchableOpacity
                                  style={styles.addSizeBtn}
                                  onPress={() =>
                                    setShowAddExpoSizeForProduct((cur) =>
                                      cur === product.id ? null : product.id,
                                    )
                                  }
                                >
                                  <Text style={styles.addSizeBtnText}>
                                    {language === 'en' ? '+ Add Size' : '+ መጠን ጨምር'}
                                  </Text>
                                </TouchableOpacity>
                              </View>

                              {showAddExpoSizeForProduct === product.id && (
                                <View style={styles.inlineFormCard}>
                                  <Text style={styles.inlineFormTitle}>
                                    {language === 'en' ? 'Add New Size' : 'አዲስ መጠን ጨምር'}
                                  </Text>
                                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                                    <TextInput
                                      placeholder="Size (S, M, XL, 38)"
                                      placeholderTextColor={COLORS.muted}
                                      value={newExpoSizeName}
                                      onChangeText={setNewExpoSizeName}
                                      style={[styles.inlineInput, { flex: 1 }]}
                                    />
                                    <TextInput
                                      placeholder="Color (Black)"
                                      placeholderTextColor={COLORS.muted}
                                      value={newExpoSizeColor}
                                      onChangeText={setNewExpoSizeColor}
                                      style={[styles.inlineInput, { flex: 1 }]}
                                    />
                                    <TextInput
                                      placeholder="Qty"
                                      placeholderTextColor={COLORS.muted}
                                      keyboardType="numeric"
                                      value={newExpoSizeStock}
                                      onChangeText={setNewExpoSizeStock}
                                      style={[styles.inlineInput, { width: 52, textAlign: 'center' }]}
                                    />
                                  </View>
                                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                                    <TouchableOpacity
                                      onPress={() => setShowAddExpoSizeForProduct(null)}
                                      style={styles.secondarySmallButton}
                                    >
                                      <Text style={styles.secondarySmallButtonText}>
                                        {language === 'en' ? 'Cancel' : 'ይቅር'}
                                      </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      onPress={() => handleAddSizeToProduct(product.id)}
                                      style={styles.primarySmallButton}
                                    >
                                      <Text style={styles.primarySmallButtonText}>
                                        {language === 'en' ? 'Save Size' : 'አስቀምጥ'}
                                      </Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              )}

                              {sizeNames.length === 0 ? (
                                <Text style={[styles.staffMeta, { paddingVertical: 8, fontStyle: 'italic' }]}>
                                  No sizes or stock variants yet.
                                </Text>
                              ) : (
                                sizeNames.map((sizeName) => {
                                  const sizeKey = `${product.id}::${sizeName}`;
                                  const isSizeExpanded = Boolean(expandedExpoSizes[sizeKey]);
                                  const colorVariants = sizeGroups[sizeName];
                                  const sizeTotalStock = colorVariants.reduce((sum, v) => sum + v.stock, 0);
                                  const addInput = addExpoColorInputs[sizeKey] || { color: '', stock: '1' };

                                  return (
                                    <View
                                      key={sizeKey}
                                      style={{
                                        marginTop: 8,
                                        borderWidth: 1,
                                        borderColor: '#E5E7EB',
                                        borderRadius: 10,
                                        overflow: 'hidden',
                                      }}
                                    >
                                      <TouchableOpacity
                                        style={{
                                          flexDirection: 'row',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          padding: 10,
                                          backgroundColor: COLORS.sand,
                                        }}
                                        onPress={() =>
                                          setExpandedExpoSizes((prev) => ({
                                            ...prev,
                                            [sizeKey]: !prev[sizeKey],
                                          }))
                                        }
                                      >
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                          <Text style={{ fontWeight: '800', fontSize: 13, color: COLORS.ink }}>
                                            Size: {sizeName}
                                          </Text>
                                          <Text style={{ fontSize: 12, color: COLORS.muted }}>
                                            ({colorVariants.length}{' '}
                                            {colorVariants.length === 1 ? 'color' : 'colors'})
                                          </Text>
                                        </View>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                          <Text
                                            style={{
                                              fontSize: 12,
                                              fontWeight: '700',
                                              color: sizeTotalStock > 0 ? '#1F7A4D' : COLORS.crimson,
                                            }}
                                          >
                                            Total: {sizeTotalStock}
                                          </Text>
                                          <Text style={{ fontSize: 11, color: COLORS.subtle, fontWeight: '700' }}>
                                            {isSizeExpanded ? '▲ Fold' : '▼ Colors'}
                                          </Text>
                                        </View>
                                      </TouchableOpacity>

                                      {isSizeExpanded && (
                                        <View style={{ padding: 10, backgroundColor: '#FFFFFF' }}>
                                          {colorVariants.map((variant) => (
                                            <View key={variant.id} style={styles.stockRow}>
                                              <View style={[styles.colorSwatchDot, { backgroundColor: colorSwatchHex(variant.color), marginRight: 8 }]} />
                                              <View style={styles.stockTextWrap}>
                                                <Text style={styles.staffMeta}>
                                                  {variant.color}
                                                </Text>
                                                <Text style={styles.stockNumber}>
                                                  {t.stock}: {variant.stock}
                                                </Text>
                                              </View>
                                              <TouchableOpacity
                                                style={styles.stockAdjustButton}
                                                onPress={() => adjustStock(product.id, variant.id, 1, 'restock')}
                                              >
                                                <Text style={styles.stockAdjustText}>+1</Text>
                                              </TouchableOpacity>
                                              <TouchableOpacity
                                                style={styles.saleAdjustButton}
                                                onPress={() => adjustStock(product.id, variant.id, -1, 'sale')}
                                              >
                                                <Text style={styles.saleAdjustText}>−1</Text>
                                              </TouchableOpacity>
                                              <TouchableOpacity
                                                style={styles.deleteVariantBtn}
                                                onPress={() =>
                                                  handleRemoveVariant(
                                                    product.id,
                                                    variant.id,
                                                    variant.size,
                                                    variant.color,
                                                  )
                                                }
                                              >
                                                <Text style={styles.deleteIconText}>✕</Text>
                                              </TouchableOpacity>
                                            </View>
                                          ))}

                                          {/* Inline Add Color to Size */}
                                          <View style={styles.addColorBox}>
                                            <Text style={styles.addColorTitle}>
                                              {language === 'en'
                                                ? `+ Add Color to Size ${sizeName}`
                                                : `+ ወደ መጠን ${sizeName} ቀለም ጨምር`}
                                            </Text>
                                            {product.colorSwatches && product.colorSwatches.length > 0 && (
                                              <ScrollView
                                                horizontal
                                                showsHorizontalScrollIndicator={false}
                                                style={{ marginVertical: 6 }}
                                              >
                                                {product.colorSwatches.map((swatch) => (
                                                  <TouchableOpacity
                                                    key={swatch.name}
                                                    onPress={() =>
                                                      setAddExpoColorInputs((prev) => ({
                                                        ...prev,
                                                        [sizeKey]: {
                                                          color: swatch.name,
                                                          stock: prev[sizeKey]?.stock || '1',
                                                        },
                                                      }))
                                                    }
                                                    style={[
                                                      styles.miniChip,
                                                      addInput.color.toLowerCase() === swatch.name.toLowerCase() &&
                                                        styles.miniChipActive,
                                                    ]}
                                                  >
                                                    <View
                                                      style={[styles.miniDot, { backgroundColor: swatch.hex }]}
                                                    />
                                                    <Text
                                                      style={[
                                                        styles.miniChipText,
                                                        addInput.color.toLowerCase() === swatch.name.toLowerCase() &&
                                                          styles.miniChipTextActive,
                                                      ]}
                                                    >
                                                      {swatch.name}
                                                    </Text>
                                                  </TouchableOpacity>
                                                ))}
                                              </ScrollView>
                                            )}
                                            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 4 }}>
                                              <TextInput
                                                placeholder={
                                                  language === 'en' ? 'Color (e.g. Navy)' : 'ቀለም (ለምሳሌ ኔቪ)'
                                                }
                                                placeholderTextColor={COLORS.muted}
                                                value={addInput.color}
                                                onChangeText={(val) =>
                                                  setAddExpoColorInputs((prev) => ({
                                                    ...prev,
                                                    [sizeKey]: {
                                                      color: val,
                                                      stock: prev[sizeKey]?.stock || '1',
                                                    },
                                                  }))
                                                }
                                                style={[styles.inlineInput, { flex: 1 }]}
                                              />
                                              <TextInput
                                                placeholder="Qty"
                                                placeholderTextColor={COLORS.muted}
                                                keyboardType="numeric"
                                                value={addInput.stock}
                                                onChangeText={(val) =>
                                                  setAddExpoColorInputs((prev) => ({
                                                    ...prev,
                                                    [sizeKey]: {
                                                      color: prev[sizeKey]?.color || '',
                                                      stock: val,
                                                    },
                                                  }))
                                                }
                                                style={[styles.inlineInput, { width: 48, textAlign: 'center' }]}
                                              />
                                              <TouchableOpacity
                                                onPress={() => handleAddColorToSize(product.id, sizeName)}
                                                style={styles.primarySmallButton}
                                              >
                                                <Text style={styles.primarySmallButtonText}>
                                                  {language === 'en' ? '+ Add' : '+ ጨምር'}
                                                </Text>
                                              </TouchableOpacity>
                                            </View>
                                          </View>
                                        </View>
                                      )}
                                    </View>
                                  );
                                })
                              )}
                            </View>
                          );
                        })()}
                      </View>
                    );
                  })}

                  <Text style={styles.staffSectionTitle}>{t.inventoryHistory}</Text>
                  {movements.length === 0 ? (
                    <Text style={styles.emptyText}>{t.noMovements}</Text>
                  ) : (
                    movements.slice(0, 20).map((movement) => {
                      const product = products.find((item) => item.id === movement.productId);
                      const variant = product?.variants?.find(
                        (item) => item.id === movement.variantId,
                      );
                      return (
                        <Text key={movement.id} style={styles.staffMeta}>
                          {new Date(movement.createdAt).toLocaleString()} ·{' '}
                          {product?.name ?? movement.productId} · {variant?.size ?? ''}{' '}
                          {variant?.color ?? ''} · {movement.kind}{' '}
                          {movement.quantity > 0 ? '+' : ''}
                          {movement.quantity}
                        </Text>
                      );
                    })
                  )}
                    </>
                  )}
                </>
              )}
            </ScrollView>

            {/* Merchant Edit Product Modal */}
            {editingProduct !== null && (
            <Modal
              visible={editingProduct !== null}
              transparent
              animationType="fade"
              onRequestClose={() => setEditingProduct(null)}
            >
              <View style={styles.quickModalOverlay}>
                {editingProduct && (
                  <View style={[styles.quickModalCard, { maxHeight: '88%' }]}>
                    <View style={styles.filterPanelHead}>
                      <Text style={styles.detailName} numberOfLines={1}>
                        {language === 'en' ? 'Edit Product' : 'ምርት አስተካክል'}
                      </Text>
                      <TouchableOpacity onPress={() => setEditingProduct(null)}>
                        <Text style={styles.clearSearchText}>×</Text>
                      </TouchableOpacity>
                    </View>
                    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Product Name (EN)' : 'የምርት ስም (እንግሊዝኛ)'}
                      </Text>
                      <TextInput
                        value={editingProduct.name}
                        onChangeText={(val) =>
                          setEditingProduct((prev) => (prev ? { ...prev, name: val } : prev))
                        }
                        placeholder="Product name"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Product Name (AM)' : 'የምርት ስም (አማርኛ)'}
                      </Text>
                      <TextInput
                        value={editingProduct.nameAm}
                        onChangeText={(val) =>
                          setEditingProduct((prev) => (prev ? { ...prev, nameAm: val } : prev))
                        }
                        placeholder="Amharic name"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.formLabel}>
                            {language === 'en' ? 'Brand' : 'ብራንድ'}
                          </Text>
                          <TextInput
                            value={editingProduct.brand ?? ''}
                            onChangeText={(val) =>
                              setEditingProduct((prev) => (prev ? { ...prev, brand: val } : prev))
                            }
                            placeholder="Belika Signature"
                            placeholderTextColor={COLORS.muted}
                            style={styles.formInput}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.formLabel}>
                            {language === 'en' ? 'Badge' : 'መለያ'}
                          </Text>
                          <TextInput
                            value={editingProduct.badge ?? ''}
                            onChangeText={(val) =>
                              setEditingProduct((prev) => (prev ? { ...prev, badge: val } : prev))
                            }
                            placeholder="Best Seller"
                            placeholderTextColor={COLORS.muted}
                            style={styles.formInput}
                          />
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.formLabel}>
                            {language === 'en' ? 'Price (ETB)' : 'ዋጋ (ብር)'}
                          </Text>
                          <TextInput
                            value={String(editingProduct.price)}
                            keyboardType="numeric"
                            onChangeText={(val) => {
                              const num = Number(val.replace(/[^0-9.]/g, ''));
                              setEditingProduct((prev) =>
                                prev ? { ...prev, price: Number.isFinite(num) ? num : 0 } : prev,
                              );
                            }}
                            style={styles.formInput}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.formLabel}>
                            {language === 'en' ? 'Compare At (ETB)' : 'የቀድሞ ዋጋ (ብር)'}
                          </Text>
                          <TextInput
                            value={
                              editingProduct.compareAtPrice
                                ? String(editingProduct.compareAtPrice)
                                : ''
                            }
                            keyboardType="numeric"
                            placeholder="Optional"
                            placeholderTextColor={COLORS.muted}
                            onChangeText={(val) => {
                              const trimmed = val.trim();
                              const num = Number(trimmed.replace(/[^0-9.]/g, ''));
                              setEditingProduct((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      compareAtPrice:
                                        trimmed && Number.isFinite(num) && num > 0
                                          ? num
                                          : undefined,
                                    }
                                  : prev,
                              );
                            }}
                            style={styles.formInput}
                          />
                        </View>
                      </View>

                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Category' : 'ምድብ'}
                      </Text>
                      <TextInput
                        value={editingProduct.category}
                        onChangeText={(val) =>
                          setEditingProduct((prev) => (prev ? { ...prev, category: val } : prev))
                        }
                        placeholder="Category"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Fabric & Material' : 'ጨርቅ እና ቁሳቁስ'}
                      </Text>
                      <TextInput
                        value={editingProduct.fabric ?? ''}
                        onChangeText={(val) =>
                          setEditingProduct((prev) => (prev ? { ...prev, fabric: val } : prev))
                        }
                        placeholder="100% Cotton"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Care Instructions' : 'የጥንቃቄ መመሪያ'}
                      </Text>
                      <TextInput
                        value={editingProduct.careInstructions ?? ''}
                        onChangeText={(val) =>
                          setEditingProduct((prev) =>
                            prev ? { ...prev, careInstructions: val } : prev,
                          )
                        }
                        placeholder="Cold gentle wash"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <Text style={styles.formLabel}>
                        {language === 'en' ? 'Size Guidance' : 'የመጠን ምክር'}
                      </Text>
                      <TextInput
                        value={editingProduct.sizeGuidance ?? ''}
                        onChangeText={(val) =>
                          setEditingProduct((prev) =>
                            prev ? { ...prev, sizeGuidance: val } : prev,
                          )
                        }
                        placeholder="True to size"
                        placeholderTextColor={COLORS.muted}
                        style={styles.formInput}
                      />

                      <View style={[styles.staffActions, { marginTop: 16 }]}>
                        <TouchableOpacity
                          style={[styles.secondarySmallButton, { flex: 1, minHeight: 44 }]}
                          onPress={() => setEditingProduct(null)}
                        >
                          <Text style={styles.secondarySmallButtonText}>
                            {language === 'en' ? 'Cancel' : 'ይቅር'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.primarySmallButton, { flex: 1, minHeight: 44 }]}
                          onPress={saveEditedProduct}
                        >
                          <Text style={styles.primarySmallButtonText}>
                            {language === 'en' ? 'Save Changes' : 'አስቀምጥ'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  </View>
                )}
              </View>
            </Modal>
            )}

            {/* Owner Edit Staff Member Modal */}
            {editingStaffMember !== null && (
            <Modal
              visible={editingStaffMember !== null}
              transparent
              animationType="fade"
              onRequestClose={() => setEditingStaffMember(null)}
            >
              <View style={styles.quickModalOverlay}>
                {editingStaffMember && (
                  <View style={[styles.quickModalCard, { maxHeight: '85%' }]}>
                    <View style={styles.filterPanelHead}>
                      <Text style={styles.detailName} numberOfLines={1}>
                        Edit Team Member
                      </Text>
                      <TouchableOpacity onPress={() => setEditingStaffMember(null)}>
                        <Text style={styles.clearSearchText}>×</Text>
                      </TouchableOpacity>
                    </View>
                    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                      <Text style={styles.formLabel}>Name</Text>
                      <TextInput value={editStaffName} onChangeText={setEditStaffName} style={styles.formInput} />

                      <Text style={styles.formLabel}>Job Title</Text>
                      <TextInput value={editStaffJobTitle} onChangeText={setEditStaffJobTitle} placeholder="e.g. Store Supervisor" style={styles.formInput} />

                      <Text style={styles.formLabel}>Department</Text>
                      <View style={styles.sizeRow}>
                        {STAFF_DEPARTMENTS.map((dep) => (
                          <TouchableOpacity
                            key={`ed-sd-${dep}`}
                            onPress={() => setEditStaffDept(dep)}
                            style={[styles.miniChip, editStaffDept === dep && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, editStaffDept === dep && styles.miniChipTextActive]}>{dep}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <Text style={styles.formLabel}>Assigned Shop Branch</Text>
                      <View style={styles.sizeRow}>
                        {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => (
                          <TouchableOpacity
                            key={`ed-br-${dep}`}
                            onPress={() => setEditStaffBranch(dep)}
                            style={[styles.miniChip, editStaffBranch === dep && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, editStaffBranch === dep && styles.miniChipTextActive]}>{dep}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <Text style={styles.formLabel}>Reset PIN / Password (optional)</Text>
                      <TextInput
                        value={editStaffPin}
                        onChangeText={setEditStaffPin}
                        placeholder="Leave blank to keep existing"
                        placeholderTextColor={COLORS.muted}
                        secureTextEntry
                        style={styles.formInput}
                      />

                      <View style={[styles.staffActions, { marginTop: 16 }]}>
                        <TouchableOpacity
                          style={[styles.secondarySmallButton, { flex: 1, minHeight: 42, borderRadius: 6 }]}
                          onPress={() => setEditingStaffMember(null)}
                        >
                          <Text style={styles.secondarySmallButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.primarySmallButton, { flex: 1, minHeight: 42, borderRadius: 6 }]}
                          onPress={() =>
                            void updateStaffMemberOnServer(editingStaffMember.id, {
                              name: editStaffName.trim() || editingStaffMember.name,
                              jobTitle: editStaffJobTitle.trim() || undefined,
                              department: editStaffDept,
                              assignedBranch: editStaffBranch,
                              ...(editStaffPin.trim().length >= 4 ? { pin: editStaffPin.trim() } : {}),
                            })
                          }
                        >
                          <Text style={styles.primarySmallButtonText}>Save Member</Text>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  </View>
                )}
              </View>
            </Modal>
            )}

            {/* Sticky 5-Tab Mobile Bottom Admin Navigation Bar */}
            <View style={styles.adminBottomNavBar}>
              {(
                [
                  { id: 'hub', icon: '◫', label: language === 'en' ? 'Hub' : 'ዳሽቦርድ' },
                  { id: 'workspace', icon: '☑', label: language === 'en' ? 'Tasks' : 'ተግባራት' },
                  { id: 'orders', icon: '📦', label: language === 'en' ? 'Orders' : 'ትዕዛዝ', badge: merchantMetrics.openOrders },
                  { id: 'catalog', icon: '✦', label: language === 'en' ? 'Catalog' : 'ምርት' },
                  isOwnerUser
                    ? { id: 'store', icon: '⚙', label: language === 'en' ? 'Store' : 'መደብር' }
                    : { id: 'profile', icon: '👤', label: language === 'en' ? 'Profile' : 'መገለጫ' },
                ] as Array<{ id: StaffSection; icon: string; label: string; badge?: number }>
              ).map((navItem) => {
                const isCur = staffSection === navItem.id;
                return (
                  <TouchableOpacity
                    key={`adm-nav-${navItem.id}`}
                    style={styles.adminBottomNavItem}
                    onPress={() => {
                      setStaffSection(navItem.id);
                      if (navItem.id === 'workspace') void loadWorkspaceOverview();
                      if (navItem.id === 'store') void loadSystemCapacity();
                      staffScrollRef.current?.scrollTo({ y: 0, animated: true });
                    }}
                  >
                    <View style={{ position: 'relative' }}>
                      <Text style={[styles.adminBottomNavIcon, isCur && styles.adminBottomNavIconActive]}>
                        {navItem.icon}
                      </Text>
                      {typeof navItem.badge === 'number' && navItem.badge > 0 && (
                        <View style={styles.adminBottomNavBadge}>
                          <Text style={styles.adminBottomNavBadgeText}>{navItem.badge > 9 ? '9+' : navItem.badge}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.adminBottomNavLabel, isCur && styles.adminBottomNavLabelActive]}>
                      {navItem.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Modal>
        )}

        {/* Track Order Lookup Modal (matches Web Client Services Track Order) */}
        {showTrackLookupModal && (
        <Modal
          visible={showTrackLookupModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowTrackLookupModal(false)}
        >
          <View style={styles.sheetOverlay}>
            <View style={styles.cameraSheetCard}>
              <View style={styles.cameraSheetHeader}>
                <View style={styles.cameraSheetHeaderLeft}>
                  <View style={styles.cameraBadgeIcon}>
                    <BoutiquePackageIcon color={COLORS.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cameraSheetTitle}>
                      {language === 'en' ? 'Track Your Order' : 'ትዕዛዝዎን ይከታተሉ'}
                    </Text>
                    <Text style={styles.cameraSheetSubtitle}>
                      {language === 'en'
                        ? 'Live delivery status with Order ID & Phone'
                        : 'በትዕዛዝ ቁጥር እና ስልክ የማድረስ ሁኔታ ይመልከቱ'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setShowTrackLookupModal(false)}
                  style={styles.sheetCloseButton}
                >
                  <Text style={styles.sheetCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                style={{ maxHeight: Dimensions.get('window').height * 0.78 }}
                contentContainerStyle={{ padding: 18 }}
                keyboardShouldPersistTaps="handled"
              >
              <Text style={styles.formLabel}>
                {language === 'en' ? 'Order ID' : 'የትዕዛዝ መለያ'}
              </Text>
              <TextInput
                value={trackOrderIdInput}
                onChangeText={setTrackOrderIdInput}
                placeholder="e.g. BL-123456"
                placeholderTextColor={COLORS.muted}
                autoCapitalize="characters"
                style={styles.formInput}
              />
              <Text style={styles.formLabel}>
                {language === 'en' ? 'Customer Phone Number' : 'የደንበኛ ስልክ ቁጥር'}
              </Text>
              <TextInput
                value={trackPhoneInput}
                onChangeText={setTrackPhoneInput}
                placeholder="0911..."
                placeholderTextColor={COLORS.muted}
                keyboardType="phone-pad"
                style={styles.formInput}
              />
              {trackLookupError ? (
                <View style={styles.errorBannerBox}>
                  <Text style={styles.errorBannerText}>{trackLookupError}</Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => void handleTrackOrderLookup()}
                disabled={trackLookupLoading}
              >
                <Text style={styles.primaryButtonText}>
                  {trackLookupLoading
                    ? language === 'en'
                      ? 'Searching…'
                      : 'በመፈለግ ላይ…'
                    : language === 'en'
                      ? 'Check Order Status'
                      : 'ሁኔታውን ይመልከቱ'}
                </Text>
              </TouchableOpacity>

              {trackLookupResult && (
                <View style={[styles.guidanceCard, { marginTop: 16 }]}>
                  <Text style={styles.detailEyebrow}>{trackLookupResult.id}</Text>
                  <Text style={styles.detailName}>
                    ETB {trackLookupResult.total.toLocaleString('en-US')}
                  </Text>
                  <Text style={styles.staffMeta}>
                    {trackLookupResult.customerName} · {trackLookupResult.customerPhone}
                  </Text>
                  <View style={styles.trackerStepsWrap}>
                    {(['requested', 'confirmed', 'out-for-delivery', 'completed'] as const).map(
                      (step, idx) => {
                        const orderRank =
                          trackLookupResult.status === 'cancelled'
                            ? -1
                            : ['requested', 'confirmed', 'out-for-delivery', 'completed'].indexOf(
                                trackLookupResult.status,
                              );
                        const done = orderRank >= idx;
                        const isCurrent =
                          trackLookupResult.status !== 'cancelled' &&
                          trackLookupResult.status !== 'completed' &&
                          orderRank === idx;
                        const stepLabel =
                          step === 'requested'
                            ? t.requested
                            : step === 'confirmed'
                              ? t.confirmed
                              : step === 'out-for-delivery'
                                ? t.outForDelivery
                                : t.completed;
                        return (
                          <TrackerStepRow
                            key={`lk-${step}`}
                            label={stepLabel}
                            done={done}
                            isCurrent={isCurrent}
                          />
                        );
                      },
                    )}
                  </View>
                </View>
              )}

              {orders.length > 0 && (
                <View style={{ marginTop: 20 }}>
                  <Text style={styles.staffSectionTitle}>{t.myOrders}</Text>
                  {orders.slice(0, 5).map((ord) => (
                    <TouchableOpacity
                      key={`lk-ord-${ord.id}`}
                      style={styles.staffCard}
                      onPress={() => {
                        setShowTrackLookupModal(false);
                        setTrackingOrder(ord);
                      }}
                    >
                      <Text style={styles.staffCardTitle}>
                        {ord.id} · {ord.status.toUpperCase()} ›
                      </Text>
                      <Text style={styles.staffMeta}>
                        ETB {ord.total.toLocaleString('en-US')} · {ord.customerPhone}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </ScrollView>
            </View>
          </View>
        </Modal>
        )}

        {/* Mandatory First-Login Temporary PIN Change Modal for Invited Staff */}
        {currentUser?.role === 'merchant' && Boolean(currentUser.mustChangePin) && (
          <Modal
            visible
            transparent
            animationType="fade"
            onRequestClose={() => {
              // Mandatory security prompt: staff must change temporary PIN or sign out
            }}
          >
            <View
              style={{
                flex: 1,
                backgroundColor: 'rgba(36, 36, 44, 0.78)',
                justifyContent: 'center',
                alignItems: 'center',
                padding: 16,
              }}
            >
              <View
                style={{
                  width: '100%',
                  maxWidth: 420,
                  backgroundColor: '#FFFFFF',
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: '#ECE8E2',
                  padding: 18,
                }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: '#24242C' }}>
                  {language === 'en' ? 'Change your temporary PIN' : 'ጊዜያዊ ፒንዎን ይቀይሩ'}
                </Text>
                <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 17, color: '#52525B' }}>
                  {language === 'en'
                    ? `Welcome, ${currentUser.name}. Set your own PIN (minimum 6 characters) before opening the staff studio.`
                    : `እንኳን ደህና መጡ ${currentUser.name}። ከመጀመርዎ በፊት አዲስ ፒን (ቢያንስ 6 ቁምፊ) ያዘጋጁ።`}
                </Text>

                {firstLoginPinError ? (
                  <View
                    style={{
                      marginTop: 12,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#FECACA',
                      backgroundColor: '#FEF2F2',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#DC2626' }}>
                      {firstLoginPinError}
                    </Text>
                  </View>
                ) : null}

                <Text style={{ marginTop: 14, marginBottom: 4, fontSize: 12, fontWeight: '600', color: '#24242C' }}>
                  {language === 'en' ? 'Temporary PIN' : 'ጊዜያዊ ፒን'}
                </Text>
                <TextInput
                  value={firstLoginCurrentPin}
                  onChangeText={setFirstLoginCurrentPin}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={language === 'en' ? 'Enter temporary PIN' : 'ጊዜያዊ ፒን ያስገቡ'}
                  placeholderTextColor="#9CA3AF"
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#ECE8E2',
                    backgroundColor: '#FAF8F5',
                    paddingHorizontal: 12,
                    fontSize: 14,
                    color: '#24242C',
                  }}
                />

                <Text style={{ marginTop: 12, marginBottom: 4, fontSize: 12, fontWeight: '600', color: '#24242C' }}>
                  {language === 'en' ? 'New PIN (6+ characters)' : 'አዲስ ፒን (6+ ቁምፊ)'}
                </Text>
                <TextInput
                  value={firstLoginNewPin}
                  onChangeText={setFirstLoginNewPin}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={language === 'en' ? 'Minimum 6 characters' : 'ቢያንስ 6 ቁምፊ'}
                  placeholderTextColor="#9CA3AF"
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#ECE8E2',
                    backgroundColor: '#FAF8F5',
                    paddingHorizontal: 12,
                    fontSize: 14,
                    color: '#24242C',
                  }}
                />

                <Text style={{ marginTop: 12, marginBottom: 4, fontSize: 12, fontWeight: '600', color: '#24242C' }}>
                  {language === 'en' ? 'Confirm New PIN' : 'አዲሱን ፒን ያረጋግጡ'}
                </Text>
                <TextInput
                  value={firstLoginConfirmPin}
                  onChangeText={setFirstLoginConfirmPin}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={language === 'en' ? 'Re-enter new PIN' : 'አዲሱን ፒን ደግመው ያስገቡ'}
                  placeholderTextColor="#9CA3AF"
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#ECE8E2',
                    backgroundColor: '#FAF8F5',
                    paddingHorizontal: 12,
                    fontSize: 14,
                    color: '#24242C',
                  }}
                />

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity
                    onPress={handleLogout}
                    disabled={firstLoginPinSubmitting}
                    style={{
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#ECE8E2',
                      paddingHorizontal: 14,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#52525B' }}>
                      {language === 'en' ? 'Sign out' : 'ውጣ'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleSubmitFirstLoginPin()}
                    disabled={firstLoginPinSubmitting}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 12,
                      backgroundColor: firstLoginPinSubmitting ? '#6B7280' : '#D9741F',
                      paddingHorizontal: 14,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                      {firstLoginPinSubmitting
                        ? language === 'en'
                          ? 'Saving PIN…'
                          : 'በማስቀመጥ ላይ…'
                        : language === 'en'
                          ? 'Save New PIN'
                          : 'አዲስ ፒን አስቀምጥ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        )}

        <ExpoSharedWishlistModal
          visible={Boolean(sharedWishlistModalToken)}
          token={sharedWishlistModalToken}
          apiBaseUrl={apiBaseUrl}
          language={language}
          onClose={() => setSharedWishlistModalToken(null)}
          onOpenProductId={(pid) => {
            const target = products.find((p) => p.id === pid);
            if (target) openProductDetails(target);
          }}
        />
      </View>
    </GestureHandlerRootView>
  );
}
