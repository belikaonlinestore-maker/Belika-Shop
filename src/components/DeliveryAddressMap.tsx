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
import { ChevronDown, ChevronUp, LocateFixed, MapPin, Navigation, Search, X } from 'lucide-react';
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
  mode?: 'delivery' | 'branch';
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

function AddisZoneFallback({
  language,
  mode = 'delivery',
  onLocationChange,
  onActivateBranchLocation,
}: {
  language: Language;
  mode?: 'delivery' | 'branch';
  onLocationChange: (loc: SelectedDeliveryLocation) => void;
  onActivateBranchLocation?: (loc: {
    address: string;
    coords: DeliveryCoordinates;
    mapsUrl: string;
    zone?: string;
  }) => void;
}) {
  return (
    <div className="space-y-2 rounded-[2px] border border-[#E5E7EB] bg-background p-3 text-xs text-[#52525B]">
      <p className="font-semibold text-charcoal">
        {language === 'en'
          ? mode === 'branch'
            ? 'Interactive map unavailable — select an Addis Ababa hub to apply coordinates or enter your Google Maps link below:'
            : 'Interactive map unavailable — select an Addis Ababa delivery zone or enter your street address below:'
          : 'ካርታው አሁን አይገኝም — ከታች የአዲስ አበባ ሰፈር ይምረጡ ወይም አድራሻ ያስገቡ፡'}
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
              onClick={() => {
                onLocationChange({
                  address: hubAddress,
                  coords: hub.coords,
                  zone: language === 'en' ? hub.label : hub.labelAm,
                  distanceKm: dist,
                  estimatedFeeEtb: fee,
                });
                if (mode === 'branch' && onActivateBranchLocation) {
                  onActivateBranchLocation({
                    address: hubAddress,
                    coords: hub.coords,
                    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${hub.coords.lat.toFixed(6)},${hub.coords.lng.toFixed(6)}`,
                    zone: language === 'en' ? hub.label : hub.labelAm,
                  });
                }
              }}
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

function checkQuotaInError(err: unknown): boolean {
  const errObj = typeof err === 'object' && err !== null ? (err as { status?: unknown; code?: unknown; message?: unknown }) : null;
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

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: {
      input: string;
      includedRegionCodes?: string[];
      locationBias?: { center: DeliveryCoordinates; radius: number };
      sessionToken?: unknown;
    }) => Promise<{ suggestions?: PlacesAutocompleteSuggestion[] }>;
  };
}

function useAutocompleteSuggestions(
  inputString: string,
): {
  suggestions: PlacesAutocompleteSuggestion[];
  isLoading: boolean;
  resetSession: () => void;
} {
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<PlacesAutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = inputString.trim();
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    const requestKey = `places:${trimmed.toLowerCase()}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    let cancelled = false;
    let completed = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setIsLoading(true);

      const request = {
        input: trimmed,
        includedRegionCodes: ['et'],
        locationBias: {
          center: BELIKA_SHOP_COORDS,
          radius: 25000,
        },
        sessionToken: sessionTokenRef.current,
      };

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          checkQuotaInError(err);
          setSuggestions([]);
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, inputString]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, resetSession };
}

function InteractiveDeliveryMapInner({
  language,
  address,
  focusCoords,
  mode = 'delivery',
  onLocationChange,
  onActivateBranchLocation,
}: DeliveryAddressMapProps) {
  const loadingStatus = useApiLoadingStatus();
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [searchText, setSearchText] = useState('');
  const [pinCoords, setPinCoords] = useState<DeliveryCoordinates>(
    focusCoords ?? BELIKA_SHOP_COORDS,
  );
  const [zoneName, setZoneName] = useState('Megenagna');
  const [stagedAddress, setStagedAddress] = useState(address);
  const [branchActivated, setBranchActivated] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const lastFocusedRef = useRef<string>('');

  useEffect(() => {
    setStagedAddress(address);
  }, [address]);

  useEffect(() => {
    if (!focusCoords) return;
    const key = `${focusCoords.lat.toFixed(4)},${focusCoords.lng.toFixed(4)}`;
    if (lastFocusedRef.current === key) return;
    lastFocusedRef.current = key;
    setPinCoords(focusCoords);
    map?.panTo(focusCoords);
    map?.setZoom(mode === 'branch' ? 15 : 14);
  }, [focusCoords, map, mode]);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(searchText);

  const emitLocation = useCallback(
    (nextAddress: string, coords: DeliveryCoordinates, zone: string) => {
      setStagedAddress(nextAddress);
      setBranchActivated(false);
      const distanceKm = computeDistanceKm(BELIKA_SHOP_COORDS, coords);
      const estimatedFeeEtb = estimateAddisDeliveryFee(distanceKm);
      onLocationChange({
        address: nextAddress,
        coords,
        zone,
        distanceKm,
        estimatedFeeEtb,
      });
    },
    [onLocationChange],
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
        const data = await response.json();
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
      }
    } catch (err) {
      checkQuotaInError(err);
      setMapNotice(
        language === 'en'
          ? 'Could not load place details. Tap the map directly to place your delivery pin.'
          : 'የቦታውን ዝርዝር ማምጣት አልተቻለም። በካርታው ላይ በመንካት ቦታዎን ይምረጡ።',
      );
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

  const distanceKm = computeDistanceKm(BELIKA_SHOP_COORDS, pinCoords);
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
            item.nameAm.includes(query) ||
            item.subcity.toLowerCase().includes(query),
        ).slice(0, 6)
      : [];

  const handleSelectLocalMatch = (
    item: (typeof ADDIS_NEIGHBORHOOD_SUGGESTIONS)[number],
  ) => {
    const chosenName = language === 'am' ? item.nameAm : item.name;
    const fullAddress = `${chosenName}, ${item.subcity}, Addis Ababa`;
    setPinCoords(item.coords);
    if (map) {
      map.panTo(item.coords);
      map.setZoom(15);
    }
    setZoneName(chosenName);
    emitLocation(fullAddress, item.coords, chosenName);
    setSearchText('');
    resetSession();
  };

  const handleSearchSubmit = () => {
    const q = searchText.trim().toLowerCase();
    if (!q) return;

    if (localMatches.length > 0) {
      handleSelectLocalMatch(localMatches[0]);
      return;
    }

    // Check if there is an active Places suggestion
    if (suggestions.length > 0) {
      void handleSelectSuggestion(suggestions[0]);
      return;
    }

    // Match against Addis Ababa zones & hubs
    const matchedZone = ADDIS_ZONES.find(
      (z) =>
        z.label.toLowerCase().includes(q) ||
        z.labelAm.toLowerCase().includes(q) ||
        q.includes(z.label.toLowerCase()) ||
        q.includes(z.label.toLowerCase().slice(0, 5)),
    );

    if (matchedZone) {
      const label = language === 'en' ? matchedZone.label : matchedZone.labelAm;
      setPinCoords(matchedZone.coords);
      map?.panTo(matchedZone.coords);
      map?.setZoom(15);
      void reverseGeocodeCoords(matchedZone.coords, label);
      setSearchText('');
      resetSession();
      return;
    }

    // Search via server Places API (New) proxy endpoint
    fetch(`/api/maps/places-autocomplete?input=${encodeURIComponent(searchText.trim())}&language=${language}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (data?.predictions?.[0]?.description) {
          const zoneDesc = data.predictions[0].description;
          setZoneName(zoneDesc);
        }
      })
      .catch(() => {});
  };

  return (
    <div className="space-y-2.5">
      {/* Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearchSubmit();
            }
          }}
          placeholder={
            mode === 'branch'
              ? language === 'en'
                ? 'Search & pin exact shop address on Google Maps (press Enter)…'
                : 'የሱቁን ትክክለኛ አድራሻ በGoogle Maps ይፈልጉ (Enter ይጫኑ)…'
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
              resetSession();
            }}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[#71717A] hover:text-charcoal"
            aria-label={language === 'en' ? 'Clear search' : 'ፍለጋውን አጽዳ'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {(localMatches.length > 0 || isLoading || suggestions.length > 0) && searchText.trim().length >= 1 && (
          <div className="absolute right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-[2px] border border-[#E5E7EB] bg-white shadow-xl">
            {/* Instant Addis Ababa Neighborhood & Landmark Matches */}
            {localMatches.length > 0 && (
              <div>
                <div className="border-b border-[#F4F4F5] bg-[#FAF8F5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  {language === 'en' ? 'Addis Ababa Neighborhoods & Landmarks' : 'የአዲስ አበባ ሰፈሮች እና ማዕከላት'}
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

            {/* Google Places Live Predictions */}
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

            {isLoading && suggestions.length === 0 && localMatches.length === 0 && (
              <div className="px-3.5 py-2.5 text-xs text-[#52525B]">
                {language === 'en' ? 'Searching places…' : 'ቦታዎችን በመፈለግ ላይ…'}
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

      {/* Map Expand / Collapse Toggle (Hidden by default unless clicked) */}
      <button
        type="button"
        onClick={() => setIsMapExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-[2px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-charcoal transition-colors hover:border-accent-strong"
      >
        <span className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-accent-strong" />
          <span>
            {isMapExpanded
              ? language === 'en'
                ? 'Hide Interactive Map'
                : 'ካርታውን ደብቅ'
              : language === 'en'
                ? 'Expand Map & Satellite View (Pin & Fine-tune)'
                : 'ካርታ እና ሳተላይት ዘርጋ (ቦታውን በካርታ ለማስተካከል)'}
          </span>
        </span>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-accent-strong">
          {isMapExpanded ? (
            <>
              <span>{language === 'en' ? 'Collapse' : 'አሳንስ'}</span>
              <ChevronUp className="h-4 w-4" />
            </>
          ) : (
            <>
              <span>{language === 'en' ? 'Expand Map' : 'ካርታ ክፈት'}</span>
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </span>
      </button>

      {/* Interactive Map (Shown only when expanded) */}
      {isMapExpanded && (
        <div className="relative h-[240px] w-full overflow-hidden rounded-[2px] border border-[#E5E7EB]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={BELIKA_SHOP_COORDS}
            defaultZoom={13}
            gestureHandling="greedy"
            disableDefaultUI={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            style={{ width: '100%', height: '100%' }}
          >
            {/* Belika Boutique Marker */}
            <AdvancedMarker
              position={BELIKA_SHOP_COORDS}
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
                {language === 'en' ? 'from Megenagna shop' : 'ከመገናኛ ሱቅ'}
              </span>
            </div>
            <span className="font-bold text-charcoal tabular-nums">
              {language === 'en' ? `Est. courier: ETB ${feeEtb}` : `የማድረሻ ግምት፡ ${feeEtb} ብር`}
            </span>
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
  mode = 'delivery',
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
        mode={mode}
        onLocationChange={onLocationChange}
        onActivateBranchLocation={onActivateBranchLocation}
      />
    </APIProvider>
  );
}

export default DeliveryAddressMap;
