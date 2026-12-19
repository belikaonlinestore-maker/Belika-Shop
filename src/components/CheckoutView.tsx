import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Lock,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {
  AuthUser,
  BranchInfo,
  calculateDeliveryFeeDetail,
  CartItem,
  computeDistanceKm,
  COPY,
  CustomerAddress,
  DEFAULT_MEGENAGNA_STORE_LOCATION,
  DELIVERY_PROVIDERS,
  DeliveryCoordinates,
  DeliveryProvider,
  FREE_DELIVERY_THRESHOLD,
  getActivePaymentMethods,
  getProductThumbnail,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoCode,
  StoreOrder,
} from '../data/belikaCatalog';
import type { SelectedDeliveryLocation } from './DeliveryAddressMap';
const DeliveryAddressMap = lazy(async () => {
  try {
    const m = await import('./DeliveryAddressMap');
    return { default: m.DeliveryAddressMap || m.default };
  } catch (err) {
    console.warn('Failed to load DeliveryAddressMap in CheckoutView:', err);
    return { default: (() => <></>) as typeof import('./DeliveryAddressMap').DeliveryAddressMap };
  }
});
import { PaymentLogoBadge } from './PaymentLogoBadge';

interface CheckoutViewProps {
  language: Language;
  currentUser: AuthUser | null;
  authToken?: string | null;
  submittingOrder?: boolean;
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  products: Product[];
  promos: PromoCode[];
  orders?: StoreOrder[];
  savedAddresses?: CustomerAddress[];
  activeBranchInfo: BranchInfo;
  activePromo: PromoCode | null;
  promoDiscountAmount: number;
  promoInput: string;
  qualifiesFreeDelivery: boolean;
  freeDeliveryRemaining: number;
  freeDeliveryProgressPct: number;
  effectiveDeliveryFee: number;
  isDeliveryFeeExact?: boolean;
  orderTotalWithDelivery: number;
  orderNotice: { type: 'success' | 'error'; text: string } | null;

  customerName: string;
  customerPhone: string;
  customerEmail: string;
  saveProfileInfo: boolean;
  fulfillment: 'pickup' | 'delivery';
  deliveryProvider: DeliveryProvider;
  deliveryCity: string;
  customCityInput: string;
  deliverySubcity: string;
  deliveryAddress: string;
  deliveryLandmark: string;
  deliveryCoords?: DeliveryCoordinates;
  deliveryZone?: string;
  deliveryDistanceKm?: number;
  estimatedDeliveryFee: number;
  gpsLoading: boolean;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentProofImage: string | null;
  chapaConfigured?: boolean;

  onBackToShop: () => void;
  onChangeQty: (itemId: string, diff: number) => void;
  onRemoveItem: (itemId: string) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenSupport: (orderId?: string) => void;

  onSetCustomerName: (v: string) => void;
  onSetCustomerPhone: (v: string) => void;
  onSetCustomerEmail: (v: string) => void;
  onSetSaveProfileInfo: (v: boolean) => void;
  onSetFulfillment: (v: 'pickup' | 'delivery') => void;
  onSetDeliveryProvider: (v: DeliveryProvider) => void;
  onSetDeliveryCity: (v: string) => void;
  onSetCustomCityInput: (v: string) => void;
  onSetDeliverySubcity: (v: string) => void;
  onSetDeliveryAddress: (v: string) => void;
  onSetDeliveryLandmark: (v: string) => void;
  onSetDeliveryCoords: (coords: DeliveryCoordinates) => void;
  onSetDeliveryZone: (zone: string) => void;
  onSetDeliveryDistanceKm: (km: number) => void;
  onSetEstimatedDeliveryFee: (fee: number) => void;
  onShareGps: () => void;
  onMapLocation: (loc: SelectedDeliveryLocation) => void;
  onSetPaymentMethod: (m: PaymentMethod) => void;
  onSetPaymentReference: (v: string) => void;
  onSelectPaymentProof: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearPaymentProof: () => void;
  onSetPromoInput: (v: string) => void;
  onApplyPromo: (code?: string) => void;
  onSubmitOrder: (e: React.FormEvent) => void;
  onViewOrderReceipt?: (order: StoreOrder) => void;
  onReorder?: (order: StoreOrder) => void;
  onCopyText: (value: string, label: string) => void;
  orderStatusLabel?: (status: OrderStatus) => string;
  renderOrderStepper?: (status: OrderStatus) => React.ReactNode;
}

export function CheckoutView({
  language,
  currentUser,
  authToken,
  submittingOrder = false,
  cartItems,
  cartCount,
  cartSubtotal,
  products,
  promos,
  orders = [],
  savedAddresses = [],
  activeBranchInfo,
  activePromo,
  promoDiscountAmount,
  promoInput,
  qualifiesFreeDelivery,
  freeDeliveryRemaining,
  freeDeliveryProgressPct,
  effectiveDeliveryFee,
  isDeliveryFeeExact,
  orderTotalWithDelivery,
  orderNotice,
  customerName,
  customerPhone,
  customerEmail,
  saveProfileInfo,
  fulfillment,
  deliveryProvider,
  deliveryCity,
  customCityInput,
  deliverySubcity,
  deliveryAddress,
  deliveryLandmark,
  deliveryCoords,
  deliveryZone,
  deliveryDistanceKm,
  estimatedDeliveryFee: _estimatedDeliveryFee,
  gpsLoading: _gpsLoading,
  paymentMethod,
  paymentReference,
  paymentProofImage,
  chapaConfigured = false,
  onBackToShop,
  onChangeQty,
  onRemoveItem,
  onOpenAuth,
  onOpenSupport,
  onSetCustomerName,
  onSetCustomerPhone,
  onSetCustomerEmail,
  onSetSaveProfileInfo,
  onSetFulfillment,
  onSetDeliveryProvider,
  onSetDeliveryCity,
  onSetCustomCityInput,
  onSetDeliverySubcity,
  onSetDeliveryAddress,
  onSetDeliveryLandmark,
  onSetDeliveryCoords,
  onSetDeliveryZone,
  onSetDeliveryDistanceKm,
  onSetEstimatedDeliveryFee,
  onShareGps: _onShareGps,
  onMapLocation,
  onSetPaymentMethod,
  onSetPaymentReference,
  onSelectPaymentProof,
  onClearPaymentProof,
  onSetPromoInput,
  onApplyPromo,
  onSubmitOrder,
  onCopyText,
}: CheckoutViewProps) {
  const t = COPY[language];
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showInternational, setShowInternational] = useState(false);
  const [intlCountry, setIntlCountry] = useState('US');
  const [intlAddress, setIntlAddress] = useState('');
  const KNOWN_ADDIS_COORDS: Record<string, DeliveryCoordinates> = {
    jemo: { lat: 8.9485, lng: 38.7052 },
    'moon star': { lat: 8.9942, lng: 38.7865 },
    bole: { lat: 8.9974, lng: 38.7868 },
    cmc: { lat: 9.0254, lng: 38.8421 },
    ayat: { lat: 9.0321, lng: 38.8685 },
    kazanchis: { lat: 9.0175, lng: 38.7681 },
    megenagna: { lat: 9.0205, lng: 38.8022 },
    sarbet: { lat: 8.9962, lng: 38.7385 },
    piazza: { lat: 9.0331, lng: 38.7501 },
    gerji: { lat: 9.0012, lng: 38.8125 },
    summit: { lat: 9.0185, lng: 38.8552 },
    lebu: { lat: 8.9565, lng: 38.7215 },
  };
  const lookupPresetCoords = (label: string): DeliveryCoordinates | undefined => {
    const key = label.trim().toLowerCase();
    for (const [k, coords] of Object.entries(KNOWN_ADDIS_COORDS)) {
      if (key.includes(k)) return coords;
    }
    return undefined;
  };
  const areaRatesObj = activeBranchInfo.deliveryPricing?.areaRates || {};
  const ADDIS_PRESETS = Object.keys(areaRatesObj).length > 0
    ? Object.keys(areaRatesObj).map((areaKey) => ({
        label: areaKey,
        subcity: 'Addis Ababa',
        address: `${areaKey}, Addis Ababa`,
        coords: lookupPresetCoords(areaKey),
      }))
    : [
        { label: 'Jemo', subcity: 'Nifas Silk-Lafto', address: 'Jemo Condominium, Addis Ababa', coords: KNOWN_ADDIS_COORDS.jemo },
        { label: 'Moon Star', subcity: 'Bole', address: 'Moon Star Area, Bole, Addis Ababa', coords: KNOWN_ADDIS_COORDS['moon star'] },
        { label: 'Bole', subcity: 'Bole', address: 'Bole Medhanealem, Addis Ababa', coords: KNOWN_ADDIS_COORDS.bole },
        { label: 'CMC', subcity: 'Yeka', address: 'CMC Residential Area, Addis Ababa', coords: KNOWN_ADDIS_COORDS.cmc },
        { label: 'Ayat', subcity: 'Yeka', address: 'Ayat Condominium, Addis Ababa', coords: KNOWN_ADDIS_COORDS.ayat },
        { label: 'Kazanchis', subcity: 'Kirkos', address: 'Kazanchis, Addis Ababa', coords: KNOWN_ADDIS_COORDS.kazanchis },
      ];
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [initializingChapa, setInitializingChapa] = useState(false);
  const [chapaCheckoutUrl, setChapaCheckoutUrl] = useState<string | null>(null);
  const [chapaInitError, setChapaInitError] = useState<string | null>(null);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [paymentVerifyResult, setPaymentVerifyResult] = useState<{
    verified: boolean;
    queuedForMerchantReview?: boolean;
    gatewayTransactionId?: string;
    verifiedAmount: number;
    message?: string;
  } | null>(null);
  const [verifyErrorMsg, setVerifyErrorMsg] = useState<string | null>(null);

  // Delivery Location Search, Autocomplete & Interactive Map State
  const [locationSearchInput, setLocationSearchInput] = useState('');
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [suggestions, setSuggestions] = useState<
    Array<{ description: string; placeId?: string; mainText?: string; secondaryText?: string; coords?: DeliveryCoordinates }>
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [placesRetryCount, setPlacesRetryCount] = useState(0);
  const [confirmedLocationInfo, setConfirmedLocationInfo] = useState<{
    area: string;
    fee: number;
    isExact: boolean;
  } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(true);
  const [isBagSummaryExpanded, setIsBagSummaryExpanded] = useState(false);
  const placesSessionTokenRef = useRef<string>('');
  const lastAutocompleteKeyRef = useRef<string>('');
  const haltedAutocompleteKeyRef = useRef<string | null>(null);
  const skipNextAutoSearchRef = useRef<boolean>(false);
  const locationSearchContainerRef = useRef<HTMLDivElement>(null);

  const discountedSubtotal = Math.max(0, cartSubtotal - promoDiscountAmount);
  const deliveryDetail = calculateDeliveryFeeDetail({
    fulfillment,
    deliveryCity,
    deliverySubcity,
    deliveryAddress,
    deliveryDistanceKm,
    discountedSubtotal,
    branch: activeBranchInfo,
  });
  const isDeliveryExact = isDeliveryFeeExact ?? deliveryDetail.isExact;

  useEffect(() => {
    setPaymentVerifyResult(null);
    setVerifyErrorMsg(null);
    setChapaInitError(null);
  }, [paymentMethod]);

  const activePaymentMethods = getActivePaymentMethods(
    activeBranchInfo,
    language,
    chapaConfigured,
  );
  const selectedPaymentOption =
    activePaymentMethods.find((m) => m.id === paymentMethod) ?? activePaymentMethods[0];

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((m) => m.id === paymentMethod)
    ) {
      onSetPaymentMethod(activePaymentMethods[0].id);
    }
  }, [activePaymentMethods, paymentMethod, onSetPaymentMethod]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        locationSearchContainerRef.current &&
        !locationSearchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }

    const q = locationSearchInput.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setPlacesError(null);
      placesSessionTokenRef.current = '';
      lastAutocompleteKeyRef.current = '';
      return;
    }

    const requestKey = `${language}:${q.toLowerCase()}:${placesRetryCount}`;
    if (haltedAutocompleteKeyRef.current === requestKey || lastAutocompleteKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!placesSessionTokenRef.current) {
        placesSessionTokenRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `belika_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }
      const token = placesSessionTokenRef.current;
      lastAutocompleteKeyRef.current = requestKey;
      setIsSearchingPlaces(true);
      setPlacesError(null);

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
        coords: p.coords,
      }));

      try {
        const params = new URLSearchParams({
          input: q,
          language,
          sessionToken: token,
        });
        const res = await fetch(`/api/maps/places-autocomplete?${params.toString()}`);
        const data = (await res.json().catch(() => ({}))) as {
          predictions?: any[];
          quotaExceeded?: boolean;
          error?: string;
        };
        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (res.status === 429 || res.status === 403 || res.status === 400) {
          haltedAutocompleteKeyRef.current = requestKey;
        }
        if (cancelled) return;

        if (!res.ok) {
          setSuggestions(localMatches.slice(0, 6));
          setPlacesError(
            res.status === 429 || data?.quotaExceeded
              ? language === 'en'
                ? 'Google Maps quota reached. Pick an area preset or tap the map below.'
                : 'የGoogle Maps ኮታ ሞልቷል። ከታች ሰፈር ይምረጡ ወይም ካርታውን ይንኩ።'
              : language === 'en'
                ? 'Place search could not complete.'
                : 'የቦታ ፍለጋው አልተሳካም።',
          );
          return;
        }

        const apiPredictions: Array<{
          description: string;
          placeId?: string;
          mainText?: string;
          secondaryText?: string;
          coords?: DeliveryCoordinates;
        }> = Array.isArray(data?.predictions)
          ? data.predictions.map((p) => ({
              description: String(p.description ?? ''),
              placeId: typeof p.place_id === 'string' && p.place_id ? p.place_id : undefined,
              mainText: String(p.structured_formatting?.main_text ?? p.description ?? ''),
              secondaryText: String(p.structured_formatting?.secondary_text ?? ''),
            }))
          : [];

        const combined = [...apiPredictions, ...localMatches];
        const unique = combined.filter(
          (item, idx, self) =>
            idx ===
            self.findIndex(
              (s) => s.description.toLowerCase() === item.description.toLowerCase(),
            ),
        );
        setSuggestions(unique.slice(0, 6));
      } catch {
        if (!cancelled) {
          setSuggestions(localMatches.slice(0, 6));
          setPlacesError(
            language === 'en'
              ? 'Place search could not complete.'
              : 'የቦታ ፍለጋው አልተሳካም።',
          );
        }
      } finally {
        if (!cancelled) setIsSearchingPlaces(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [locationSearchInput, language, placesRetryCount]);

  const handleRetryPlacesSearch = () => {
    haltedAutocompleteKeyRef.current = null;
    lastAutocompleteKeyRef.current = '';
    setPlacesError(null);
    setPlacesRetryCount((c) => c + 1);
  };

  const handleSelectSuggestion = async (item: {
    description: string;
    placeId?: string;
    mainText?: string;
    secondaryText?: string;
    coords?: DeliveryCoordinates;
  }) => {
    setShowSuggestions(false);
    skipNextAutoSearchRef.current = true;
    setLocationSearchInput(item.mainText || item.description);
    setPlacesError(null);
    const activeToken = placesSessionTokenRef.current;
    placesSessionTokenRef.current = '';

    let coords: DeliveryCoordinates | undefined = item.coords;
    let formattedAddr = item.description;
    let subcityGuess = '';

    if (item.placeId) {
      try {
        const params = new URLSearchParams({
          place_id: item.placeId,
          language,
        });
        if (activeToken) {
          params.set('sessionToken', activeToken);
        }
        const res = await fetch(`/api/maps/place-details?${params.toString()}`);
        const data = (await res.json().catch(() => ({}))) as {
          quotaExceeded?: boolean;
          result?: {
            geometry?: { location?: { lat?: number; lng?: number } };
            formatted_address?: string;
            address_components?: Array<{ long_name: string; types: string[] }>;
          };
        };
        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (res.ok) {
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
        // keep fallback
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

    onSetDeliveryAddress(formattedAddr);
    if (subcityGuess) onSetDeliverySubcity(subcityGuess);
    onSetDeliveryCity('Addis Ababa');

    let distKm: number | undefined;
    if (coords) {
      onSetDeliveryCoords(coords);
      distKm = computeDistanceKm(activeBranchInfo.coords, coords);
      onSetDeliveryDistanceKm(distKm);
    }

    const detail = calculateDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      deliverySubcity: subcityGuess || deliverySubcity,
      deliveryAddress: formattedAddr,
      deliveryDistanceKm: distKm,
      discountedSubtotal,
      branch: activeBranchInfo,
    });

    onSetEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({
      area: item.mainText || formattedAddr,
      fee: detail.fee,
      isExact: detail.isExact,
    });
  };

  const handleCheckoutSearchSubmit = async () => {
    const q = locationSearchInput.trim();
    if (q.length < 2) return;
    if (suggestions.length > 0) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }
    setIsSearchingPlaces(true);
    setPlacesError(null);
    try {
      if (!placesSessionTokenRef.current) {
        placesSessionTokenRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `belika_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }
      const params = new URLSearchParams({
        input: q,
        language,
        sessionToken: placesSessionTokenRef.current,
      });
      const res = await fetch(`/api/maps/places-autocomplete?${params.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        predictions?: any[];
        quotaExceeded?: boolean;
      };
      if (res.status === 429 || data?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setPlacesError(
          language === 'en'
            ? 'Google Maps quota reached. Pick an area preset or tap the map below.'
            : 'የGoogle Maps ኮታ ሞልቷል። ከታች ሰፈር ይምረጡ።',
        );
        setShowSuggestions(true);
        return;
      }
      const first = Array.isArray(data?.predictions) ? data.predictions[0] : undefined;
      if (first) {
        await handleSelectSuggestion({
          description: String(first.description ?? q),
          placeId: typeof first.place_id === 'string' && first.place_id ? first.place_id : undefined,
          mainText: String(first.structured_formatting?.main_text ?? first.description ?? q),
          secondaryText: String(first.structured_formatting?.secondary_text ?? ''),
        });
        return;
      }
      setShowSuggestions(true);
    } catch {
      setPlacesError(
        language === 'en'
          ? 'Place search could not complete.'
          : 'የቦታ ፍለጋው አልተሳካም።',
      );
      setShowSuggestions(true);
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleSelectPresetChip = (preset: {
    label: string;
    subcity: string;
    address: string;
    coords?: DeliveryCoordinates;
  }) => {
    onSetDeliverySubcity(preset.subcity);
    onSetDeliveryAddress(preset.address);
    onSetDeliveryCity('Addis Ababa');
    skipNextAutoSearchRef.current = true;
    setLocationSearchInput(preset.label);
    setShowSuggestions(false);
    setPlacesError(null);

    let distKm: number | undefined;
    if (preset.coords) {
      onSetDeliveryCoords(preset.coords);
      distKm = computeDistanceKm(activeBranchInfo.coords, preset.coords);
      onSetDeliveryDistanceKm(distKm);
    }

    const detail = calculateDeliveryFeeDetail({
      fulfillment: 'delivery',
      deliveryCity: 'Addis Ababa',
      deliverySubcity: preset.subcity,
      deliveryAddress: preset.address,
      deliveryDistanceKm: distKm,
      discountedSubtotal,
      branch: activeBranchInfo,
    });

    onSetEstimatedDeliveryFee(detail.fee);
    setConfirmedLocationInfo({
      area: preset.label,
      fee: detail.fee,
      isExact: detail.isExact,
    });
  };

  const handleUseGpsLocation = () => {
    if (!navigator.geolocation) {
      _onShareGps();
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onSetDeliveryCoords(coords);
        const dist = computeDistanceKm(activeBranchInfo.coords, coords);
        onSetDeliveryDistanceKm(dist);

        let resolvedAddr = `GPS Pin (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`;
        let subcity = deliverySubcity;

        try {
          const res = await fetch(
            `/api/maps/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}&language=${language}`,
          );
          const data = (await res.json().catch(() => ({}))) as {
            formattedAddress?: string;
            address?: string;
            subcity?: string;
            neighborhood?: string;
            quotaExceeded?: boolean;
          };
          if (res.status === 429 || data?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if (res.ok) {
            const addr = data?.formattedAddress || data?.address;
            if (addr) resolvedAddr = addr;
            if (data?.subcity || data?.neighborhood) {
              subcity = data.subcity || data.neighborhood || subcity;
            }
          }
        } catch {
          // fallback
        }

        onSetDeliveryAddress(resolvedAddr);
        if (subcity) onSetDeliverySubcity(subcity);
        onSetDeliveryCity('Addis Ababa');
        setLocationSearchInput(resolvedAddr);
        setShowSuggestions(false);

        const detail = calculateDeliveryFeeDetail({
          fulfillment: 'delivery',
          deliveryCity: 'Addis Ababa',
          deliverySubcity: subcity,
          deliveryAddress: resolvedAddr,
          deliveryDistanceKm: dist,
          discountedSubtotal,
          branch: activeBranchInfo,
        });

        onSetEstimatedDeliveryFee(detail.fee);
        setConfirmedLocationInfo({
          area: subcity ? `${subcity} (GPS)` : 'Addis Ababa (GPS)',
          fee: detail.fee,
          isExact: detail.isExact,
        });
        setIsLocatingGps(false);
      },
      () => {
        setIsLocatingGps(false);
        _onShareGps();
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleCopyAccount = (account: string, key: string) => {
    onCopyText(account, key.toUpperCase());
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const [chapaBoundOrderId, setChapaBoundOrderId] = useState<string | null>(null);

  const ensureChapaOrderId = async (headers: Record<string, string>): Promise<{ orderId: string; amount: number } | null> => {
    if (!currentUser) return null;
    if (chapaBoundOrderId) {
      return { orderId: chapaBoundOrderId, amount: orderTotalWithDelivery };
    }
    const existingPendingChapa = (orders || []).find(
      (o) =>
        o.userId === currentUser.id &&
        o.paymentMethod === 'chapa' &&
        o.status !== 'cancelled' &&
        o.paymentStatus !== 'gateway_verified' &&
        Number(o.total) === Number(orderTotalWithDelivery),
    );
    if (existingPendingChapa) {
      setChapaBoundOrderId(existingPendingChapa.id);
      return { orderId: existingPendingChapa.id, amount: Number(existingPendingChapa.total) };
    }
    const resolvedCity = deliveryCity === 'Other' ? customCityInput.trim() || 'Other' : deliveryCity;
    const idempotencyKey = `ord-chapa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const orderRes = await fetch('/api/orders', {
      method: 'POST',
      credentials: 'include',
      headers: { ...headers, 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        idempotencyKey,
        customerName: customerName.trim() || currentUser.name,
        customerPhone: customerPhone.trim() || currentUser.phone,
        customerEmail: customerEmail.trim() || currentUser.email,
        fulfillment,
        deliveryProvider: fulfillment === 'pickup' ? 'pickup' : deliveryProvider,
        deliveryCity: fulfillment === 'delivery' ? resolvedCity : undefined,
        deliverySubcity: fulfillment === 'delivery' && deliveryCity === 'Addis Ababa' ? deliverySubcity : undefined,
        department: activeBranchInfo.department,
        paymentMethod: 'chapa',
        paymentReference: paymentReference.trim() || undefined,
        promoCode: activePromo?.code,
        deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() : undefined,
        deliveryLandmark: fulfillment === 'delivery' && deliveryLandmark.trim() ? deliveryLandmark.trim() : undefined,
        deliveryCoords: fulfillment === 'delivery' ? deliveryCoords : undefined,
        deliveryZone: fulfillment === 'delivery' ? deliveryZone : undefined,
        deliveryDistanceKm: fulfillment === 'delivery' ? deliveryDistanceKm : undefined,
        items: cartItems.map((item) => ({ ...item })),
      }),
    });
    const orderData = await orderRes.json().catch(() => ({}));
    if (!orderRes.ok || !orderData?.order?.id) {
      setChapaInitError(orderData?.error || 'Please complete your delivery details before creating a Chapa checkout link.');
      return null;
    }
    const createdId = String(orderData.order.id);
    const createdTotal = Number(orderData.order.total ?? orderTotalWithDelivery);
    setChapaBoundOrderId(createdId);
    return { orderId: createdId, amount: createdTotal };
  };

  const handleInitializeChapa = async () => {
    setChapaInitError(null);
    if (!currentUser) {
      onOpenAuth('signin');
      return;
    }
    setInitializingChapa(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const bound = await ensureChapaOrderId(headers);
      if (!bound) return;
      const res = await fetch('/api/payments/chapa/initialize', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          orderId: bound.orderId,
          amount: Number(bound.amount),
          customerName,
          customerPhone,
          customerEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.checkoutUrl) {
        setChapaInitError(
          data?.error ||
            (language === 'en'
              ? 'Could not initialize Chapa checkout.'
              : 'የቻፓ ክፍያ ማስጀመር አልተቻለም።'),
        );
        return;
      }
      setChapaCheckoutUrl(data.checkoutUrl);
      if (data.txRef) {
        onSetPaymentReference(data.txRef);
      }
    } catch {
      setChapaInitError(
        language === 'en'
          ? 'Network error connecting to Chapa.'
          : 'ከቻፓ ጋር መገናኘት አልተቻለም።',
      );
    } finally {
      setInitializingChapa(false);
    }
  };

  const handleRunVerifyPayment = async () => {
    setVerifyErrorMsg(null);
    setPaymentVerifyResult(null);
    if (!currentUser) {
      onOpenAuth('signin');
      return;
    }
    if (!paymentReference.trim()) return;
    setIsVerifyingPayment(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          paymentMethod,
          paymentReference: paymentReference.trim(),
          expectedAmount: orderTotalWithDelivery,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVerifyErrorMsg(
          data?.error ||
            (language === 'en'
              ? 'Could not verify transfer reference.'
              : 'የክፍያ ማረጋገጫ ቁጥሩ አልተቀበለም።'),
        );
        return;
      }
      setPaymentVerifyResult({
        verified: Boolean(data.verified),
        queuedForMerchantReview: Boolean(data.queuedForMerchantReview),
        gatewayTransactionId: data.gatewayTransactionId,
        verifiedAmount: Number(data.verifiedAmount ?? orderTotalWithDelivery),
        message: data.message,
      });
    } catch {
      setVerifyErrorMsg(
        language === 'en'
          ? 'Network error checking transfer reference.'
          : 'የኔትወርክ ችግር ተፈጥሯል።',
      );
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] overflow-x-clip px-4 py-6 pb-[max(6rem,calc(4.5rem+env(safe-area-inset-bottom)))] sm:px-6 md:pb-12 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <button
            type="button"
            onClick={onBackToShop}
            className="mb-1 -ml-1 inline-flex min-h-[40px] items-center gap-1.5 px-1 text-xs font-semibold text-[#52525B] hover:text-charcoal"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t.backToShop}</span>
          </button>
          <h1 className="font-display text-3xl font-semibold text-charcoal">
            {t.cartTitle}
          </h1>
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-[#52525B] tabular-nums">
          {cartCount} {language === 'en' ? 'items in bag' : 'እቃ'}
        </span>
      </div>

      {orderNotice && (
        <div
          className={`mb-6 rounded-[2px] border p-4 text-sm font-medium ${
            orderNotice.type === 'success'
              ? 'border-success/30 bg-[#DCFCE7] text-success'
              : 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626]'
          }`}
        >
          {orderNotice.text}
        </div>
      )}

      {cartItems.length === 0 ? (
        <div className="rounded-[2px] border border-[#E5E7EB] bg-background p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#A1A1AA]" />
          <p className="mt-3 text-sm text-[#52525B]">{t.emptyCart}</p>
          <button
            type="button"
            onClick={onBackToShop}
            className="mt-5 min-h-[44px] rounded-[2px] bg-charcoal px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-accent-strong hover:text-white"
          >
            {t.bannerButton}
          </button>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Collapsible Compact Bag Summary & Free Delivery Progress */}
          <div className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:col-span-6 lg:self-start">
            <div className="rounded-[2px] border border-border bg-white p-3.5 shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ShoppingBag className="h-4 w-4 shrink-0 text-accent-strong" />
                  <span className="text-xs leading-snug font-bold text-charcoal tabular-nums">
                    {language === 'en' ? `Bag Summary (${cartCount} items)` : `የኪስ ቦርሳ (${cartCount} እቃዎች)`} · ETB {(cartSubtotal - promoDiscountAmount).toLocaleString('en-US')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBagSummaryExpanded((prev) => !prev)}
                  className="min-h-[40px] shrink-0 px-1 text-xs font-bold text-accent-strong underline underline-offset-2 hover:text-accent-strong-hover"
                >
                  {isBagSummaryExpanded ? (language === 'en' ? 'Hide ▴' : 'ደብቅ ▴') : (language === 'en' ? 'Show / Edit ▾' : 'አሳይ / ⏷')}
                </button>
              </div>

              {isBagSummaryExpanded && (
                <div className="mt-3 space-y-2.5 border-t border-border pt-3">
                  {cartItems.map((item) => {
                    const product = products.find((c) => c.id === item.productId);
                    if (!product) return null;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-14 w-11 shrink-0 overflow-hidden rounded-[2px] border border-border bg-surface-subtle">
                            {product.images?.[0] ? (
                              <img
                                src={getProductThumbnail(product, 0)}
                                alt={language === 'en' ? product.name : product.nameAm}
                                width={64}
                                height={80}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover object-top"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <Store className="h-4 w-4 text-[#A1A1AA]" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-charcoal truncate">{language === 'en' ? product.name : product.nameAm}</p>
                            <p className="text-[11px] text-[#52525B]">
                              {item.size} · Qty: {item.quantity}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-charcoal tabular-nums">
                            ETB {(product.price * item.quantity).toLocaleString('en-US')}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            className="text-[10px] font-semibold text-[#DC2626] hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-[2px] border border-border bg-background p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-charcoal">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-accent-strong" />
                  {qualifiesFreeDelivery
                    ? language === 'en'
                      ? 'Unlocked: Free Addis Ababa Delivery'
                      : 'ነጻ የአዲስ አበባ ማድረስ ተከፍቷል'
                    : language === 'en'
                      ? `Add ETB ${freeDeliveryRemaining.toLocaleString('en-US')} for Free Addis Delivery (ETB ${FREE_DELIVERY_THRESHOLD.toLocaleString('en-US')}+)`
                      : `ለነጻ ማድረስ ETB ${freeDeliveryRemaining.toLocaleString('en-US')} ይጨምሩ`}
                </span>
                <span className="tabular-nums">{freeDeliveryProgressPct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] bg-border">
                <div
                  className={`h-full transition-all duration-300 ${
                    qualifiesFreeDelivery ? 'bg-success' : 'bg-charcoal'
                  }`}
                  style={{ width: `${freeDeliveryProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right: Two-Step Editorial Checkout Form */}
          <form
            onSubmit={onSubmitOrder}
            className="h-fit min-w-0 overflow-hidden rounded-[2px] border border-border bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)] sm:p-6 lg:col-span-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="font-display text-2xl font-semibold text-charcoal">
                {t.orderRequest}
              </h2>
              <button
                type="button"
                onClick={() => onOpenSupport(undefined)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-charcoal transition-colors hover:border-accent-strong sm:min-h-[36px]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-accent-strong" />
                <span>{language === 'en' ? 'Customer Support' : 'የደንበኛ ድጋፍ'}</span>
              </button>
            </div>

            {!currentUser ? (
              <div className="mt-4 rounded-[2px] border border-accent-border bg-accent-soft p-3.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
                  <div className="flex-1">
                    <p className="font-bold text-charcoal">
                      {language === 'en'
                        ? 'Please Sign In or Sign Up to Continue Checkout'
                        : 'ትዕዛዝ ለማስገባት እባክዎ ይግቡ ወይም መለያ ይፍጠሩ'}
                    </p>
                    <p className="mt-0.5 text-[#52525B]">
                      {language === 'en'
                        ? 'Sign in to link your order, receive delivery updates, and view your tracking hub.'
                        : 'ትዕዛዝዎን ለመከታተል እና ማሻሻያዎችን ለማግኘት ይግቡ።'}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signin')}
                        className="min-h-[40px] rounded-[2px] bg-charcoal px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-strong"
                      >
                        {language === 'en' ? 'Sign In' : 'ግባ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signup')}
                        className="min-h-[40px] rounded-[2px] border border-charcoal bg-white px-4 py-1.5 text-xs font-semibold text-charcoal hover:bg-background"
                      >
                        {language === 'en' ? 'Create Account' : 'መለያ ፍጠር'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-start justify-between gap-2 rounded-[2px] border border-success/25 bg-[#DCFCE7] px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-success">
                    ✓ {language === 'en' ? 'Signed in as' : 'በመለያ ገብተዋል'} {currentUser.name} ({currentUser.identifier})
                  </p>
                  <p className="break-words text-[11px] text-[#52525B]">
                    {customerName || currentUser.name} · {customerPhone || currentUser.phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingProfile((prev) => !prev)}
                  className="shrink-0 whitespace-nowrap text-xs font-bold text-success underline hover:text-charcoal"
                >
                  {isEditingProfile ? 'Done' : (language === 'en' ? 'Edit Contact' : 'ቀይር')}
                </button>
              </div>
            )}

            {/* 2-Step Editorial Stepper */}
            <div
              role="tablist"
              aria-label={language === 'en' ? 'Checkout steps' : 'የክፍያ ደረጃዎች'}
              className="mt-4 flex min-w-0 items-center gap-1.5 rounded-[2px] border border-border bg-background p-1.5 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={checkoutStep === 1}
                onClick={() => setCheckoutStep(1)}
                className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[2px] px-2 py-2 text-center transition-colors sm:gap-2 sm:px-2.5 ${
                  checkoutStep === 1
                    ? 'bg-charcoal text-white shadow-xs'
                    : 'bg-white/70 text-charcoal hover:bg-white'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                    checkoutStep === 1
                      ? 'bg-white/20 text-white'
                      : 'bg-[#DCFCE7] text-success'
                  }`}
                >
                  {checkoutStep === 2 ? '✓' : '1'}
                </span>
                <span className="truncate">
                  {language === 'en' ? 'Delivery & Details' : 'አድራሻ እና ማድረሻ'}
                </span>
              </button>
              <span aria-hidden="true" className="h-[1px] w-3 shrink-0 bg-accent sm:w-4" />
              <button
                type="button"
                role="tab"
                aria-selected={checkoutStep === 2}
                onClick={() => setCheckoutStep(2)}
                className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[2px] px-2 py-2 text-center transition-colors sm:gap-2 sm:px-2.5 ${
                  checkoutStep === 2
                    ? 'bg-charcoal text-white shadow-xs'
                    : 'text-[#52525B] hover:bg-white/70 hover:text-charcoal'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                    checkoutStep === 2
                      ? 'bg-white/20 text-white'
                      : 'border border-[#D4C9BC] bg-white text-[#52525B]'
                  }`}
                >
                  2
                </span>
                <span className="truncate">
                  {language === 'en' ? 'Payment & Proof' : 'ክፍያ እና ማረጋገጫ'}
                </span>
              </button>
            </div>

            {checkoutStep === 1 ? (
              <div className="mt-4 space-y-3.5">
                {(isEditingProfile || !currentUser) && (
                  <div className="grid gap-3 rounded-[2px] border border-[#E5E7EB] bg-background p-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal">
                        {t.customerName}
                      </label>
                      <input
                        value={customerName}
                        onChange={(e) => onSetCustomerName(e.target.value)}
                        placeholder={t.customerName}
                        className="min-h-[44px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal">
                        {t.customerPhone}
                      </label>
                      <input
                        value={customerPhone}
                        onChange={(e) => onSetCustomerPhone(e.target.value)}
                        placeholder="09..."
                        type="tel"
                        className="min-h-[44px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {/* Fulfillment Toggle: ONLY Delivery and Store Pickup */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-charcoal">
                    {t.fulfillment}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['delivery', 'pickup'] as const).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => onSetFulfillment(choice)}
                        className={`min-h-[44px] rounded-[2px] border px-3 py-2 text-xs font-semibold transition-colors ${
                          fulfillment === choice
                            ? 'border-charcoal bg-charcoal text-white'
                            : 'border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal'
                        }`}
                      >
                        {choice === 'pickup' ? (language === 'en' ? 'Store Pickup' : 'በሱቅ መውሰጃ') : (language === 'en' ? 'Delivery' : 'ማድረሻ')}
                      </button>
                    ))}
                  </div>
                </div>

                {fulfillment === 'pickup' && (
                  <div className="space-y-3 rounded-[2px] border border-[#E5E7EB] bg-background p-3.5 text-xs">
                    <p className="font-bold text-charcoal">
                      {language === 'en' ? 'Selected Branch for Pickup' : 'ለመውሰድ የተመረጠው ቅርንጫፍ'}
                    </p>
                    <div className="rounded-[2px] border border-charcoal bg-white p-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-bold text-charcoal">{activeBranchInfo.title}</p>
                          <p className="text-[11px] text-[#52525B]">{activeBranchInfo.address || activeBranchInfo.landmark}</p>
                        </div>
                        <span className="rounded-[2px] bg-success px-2 py-0.5 text-[10px] font-bold text-white">Active</span>
                      </div>
                      <div className="mt-2.5 border-t border-[#E5E7EB] pt-2 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#52525B]">Branch Contact / Order Phone:</span>
                        <span className="font-mono font-bold text-charcoal">{activeBranchInfo.salesPhone || activeBranchInfo.supportPhone || DEFAULT_MEGENAGNA_STORE_LOCATION.phone}</span>
                      </div>
                    </div>
                  </div>
                )}

                {fulfillment === 'delivery' && (
                  <div className="space-y-3 rounded-[2px] border border-[#E5E7EB] bg-background p-3.5">
                    {currentUser && savedAddresses.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                          {language === 'en' ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {savedAddresses.map((addr) => {
                            const isSelected =
                              deliveryAddress.trim() === addr.address.trim() &&
                              deliveryCity.trim() === addr.city.trim();
                            return (
                              <button
                                key={addr.id}
                                type="button"
                                onClick={() => {
                                  if (addr.recipientName) onSetCustomerName(addr.recipientName);
                                  if (addr.recipientPhone) onSetCustomerPhone(addr.recipientPhone);
                                  onSetDeliveryCity(addr.city);
                                  onSetDeliverySubcity(addr.subcity || '');
                                  onSetDeliveryAddress(addr.address);
                                  onSetDeliveryLandmark(addr.landmark || '');
                                  if (addr.coords) {
                                    onSetDeliveryCoords(addr.coords);
                                    const dist = computeDistanceKm(activeBranchInfo.coords, addr.coords);
                                    onSetDeliveryDistanceKm(dist);
                                  }
                                  setLocationSearchInput(addr.address);
                                  setShowSuggestions(false);
                                  const detail = calculateDeliveryFeeDetail({
                                    fulfillment: 'delivery',
                                    deliveryCity: addr.city,
                                    deliverySubcity: addr.subcity,
                                    deliveryAddress: addr.address,
                                    deliveryDistanceKm: addr.coords
                                      ? computeDistanceKm(activeBranchInfo.coords, addr.coords)
                                      : undefined,
                                    discountedSubtotal,
                                    branch: activeBranchInfo,
                                  });
                                  onSetEstimatedDeliveryFee(detail.fee);
                                  setConfirmedLocationInfo({
                                    area: `${addr.label} · ${addr.subcity || addr.city}`,
                                    fee: detail.fee,
                                    isExact: detail.isExact,
                                  });
                                }}
                                className={`border px-2.5 py-1.5 text-left text-[11px] transition ${
                                  isSelected
                                    ? 'border-charcoal bg-charcoal text-white'
                                    : 'border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal'
                                }`}
                              >
                                <span className="font-bold">
                                  {addr.label}
                                  {addr.isDefault ? ' ★' : ''}
                                </span>
                                <span className={`ml-1.5 ${isSelected ? 'text-[#E5E7EB]' : 'text-[#52525B]'}`}>
                                  {addr.subcity || addr.city}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {/* Delivery Location Search Bar & GPS */}
                    <div className="relative" ref={locationSearchContainerRef}>
                      <label className="mb-1 block text-xs font-semibold text-charcoal">
                        {language === 'en'
                          ? 'Search Neighborhood, Condominium, or Landmark'
                          : 'አካባቢ፣ ኮንዶሚኒየም ወይም መለያ ምልክት ፈልግ'}
                      </label>
                      <div className="relative flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                          <input
                            value={locationSearchInput}
                            onChange={(e) => {
                              setLocationSearchInput(e.target.value);
                              setShowSuggestions(true);
                              setPlacesError(null);
                            }}
                            onFocus={() => {
                              if (locationSearchInput.trim().length >= 2 || suggestions.length > 0) {
                                setShowSuggestions(true);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleCheckoutSearchSubmit();
                              } else if (e.key === 'Escape') {
                                setShowSuggestions(false);
                              }
                            }}
                            placeholder={
                              language === 'en'
                                ? 'Search neighborhood, condominium, or building...'
                                : 'አካባቢ፣ ኮንዶሚኒየም ወይም ህንፃ ይፈልጉ...'
                            }
                            className="min-h-[44px] w-full rounded-[2px] border border-[#E5E7EB] bg-white pl-9 pr-9 text-xs text-charcoal focus:border-charcoal focus:outline-none"
                          />
                          {locationSearchInput && !isSearchingPlaces && (
                            <button
                              type="button"
                              onClick={() => {
                                setLocationSearchInput('');
                                setSuggestions([]);
                                setPlacesError(null);
                                setShowSuggestions(false);
                              }}
                              aria-label={language === 'en' ? 'Clear address search' : 'ፍለጋውን አጽዳ'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-charcoal"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isSearchingPlaces && (
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-[#71717A]">
                              ...
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isLocatingGps || _gpsLoading}
                          onClick={handleUseGpsLocation}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[2px] border border-charcoal bg-charcoal px-3.5 text-xs font-semibold text-white transition hover:bg-accent-strong hover:border-accent-strong disabled:opacity-50"
                        >
                          <MapPin className="h-3.5 w-3.5 text-accent-strong" />
                          <span>{isLocatingGps ? (language === 'en' ? 'Locating…' : 'በመፈለግ ላይ…') : 'Use GPS'}</span>
                        </button>
                      </div>

                      {/* Clean Confirmation Line */}
                      {confirmedLocationInfo && (
                        <div className="mt-2 flex items-center justify-between rounded-[2px] border border-success/30 bg-[#DCFCE7] px-3 py-2 text-xs text-success">
                          <span className="flex items-center gap-1.5 truncate pr-2 font-semibold">
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{confirmedLocationInfo.area}</span>
                          </span>
                          <span className="shrink-0 font-bold tabular-nums">
                            {confirmedLocationInfo.fee === 0
                              ? (language === 'en' ? 'Delivery: Free' : 'ማድረሻ፡ ነፃ')
                              : confirmedLocationInfo.isExact
                                ? `${language === 'en' ? 'Delivery fee' : 'የማድረሻ ክፍያ'}: ETB ${confirmedLocationInfo.fee.toLocaleString('en-US')}`
                                : `${language === 'en' ? 'Est. delivery fee' : 'ግምታዊ የማድረሻ ክፍያ'}: ETB ${confirmedLocationInfo.fee.toLocaleString('en-US')}`}
                          </span>
                        </div>
                      )}

                      {/* Dropdown Suggestions */}
                      {showSuggestions && locationSearchInput.trim().length >= 2 && (suggestions.length > 0 || isSearchingPlaces || Boolean(placesError)) && (
                        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-[2px] border border-[#E5E7EB] bg-white shadow-lg">
                          {suggestions.map((item, idx) => (
                            <button
                              key={`${item.description}-${idx}`}
                              type="button"
                              onClick={() => void handleSelectSuggestion(item)}
                              className="flex w-full items-start gap-2.5 border-b border-[#F4F4F5] p-2.5 text-left text-xs transition hover:bg-[#F9FAFB] last:border-b-0"
                            >
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-strong" />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-charcoal">
                                  {item.mainText || item.description}
                                </p>
                                {item.secondaryText && (
                                  <p className="truncate text-[11px] text-[#71717A]">
                                    {item.secondaryText}
                                  </p>
                                )}
                              </div>
                            </button>
                          ))}
                          {isSearchingPlaces && suggestions.length === 0 && (
                            <div className="p-2.5 text-xs text-[#71717A]">
                              {language === 'en' ? 'Searching places…' : 'ቦታዎችን በመፈለግ ላይ…'}
                            </div>
                          )}
                          {placesError && !isSearchingPlaces && (
                            <div
                              role="alert"
                              className="flex items-center justify-between gap-2 bg-[#FEF2F2] p-2.5 text-xs text-[#B42318]"
                            >
                              <span>{placesError}</span>
                              {!placesError.toLowerCase().includes('quota') && (
                                <button
                                  type="button"
                                  onClick={handleRetryPlacesSearch}
                                  className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:text-charcoal"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>{language === 'en' ? 'Retry' : 'እንደገና'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {showSuggestions &&
                        locationSearchInput.trim().length >= 2 &&
                        !isSearchingPlaces &&
                        !placesError &&
                        suggestions.length === 0 && (
                          <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-[2px] border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#71717A] shadow-lg">
                            {language === 'en'
                              ? 'No matching places found — try adding "Addis Ababa" or tap the map below.'
                              : 'ተዛማጅ ቦታ አልተገኘም — ከታች ካርታውን ይንኩ ወይም ሰፈር ይምረጡ።'}
                          </div>
                        )}
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-charcoal">
                        {language === 'en' ? 'Quick Area & Condominium Presets' : 'ቀልጣፋ አካባቢዎች እና ኮንዶሚኒየሞች'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ADDIS_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleSelectPresetChip(preset)}
                            className="min-h-[36px] rounded-[2px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
                          >
                            + {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Google Map Picker (Open by default) */}
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowMapPicker((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-strong hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {showMapPicker
                            ? language === 'en'
                              ? '▾ Hide Map Picker'
                              : '▾ ካርታ ደብቅ'
                            : language === 'en'
                              ? '▸ Show Interactive Map Picker'
                              : '▸ ቦታውን በካርታ ላይ አሳይ'}
                        </span>
                      </button>

                      {showMapPicker && (
                        <div className="mt-2 overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-white p-2">
                          <Suspense
                            fallback={
                              <div className="flex h-36 items-center justify-center text-xs text-[#71717A]">
                                {language === 'en' ? 'Loading map…' : 'ካርታ በመጫን ላይ…'}
                              </div>
                            }
                          >
                            <DeliveryAddressMap
                              language={language}
                              address={deliveryAddress}
                              focusCoords={deliveryCoords ?? null}
                              branchCoords={activeBranchInfo.coords}
                              branchLabel={
                                language === 'en'
                                  ? activeBranchInfo.title
                                  : activeBranchInfo.titleAm || activeBranchInfo.title
                              }
                              hideSearchControls
                              onLocationChange={(loc) => {
                                onMapLocation(loc);
                                skipNextAutoSearchRef.current = true;
                                setLocationSearchInput(loc.address);
                                setShowSuggestions(false);
                                setConfirmedLocationInfo({
                                  area: loc.zone || loc.address,
                                  fee: loc.estimatedFeeEtb,
                                  isExact: true,
                                });
                              }}
                            />
                          </Suspense>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal">
                        {t.deliveryAddress}
                      </label>
                      <input
                        value={deliveryAddress}
                        onChange={(e) => onSetDeliveryAddress(e.target.value)}
                        placeholder={language === 'en' ? 'Street address, building, apartment #...' : 'የጎዳና አድራሻ፣ ህንፃ፣ አፓርታማ ቁጥር...'}
                        className="min-h-[42px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3.5 text-sm text-charcoal focus:border-charcoal focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal">
                        {t.deliveryLandmark}
                      </label>
                      <input
                        value={deliveryLandmark}
                        onChange={(e) => onSetDeliveryLandmark(e.target.value)}
                        placeholder={language === 'en' ? 'Landmark / Building name (e.g. Near Edna Mall)' : 'የመለያ ምልክት (ለምሳሌ ከእድና ሞል አጠገብ)'}
                        className="min-h-[42px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3.5 text-sm text-charcoal focus:border-charcoal focus:outline-none"
                      />
                    </div>

                    {/* Folded / Collapsible "Other Country" Section */}
                    <div className="border-t border-[#E5E7EB] pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !showInternational;
                          setShowInternational(next);
                          if (next) {
                            const labelMap: Record<string, string> = {
                              US: 'United States',
                              CA: 'Canada',
                              GB: 'United Kingdom',
                              AE: 'United Arab Emirates',
                              OTHER: 'International',
                            };
                            onSetDeliveryCity('Other');
                            onSetCustomCityInput(labelMap[intlCountry] || 'International');
                            if (intlAddress.trim()) {
                              onSetDeliveryAddress(intlAddress.trim());
                            }
                          } else if (deliveryCity === 'Other') {
                            onSetDeliveryCity('Addis Ababa');
                          }
                        }}
                        className="flex items-center gap-1.5 text-xs font-semibold text-accent-strong hover:underline"
                      >
                        <span>{showInternational ? '▾' : '▸'}</span>
                        <span>{language === 'en' ? 'Deliver Outside Ethiopia / Other Country' : 'ከኢትዮጵያ ውጭ / ሌላ ሀገር ማድረስ'}</span>
                      </button>

                      {showInternational && (
                        <div className="mt-2.5 space-y-2.5 rounded-[2px] border border-accent-border bg-accent-soft p-3 text-xs">
                          <div>
                            <label className="mb-1 block font-semibold text-charcoal">
                              {language === 'en' ? 'Destination Country' : 'ሀገር'}
                            </label>
                            <select
                              value={intlCountry}
                              onChange={(e) => {
                                const code = e.target.value;
                                setIntlCountry(code);
                                const labelMap: Record<string, string> = {
                                  US: 'United States',
                                  CA: 'Canada',
                                  GB: 'United Kingdom',
                                  AE: 'United Arab Emirates',
                                  OTHER: 'International',
                                };
                                onSetDeliveryCity('Other');
                                onSetCustomCityInput(labelMap[code] || 'International');
                              }}
                              className="min-h-[38px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal"
                            >
                              <option value="US">United States (አሜሪካ)</option>
                              <option value="CA">Canada (ካናዳ)</option>
                              <option value="GB">United Kingdom (እንግሊዝ)</option>
                              <option value="AE">United Arab Emirates (ዱባይ / UAE)</option>
                              <option value="OTHER">Other International Destination (ሌላ ሀገር)</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold text-charcoal">
                              {language === 'en' ? 'International Address & Postal Code' : 'የውጭ ሀገር አድራሻ እና ፖስታ ቁጥር'}
                            </label>
                            <input
                              value={intlAddress}
                              onChange={(e) => {
                                const val = e.target.value;
                                setIntlAddress(val);
                                onSetDeliveryCity('Other');
                                onSetDeliveryAddress(val);
                              }}
                              placeholder="City, State, Zip Code, Country"
                              className="min-h-[38px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!currentUser}
                  onClick={() => setCheckoutStep(2)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[2px] bg-charcoal px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-accent-strong hover:text-white disabled:opacity-50"
                >
                  <span>
                    {language === 'en' ? 'Continue to Payment' : 'ወደ ክፍያ ቀጥል'}
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {/* Summary Strip of Step 1 */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-charcoal">
                      {customerName || (language === 'en' ? 'Customer details pending' : 'ስም ያስገቡ')}{' '}
                      {customerPhone ? `· ${customerPhone}` : ''}
                    </p>
                    <p className="text-[11px] leading-snug text-[#52525B]">
                      {fulfillment === 'pickup'
                        ? t.pickup
                        : `${deliveryCity}${deliverySubcity ? ` (${deliverySubcity})` : ''} · ${deliveryAddress || (language === 'en' ? 'Address pending' : 'አድራሻ ያስገቡ')}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutStep(1)}
                    className="text-[11px] font-semibold text-charcoal underline hover:text-accent-strong-hover"
                  >
                    {language === 'en' ? 'Edit' : 'አስተካክል'}
                  </button>
                </div>

                {/* Ethiopian Payment Methods + 1-Click Account Copy */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-charcoal">
                    {t.paymentMethodLabel}
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {activePaymentMethods.map((method) => {
                      const active = paymentMethod === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => onSetPaymentMethod(method.id)}
                          className={`flex flex-col items-center justify-center gap-1.5 rounded-[2px] border p-2.5 text-center transition-all ${
                            active
                              ? 'border-charcoal bg-charcoal text-white shadow-sm ring-2 ring-charcoal'
                              : 'border-[#E5E7EB] bg-background text-charcoal hover:border-charcoal'
                          }`}
                        >
                          <PaymentLogoBadge
                            method={method.id}
                            customLogoUrl={activeBranchInfo.paymentLogos?.[method.id]}
                            variant="chip"
                            size="md"
                            className={`h-10 w-full max-w-none rounded-[6px] px-2 py-1 ${
                              active ? 'border-white/90' : 'border-[#E5E7EB]'
                            }`}
                          />
                          <span className={`text-[11px] font-semibold tracking-tight truncate w-full ${active ? 'text-white' : 'text-charcoal'}`}>
                            {method.shortLabel || method.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedPaymentOption &&
                    selectedPaymentOption.id !== 'cod' &&
                    selectedPaymentOption.account && (
                      <div className="mt-2 space-y-2 rounded-[2px] border border-[#E5E7EB] bg-background p-3 text-xs">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PaymentLogoBadge
                              method={selectedPaymentOption.id}
                              customLogoUrl={activeBranchInfo.paymentLogos?.[selectedPaymentOption.id]}
                              variant="chip"
                              size="sm"
                              className="h-9 min-w-[68px] max-w-[96px] rounded-[6px] px-2 py-1"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-charcoal">
                                {selectedPaymentOption.id === 'chapa'
                                  ? (language === 'en' ? 'Chapa Live Reference Verification' : 'ቻፓ ቀጥታ የክፍያ ማረጋገጫ')
                                  : selectedPaymentOption.label}
                              </p>
                              {selectedPaymentOption.account ? (
                                <p className="mt-0.5 break-all font-mono text-[11px] text-[#52525B]">
                                  Account / Merchant #: <strong className="text-charcoal">{selectedPaymentOption.account}</strong>
                                </p>
                              ) : null}
                              {selectedPaymentOption.accountName ? (
                                <p className="font-sans text-[11px] text-[#52525B]">
                                  Account Name: <strong className="text-charcoal">{selectedPaymentOption.accountName}</strong>
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                            {selectedPaymentOption.account ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyAccount(
                                    selectedPaymentOption.account,
                                    selectedPaymentOption.id,
                                  )
                                }
                                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
                              >
                                {copiedKey === selectedPaymentOption.id ? (
                                  <Check className="h-3.5 w-3.5 text-success" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {copiedKey === selectedPaymentOption.id ? 'Copied' : 'Copy'}
                                </span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleCopyAccount(String(orderTotalWithDelivery), 'amount-' + selectedPaymentOption.id)}
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-soft/60 px-3 py-1.5 text-[11px] font-bold text-charcoal hover:border-accent-strong tabular-nums"
                            >
                              {copiedKey === 'amount-' + selectedPaymentOption.id ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5 text-accent-strong" />}
                              <span>{copiedKey === 'amount-' + selectedPaymentOption.id ? 'Copied ETB' : 'ETB ' + orderTotalWithDelivery.toLocaleString('en-US')}</span>
                            </button>
                          </div>
                        </div>
                        {selectedPaymentOption.id === 'chapa' && (
                          <div className="space-y-2 rounded-[2px] border border-[#E5E7EB] bg-white p-2.5">
                            <button
                              type="button"
                              disabled={initializingChapa}
                              onClick={() => void handleInitializeChapa()}
                              className="inline-flex min-h-[38px] w-full items-center justify-center rounded-[2px] bg-success px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                            >
                              {initializingChapa
                                ? language === 'en'
                                  ? 'Creating Chapa Link...'
                                  : 'የቻፓ ሊንክ በመፍጠር ላይ...'
                                : language === 'en'
                                  ? 'Create Chapa Checkout Link'
                                  : 'የቻፓ ክፍያ ሊንክ ፍጠር'}
                            </button>
                            {chapaCheckoutUrl && (
                              <a
                                href={chapaCheckoutUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] w-full items-center justify-center rounded-[2px] border border-success bg-[#DCFCE7] px-3 py-1.5 text-xs font-bold text-success hover:bg-[#BBF7D0]"
                              >
                                {language === 'en'
                                  ? 'Open Chapa Payment Page ↗'
                                  : 'የቻፓ ክፍያ ገጽ ክፈት ↗'}
                              </a>
                            )}
                            {chapaInitError && (
                              <p className="text-[11px] font-medium text-[#DC2626]">{chapaInitError}</p>
                            )}
                          </div>
                        )}
                        <input
                          value={paymentReference}
                          onChange={(e) => {
                            onSetPaymentReference(e.target.value);
                            setPaymentVerifyResult(null);
                            setVerifyErrorMsg(null);
                          }}
                          placeholder={
                            language === 'en'
                              ? 'Transfer reference / FT number (e.g. FT24...)'
                              : 'የክፍያ ማረጋገጫ ቁጥር (ለምሳሌ FT24...)'
                          }
                          className="min-h-[44px] w-full rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-charcoal"
                        />
                        <p className="text-[11px] text-[#52525B]">
                          {language === 'en'
                            ? 'Belika staff confirms incoming Telebirr & bank transfers against the store account before dispatch.'
                            : 'የበሊካ ሰራተኞች የገባውን ክፍያ ከመላክ በፊት በሱቁ ሂሳብ ላይ ያረጋግጣሉ።'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-2 text-[11px] font-semibold text-charcoal hover:border-charcoal">
                            <ImagePlus className="h-3.5 w-3.5 text-accent-strong" />
                            <span>
                              {paymentProofImage
                                ? language === 'en'
                                  ? 'Change Payment Screenshot'
                                  : 'ማረጋገጫ ፎቶ ቀይር'
                                : language === 'en'
                                  ? 'Attach Payment Screenshot (Optional)'
                                  : 'የክፍያ ስክሪንሾት አያይዝ (አማራጭ)'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={onSelectPaymentProof}
                              className="sr-only"
                            />
                          </label>
                          {paymentProofImage && (
                            <div className="flex items-center gap-1.5">
                              <img
                                src={paymentProofImage}
                                alt="Payment proof"
                                className="h-9 w-9 rounded-[2px] border border-[#E5E7EB] object-cover"
                              />
                              <button
                                type="button"
                                onClick={onClearPaymentProof}
                                className="text-[11px] font-semibold text-[#DC2626] hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isVerifyingPayment || !paymentReference.trim()}
                          onClick={() => void handleRunVerifyPayment()}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[2px] bg-charcoal px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-strong hover:text-white disabled:opacity-50"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>
                            {isVerifyingPayment
                              ? (language === 'en' ? 'Checking transfer reference…' : 'ማረጋገጫውን እየፈተሸ ነው…')
                              : (language === 'en' ? 'Check Reference & Reserve Payment' : 'የክፍያ ማረጋገጫ ቁጥሩን ፈትሽ')}
                          </span>
                        </button>

                        {verifyErrorMsg && (
                          <div className="rounded-[2px] border border-[#DC2626]/40 bg-[#FEF2F2] p-2.5 text-xs text-[#DC2626]">
                            <div className="flex items-center justify-between font-bold">
                              <span>
                                {language === 'en' ? 'Reference Rejected / Duplicate' : 'የክፍያ ቁጥር አልተቀበለም'}
                              </span>
                              <span className="rounded-[2px] bg-[#DC2626] px-2 py-0.5 text-[10px] text-white">
                                Action Needed
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#991B1B]">{verifyErrorMsg}</p>
                          </div>
                        )}

                        {paymentVerifyResult && paymentVerifyResult.verified && (
                          <div className="rounded-[2px] border border-success/40 bg-[#DCFCE7] p-2.5 text-xs text-success">
                            <div className="flex items-center justify-between font-bold">
                              <span className="inline-flex items-center gap-1.5">
                                <Check className="h-4 w-4 shrink-0" />
                                {language === 'en' ? 'Gateway Verified' : 'በጌትዌይ ተረጋግጧል'}
                              </span>
                              <span className="rounded-[2px] bg-success px-2 py-0.5 text-[10px] uppercase text-white">
                                Verified
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-charcoal">
                              Gateway Ref: <strong>{paymentVerifyResult.gatewayTransactionId}</strong> · Amount Matched:{' '}
                              <strong>ETB {paymentVerifyResult.verifiedAmount.toLocaleString('en-US')}</strong>
                            </p>
                          </div>
                        )}

                        {paymentVerifyResult && !paymentVerifyResult.verified && paymentVerifyResult.queuedForMerchantReview && (
                          <div className="rounded-[2px] border border-accent-border bg-accent-soft p-2.5 text-xs text-accent-strong">
                            <div className="flex items-center justify-between font-bold">
                              <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="h-4 w-4 shrink-0 text-accent-strong" />
                                {language === 'en' ? 'Reference Valid · Awaits Store Confirmation' : 'ቁጥሩ ትክክል ነው · በሱቅ ይረጋገጣል'}
                              </span>
                              <span className="rounded-[2px] bg-charcoal px-2 py-0.5 text-[10px] uppercase text-white">
                                Pending Review
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#52525B]">
                              {paymentVerifyResult.message ||
                                `Expected ETB ${paymentVerifyResult.verifiedAmount.toLocaleString('en-US')}. Belika staff will confirm receipt before dispatch.`}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                </div>

                {/* Promo Code */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {language === 'en' ? 'Promo / Voucher Code' : 'የቅናሽ ኮድ'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => onSetPromoInput(e.target.value.toUpperCase())}
                      placeholder={t.promoPlaceholder}
                      className="min-h-[44px] flex-1 rounded-[2px] border border-[#E5E7EB] bg-background px-3 text-xs font-semibold uppercase text-charcoal"
                    />
                    <button
                      type="button"
                      onClick={() => onApplyPromo()}
                      className="min-h-[44px] rounded-[2px] bg-charcoal px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong hover:text-white"
                    >
                      {t.applyPromo}
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {promos
                      .filter((p) => p.active)
                      .slice(0, 3)
                      .map((p) => (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => onApplyPromo(p.code)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-[2px] border border-[#E5E7EB] bg-background px-2.5 py-1 text-[10px] font-semibold text-charcoal hover:border-charcoal"
                        >
                          <Tag className="h-2.5 w-2.5 text-accent-strong" />
                          {p.code}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Order Summary */}
                <div className="border-t border-[#E5E7EB] pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                    {t.orderSummary}
                  </p>
                  <div className="mt-2.5 space-y-1.5 text-xs text-[#52525B]">
                    <div className="flex justify-between">
                      <span>{t.subtotal}</span>
                      <span className="font-semibold text-charcoal tabular-nums">
                        ETB {cartSubtotal.toLocaleString('en-US')}
                      </span>
                    </div>
                    {promoDiscountAmount > 0 && activePromo && (
                      <div className="flex justify-between text-success">
                        <span>Promo ({activePromo.code})</span>
                        <span className="font-semibold tabular-nums">
                          −ETB {promoDiscountAmount.toLocaleString('en-US')}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>{t.fulfillment}</span>
                      <span>
                        {fulfillment === 'pickup'
                          ? t.pickup
                          : `${DELIVERY_PROVIDERS.find((p) => p.id === deliveryProvider)?.label ?? 'Delivery'} · ${deliveryCity}`}
                      </span>
                    </div>
                    {fulfillment === 'delivery' && (
                      <div className="flex justify-between">
                        <span>
                          {isDeliveryExact
                            ? (language === 'en' ? 'Delivery fee' : 'የማድረሻ ክፍያ')
                            : (language === 'en' ? 'Est. delivery fee' : 'ግምታዊ የማድረሻ ክፍያ')}
                          {deliveryDistanceKm && !isDeliveryExact ? ` (${deliveryDistanceKm.toFixed(1)} km)` : ''}
                        </span>
                        <span className="font-semibold text-charcoal tabular-nums">
                          {effectiveDeliveryFee === 0
                            ? qualifiesFreeDelivery && (deliveryCity === 'Addis Ababa' || !deliveryCity)
                              ? (language === 'en' ? 'Free (ETB 5,000+)' : 'ነፃ (ከ5,000 ብር በላይ)')
                              : (language === 'en' ? 'Free' : 'ነፃ')
                            : `ETB ${effectiveDeliveryFee.toLocaleString('en-US')}`}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-3">
                    <span className="text-sm font-bold text-charcoal">{t.total}</span>
                    <span className="text-xl font-bold text-charcoal tabular-nums">
                      ETB {orderTotalWithDelivery.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCheckoutStep(1)}
                      className="min-h-[48px] rounded-[2px] border border-[#E5E7EB] bg-white px-4 text-xs font-semibold text-charcoal hover:border-charcoal"
                    >
                      {language === 'en' ? 'Back' : 'ተመለስ'}
                    </button>
                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="min-h-[48px] flex-1 rounded-[2px] bg-charcoal px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
                    >
                      {submittingOrder
                        ? language === 'en'
                          ? 'Submitting Order…'
                          : 'ትዕዛዝ በመላክ ላይ…'
                        : currentUser
                          ? t.submitRequest
                          : language === 'en'
                            ? 'Sign In / Create Account to Order'
                            : 'ለማዘዝ ይግቡ / መለያ ይፍጠሩ'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
      )}
    </main>
  );
}
