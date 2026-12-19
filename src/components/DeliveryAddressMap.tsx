import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  ChevronDown,
  ChevronUp,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  BELIKA_SHOP_COORDS,
  computeDistanceKm,
  DeliveryCoordinates,
  estimateAddisDeliveryFee,
  Language,
} from '../data/belikaCatalog';

export { estimateAddisDeliveryFee };

export interface SelectedDeliveryLocation {
  address: string;
  coords: DeliveryCoordinates;
  zone: string;
  distanceKm: number;
  estimatedFeeEtb: number;
}

interface DeliveryAddressMapProps {
  language: Language;
  address: string;
  focusCoords?: DeliveryCoordinates | null;
  branchCoords?: DeliveryCoordinates | null;
  branchLabel?: string;
  mode?: 'delivery' | 'branch';
  hideSearchControls?: boolean;
  onLocationChange: (loc: SelectedDeliveryLocation) => void;
  onActivateBranchLocation?: (loc: {
    address: string;
    coords: DeliveryCoordinates;
    mapsUrl: string;
    zone?: string;
  }) => void;
}

const ADDIS_ZONES: Array<{
  label: string;
  labelAm: string;
  coords: DeliveryCoordinates;
}> = [
  { label: 'Bole Medhanialem', labelAm: 'ቦሌ መድኃኔዓለም', coords: { lat: 8.9974, lng: 38.7868 } },
  { label: 'Kazanchis', labelAm: 'ካዛንቺስ', coords: { lat: 9.0175, lng: 38.7681 } },
  { label: 'Piazza', labelAm: 'ፒያሳ', coords: { lat: 9.0331, lng: 38.7501 } },
  { label: 'Sarbet / Old Airport', labelAm: 'ሳርቤት', coords: { lat: 8.9962, lng: 38.7385 } },
  { label: 'Megenagna', labelAm: 'መገናኛ', coords: { lat: 9.0205, lng: 38.8022 } },
  { label: 'CMC / Ayat', labelAm: 'ሲኤምሲ', coords: { lat: 9.0254, lng: 38.8421 } },
];

const ADDIS_NEIGHBORHOOD_SUGGESTIONS: Array<{
  name: string;
  nameAm: string;
  subcity: string;
  coords: DeliveryCoordinates;
}> = [
  { name: 'Megenagna · Genet Commercial Center', nameAm: 'መገናኛ · ጀነት የንግድ ማዕከል', subcity: 'Yeka', coords: { lat: 9.0205, lng: 38.8022 } },
  { name: 'Megenagna · Shola Market', nameAm: 'መገናኛ · ሾላ ገበያ', subcity: 'Yeka', coords: { lat: 9.0238, lng: 38.7954 } },
  { name: 'Megenagna · Zefmesh Grand Mall', nameAm: 'መገናኛ · ዘፍመሽ ሞል', subcity: 'Yeka', coords: { lat: 9.0210, lng: 38.8015 } },
  { name: 'Bole Medhanialem · Edna Mall area', nameAm: 'ቦሌ መድኃኔዓለም · ኤድና ሞል', subcity: 'Bole', coords: { lat: 8.9974, lng: 38.7868 } },
  { name: 'Bole Atlas · Commercial area', nameAm: 'ቦሌ አትላስ', subcity: 'Bole', coords: { lat: 9.0065, lng: 38.7842 } },
  { name: 'Bole Rwanda · Residential & Embassy', nameAm: 'ቦሌ ሩዋንዳ', subcity: 'Bole', coords: { lat: 8.9912, lng: 38.7821 } },
  { name: 'Bole Michael · Ring Road', nameAm: 'ቦሌ ሚካኤል', subcity: 'Bole', coords: { lat: 8.9802, lng: 38.7695 } },
  { name: 'Bole Bulbula · Commercial area', nameAm: 'ቦሌ ቡልቡላ', subcity: 'Bole', coords: { lat: 8.9685, lng: 38.7954 } },
  { name: 'Kazanchis · UNECA / Intercontinental', nameAm: 'ካዛንቺስ · የተመድ አዳራሽ', subcity: 'Kirkos', coords: { lat: 9.0175, lng: 38.7681 } },
  { name: 'Kazanchis · Bambis Supermarket', nameAm: 'ካዛንቺስ · ባምቢስ', subcity: 'Kirkos', coords: { lat: 9.0135, lng: 38.7648 } },
  { name: 'Piazza · De Gaulle Square / Churchill', nameAm: 'ፒያሳ · ደጎል አደባባይ', subcity: 'Arada', coords: { lat: 9.0331, lng: 38.7501 } },
  { name: 'Arat Kilo (4 Kilo) · Parliament area', nameAm: 'አራት ኪሎ · ፓርላማ', subcity: 'Arada', coords: { lat: 9.0325, lng: 38.7628 } },
  { name: 'Sidist Kilo (6 Kilo) · AAU Campus', nameAm: 'ስድስት ኪሎ · ዩኒቨርሲቲ', subcity: 'Gullele', coords: { lat: 9.0435, lng: 38.7618 } },
  { name: 'Sarbet · Old Airport / ICS area', nameAm: 'ሳርቤት · የድሮ አየር መንገድ', subcity: 'Kirkos', coords: { lat: 8.9962, lng: 38.7385 } },
  { name: 'Bisrate Gabriel · Laphto Mall area', nameAm: 'ብስራተ ገብርኤል · ላፍቶ', subcity: 'Nifas Silk', coords: { lat: 8.9845, lng: 38.7312 } },
  { name: 'CMC · Michael Roundabout', nameAm: 'ሲኤምሲ · ሚካኤል አደባባይ', subcity: 'Yeka', coords: { lat: 9.0254, lng: 38.8421 } },
  { name: 'Ayat · Residential zone & Square', nameAm: 'አያት · የመኖሪያ ሰፈር', subcity: 'Yeka', coords: { lat: 9.0321, lng: 38.8685 } },
  { name: 'Summit · Condominium & Safari', nameAm: 'ሰሚት · ኮንዶሚኒየም', subcity: 'Bole', coords: { lat: 9.0185, lng: 38.8552 } },
  { name: 'Gerji · Imperial Hotel / Sunshine', nameAm: 'ገርጂ · ኢምፔሪያል ሆቴል', subcity: 'Bole', coords: { lat: 9.0012, lng: 38.8125 } },
  { name: 'Gerji · Mebrat Hayl area', nameAm: 'ገርጂ · መብራት ኃይል', subcity: 'Bole', coords: { lat: 8.9942, lng: 38.8185 } },
  { name: 'Mexico Square · Kera / Tegbareid', nameAm: 'ሜክሲኮ አደባባይ', subcity: 'Lideta', coords: { lat: 9.0102, lng: 38.7455 } },
  { name: 'Torhailoch · Total area / Ring Road', nameAm: 'ጦር ኃይሎች · ቶታል', subcity: 'Kolfe', coords: { lat: 9.0095, lng: 38.7245 } },
  { name: 'Lebu · Mebrat Hayl & Commercial center', nameAm: 'ሌቡ · መብራት ኃይል', subcity: 'Nifas Silk', coords: { lat: 8.9565, lng: 38.7215 } },
  { name: 'Jomo · Condominium commercial area', nameAm: 'ጆሞ · ኮንዶሚኒየም', subcity: 'Nifas Silk', coords: { lat: 8.9485, lng: 38.7052 } },
  { name: '22 Mazoria · Golagol Tower area', nameAm: '22 ማዞሪያ · ጎላጎል ታወር', subcity: 'Bole', coords: { lat: 9.0152, lng: 38.7885 } },
  { name: 'Gotera · Interchange / Pepsi area', nameAm: 'ጎተራ · ፔፕሲ', subcity: 'Kirkos', coords: { lat: 8.9875, lng: 38.7562 } },
  { name: 'Kotebe · College / 02 area', nameAm: 'ኮተቤ · ኮሌጅ', subcity: 'Yeka', coords: { lat: 9.0385, lng: 38.8315 } },
];

function isUsableGoogleMapsKey(raw: string | undefined | null): string {
  const candidate = (raw ?? '').trim();
  if (
    candidate.length >= 25 &&
    !/\s/.test(candidate) &&
    !/^(MY_GOOGLE|YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(candidate)
  ) {
    return candidate;
  }
  return '';
}

function createSessionTokenString(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `belika_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function checkQuotaInError(err: unknown): boolean {
  const errObj =
    typeof err === 'object' && err !== null
      ? (err as { status?: unknown; code?: unknown; message?: unknown })
      : null;
  const msg = [
    err instanceof Error ? err.message : String(err ?? ''),
    String(errObj?.status ?? ''),
    String(errObj?.code ?? ''),
    String(errObj?.message ?? ''),
  ].join(' ');
  if (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceeded')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

interface PlacesSuggestionPrediction {
  placeId?: string;
  text: { text: string };
  structuredFormat?: {
    mainText?: { text?: string };
    secondaryText?: { text?: string };
  };
  toPlace: () => {
    displayName?: string | null;
    formattedAddress?: string | null;
    location?: { lat: () => number; lng: () => number } | null;
    viewport?: unknown;
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
  };
}

export interface PlacesAutocompleteSuggestion {
  placePrediction?: PlacesSuggestionPrediction | null;
}

export interface ProxyPlacePrediction {
  description: string;
  placeId: string;
  mainText: string;
  secondaryText: string;
}

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: {
      input: string;
      language?: string;
      region?: string;
      includedRegionCodes?: string[];
      locationBias?: { center: DeliveryCoordinates; radius: number };
      sessionToken?: unknown;
    }) => Promise<{ suggestions?: PlacesAutocompleteSuggestion[] }>;
  };
}

function useAutocompleteSuggestions(
  inputString: string,
  language: Language,
): {
  suggestions: PlacesAutocompleteSuggestion[];
  proxySuggestions: ProxyPlacePrediction[];
  isLoading: boolean;
  error: Error | null;
  quotaExceeded: boolean;
  proxySessionTokenRef: { current: string };
  retry: () => void;
  resetSession: () => void;
} {
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const sessionTokenRef = useRef<unknown>(null);
  const proxySessionTokenRef = useRef<string>('');
  const lastFetchedKeyRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<PlacesAutocompleteSuggestion[]>([]);
  const [proxySuggestions, setProxySuggestions] = useState<ProxyPlacePrediction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();

  const fetchViaProxy = useCallback(
    async (query: string, lang: Language): Promise<{
      items: ProxyPlacePrediction[];
      quotaHit: boolean;
      errorMessage: string | null;
    }> => {
      if (!proxySessionTokenRef.current) {
        proxySessionTokenRef.current = createSessionTokenString();
      }
      const params = new URLSearchParams({
        input: query,
        language: lang === 'am' ? 'am' : 'en',
        sessionToken: proxySessionTokenRef.current,
      });
      const res = await fetch(`/api/maps/places-autocomplete?${params.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        predictions?: Array<{
          description?: string;
          place_id?: string;
          structured_formatting?: {
            main_text?: string;
            secondary_text?: string;
          };
        }>;
        quotaExceeded?: boolean;
        error?: string;
      };
      if (res.status === 429 || data?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return {
          items: [],
          quotaHit: true,
          errorMessage: 'Google Maps Places quota reached.',
        };
      }
      if (!res.ok) {
        return {
          items: [],
          quotaHit: false,
          errorMessage: data?.error || 'Place search failed. Please retry.',
        };
      }
      const items: ProxyPlacePrediction[] = Array.isArray(data?.predictions)
        ? data.predictions
            .filter((p) => Boolean(p?.description || p?.place_id))
            .map((p) => ({
              description: String(p.description ?? ''),
              placeId: String(p.place_id ?? ''),
              mainText: String(p.structured_formatting?.main_text ?? p.description ?? ''),
              secondaryText: String(p.structured_formatting?.secondary_text ?? ''),
            }))
        : [];
      return { items, quotaHit: false, errorMessage: null };
    },
    [],
  );

  useEffect(() => {
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setProxySuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const langCode = language === 'am' ? 'am' : 'en';
    const requestKey = `places:${langCode}:${trimmed.toLowerCase()}:${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      setIsLoading(true);
      setError(null);
      setQuotaExceeded(false);

      try {
        if (placesLib) {
          const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
          if (!sessionTokenRef.current) {
            sessionTokenRef.current = new AutocompleteSessionToken();
          }

          try {
            const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: trimmed,
              language: langCode,
              region: 'ET',
              includedRegionCodes: ['et'],
              locationBias: {
                center: BELIKA_SHOP_COORDS,
                radius: 30000,
              },
              sessionToken: sessionTokenRef.current,
            });
            if (cancelled) return;
            const live = res.suggestions ?? [];
            if (live.length > 0) {
              completed = true;
              setSuggestions(live);
              setProxySuggestions([]);
              setIsLoading(false);
              return;
            }
          } catch (clientErr) {
            if (cancelled) return;
            if (checkQuotaInError(clientErr)) {
              completed = true;
              setSuggestions([]);
              setProxySuggestions([]);
              setQuotaExceeded(true);
              setError(
                clientErr instanceof Error
                  ? clientErr
                  : new Error('Google Maps Places quota reached.'),
              );
              setIsLoading(false);
              return;
            }
            // Fall through to server proxy on non-quota client Places failure
          }
        }

        const proxyRes = await fetchViaProxy(trimmed, language);
        if (cancelled) return;
        completed = true;
        setSuggestions([]);
        setProxySuggestions(proxyRes.items);
        if (proxyRes.quotaHit) {
          setQuotaExceeded(true);
          setError(new Error(proxyRes.errorMessage || 'Google Maps Places quota reached.'));
        } else if (proxyRes.errorMessage) {
          setError(new Error(proxyRes.errorMessage));
        }
      } catch (err) {
        if (cancelled) return;
        completed = true;
        setSuggestions([]);
        setProxySuggestions([]);
        if (checkQuotaInError(err)) {
          setQuotaExceeded(true);
        }
        setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, language, retryCount, fetchViaProxy]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setQuotaExceeded(false);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    proxySessionTokenRef.current = '';
    lastFetchedKeyRef.current = null;
    setError(null);
    setQuotaExceeded(false);
    setSuggestions([]);
    setProxySuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    proxySuggestions,
    isLoading,
    error,
    quotaExceeded,
    proxySessionTokenRef,
    retry,
    resetSession,
  };
}

function AddisZoneFallback({
  language,
  mode = 'delivery',
  enableProxySearch = false,
  onLocationChange,
  onActivateBranchLocation,
}: {
  language: Language;
  mode?: 'delivery' | 'branch';
  enableProxySearch?: boolean;
  onLocationChange: (loc: SelectedDeliveryLocation) => void;
  onActivateBranchLocation?: (loc: {
    address: string;
    coords: DeliveryCoordinates;
    mapsUrl: string;
    zone?: string;
  }) => void;
}) {
  const [fallbackSearch, setFallbackSearch] = useState('');
  const [proxyResults, setProxyResults] = useState<ProxyPlacePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const lastKeyRef = useRef<string | null>(null);
  const sessionTokenRef = useRef<string>('');

  const trimmed = fallbackSearch.trim();
  const qLower = trimmed.toLowerCase();
  const localHits =
    qLower.length >= 1
      ? ADDIS_NEIGHBORHOOD_SUGGESTIONS.filter(
          (item) =>
            item.name.toLowerCase().includes(qLower) ||
            item.nameAm.includes(trimmed) ||
            item.subcity.toLowerCase().includes(qLower),
        ).slice(0, 6)
      : [];

  useEffect(() => {
    if (!enableProxySearch || trimmed.length < 2) {
      lastKeyRef.current = null;
      setProxyResults([]);
      setLookupError(null);
      setSearching(false);
      return;
    }

    const requestKey = `${language}:${qLower}:${retryCounter}`;
    if (lastKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastKeyRef.current = requestKey;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = createSessionTokenString();
      }
      setSearching(true);
      setLookupError(null);
      try {
        const params = new URLSearchParams({
          input: trimmed,
          language: language === 'am' ? 'am' : 'en',
          sessionToken: sessionTokenRef.current,
        });
        const res = await fetch(`/api/maps/places-autocomplete?${params.toString()}`);
        const data = (await res.json().catch(() => ({}))) as {
          predictions?: Array<{
            description?: string;
            place_id?: string;
            structured_formatting?: { main_text?: string; secondary_text?: string };
          }>;
          quotaExceeded?: boolean;
          error?: string;
        };
        if (cancelled) return;
        completed = true;
        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setProxyResults([]);
          setLookupError(
            language === 'en'
              ? 'Google Maps Places quota reached. Choose a neighborhood below.'
              : 'የGoogle Maps ኮታ ሞልቷል። ከታች ሰፈር ይምረጡ።',
          );
          return;
        }
        if (!res.ok) {
          setProxyResults([]);
          setLookupError(
            language === 'en'
              ? 'Could not search places right now.'
              : 'ቦታዎችን መፈለግ አልተቻለም።',
          );
          return;
        }
        setProxyResults(
          Array.isArray(data?.predictions)
            ? data.predictions
                .filter((p) => Boolean(p?.description || p?.place_id))
                .map((p) => ({
                  description: String(p.description ?? ''),
                  placeId: String(p.place_id ?? ''),
                  mainText: String(p.structured_formatting?.main_text ?? p.description ?? ''),
                  secondaryText: String(p.structured_formatting?.secondary_text ?? ''),
                }))
            : [],
        );
      } catch {
        if (!cancelled) {
          completed = true;
          setProxyResults([]);
          setLookupError(
            language === 'en'
              ? 'Place lookup failed.'
              : 'የቦታ ፍለጋው አልተሳካም።',
          );
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastKeyRef.current === requestKey) {
        lastKeyRef.current = null;
        setSearching(false);
      }
    };
  }, [enableProxySearch, trimmed, qLower, language, retryCounter]);

  const applyFallbackCoords = (addr: string, coords: DeliveryCoordinates, zone: string) => {
    const dist = computeDistanceKm(BELIKA_SHOP_COORDS, coords);
    const fee = estimateAddisDeliveryFee(dist);
    onLocationChange({
      address: addr,
      coords,
      zone,
      distanceKm: dist,
      estimatedFeeEtb: fee,
    });
    if (mode === 'branch' && onActivateBranchLocation) {
      onActivateBranchLocation({
        address: addr,
        coords,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`,
        zone,
      });
    }
    setFallbackSearch('');
    setProxyResults([]);
    sessionTokenRef.current = '';
  };

  const selectProxyItem = async (item: ProxyPlacePrediction) => {
    if (!item.placeId) return;
    setSearching(true);
    setLookupError(null);
    try {
      const params = new URLSearchParams({
        place_id: item.placeId,
        language: language === 'am' ? 'am' : 'en',
      });
      if (sessionTokenRef.current) {
        params.set('sessionToken', sessionTokenRef.current);
      }
      const res = await fetch(`/api/maps/place-details?${params.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        quotaExceeded?: boolean;
        result?: {
          formatted_address?: string;
          name?: string;
          geometry?: { location?: { lat?: number; lng?: number } };
        };
      };
      if (res.status === 429 || data?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return;
      }
      const loc = data?.result?.geometry?.location;
      if (res.ok && loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
        const coords = { lat: loc.lat, lng: loc.lng };
        const addr = data.result?.formatted_address || item.description;
        const zone = data.result?.name || item.mainText || 'Addis Ababa';
        applyFallbackCoords(addr, coords, zone);
      } else {
        setLookupError(
          language === 'en'
            ? 'Could not resolve coordinates for that place.'
            : 'የቦታውን ኮርዲኔት ማምጣት አልተቻለም።',
        );
      }
    } catch {
      setLookupError(
        language === 'en'
          ? 'Could not load place details.'
          : 'የቦታውን ዝርዝር ማምጣት አልተቻለም።',
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-[2px] border border-[#E5E7EB] bg-background p-3 text-xs text-[#52525B]">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
        <input
          type="text"
          value={fallbackSearch}
          onChange={(e) => setFallbackSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (localHits.length > 0) {
                const hit = localHits[0];
                const chosenName = language === 'am' ? hit.nameAm : hit.name;
                applyFallbackCoords(`${chosenName}, ${hit.subcity}, Addis Ababa`, hit.coords, chosenName);
              } else if (proxyResults.length > 0) {
                void selectProxyItem(proxyResults[0]);
              }
            }
          }}
          placeholder={
            language === 'en'
              ? 'Search Addis neighborhood, building, or street…'
              : 'በአዲስ አበባ ሰፈር፣ ሕንፃ ወይም መንገድ ይፈልጉ…'
          }
          className="min-h-[40px] w-full rounded-[2px] border border-[#E5E7EB] bg-white pr-8 pl-9 text-xs text-charcoal placeholder:text-[#71717A] focus:border-charcoal focus:outline-none"
        />
        {fallbackSearch && (
          <button
            type="button"
            onClick={() => {
              setFallbackSearch('');
              setProxyResults([]);
              setLookupError(null);
            }}
            className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-[#71717A] hover:text-charcoal"
            aria-label={language === 'en' ? 'Clear search' : 'ፍለጋውን አጽዳ'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {trimmed.length >= 1 && (localHits.length > 0 || proxyResults.length > 0 || searching || lookupError) && (
          <div className="mt-1 max-h-56 overflow-y-auto rounded-[2px] border border-[#E5E7EB] bg-white shadow-lg">
            {localHits.map((item) => {
              const chosenName = language === 'am' ? item.nameAm : item.name;
              return (
                <button
                  key={`${item.name}-${item.subcity}`}
                  type="button"
                  onClick={() =>
                    applyFallbackCoords(
                      `${chosenName}, ${item.subcity}, Addis Ababa`,
                      item.coords,
                      chosenName,
                    )
                  }
                  className="flex w-full items-center justify-between border-b border-[#F4F4F5] px-3 py-2 text-left text-xs text-charcoal hover:bg-background"
                >
                  <span className="font-medium">{chosenName}</span>
                  <span className="text-[10px] text-[#71717A]">{item.subcity}</span>
                </button>
              );
            })}
            {proxyResults.map((item) => (
              <button
                key={item.placeId || item.description}
                type="button"
                onClick={() => void selectProxyItem(item)}
                className="flex w-full items-start gap-2 border-b border-[#F4F4F5] px-3 py-2 text-left text-xs text-charcoal last:border-b-0 hover:bg-background"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-strong" />
                <div>
                  <p className="font-medium">{item.mainText || item.description}</p>
                  {item.secondaryText && (
                    <p className="text-[11px] text-[#71717A]">{item.secondaryText}</p>
                  )}
                </div>
              </button>
            ))}
            {searching && (
              <div className="px-3 py-2 text-xs text-[#52525B]">
                {language === 'en' ? 'Searching places…' : 'ቦታዎችን በመፈለግ ላይ…'}
              </div>
            )}
            {lookupError && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#B42318]">
                <span>{lookupError}</span>
                <button
                  type="button"
                  onClick={() => {
                    lastKeyRef.current = null;
                    setRetryCounter((c) => c + 1);
                  }}
                  className="font-semibold underline"
                >
                  {language === 'en' ? 'Retry' : 'እንደገና ሞክር'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="font-semibold text-charcoal">
        {language === 'en'
          ? mode === 'branch'
            ? 'Interactive map view unavailable — select an Addis Ababa hub or search above:'
            : 'Interactive map view unavailable — select an Addis Ababa hub or search above:'
          : 'ካርታው አሁን አይገኝም — ከላይ ይፈልጉ ወይም ከታች የአዲስ አበባ ሰፈር ይምረጡ፡'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {ADDIS_ZONES.map((hub) => {
          const dist = computeDistanceKm(BELIKA_SHOP_COORDS, hub.coords);
          const fee = estimateAddisDeliveryFee(dist);
          const hubAddress = `${language === 'en' ? hub.label : hub.labelAm}, Addis Ababa`;
          return (
            <button
              key={hub.label}
              type="button"
              onClick={() =>
                applyFallbackCoords(
                  hubAddress,
                  hub.coords,
                  language === 'en' ? hub.label : hub.labelAm,
                )
              }
              className="rounded-[2px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-charcoal hover:border-accent-strong"
            >
              {mode === 'branch'
                ? language === 'en'
                  ? `Activate ${hub.label}`
                  : hub.labelAm
                : `${language === 'en' ? hub.label : hub.labelAm} (~ETB ${fee})`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function InteractiveDeliveryMapInner({
  language,
  address,
  focusCoords,
  branchCoords,
  branchLabel,
  mode = 'delivery',
  hideSearchControls = false,
  onLocationChange,
  onActivateBranchLocation,
}: DeliveryAddressMapProps) {
  const originCoords = branchCoords ?? BELIKA_SHOP_COORDS;
  const shopDisplayLabel =
    (branchLabel || '').trim() ||
    (language === 'en' ? 'Megenagna shop' : 'መገናኛ ሱቅ');
  const loadingStatus = useApiLoadingStatus();
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [searchText, setSearchText] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pinCoords, setPinCoords] = useState<DeliveryCoordinates>(
    focusCoords ?? originCoords,
  );
  const [zoneName, setZoneName] = useState(
    (branchLabel || '').trim() || 'Megenagna',
  );
  const [stagedAddress, setStagedAddress] = useState(address);
  const [branchActivated, setBranchActivated] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [isMapExpanded, setIsMapExpanded] = useState(true);
  const lastFocusedRef = useRef<string>('');
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStagedAddress(address);
  }, [address]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!focusCoords) return;
    const key = `${focusCoords.lat.toFixed(4)},${focusCoords.lng.toFixed(4)}`;
    if (lastFocusedRef.current === key) return;
    lastFocusedRef.current = key;
    setPinCoords(focusCoords);
    map?.panTo(focusCoords);
    map?.setZoom(mode === 'branch' ? 15 : 14);
  }, [focusCoords, map, mode]);

  useEffect(() => {
    if (isMapExpanded && map) {
      map.panTo(pinCoords);
    }
  }, [isMapExpanded, map, pinCoords]);

  const {
    suggestions,
    proxySuggestions,
    isLoading,
    error: autocompleteError,
    quotaExceeded,
    proxySessionTokenRef,
    retry,
    resetSession,
  } = useAutocompleteSuggestions(searchText, language);

  const emitLocation = useCallback(
    (nextAddress: string, coords: DeliveryCoordinates, zone: string) => {
      setStagedAddress(nextAddress);
      setBranchActivated(false);
      const distanceKm = computeDistanceKm(originCoords, coords);
      const estimatedFeeEtb = estimateAddisDeliveryFee(distanceKm);
      onLocationChange({
        address: nextAddress,
        coords,
        zone,
        distanceKm,
        estimatedFeeEtb,
      });
    },
    [onLocationChange, originCoords],
  );

  const reverseGeocodeCoords = useCallback(
    async (coords: DeliveryCoordinates, fallbackLabel?: string) => {
      setResolvingAddress(true);
      setMapNotice(null);
      try {
        const params = new URLSearchParams({
          lat: String(coords.lat),
          lng: String(coords.lng),
          language: language === 'am' ? 'am' : 'en',
        });
        const response = await fetch(`/api/maps/reverse-geocode?${params.toString()}`);
        const data = await response.json().catch(() => ({}));
        if (response.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (response.ok && data?.formattedAddress) {
          const zone = data.subcity || data.neighborhood || fallbackLabel || 'Addis Ababa';
          setZoneName(zone);
          emitLocation(data.formattedAddress, coords, zone);
          return;
        }
        const label =
          fallbackLabel || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (Addis Ababa)`;
        setZoneName(fallbackLabel || 'Addis Ababa');
        emitLocation(label, coords, fallbackLabel || 'Addis Ababa');
      } catch {
        const label =
          fallbackLabel || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (Addis Ababa)`;
        setZoneName(fallbackLabel || 'Addis Ababa');
        emitLocation(label, coords, fallbackLabel || 'Addis Ababa');
      } finally {
        setResolvingAddress(false);
      }
    },
    [emitLocation, language],
  );

  const handleSelectSuggestion = async (
    suggestion: PlacesAutocompleteSuggestion,
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setResolvingAddress(true);
    setMapNotice(null);
    setDropdownOpen(false);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      resetSession();
      setSearchText('');

      if (place.location) {
        const coords = {
          lat: place.location.lat(),
          lng: place.location.lng(),
        };
        setPinCoords(coords);
        setIsMapExpanded(true);
        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport as Parameters<typeof map.fitBounds>[0]);
          } else {
            map.panTo(coords);
            map.setZoom(15);
          }
        }
        const formatted =
          place.formattedAddress ||
          place.displayName ||
          suggestion.placePrediction.text.text;
        const zone = place.displayName || 'Addis Ababa';
        setZoneName(zone);
        emitLocation(formatted, coords, zone);
      } else {
        setMapNotice(
          language === 'en'
            ? 'Selected place has no map coordinates. Tap the map directly to drop your pin.'
            : 'የተመረጠው ቦታ ኮርዲኔት የለውም። በካርታው ላይ በመንካት ቦታዎን ይምረጡ።',
        );
      }
    } catch (err) {
      checkQuotaInError(err);
      setMapNotice(
        language === 'en'
          ? 'Could not load place details. Tap the map directly to place your pin.'
          : 'የቦታውን ዝርዝር ማምጣት አልተቻለም። በካርታው ላይ በመንካት ቦታዎን ይምረጡ።',
      );
    } finally {
      setResolvingAddress(false);
    }
  };

  const handleSelectProxyPrediction = async (item: ProxyPlacePrediction) => {
    setDropdownOpen(false);
    setResolvingAddress(true);
    setMapNotice(null);
    const activeToken = proxySessionTokenRef.current;
    try {
      if (item.placeId) {
        const params = new URLSearchParams({
          place_id: item.placeId,
          language: language === 'am' ? 'am' : 'en',
        });
        if (activeToken) {
          params.set('sessionToken', activeToken);
        }
        const res = await fetch(`/api/maps/place-details?${params.toString()}`);
        const data = (await res.json().catch(() => ({}))) as {
          quotaExceeded?: boolean;
          result?: {
            formatted_address?: string;
            name?: string;
            geometry?: { location?: { lat?: number; lng?: number } };
            address_components?: Array<{ long_name: string; types: string[] }>;
          };
        };
        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setMapNotice(
            language === 'en'
              ? 'Google Maps quota reached. Tap the map or select an Addis Ababa hub above.'
              : 'የGoogle Maps ኮታ ሞልቷል። ካርታውን ይንኩ ወይም ከላይ ሰፈር ይምረጡ።',
          );
          return;
        }
        const loc = data?.result?.geometry?.location;
        if (res.ok && loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
          const coords = { lat: loc.lat, lng: loc.lng };
          setPinCoords(coords);
          setIsMapExpanded(true);
          if (map) {
            map.panTo(coords);
            map.setZoom(15);
          }
          const formatted = data.result?.formatted_address || item.description;
          const zoneComp = data.result?.address_components?.find((c) =>
            c.types?.some(
              (t) =>
                t === 'sublocality_level_1' ||
                t === 'neighborhood' ||
                t === 'sublocality',
            ),
          )?.long_name;
          const zone = data.result?.name || zoneComp || item.mainText || 'Addis Ababa';
          setZoneName(zone);
          emitLocation(formatted, coords, zone);
          setSearchText('');
          resetSession();
          return;
        }
      }
      setMapNotice(
        language === 'en'
          ? 'Could not resolve coordinates for this address. Tap the map directly to place your pin.'
          : 'የዚህን አድራሻ ኮርዲኔት ማግኘት አልተቻለም። በካርታው ላይ ይንኩ።',
      );
    } catch {
      setMapNotice(
        language === 'en'
          ? 'Could not load place details. Tap the map directly to place your pin.'
          : 'የቦታውን ዝርዝር ማምጣት አልተቻለም። በካርታው ላይ ይንኩ።',
      );
    } finally {
      setResolvingAddress(false);
    }
  };

  const handleMapClick = (event: MapMouseEvent) => {
    const latLng = event.detail.latLng;
    if (!latLng) return;
    const coords = { lat: latLng.lat, lng: latLng.lng };
    setPinCoords(coords);
    void reverseGeocodeCoords(coords);
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setMapNotice(
        language === 'en'
          ? 'GPS location is unavailable in this browser.'
          : 'በዚህ ብራውዘር ውስጥ GPS አይገኝም።',
      );
      return;
    }
    setResolvingAddress(true);
    setMapNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPinCoords(coords);
        setIsMapExpanded(true);
        map?.panTo(coords);
        map?.setZoom(15);
        void reverseGeocodeCoords(coords);
      },
      (err) => {
        setResolvingAddress(false);
        if (err.code === 1) {
          setMapNotice(
            language === 'en'
              ? 'GPS permission blocked. Tap the lock/tune icon in Chrome address bar to allow location, or choose a neighborhood above.'
              : 'የአካባቢ ፈቃድ ተከልክሏል። በአድራሻ አሞሌው ላይ 🔒 በመጫን ፈቃድ ይስጡ ወይም ከላይ ሰፈር ይምረጡ።',
          );
        } else if (err.code === 2) {
          setMapNotice(
            language === 'en'
              ? 'Phone GPS is turned off. Please turn on "Location" in Android swipe-down settings, or pick a neighborhood above.'
              : 'የስልክዎ GPS ጠፍቷል። በስልክዎ ፈጣን ቅንብሮች ውስጥ Location ያብሩ ወይም ከላይ ሰፈር ይምረጡ።',
          );
        } else {
          setMapNotice(
            language === 'en'
              ? 'GPS request timed out. Search your neighborhood or tap a zone chip above.'
              : 'የGPS ጥያቄ ጊዜው አልቋል። እባክዎ ከላይ ሰፈር ይምረጡ።',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const distanceKm = computeDistanceKm(originCoords, pinCoords);
  const feeEtb = estimateAddisDeliveryFee(distanceKm);

  const buildGoogleMapsUrl = (coords: DeliveryCoordinates) =>
    `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <AddisZoneFallback
        language={language}
        mode={mode}
        enableProxySearch
        onLocationChange={onLocationChange}
        onActivateBranchLocation={onActivateBranchLocation}
      />
    );
  }

  const query = searchText.trim().toLowerCase();
  const localMatches =
    query.length >= 1
      ? ADDIS_NEIGHBORHOOD_SUGGESTIONS.filter(
          (item) =>
            item.name.toLowerCase().includes(query) ||
            item.nameAm.includes(searchText.trim()) ||
            item.subcity.toLowerCase().includes(query),
        ).slice(0, 6)
      : [];

  const handleSelectLocalMatch = (
    item: (typeof ADDIS_NEIGHBORHOOD_SUGGESTIONS)[number],
  ) => {
    const chosenName = language === 'am' ? item.nameAm : item.name;
    const fullAddress = `${chosenName}, ${item.subcity}, Addis Ababa`;
    setPinCoords(item.coords);
    setIsMapExpanded(true);
    if (map) {
      map.panTo(item.coords);
      map.setZoom(15);
    }
    setZoneName(chosenName);
    emitLocation(fullAddress, item.coords, chosenName);
    setSearchText('');
    setDropdownOpen(false);
    setMapNotice(null);
    resetSession();
  };

  const handleSearchSubmit = async () => {
    const rawQuery = searchText.trim();
    const q = rawQuery.toLowerCase();
    if (!q) return;

    if (suggestions.length > 0) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }

    if (proxySuggestions.length > 0) {
      await handleSelectProxyPrediction(proxySuggestions[0]);
      return;
    }

    if (localMatches.length > 0) {
      handleSelectLocalMatch(localMatches[0]);
      return;
    }

    // Match against Addis Ababa zones & hubs
    const matchedZone = ADDIS_ZONES.find(
      (z) =>
        z.label.toLowerCase().includes(q) ||
        z.labelAm.toLowerCase().includes(q) ||
        q.includes(z.label.toLowerCase()) ||
        (q.length >= 4 && z.label.toLowerCase().startsWith(q.slice(0, 4))),
    );

    if (matchedZone) {
      const label = language === 'en' ? matchedZone.label : matchedZone.labelAm;
      setPinCoords(matchedZone.coords);
      setIsMapExpanded(true);
      map?.panTo(matchedZone.coords);
      map?.setZoom(15);
      setDropdownOpen(false);
      void reverseGeocodeCoords(matchedZone.coords, label);
      setSearchText('');
      resetSession();
      return;
    }

    if (rawQuery.length < 2) return;

    // One-shot server Places API (New) lookup + Place Details coordinate resolution
    setResolvingAddress(true);
    setMapNotice(null);
    try {
      const token = proxySessionTokenRef.current || createSessionTokenString();
      proxySessionTokenRef.current = token;
      const params = new URLSearchParams({
        input: rawQuery,
        language: language === 'am' ? 'am' : 'en',
        sessionToken: token,
      });
      const res = await fetch(`/api/maps/places-autocomplete?${params.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        predictions?: Array<{
          description?: string;
          place_id?: string;
          structured_formatting?: { main_text?: string; secondary_text?: string };
        }>;
        quotaExceeded?: boolean;
      };
      if (res.status === 429 || data?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setMapNotice(
          language === 'en'
            ? 'Google Maps Places quota reached. Tap the map or pick a zone above.'
            : 'የGoogle Maps ኮታ ሞልቷል። ካርታውን ይንኩ ወይም ከላይ ሰፈር ይምረጡ።',
        );
        return;
      }
      const first = Array.isArray(data?.predictions) ? data.predictions[0] : undefined;
      if (first?.place_id) {
        await handleSelectProxyPrediction({
          description: String(first.description ?? rawQuery),
          placeId: String(first.place_id),
          mainText: String(first.structured_formatting?.main_text ?? first.description ?? rawQuery),
          secondaryText: String(first.structured_formatting?.secondary_text ?? ''),
        });
        return;
      }
      setMapNotice(
        language === 'en'
          ? 'No matching places found. Try adding "Addis Ababa" or tap the map directly.'
          : 'ተዛማጅ ቦታ አልተገኘም። "Addis Ababa" ብለው ይጨምሩ ወይም በካርታው ላይ ይንኩ።',
      );
    } catch {
      setMapNotice(
        language === 'en'
          ? 'Place search failed. Tap the map directly or select a zone above.'
          : 'የቦታ ፍለጋው አልተሳካም። በካርታው ላይ ይንኩ።',
      );
    } finally {
      setResolvingAddress(false);
    }
  };

  const hasDropdownContent =
    dropdownOpen &&
    searchText.trim().length >= 1 &&
    (localMatches.length > 0 ||
      suggestions.length > 0 ||
      proxySuggestions.length > 0 ||
      isLoading ||
      Boolean(autocompleteError) ||
      searchText.trim().length >= 2);

  return (
    <div className="space-y-2.5">
      {!hideSearchControls && (
        <>
          {/* Search Box */}
          <div className="relative" ref={searchContainerRef}>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
        <input
          type="text"
          value={searchText}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setSearchText(e.target.value);
            setDropdownOpen(true);
            setMapNotice(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleSearchSubmit();
            } else if (e.key === 'Escape') {
              setDropdownOpen(false);
            }
          }}
          placeholder={
            mode === 'branch'
              ? language === 'en'
                ? 'Search & pin exact shop address on Google Maps (press Enter)…'
                : 'የሱቁን ትክክኛ አድራሻ በGoogle Maps ይፈልጉ (Enter ይጫኑ)…'
              : language === 'en'
                ? 'Search Addis neighborhood, building, or street…'
                : 'በአዲስ አበባ ሰፈር፣ ሕንፃ ወይም መንገድ ይፈልጉ…'
          }
          className="min-h-[40px] w-full rounded-[2px] border border-[#E5E7EB] bg-white pr-9 pl-9 text-xs text-charcoal placeholder:text-[#71717A] focus:border-charcoal focus:outline-none"
        />

        {searchText && (
          <button
            type="button"
            onClick={() => {
              setSearchText('');
              setDropdownOpen(false);
              setMapNotice(null);
              resetSession();
            }}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[#71717A] hover:text-charcoal"
            aria-label={language === 'en' ? 'Clear search' : 'ፍለጋውን አጽዳ'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {hasDropdownContent && (
          <div className="absolute right-0 left-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-[2px] border border-[#E5E7EB] bg-white shadow-xl">
            {/* Instant Addis Ababa Neighborhood & Landmark Matches */}
            {localMatches.length > 0 && (
              <div>
                <div className="border-b border-[#F4F4F5] bg-[#FAF8F5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  {language === 'en'
                    ? 'Addis Ababa Neighborhoods & Landmarks'
                    : 'የአዲስ አበባ ሰፈሮች እና ማዕከላት'}
                </div>
                {localMatches.map((item) => (
                  <button
                    key={`${item.name}-${item.subcity}`}
                    type="button"
                    onClick={() => handleSelectLocalMatch(item)}
                    className="flex w-full items-center justify-between border-b border-[#F4F4F5] px-3.5 py-2.5 text-left text-xs text-charcoal transition-colors hover:bg-accent-soft/30"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
                      <span className="font-medium">
                        {language === 'am' ? item.nameAm : item.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded bg-background px-1.5 py-0.5 text-[10px] text-[#52525B]">
                      {item.subcity}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Google Places Live JS Predictions */}
            {suggestions.length > 0 && (
              <div>
                <div className="border-b border-[#F4F4F5] bg-[#FAF8F5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  {language === 'en' ? 'Google Maps Addresses' : 'የGoogle Maps አድራሻዎች'}
                </div>
                {suggestions.map((suggestion, idx) => (
                  <button
                    key={`${suggestion.placePrediction?.placeId ?? idx}`}
                    type="button"
                    onClick={() => void handleSelectSuggestion(suggestion)}
                    className="flex w-full items-start gap-2 border-b border-[#F4F4F5] px-3.5 py-2.5 text-left text-xs text-charcoal last:border-b-0 hover:bg-background"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-strong" />
                    <span>{suggestion.placePrediction?.text.text}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Server Proxy Places (New) Fallback Predictions */}
            {suggestions.length === 0 && proxySuggestions.length > 0 && (
              <div>
                <div className="border-b border-[#F4F4F5] bg-[#FAF8F5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  {language === 'en' ? 'Google Maps Addresses' : 'የGoogle Maps አድራሻዎች'}
                </div>
                {proxySuggestions.map((item, idx) => (
                  <button
                    key={`${item.placeId || item.description}-${idx}`}
                    type="button"
                    onClick={() => void handleSelectProxyPrediction(item)}
                    className="flex w-full items-start gap-2 border-b border-[#F4F4F5] px-3.5 py-2.5 text-left text-xs text-charcoal last:border-b-0 hover:bg-background"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-strong" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.mainText || item.description}</p>
                      {item.secondaryText && (
                        <p className="truncate text-[11px] text-[#71717A]">
                          {item.secondaryText}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {isLoading &&
              suggestions.length === 0 &&
              proxySuggestions.length === 0 && (
                <div className="px-3.5 py-2.5 text-xs text-[#52525B]">
                  {language === 'en' ? 'Searching places…' : 'ቦታዎችን በመፈለግ ላይ…'}
                </div>
              )}

            {!isLoading && autocompleteError && suggestions.length === 0 && proxySuggestions.length === 0 && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 border-t border-[#F4F4F5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B42318]"
              >
                <span>
                  {quotaExceeded
                    ? language === 'en'
                      ? 'Google Maps Places quota reached. Tap the map or select a zone.'
                      : 'የGoogle Maps ኮታ ሞልቷል። ካርታውን ይንኩ ወይም ሰፈር ይምረጡ።'
                    : language === 'en'
                      ? 'Place search could not complete.'
                      : 'የቦታ ፍለጋው አልተሳካም።'}
                </span>
                {!quotaExceeded && (
                  <button
                    type="button"
                    onClick={retry}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:text-charcoal"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{language === 'en' ? 'Retry' : 'እንደገና'}</span>
                  </button>
                )}
              </div>
            )}

            {!isLoading &&
              !autocompleteError &&
              localMatches.length === 0 &&
              suggestions.length === 0 &&
              proxySuggestions.length === 0 &&
              searchText.trim().length >= 2 && (
                <div className="px-3.5 py-2.5 text-xs text-[#71717A]">
                  {language === 'en'
                    ? 'No matching places found — try adding "Addis Ababa" or tap the map below.'
                    : 'ተዛማጅ ቦታ አልተገኘም — "Addis Ababa" ብለው ይሞክሩ ወይም ካርታውን ይንኩ።'}
                </div>
              )}
          </div>
        )}
      </div>

      {/* Quick Addis Ababa hubs + single GPS button */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleUseCurrentGps}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-[2px] bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-accent-strong"
        >
          <LocateFixed className="h-3 w-3" />
          <span>{language === 'en' ? 'Use GPS' : 'GPS ተጠቀም'}</span>
        </button>

        {ADDIS_ZONES.map((hub) => (
          <button
            key={hub.label}
            type="button"
            onClick={() => {
              setPinCoords(hub.coords);
              setIsMapExpanded(true);
              map?.panTo(hub.coords);
              map?.setZoom(14);
              void reverseGeocodeCoords(
                hub.coords,
                language === 'en' ? hub.label : hub.labelAm,
              );
            }}
            className="min-h-[30px] rounded-[2px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-charcoal hover:border-accent-strong"
          >
            {language === 'en' ? hub.label : hub.labelAm}
          </button>
        ))}
      </div>

      {/* Map Expand / Collapse Toggle (hidden when already controlled by Checkout) */}
      {!hideSearchControls && (
        <button
          type="button"
          onClick={() => setIsMapExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-charcoal transition-colors hover:border-accent-strong"
        >
          <span className="flex min-w-0 items-center gap-2 text-left">
            <MapPin className="h-4 w-4 shrink-0 text-accent-strong" />
            <span className="truncate">
              {isMapExpanded
                ? language === 'en'
                  ? 'Interactive Map (Tap map or drag pin to fine-tune)'
                  : 'ካርታ (ቦታውን ለማስተካከል ካርታውን ይንኩ ወይም ፒኑን ይጎትቱ)'
                : language === 'en'
                  ? 'Show Interactive Map & Satellite View'
                  : 'ካርታ እና ሳተላይት አሳይ'}
            </span>
          </span>
          <span className="ml-2 flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-accent-strong">
            {isMapExpanded ? (
              <>
                <span>{language === 'en' ? 'Hide Map' : 'ካርታ ደብቅ'}</span>
                <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                <span>{language === 'en' ? 'Show Map' : 'ካርታ አሳይ'}</span>
                <ChevronDown className="h-4 w-4" />
              </>
            )}
          </span>
        </button>
      )}
        </>
      )}

      {/* Interactive Map (Open by default) */}
      {(hideSearchControls || isMapExpanded) && (
        <div className="relative h-[260px] w-full overflow-hidden rounded-[2px] border border-[#E5E7EB]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={focusCoords ?? originCoords}
            defaultZoom={mode === 'branch' ? 15 : 13}
            gestureHandling="greedy"
            disableDefaultUI={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            style={{ width: '100%', height: '100%' }}
          >
            {/* Belika Boutique Marker */}
            <AdvancedMarker
              position={originCoords}
              title="Belika Boutique (Megenagna · Genet Center)"
            >
              <Pin background="#24242C" borderColor="#FFFFFF" glyphColor="#F5A25A" />
            </AdvancedMarker>

            {/* Draggable Delivery / Branch Marker */}
            <AdvancedMarker
              position={pinCoords}
              draggable
              title={mode === 'branch' ? 'Shop Branch Pin' : 'Delivery Pin'}
              onDragEnd={(event) => {
                if (event.latLng) {
                  const next = { lat: event.latLng.lat(), lng: event.latLng.lng() };
                  setPinCoords(next);
                  void reverseGeocodeCoords(next);
                }
              }}
            >
              <Pin background="#D9741F" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          </GoogleMap>

          {resolvingAddress && (
            <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-[2px] border border-[#E5E7EB] bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-charcoal shadow-sm">
              {language === 'en' ? 'Resolving pin address…' : 'አድራሻውን በመለየት ላይ…'}
            </div>
          )}
        </div>
      )}

      {mapNotice && (
        <p className="rounded-[2px] border border-accent-border bg-accent-soft px-2.5 py-1.5 text-[11px] text-accent-strong">
          {mapNotice}
        </p>
      )}

      {mode === 'branch' ? (
        <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-background p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-semibold text-charcoal">
              {stagedAddress || address || 'Megenagna · Genet Commercial Center, 2nd Floor'}
            </p>
            <p className="font-mono text-[11px] text-[#52525B] tabular-nums">
              {pinCoords.lat.toFixed(5)}, {pinCoords.lng.toFixed(5)} · {zoneName}
            </p>
          </div>
          {onActivateBranchLocation && (
            <button
              type="button"
              onClick={() => {
                const resolved =
                  (stagedAddress || address || '').trim() ||
                  'Megenagna · Genet Commercial Center, 2nd Floor';
                onActivateBranchLocation({
                  address: resolved,
                  coords: pinCoords,
                  mapsUrl: buildGoogleMapsUrl(pinCoords),
                  zone: zoneName,
                });
                setBranchActivated(true);
              }}
              className={`min-h-[40px] w-full shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold text-white transition-colors sm:w-auto ${
                branchActivated
                  ? 'bg-success hover:bg-[#14532D]'
                  : 'bg-charcoal hover:bg-accent-strong'
              }`}
            >
              {branchActivated
                ? language === 'en'
                  ? 'Location Activated'
                  : 'ቦታው ተግብሯል'
                : language === 'en'
                  ? 'Activate this location'
                  : 'ይህን ቦታ አግብር'}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Distance & Fee Estimate Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-2 text-[11px]">
            <div className="flex items-center gap-1.5 text-[#52525B]">
              <Navigation className="h-3.5 w-3.5 text-accent-strong" />
              <span>
                {zoneName} · <strong className="text-charcoal tabular-nums">{distanceKm} km</strong>{' '}
                {language === 'en' ? `from ${shopDisplayLabel}` : `ከ${shopDisplayLabel}`}
              </span>
            </div>
            {hideSearchControls ? (
              <span className="font-medium text-[#52525B]">
                {language === 'en' ? 'Tap map or drag pin' : 'ካርታውን ይንኩ ወይም ፒኑን ይጎትቱ'}
              </span>
            ) : (
              <span className="font-bold text-charcoal tabular-nums">
                {language === 'en' ? `Est. courier: ETB ${feeEtb}` : `የማድረሻ ግምት፡ ${feeEtb} ብር`}
              </span>
            )}
          </div>
          {address && (
            <p className="text-[11px] text-[#52525B]">
              <strong className="text-charcoal">{language === 'en' ? 'Pinned:' : 'የተመረጠው:'}</strong> {address}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function DeliveryAddressMap({
  language,
  address,
  focusCoords,
  branchCoords,
  branchLabel,
  mode = 'delivery',
  hideSearchControls = false,
  onLocationChange,
  onActivateBranchLocation,
}: DeliveryAddressMapProps) {
  const envFallbackKey = isUsableGoogleMapsKey(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const [apiKey, setApiKey] = useState(envFallbackKey);
  const [loadingKey, setLoadingKey] = useState(!envFallbackKey);

  useEffect(() => {
    let active = true;
    fetch('/api/maps/config')
      .then((res) => res.json())
      .then((data) => {
        const serverKey = isUsableGoogleMapsKey(data?.apiKey);
        if (active && serverKey) {
          setApiKey(serverKey);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingKey(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loadingKey) {
    return (
      <div className="flex h-40 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white text-xs text-[#52525B]">
        {language === 'en' ? 'Loading Google Maps picker…' : 'Google Maps በመጫን ላይ…'}
      </div>
    );
  }

  if (!apiKey) {
    return (
      <AddisZoneFallback
        language={language}
        mode={mode}
        enableProxySearch={false}
        onLocationChange={onLocationChange}
        onActivateBranchLocation={onActivateBranchLocation}
      />
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={['places', 'marker']}
      language={language === 'am' ? 'am' : 'en'}
      region="ET"
    >
      <InteractiveDeliveryMapInner
        language={language}
        address={address}
        focusCoords={focusCoords}
        branchCoords={branchCoords}
        branchLabel={branchLabel}
        mode={mode}
        hideSearchControls={hideSearchControls}
        onLocationChange={onLocationChange}
        onActivateBranchLocation={onActivateBranchLocation}
      />
    </APIProvider>
  );
}

export default DeliveryAddressMap;
