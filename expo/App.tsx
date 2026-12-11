import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

SplashScreen.preventAutoHideAsync().catch(() => {});
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

type AppLang = 'en' | 'am';

interface ErrorDetails {
  code?: number;
  message?: string;
}

interface WebViewNavRequest {
  url: string;
  isTopFrame?: boolean;
}

const BRAND = {
  charcoal: '#24242C',
  orange: '#F5A25A',
  strongOrange: '#D9741F',
  background: '#FAF8F5',
  surface: '#FFFFFF',
  border: '#ECE8E2',
  muted: '#575763',
  success: '#1F7A4D',
  successSoft: '#EAF5EF',
  danger: '#B42318',
} as const;

const PRODUCTION_URL = 'https://belikaonlinestore.ai.studio';
const SHARED_PREVIEW_URL =
  'https://ais-pre-koeh254wp46rbpjoh4mhdn-700550986313.europe-west3.run.app';
const DEV_PREVIEW_URL =
  'https://ais-dev-koeh254wp46rbpjoh4mhdn-700550986313.europe-west3.run.app';
const LOCAL_LAN_EXAMPLE = 'http://10.34.200.137:3000';

const STORAGE_KEY_URL = 'belika:webview:store_url';
const STORAGE_KEY_LANG = 'belika:webview:lang';

const LOGO_TRANSPARENT = require('./assets/logo.png');

const EXTERNAL_SCHEMES = new Set([
  'tel:',
  'mailto:',
  'sms:',
  'geo:',
  'tg:',
  'whatsapp:',
]);

const BLOCKED_SCHEMES = new Set(['javascript:', 'vbscript:', 'file:']);

const EXTERNAL_DOMAINS = [
  't.me',
  'telegram.me',
  'telegram.dog',
  'tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'wa.me',
  'api.whatsapp.com',
  'chat.whatsapp.com',
  'web.whatsapp.com',
  'maps.google.com',
  'maps.app.goo.gl',
  'maps.apple.com',
];

const COPY: Record<
  AppLang,
  {
    loadingLabel: string;
    errorTitle: string;
    errorBody: string;
    reloadCta: string;
    pullHint: string;
    currentServer: string;
    switchServer: string;
    hideSwitcher: string;
    presetsLabel: string;
    presetProd: string;
    presetShared: string;
    presetDev: string;
    presetEnv: string;
    customLabel: string;
    connectCta: string;
    resetCta: string;
    invalidUrl: string;
    httpNotice: string;
    activeTag: string;
  }
> = {
  en: {
    loadingLabel: 'Loading Belika Store...',
    errorTitle: 'Unable to reach Belika Store',
    errorBody:
      'Check your internet connection or confirm the store server is running, then tap Reload.',
    reloadCta: 'Reload Store',
    pullHint: 'Or pull down to retry',
    currentServer: 'Server',
    switchServer: 'Switch server URL',
    hideSwitcher: 'Hide server switcher',
    presetsLabel: 'Saved presets',
    presetProd: 'Live Store (HTTPS)',
    presetShared: 'Shared Preview',
    presetDev: 'Dev Preview',
    presetEnv: 'Env Default',
    customLabel: 'Custom or local LAN URL',
    connectCta: 'Connect',
    resetCta: 'Reset default',
    invalidUrl: 'Enter a valid https:// or http:// URL (for example http://10.34.200.137:3000).',
    httpNotice: 'Local http:// works in Expo Go; release Android APKs require https://.',
    activeTag: 'Active',
  },
  am: {
    loadingLabel: 'ቤሊካ ሱቅን በመጫን ላይ...',
    errorTitle: 'ቤሊካ ሱቅን ማግኘት አልተቻለም',
    errorBody:
      'የኢንተርኔት ግንኙነትዎን ያረጋግጡ ወይም ሰርቨሩ እየሰራ መሆኑን ያረጋግጡና ዳግም ይጫኑ።',
    reloadCta: 'ሱቁን ዳግም ጫን',
    pullHint: 'ወይም ለመሞከር ወደ ታች ይጎትቱ',
    currentServer: 'ሰርቨር',
    switchServer: 'የሰርቨር አድራሻ ቀይር',
    hideSwitcher: 'መቀየሪያውን ደብቅ',
    presetsLabel: 'የተዘጋጁ አድራሻዎች',
    presetProd: 'ዋናው ሱቅ (HTTPS)',
    presetShared: 'የጋራ ቅድመ-ዕይታ',
    presetDev: 'የሙከራ ቅድመ-ዕይታ',
    presetEnv: 'ነባሪ (ENV)',
    customLabel: 'ብጁ ወይም የአካባቢ LAN አድራሻ',
    connectCta: 'አገናኝ',
    resetCta: 'ወደ ነባሪ መልስ',
    invalidUrl: 'ትክክለኛ https:// ወይም http:// አድራሻ ያስገቡ (ለምሳሌ http://10.34.200.137:3000)።',
    httpNotice: 'http:// በExpo Go ይሰራል፤ ለAPK ግን https:// ያስፈልጋል።',
    activeTag: 'ንቁ',
  },
};

function sanitizeStoreUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    if (parsed.pathname === '/' && !parsed.search && !parsed.hash) {
      return parsed.origin;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function hostMatchesDomain(hostname: string, domain: string): boolean {
  const cleanHost = hostname.toLowerCase();
  const cleanDomain = domain.toLowerCase();
  return cleanHost === cleanDomain || cleanHost.endsWith(`.${cleanDomain}`);
}

function isExternalWebLink(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  if (EXTERNAL_DOMAINS.some((domain) => hostMatchesDomain(host, domain))) {
    return true;
  }
  if (
    (host === 'google.com' || host === 'www.google.com') &&
    (parsed.pathname === '/maps' || parsed.pathname.startsWith('/maps/'))
  ) {
    return true;
  }
  if (host === 'goo.gl' && parsed.pathname.startsWith('/maps')) {
    return true;
  }
  return false;
}

function openExternalSafely(url: string): void {
  Linking.openURL(url).catch(() => {
    // Ignore when no installed app handles the URI scheme on this device
  });
}

function isAiStudioGateUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === 'ai.studio' ||
      host.endsWith('.ai.studio') ||
      (host.startsWith('ais-') && host.endsWith('.run.app'))
    );
  } catch {
    return false;
  }
}

const ENV_WEB_URL = sanitizeStoreUrl(process.env.EXPO_PUBLIC_WEB_URL);
const DEFAULT_WEB_URL = ENV_WEB_URL || SHARED_PREVIEW_URL;

export default function App() {
  const webViewRef = useRef<any>(null);

  const [hydrated, setHydrated] = useState(false);
  const [activeUrl, setActiveUrl] = useState<string>(DEFAULT_WEB_URL);
  const [draftUrl, setDraftUrl] = useState<string>(DEFAULT_WEB_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [showSwitcher, setShowSwitcher] = useState(false);

  const [lang, setLang] = useState<AppLang>('en');
  const [canGoBack, setCanGoBack] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [errorState, setErrorState] = useState<ErrorDetails | null>(null);

  const t = COPY[lang];

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedUrl, savedLang] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY_URL),
          AsyncStorage.getItem(STORAGE_KEY_LANG),
        ]);
        if (!mounted) return;
        const validSaved = sanitizeStoreUrl(savedUrl);
        if (validSaved && !isAiStudioGateUrl(validSaved)) {
          setActiveUrl(validSaved);
          setDraftUrl(validSaved);
        }
        if (savedLang === 'en' || savedLang === 'am') {
          setLang(savedLang);
        }
      } catch {
        // Proceed with defaults if storage is unavailable
      } finally {
        if (mounted) {
          setHydrated(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!errorState && canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack, errorState]);

  const presets = useMemo(() => {
    const items: Array<{ label: string; url: string }> = [
      { label: t.presetProd, url: PRODUCTION_URL },
      { label: t.presetShared, url: SHARED_PREVIEW_URL },
      { label: t.presetDev, url: DEV_PREVIEW_URL },
    ];
    if (ENV_WEB_URL && !items.some((item) => item.url === ENV_WEB_URL)) {
      items.unshift({ label: t.presetEnv, url: ENV_WEB_URL });
    }
    return items;
  }, [t.presetDev, t.presetEnv, t.presetProd, t.presetShared]);

  const toggleLanguage = useCallback((next: AppLang) => {
    setLang(next);
    setUrlError(null);
    AsyncStorage.setItem(STORAGE_KEY_LANG, next).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setIsLoading(false), 3500);
    return () => clearTimeout(timer);
  }, [isLoading, reloadKey]);

  const triggerReload = useCallback((nextUrl?: string) => {
    if (nextUrl) {
      setActiveUrl(nextUrl);
      setDraftUrl(nextUrl);
    }
    setUrlError(null);
    setErrorState(null);
    setCanGoBack(false);
    setIsLoading(true);
    setReloadKey((prev) => prev + 1);
  }, []);

  const applyStoreUrl = useCallback(
    (candidate: string) => {
      const normalized = sanitizeStoreUrl(candidate);
      if (!normalized) {
        setUrlError(t.invalidUrl);
        return;
      }
      if (normalized === DEFAULT_WEB_URL) {
        AsyncStorage.removeItem(STORAGE_KEY_URL).catch(() => {});
      } else {
        AsyncStorage.setItem(STORAGE_KEY_URL, normalized).catch(() => {});
      }
      setShowSwitcher(false);
      triggerReload(normalized);
    },
    [t.invalidUrl, triggerReload],
  );

  const resetToDefault = useCallback(() => {
    AsyncStorage.removeItem(STORAGE_KEY_URL).catch(() => {});
    setShowSwitcher(false);
    triggerReload(DEFAULT_WEB_URL);
  }, [triggerReload]);

  const handleShouldStartLoad = useCallback((request: WebViewNavRequest): boolean => {
    const rawUrl = (request.url || '').trim();
    if (!rawUrl || rawUrl === 'about:blank' || rawUrl.startsWith('blob:')) {
      return true;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return false;
    }

    const protocol = parsed.protocol.toLowerCase();

    if (BLOCKED_SCHEMES.has(protocol)) {
      return false;
    }

    if (EXTERNAL_SCHEMES.has(protocol)) {
      openExternalSafely(rawUrl);
      return false;
    }

    if (protocol === 'http:' || protocol === 'https:') {
      if (request.isTopFrame !== false && isAiStudioGateUrl(rawUrl)) {
        setIsLoading(false);
        setShowSwitcher(true);
        setErrorState({ message: t.invalidUrl });
        return false;
      }
      if (request.isTopFrame !== false && isExternalWebLink(parsed)) {
        openExternalSafely(rawUrl);
        return false;
      }
      return true;
    }

    // Reject unknown schemes rather than letting WebView fail with ERR_UNKNOWN_URL_SCHEME
    return false;
  }, []);

  useEffect(() => {
    const onUrl = (raw: string | null) => {
      if (!raw || !raw.toLowerCase().startsWith('belika://')) return;
      const p = raw.replace(/^belika:\/\//i, '').replace(/^\/+/, '');
      const b = (activeUrl || DEFAULT_WEB_URL).replace(/\/+$/, '');
      triggerReload(p ? `${b}/${p}` : b);
    };
    Linking.getInitialURL().then(onUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (ev) => onUrl(ev.url));
    return () => sub.remove();
  }, [activeUrl, triggerReload]);

  const isDraftPlainHttp = draftUrl.trim().toLowerCase().startsWith('http://');

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style="dark" />

        {!hydrated ? (
          <View style={styles.loaderOverlay}>
            <Image source={LOGO_TRANSPARENT} style={styles.logo} resizeMode="contain" />
            <ActivityIndicator size="large" color={BRAND.strongOrange} style={styles.spinner} />
          </View>
        ) : errorState ? (
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.errorScroll}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={false}
                  tintColor={BRAND.strongOrange}
                  colors={[BRAND.strongOrange]}
                  onRefresh={() => triggerReload()}
                />
              }
            >
              <View style={styles.errorCard}>
                <View style={styles.accentBar} />

                <View style={styles.cardHeaderRow}>
                  <Image source={LOGO_TRANSPARENT} style={styles.errorLogo} resizeMode="contain" />
                  <View style={styles.langToggle} accessibilityRole="tablist">
                    <TouchableOpacity
                      style={[styles.langBtn, lang === 'en' && styles.langBtnActive]}
                      onPress={() => toggleLanguage('en')}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: lang === 'en' }}
                    >
                      <Text style={[styles.langText, lang === 'en' && styles.langTextActive]}>
                        EN
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.langBtn, lang === 'am' && styles.langBtnActive]}
                      onPress={() => toggleLanguage('am')}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: lang === 'am' }}
                    >
                      <Text style={[styles.langText, lang === 'am' && styles.langTextActive]}>
                        አማ
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.errorTitle}>{t.errorTitle}</Text>
                <Text style={styles.errorBody}>{t.errorBody}</Text>

                {(errorState.code || errorState.message) && (
                  <View style={styles.detailBox}>
                    <Text style={styles.detailText} numberOfLines={2}>
                      {errorState.code ? `HTTP ${errorState.code}` : ''}
                      {errorState.code && errorState.message ? ' · ' : ''}
                      {errorState.message || ''}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.reloadBtn}
                  activeOpacity={0.85}
                  onPress={() => triggerReload()}
                >
                  <Text style={styles.reloadBtnText}>{t.reloadCta}</Text>
                </TouchableOpacity>

                <Text style={styles.pullHint}>{t.pullHint}</Text>

                <View style={styles.divider} />

                <View style={styles.serverSummaryRow}>
                  <Text style={styles.serverLabel}>{t.currentServer}</Text>
                  <Text style={styles.serverUrlText} numberOfLines={1} ellipsizeMode="middle">
                    {activeUrl}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.switcherToggleBtn}
                  activeOpacity={0.75}
                  onPress={() => {
                    setUrlError(null);
                    setShowSwitcher((prev) => !prev);
                  }}
                >
                  <Text style={styles.switcherToggleText}>
                    {showSwitcher ? t.hideSwitcher : t.switchServer}
                  </Text>
                </TouchableOpacity>

                {showSwitcher && (
                  <View style={styles.switcherPanel}>
                    <Text style={styles.sectionLabel}>{t.presetsLabel}</Text>
                    {presets.map((preset) => {
                      const isActive = preset.url === activeUrl;
                      return (
                        <TouchableOpacity
                          key={preset.url}
                          style={[styles.presetRow, isActive && styles.presetRowActive]}
                          activeOpacity={0.8}
                          onPress={() => applyStoreUrl(preset.url)}
                        >
                          <View style={styles.presetTextWrap}>
                            <Text style={styles.presetTitle}>{preset.label}</Text>
                            <Text
                              style={styles.presetUrl}
                              numberOfLines={1}
                              ellipsizeMode="middle"
                            >
                              {preset.url}
                            </Text>
                          </View>
                          {isActive && (
                            <View style={styles.activeBadge}>
                              <Text style={styles.activeBadgeText}>{t.activeTag}</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}

                    <Text style={[styles.sectionLabel, styles.customLabelSpacing]}>
                      {t.customLabel}
                    </Text>
                    <TextInput
                      style={styles.urlInput}
                      value={draftUrl}
                      onChangeText={(text) => {
                        setDraftUrl(text);
                        if (urlError) setUrlError(null);
                      }}
                      placeholder={LOCAL_LAN_EXAMPLE}
                      placeholderTextColor="#8B8B96"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      returnKeyType="go"
                      onSubmitEditing={() => applyStoreUrl(draftUrl)}
                    />

                    {urlError && <Text style={styles.urlErrorText}>{urlError}</Text>}
                    {!urlError && isDraftPlainHttp && (
                      <Text style={styles.httpNoticeText}>{t.httpNotice}</Text>
                    )}

                    <View style={styles.switcherActions}>
                      <TouchableOpacity
                        style={styles.connectBtn}
                        activeOpacity={0.85}
                        onPress={() => applyStoreUrl(draftUrl)}
                      >
                        <Text style={styles.connectBtnText}>{t.connectCta}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.resetBtn}
                        activeOpacity={0.8}
                        onPress={resetToDefault}
                      >
                        <Text style={styles.resetBtnText}>{t.resetCta}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        ) : (
          <View style={styles.flex}>
            <WebView
              key={`${activeUrl}::${reloadKey}`}
              ref={webViewRef}
              source={{ uri: activeUrl }}
              style={styles.webview}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              cacheEnabled
              allowFileAccess
              allowFileAccessFromFileURLs
              allowUniversalAccessFromFileURLs
              geolocationEnabled
              mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
              mediaPlaybackRequiresUserAction={false}
              allowsInlineMediaPlayback
              allowsBackForwardNavigationGestures
              pullToRefreshEnabled
              setBuiltInZoomControls={false}
              setDisplayZoomControls={false}
              scalesPageToFit={false}
              mixedContentMode="compatibility"
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              onNavigationStateChange={(nav: { canGoBack?: boolean; url?: string }) => {
                setCanGoBack(Boolean(nav.canGoBack));
                if (nav.url && isAiStudioGateUrl(nav.url)) {
                  webViewRef.current?.stopLoading?.();
                  setIsLoading(false);
                  setShowSwitcher(true);
                  setErrorState({ message: t.invalidUrl });
                }
              }}
              onLoadStart={() => setIsLoading(true)}
              onLoadEnd={() => setIsLoading(false)}
              onError={(event: { nativeEvent?: { description?: string; code?: number } }) => {
                setIsLoading(false);
                setErrorState({
                  message: event.nativeEvent?.description || undefined,
                });
              }}
              onHttpError={(event: {
                nativeEvent?: { statusCode?: number; description?: string; url?: string };
              }) => {
                const status = event.nativeEvent?.statusCode ?? 0;
                const failingUrl = event.nativeEvent?.url || '';
                const isMainStoreHost =
                  !failingUrl || failingUrl.startsWith(activeUrl);
                if (status >= 500 && isMainStoreHost) {
                  setIsLoading(false);
                  setErrorState({
                    code: status,
                    message: event.nativeEvent?.description || undefined,
                  });
                }
              }}
              onRenderProcessGone={() => {
                triggerReload();
              }}
              onContentProcessDidTerminate={() => {
                triggerReload();
              }}
            />

            {isLoading && (
              <View style={styles.loaderOverlay} pointerEvents="none">
                <Image source={LOGO_TRANSPARENT} style={styles.logo} resizeMode="contain" />
                <ActivityIndicator
                  size="large"
                  color={BRAND.strongOrange}
                  style={styles.spinner}
                />
                <Text style={styles.loadingText}>{t.loadingLabel}</Text>
              </View>
            )}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: BRAND.background,
  },
  webview: {
    flex: 1,
    backgroundColor: BRAND.background,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND.background,
    paddingHorizontal: 24,
  },
  logo: {
    width: 148,
    height: 52,
  },
  spinner: {
    marginTop: 18,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.charcoal,
  },
  errorScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  errorCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: BRAND.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.border,
    padding: 20,
    overflow: 'hidden',
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: BRAND.orange,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 16,
    gap: 8,
  },
  errorLogo: {
    width: 112,
    height: 36,
  },
  langToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 8,
    backgroundColor: BRAND.background,
    padding: 2,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  langBtnActive: {
    backgroundColor: BRAND.charcoal,
  },
  langText: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.charcoal,
  },
  langTextActive: {
    color: BRAND.surface,
  },
  errorTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: BRAND.charcoal,
    marginBottom: 8,
    lineHeight: 25,
  },
  errorBody: {
    fontSize: 14,
    lineHeight: 20,
    color: BRAND.muted,
    marginBottom: 16,
  },
  detailBox: {
    backgroundColor: BRAND.background,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 16,
  },
  detailText: {
    fontSize: 12,
    color: BRAND.muted,
  },
  reloadBtn: {
    backgroundColor: BRAND.strongOrange,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reloadBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND.surface,
  },
  pullHint: {
    fontSize: 12,
    color: BRAND.muted,
    textAlign: 'center',
    marginTop: 10,
  },
  divider: {
    height: 1,
    backgroundColor: BRAND.border,
    marginVertical: 16,
  },
  serverSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: BRAND.background,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  serverLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.charcoal,
  },
  serverUrlText: {
    flex: 1,
    fontSize: 12,
    color: BRAND.muted,
    textAlign: 'right',
  },
  switcherToggleBtn: {
    marginTop: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  switcherToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.strongOrange,
  },
  switcherPanel: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.border,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.charcoal,
    marginBottom: 8,
  },
  customLabelSpacing: {
    marginTop: 12,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 6,
    backgroundColor: BRAND.background,
  },
  presetRowActive: {
    borderColor: BRAND.success,
    backgroundColor: BRAND.successSoft,
  },
  presetTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  presetTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.charcoal,
  },
  presetUrl: {
    fontSize: 11,
    color: BRAND.muted,
    marginTop: 2,
  },
  activeBadge: {
    backgroundColor: BRAND.success,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: BRAND.surface,
  },
  urlInput: {
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 8,
    backgroundColor: BRAND.background,
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 13,
    color: BRAND.charcoal,
  },
  urlErrorText: {
    fontSize: 12,
    color: BRAND.danger,
    marginTop: 6,
  },
  httpNoticeText: {
    fontSize: 11,
    color: BRAND.muted,
    marginTop: 6,
  },
  switcherActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  connectBtn: {
    flex: 1,
    backgroundColor: BRAND.charcoal,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  connectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.surface,
  },
  resetBtn: {
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.charcoal,
  },
});
