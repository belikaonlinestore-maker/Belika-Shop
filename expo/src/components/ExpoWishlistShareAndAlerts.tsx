import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Language, PriceAlertRecord, Product } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { HUB_COLORS } from '../themeAndCopy';

type ShareState = {
  token: string;
  title: string;
  updatedAt: string;
} | null;

type ExpoWishlistShareAndAlertsProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
  products: Product[];
  onOpenProductId: (productId: string) => void;
  onOpenSharedToken: (token: string) => void;
};

export function extractWishlistTokenFromInput(raw: string): string {
  const trimmed = raw.trim();
  const qMatch = trimmed.match(/[?&]wishlist=([a-f0-9]{16,64})/i);
  if (qMatch) return qMatch[1];
  const pathMatch = trimmed.match(/wishlist\/([a-f0-9]{16,64})/i);
  if (pathMatch) return pathMatch[1];
  return trimmed.replace(/[^a-f0-9]/gi, '');
}

export function ExpoWishlistShareAndAlerts({
  apiBaseUrl,
  authToken,
  language,
  products,
  onOpenProductId,
  onOpenSharedToken,
}: ExpoWishlistShareAndAlertsProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [share, setShare] = useState<ShareState>(null);
  const [titleInput, setTitleInput] = useState('');
  const [alerts, setAlerts] = useState<PriceAlertRecord[]>([]);
  const [friendLinkInput, setFriendLinkInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const [shareRes, alertsRes] = await Promise.all([
        safeFetchJson<{ share?: ShareState }>(`${base}/api/customer/wishlist/share`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => ({ share: null })),
        safeFetchJson<{ alerts?: PriceAlertRecord[] }>(`${base}/api/customer/price-alerts`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => ({ alerts: [] })),
      ]);
      const s = shareRes?.share ?? null;
      setShare(s);
      if (s?.title && !titleInput) setTitleInput(s.title);
      setAlerts(Array.isArray(alertsRes?.alerts) ? alertsRes.alerts : []);
    } finally {
      setLoading(false);
    }
  }, [authToken, base]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const upsertShareLink = async (rotate = false) => {
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{ share?: ShareState }>(`${base}/api/customer/wishlist/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: titleInput.trim() || undefined,
          rotate,
        }),
      });
      if (res?.share) {
        setShare(res.share);
        setTitleInput(res.share.title);
        setFeedback(
          rotate
            ? isEn ? 'Share link rotated.' : 'አዲስ የማጋሪያ ሊንክ ተፈጥሯል።'
            : isEn ? 'Wishlist share link is active.' : 'የምኞት ዝርዝር ማጋሪያ ሊንክ ዝግጁ ነው።',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update share link.');
    } finally {
      setBusy(false);
    }
  };

  const revokeShareLink = async () => {
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await safeFetchJson(`${base}/api/customer/wishlist/share`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setShare(null);
      setFeedback(isEn ? 'Share link revoked.' : 'የማጋሪያ ሊንክ ተሰርዟል።');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not revoke share link.');
    } finally {
      setBusy(false);
    }
  };

  const removePriceAlert = async (productId: string) => {
    if (!authToken) return;
    try {
      const res = await safeFetchJson<{ alerts?: PriceAlertRecord[] }>(
        `${base}/api/customer/price-alerts/${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      if (Array.isArray(res?.alerts)) {
        setAlerts(res.alerts);
      } else {
        setAlerts((prev) => prev.filter((a) => a.productId !== productId));
      }
    } catch {
      // ignore
    }
  };

  const openFriendLink = () => {
    const token = extractWishlistTokenFromInput(friendLinkInput);
    if (!token || token.length < 16) {
      setErrorMsg(isEn ? 'Paste a valid Belika wishlist share link or token.' : 'ትክክለኛ የምኞት ዝርዝር ሊንክ ያስገቡ።');
      return;
    }
    setErrorMsg(null);
    onOpenSharedToken(token);
  };

  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 9, padding: 8, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ fontSize: 11, color: '#B91C1C', fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {feedback && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 9, padding: 8, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ fontSize: 11, color: '#1F7A4D', fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {/* Share My Wishlist (signed-in) */}
      {authToken && (
        <View
          style={{
            backgroundColor: HUB_COLORS.card,
            borderWidth: 1,
            borderColor: HUB_COLORS.border,
            borderRadius: 12,
            padding: 12,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: HUB_COLORS.ink }}>
              {isEn ? 'Share Wishlist Link' : 'የምኞት ዝርዝርዎን ያጋሩ'}
            </Text>
            {loading && <ActivityIndicator size="small" color={HUB_COLORS.wine} />}
          </View>

          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder={isEn ? 'Wishlist title (e.g. Meskel Outfit Ideas)' : 'የዝርዝሩ ስም…'}
            placeholderTextColor="#71717A"
            style={{
              borderWidth: 1,
              borderColor: '#E4E4E7',
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 7,
              fontSize: 12,
              color: '#24242C',
              backgroundColor: '#FAF8F5',
            }}
          />

          {share ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, color: '#1F7A4D', fontWeight: '700' }}>
                ✓ {isEn ? 'Active token:' : 'ንቁ ኮድ፡'} {share.token.slice(0, 12)}…
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                <TouchableOpacity
                  onPress={() =>
                    void Share.share({
                      message: `${share.title} — Open in Belika Store: ${base}/?wishlist=${share.token} (App link: belika://wishlist/${share.token})`,
                    })
                  }
                  style={{
                    backgroundColor: '#24242C',
                    borderRadius: 8,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                    {isEn ? 'Share Link' : 'ሊንክ አጋራ'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => onOpenSharedToken(share.token)}
                  style={{
                    borderWidth: 1,
                    borderColor: '#24242C',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                  }}
                >
                  <Text style={{ color: '#24242C', fontSize: 11, fontWeight: '700' }}>
                    {isEn ? 'Preview' : 'ቅድመ እይታ'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => void upsertShareLink(true)}
                  style={{
                    borderWidth: 1,
                    borderColor: '#D9741F',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                  }}
                >
                  <Text style={{ color: '#D9741F', fontSize: 11, fontWeight: '700' }}>
                    {isEn ? 'Rotate' : 'ቀይር'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => void revokeShareLink()}
                  style={{
                    borderWidth: 1,
                    borderColor: '#FECACA',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                  }}
                >
                  <Text style={{ color: '#B91C1C', fontSize: 11, fontWeight: '700' }}>
                    {isEn ? 'Revoke' : 'ሰርዝ'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              disabled={busy}
              onPress={() => void upsertShareLink(false)}
              style={{
                backgroundColor: '#24242C',
                borderRadius: 8,
                paddingVertical: 9,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>
                {busy
                  ? isEn ? 'Generating Link…' : 'ሊንክ በመፍጠር ላይ…'
                  : isEn ? 'Create Shareable Wishlist Link' : 'የሚጋራ ሊንክ ፍጠር'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Open Shared Wishlist by Link / Code */}
      <View
        style={{
          backgroundColor: HUB_COLORS.card,
          borderWidth: 1,
          borderColor: HUB_COLORS.border,
          borderRadius: 12,
          padding: 12,
          gap: 7,
        }}
      >
        <Text style={{ fontSize: 12.5, fontWeight: '800', color: HUB_COLORS.ink }}>
          {isEn ? 'Open Friend’s Shared Wishlist' : 'የጓደኛ የምኞት ዝርዝር ይክፈቱ'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
          <TextInput
            value={friendLinkInput}
            onChangeText={setFriendLinkInput}
            placeholder={isEn ? 'Paste link or token…' : 'ሊንክ ወይም ኮድ ያስገቡ…'}
            placeholderTextColor="#71717A"
            autoCapitalize="none"
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: '#E4E4E7',
              borderRadius: 8,
              paddingHorizontal: 9,
              paddingVertical: 7,
              fontSize: 11.5,
              color: '#24242C',
              backgroundColor: '#FAF8F5',
            }}
          />
          <TouchableOpacity
            onPress={openFriendLink}
            style={{
              backgroundColor: '#D9741F',
              borderRadius: 8,
              paddingHorizontal: 11,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
              {isEn ? 'Open' : 'ክፈት'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Price Drop Alerts */}
      {authToken && (
        <View
          style={{
            backgroundColor: HUB_COLORS.card,
            borderWidth: 1,
            borderColor: HUB_COLORS.border,
            borderRadius: 12,
            padding: 12,
            gap: 7,
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '800', color: HUB_COLORS.ink }}>
            {isEn ? 'Price Drop Alerts' : 'የዋጋ ቅናሽ ማንቂያዎች'} ({alerts.length})
          </Text>
          {alerts.length === 0 ? (
            <Text style={{ fontSize: 11, color: HUB_COLORS.muted }}>
              {isEn
                ? 'Tap “Watch Price Drop” inside any product page to track price reductions.'
                : 'የዋጋ ቅናሽ ለመከታተል በምርት ገጽ ውስጥ "የዋጋ ቅናሽ ተከታተል" የሚለውን ይጫኑ።'}
            </Text>
          ) : (
            alerts.map((al) => {
              const prod = products.find((p) => p.id === al.productId);
              const dropped = prod && prod.price < al.baselinePrice;
              return (
                <View
                  key={`pa-${al.id}`}
                  style={{
                    borderRadius: 9,
                    borderWidth: 1,
                    borderColor: dropped ? '#BBF7D0' : HUB_COLORS.border,
                    backgroundColor: dropped ? '#ECFDF5' : '#FAF8F5',
                    padding: 9,
                    gap: 4,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '800', color: HUB_COLORS.ink, flex: 1 }}>
                      {prod ? (isEn ? prod.name : prod.nameAm || prod.name) : al.productId}
                    </Text>
                    {dropped && (
                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#1F7A4D' }}>
                        {isEn ? 'PRICE DROPPED' : 'ዋጋ ቀንሷል'}
                      </Text>
                    )}
                  </View>
                  <Text style={{ fontSize: 11, color: HUB_COLORS.muted }}>
                    {isEn ? 'Tracked at' : 'የተያዘ ዋጋ፡'} ETB {al.baselinePrice.toLocaleString('en-US')}
                    {prod ? ` · Now ETB ${prod.price.toLocaleString('en-US')}` : ''}
                    {al.targetPrice ? ` · Target ≤ ETB ${al.targetPrice.toLocaleString('en-US')}` : ''}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                    {prod && (
                      <TouchableOpacity
                        onPress={() => onOpenProductId(prod.id)}
                        style={{
                          backgroundColor: '#24242C',
                          borderRadius: 7,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' }}>
                          {isEn ? 'View Item' : 'እይ'}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => void removePriceAlert(al.productId)}
                      style={{
                        borderWidth: 1,
                        borderColor: '#E4E4E7',
                        borderRadius: 7,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                    >
                      <Text style={{ color: '#52525B', fontSize: 10.5, fontWeight: '700' }}>
                        {isEn ? 'Stop Watching' : 'አቁም'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}
