import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Language, LoyaltyAccountSummary } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { HUB_COLORS, hubFormatShortDate } from '../themeAndCopy';

type ExpoLoyaltyPanelProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
  onApplyVoucherCode?: (code: string) => void;
};

export function ExpoLoyaltyPanel({
  apiBaseUrl,
  authToken,
  language,
  onApplyVoucherCode,
}: ExpoLoyaltyPanelProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [summary, setSummary] = useState<LoyaltyAccountSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [referralInput, setReferralInput] = useState('');
  const [applyingRef, setApplyingRef] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLoyalty = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<LoyaltyAccountSummary>(`${base}/api/customer/loyalty`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (data && typeof data.points === 'number') {
        setSummary(data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load Belika Rewards.');
    } finally {
      setLoading(false);
    }
  }, [authToken, base]);

  useEffect(() => {
    void loadLoyalty();
  }, [loadLoyalty]);

  const handleRedeem = async (rewardId: string) => {
    if (!authToken) return;
    setRedeemingId(rewardId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{
        ok?: boolean;
        voucher?: { code: string; label: string };
        loyalty?: LoyaltyAccountSummary;
      }>(`${base}/api/customer/loyalty/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rewardId }),
      });
      if (res?.loyalty) setSummary(res.loyalty);
      else await loadLoyalty();
      if (res?.voucher) {
        setFeedback(
          isEn
            ? `Voucher ${res.voucher.code} unlocked! Tap Apply to use it at checkout.`
            : `ቫውቸር ${res.voucher.code} ተከፍቷል!`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not redeem points.');
    } finally {
      setRedeemingId(null);
    }
  };

  const handleApplyReferral = async () => {
    if (!authToken || !referralInput.trim()) return;
    setApplyingRef(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await safeFetchJson<{
        ok?: boolean;
        bonusPoints?: number;
        loyalty?: LoyaltyAccountSummary;
      }>(`${base}/api/customer/referral/apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: referralInput.trim().toUpperCase() }),
      });
      if (res?.loyalty) setSummary(res.loyalty);
      else await loadLoyalty();
      setReferralInput('');
      setFeedback(
        isEn
          ? `Referral applied! +${res?.bonusPoints ?? 100} points credited.`
          : `የግብዣ ኮድ ተተግብሯል! +${res?.bonusPoints ?? 100} ነጥብ አግኝተዋል።`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid referral code.');
    } finally {
      setApplyingRef(false);
    }
  };

  if (!authToken) return null;

  return (
    <View style={{ gap: 12 }}>
      {loading && !summary ? (
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={HUB_COLORS.wine} />
        </View>
      ) : null}

      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ fontSize: 11.5, color: '#B91C1C', fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {feedback && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ fontSize: 11.5, color: '#1F7A4D', fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {summary && (
        <>
          {/* Tier & Points Hero Card */}
          <View
            style={{
              backgroundColor: '#24242C',
              borderRadius: 14,
              padding: 15,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#F5A25A', letterSpacing: 0.7 }}>
                  {isEn ? 'BELIKA REWARDS' : 'የቤሊካ ሽልማት'}
                </Text>
                <Text style={{ fontSize: 19, fontWeight: '900', color: '#FFFFFF', marginTop: 2 }}>
                  {summary.points.toLocaleString('en-US')} {isEn ? 'pts' : 'ነጥብ'}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: '#D9741F',
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>
                  {isEn ? summary.tier.name : summary.tier.nameAm}
                </Text>
              </View>
            </View>

            <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <View
                style={{
                  width: `${Math.max(6, Math.min(100, summary.progressPercent))}%`,
                  height: '100%',
                  backgroundColor: '#F5A25A',
                }}
              />
            </View>
            <Text style={{ fontSize: 11, color: '#E4E4E7' }}>
              {summary.nextTier
                ? isEn
                  ? `${summary.pointsToNext} lifetime pts to ${summary.nextTier.name} (${summary.lifetimePoints} earned total)`
                  : `ወደ ${summary.nextTier.nameAm} ለመድረስ ${summary.pointsToNext} ነጥብ ይቀራል`
                : isEn
                  ? `Top tier unlocked · ${summary.lifetimePoints} lifetime pts`
                  : `ከፍተኛው ደረጃ ላይ ነዎት (${summary.lifetimePoints} ነጥብ)`}
            </Text>
          </View>

          {/* Personal Vouchers */}
          {summary.personalVouchers.length > 0 && (
            <View
              style={{
                backgroundColor: HUB_COLORS.card,
                borderWidth: 1,
                borderColor: HUB_COLORS.border,
                borderRadius: 12,
                padding: 13,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                {isEn ? 'My Reward Vouchers' : 'የእኔ የቅናሽ ቫውቸሮች'} ({summary.personalVouchers.length})
              </Text>
              {summary.personalVouchers.map((v) => (
                <View
                  key={`voucher-${v.code}`}
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#BBF7D0',
                    backgroundColor: '#ECFDF5',
                    padding: 10,
                    gap: 4,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: '#1F7A4D', flex: 1 }}>
                      {v.code}
                    </Text>
                    {onApplyVoucherCode && (
                      <TouchableOpacity
                        onPress={() => onApplyVoucherCode(v.code)}
                        style={{
                          backgroundColor: '#1F7A4D',
                          borderRadius: 7,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                          {isEn ? 'Use at Checkout' : 'በክፍያ ተጠቀም'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={{ fontSize: 11.5, color: '#24242C' }}>
                    {isEn ? v.label : v.labelAm || v.label}
                    {v.expiresAt ? ` · Expires ${v.expiresAt.slice(0, 10)}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Redeem Catalog */}
          <View
            style={{
              backgroundColor: HUB_COLORS.card,
              borderWidth: 1,
              borderColor: HUB_COLORS.border,
              borderRadius: 12,
              padding: 13,
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
              {isEn ? 'Redeem Points for Checkout Vouchers' : 'ነጥብዎን በቫውቸር ይለውጡ'}
            </Text>
            {summary.rewardOptions.map((opt) => {
              const canAfford = summary.points >= opt.pointsCost;
              const isBusy = redeemingId === opt.id;
              return (
                <View
                  key={opt.id}
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: HUB_COLORS.border,
                    backgroundColor: '#FAF8F5',
                    padding: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: HUB_COLORS.ink }}>
                      {isEn ? opt.label : opt.labelAm}
                    </Text>
                    <Text style={{ fontSize: 11, color: HUB_COLORS.muted, marginTop: 2 }}>
                      {opt.pointsCost.toLocaleString('en-US')} {isEn ? 'points' : 'ነጥብ'} · Min order ETB{' '}
                      {opt.minSubtotal.toLocaleString('en-US')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    disabled={!canAfford || isBusy}
                    onPress={() => void handleRedeem(opt.id)}
                    style={{
                      backgroundColor: canAfford ? '#24242C' : '#E4E4E7',
                      borderRadius: 8,
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      opacity: isBusy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: canAfford ? '#FFFFFF' : '#71717A' }}>
                      {isBusy ? '…' : isEn ? 'Redeem' : 'ለውጥ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          {/* Referral Card */}
          <View
            style={{
              backgroundColor: HUB_COLORS.card,
              borderWidth: 1,
              borderColor: HUB_COLORS.border,
              borderRadius: 12,
              padding: 13,
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: HUB_COLORS.ink }}>
              {isEn ? 'Invite Friends & Earn Points' : 'ጓደኞችን ይጋብዙ እና ነጥብ ያግኙ'}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#FAF8F5',
                borderWidth: 1,
                borderColor: HUB_COLORS.border,
                borderRadius: 9,
                paddingHorizontal: 11,
                paddingVertical: 9,
                gap: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: HUB_COLORS.muted }}>
                  {isEn ? 'YOUR REFERRAL CODE' : 'የእርስዎ የግብዣ ኮድ'} ({summary.referralsCount} joined)
                </Text>
                <Text style={{ fontSize: 14, fontWeight: '900', color: HUB_COLORS.ink, marginTop: 1 }}>
                  {summary.referralCode}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() =>
                  void Share.share({
                    message: `Shop Belika Store with my invite code ${summary.referralCode} and earn bonus rewards points!`,
                  })
                }
                style={{
                  backgroundColor: '#D9741F',
                  borderRadius: 8,
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                  {isEn ? 'Share' : 'አጋራ'}
                </Text>
              </TouchableOpacity>
            </View>

            {!summary.referredByApplied && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 2 }}>
                <TextInput
                  value={referralInput}
                  onChangeText={setReferralInput}
                  placeholder={isEn ? 'Have a friend’s BEL-… code?' : 'የጓደኛዎን BEL-… ኮድ ያስገቡ'}
                  placeholderTextColor="#71717A"
                  autoCapitalize="characters"
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: '#E4E4E7',
                    borderRadius: 9,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    color: '#24242C',
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <TouchableOpacity
                  disabled={applyingRef || !referralInput.trim()}
                  onPress={() => void handleApplyReferral()}
                  style={{
                    backgroundColor: '#24242C',
                    borderRadius: 9,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    opacity: applyingRef || !referralInput.trim() ? 0.5 : 1,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>
                    {applyingRef ? '…' : isEn ? 'Apply' : 'አስገባ'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Ledger */}
          {summary.history.length > 0 && (
            <View
              style={{
                backgroundColor: HUB_COLORS.card,
                borderWidth: 1,
                borderColor: HUB_COLORS.border,
                borderRadius: 12,
                padding: 13,
                gap: 6,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: HUB_COLORS.ink }}>
                {isEn ? 'Points History' : 'የነጥብ ታሪክ'}
              </Text>
              {summary.history.slice(0, 10).map((entry) => (
                <View
                  key={entry.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingVertical: 6,
                    borderBottomWidth: 1,
                    borderBottomColor: '#F4F4F5',
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: HUB_COLORS.ink }}>
                      {isEn ? entry.description : entry.descriptionAm || entry.description}
                    </Text>
                    <Text style={{ fontSize: 10, color: HUB_COLORS.muted }}>
                      {hubFormatShortDate(entry.createdAt)}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: entry.pointsDelta >= 0 ? '#1F7A4D' : '#D9741F',
                    }}
                  >
                    {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
