import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type {
  CustomerSegmentId,
  Department,
  Language,
  MarketingCampaignRecord,
  PromoCode,
} from '../../domain';
import { safeFetchJson } from '../../proxyApi';

type MarketingSegmentRow = {
  id: CustomerSegmentId;
  label: string;
  labelAm: string;
  count: number;
};

type AbandonedCartRow = {
  userId: string;
  customerName: string;
  customerContact: string;
  itemCount: number;
  subtotalEtb: number;
  updatedAt: string;
  reminderSentAt?: string;
  previewItems: Array<{
    productId: string;
    productName: string;
    quantity: number;
    size?: string;
    color?: string;
  }>;
};

type MarketingOverviewResponse = {
  segments: MarketingSegmentRow[];
  abandonedCarts: AbandonedCartRow[];
  campaigns: MarketingCampaignRecord[];
};

type Props = {
  apiBaseUrl: string;
  authToken: string;
  language: Language;
  promos: PromoCode[];
  staffBranch: Department;
  onNotify?: (msg: string, tone?: 'info' | 'error') => void;
};

const PALETTE = {
  charcoal: '#24242C',
  orangeStrong: '#D9741F',
  bg: '#FAF8F5',
  card: '#FFFFFF',
  border: '#ECE8E2',
  success: '#1F7A4D',
  plum: '#D9741F',
  muted: '#6B6661',
  danger: '#B91C1C',
};

export default function ExpoMarketingPanel({
  apiBaseUrl,
  authToken,
  language,
  promos,
  staffBranch,
  onNotify,
}: Props) {
  const isEn = language === 'en';
  const [data, setData] = useState<MarketingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Campaign composer state
  const [segment, setSegment] = useState<CustomerSegmentId>('all_customers');
  const [branch, setBranch] = useState<Department>(staffBranch !== 'All' ? staffBranch : 'All');
  const [title, setTitle] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [message, setMessage] = useState('');
  const [messageAm, setMessageAm] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [sendingCampaign, setSendingCampaign] = useState(false);

  // Abandoned cart recovery controls
  const [includeVoucher, setIncludeVoucher] = useState(true);
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [recoveringUserId, setRecoveringUserId] = useState<string | null>(null);

  const loadMarketing = useCallback(async () => {
    if (!apiBaseUrl || !authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await safeFetchJson<MarketingOverviewResponse>(
        `${apiBaseUrl}/api/admin/marketing/overview`,
        { headers: { Authorization: `Bearer ${authToken}` } },
      );
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load marketing overview.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, authToken]);

  useEffect(() => {
    void loadMarketing();
  }, [loadMarketing]);

  const sendCampaign = async () => {
    if (title.trim().length < 3 || message.trim().length < 5) {
      onNotify?.(
        isEn
          ? 'Enter a campaign title (3+ chars) and message (5+ chars).'
          : 'ርዕስ እና መልዕክት ያስገቡ።',
        'error',
      );
      return;
    }
    setSendingCampaign(true);
    try {
      const res = await safeFetchJson<{ campaign: MarketingCampaignRecord }>(
        `${apiBaseUrl}/api/admin/marketing/campaigns`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            titleAm: titleAm.trim() || undefined,
            message: message.trim(),
            messageAm: messageAm.trim() || undefined,
            segment,
            branch,
            promoCode: promoCode.trim() || undefined,
          }),
        },
      );
      onNotify?.(
        isEn
          ? `Campaign sent to ${res.campaign.recipientsCount} customer(s)!`
          : `ዘመቻ ለ ${res.campaign.recipientsCount} ደንበኞች ተልኳል!`,
        'info',
      );
      setTitle('');
      setTitleAm('');
      setMessage('');
      setMessageAm('');
      setPromoCode('');
      await loadMarketing();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Campaign failed.', 'error');
    } finally {
      setSendingCampaign(false);
    }
  };

  const recoverCart = async (userId: string) => {
    setRecoveringUserId(userId);
    try {
      const res = await safeFetchJson<{ ok: boolean; voucherCode?: string }>(
        `${apiBaseUrl}/api/admin/marketing/abandoned-carts/${encodeURIComponent(userId)}/recover`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            includeVoucher,
            discountPercent,
          }),
        },
      );
      onNotify?.(
        res.voucherCode
          ? isEn
            ? `Recovery alert sent with personal code ${res.voucherCode}!`
            : `ማስታወሻ ከልዩ ኮድ ${res.voucherCode} ጋር ተልኳል!`
          : isEn
            ? 'Cart reminder sent!'
            : 'የቦርሳ ማስታወሻ ተልኳል!',
        'info',
      );
      await loadMarketing();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not send cart reminder.', 'error');
    } finally {
      setRecoveringUserId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          backgroundColor: PALETTE.card,
          borderWidth: 1,
          borderColor: PALETTE.border,
          borderRadius: 12,
          padding: 13,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: PALETTE.charcoal }}>
              {isEn ? 'Marketing Automation & Cart Recovery' : 'ማርኬቲንግ እና ያልተጠናቀቁ ቦርሳዎች'}
            </Text>
            <Text style={{ fontSize: 11, color: PALETTE.muted }}>
              {isEn
                ? 'Customer segments, push/in-app campaigns & 1-tap abandoned-cart vouchers'
                : 'የደንበኛ ክፍሎች፣ ዘመቻዎች እና የቦርሳ ማስታወሻ ቅናሾች'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => void loadMarketing()}
            style={{
              backgroundColor: PALETTE.bg,
              borderWidth: 1,
              borderColor: PALETTE.border,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.charcoal }}>
              {loading ? '…' : isEn ? 'Refresh' : 'አድስ'}
            </Text>
          </TouchableOpacity>
        </View>

        {errorMsg && <Text style={{ fontSize: 12, color: PALETTE.danger }}>{errorMsg}</Text>}
        {loading && !data && <ActivityIndicator color={PALETTE.plum} />}

        {/* Segments Grid */}
        {data && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {data.segments.map((seg) => {
              const active = segment === seg.id;
              return (
                <TouchableOpacity
                  key={`seg-${seg.id}`}
                  onPress={() => setSegment(seg.id)}
                  style={{
                    width: '48.7%',
                    backgroundColor: active ? PALETTE.charcoal : PALETTE.bg,
                    borderWidth: 1,
                    borderColor: active ? PALETTE.charcoal : PALETTE.border,
                    borderRadius: 9,
                    padding: 9,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 11, fontWeight: '700', color: active ? '#F5A25A' : PALETTE.muted }}
                  >
                    {isEn ? seg.label : seg.labelAm}
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: active ? '#FFFFFF' : PALETTE.charcoal, marginTop: 2 }}>
                    {seg.count}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Campaign Composer */}
      <View
        style={{
          backgroundColor: PALETTE.card,
          borderWidth: 1,
          borderColor: PALETTE.border,
          borderRadius: 12,
          padding: 13,
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
          {isEn ? 'Broadcast Targeted Campaign' : 'ለተመረጡ ደንበኞች መልዕክት ላክ'}
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((b) => (
            <TouchableOpacity
              key={`mkt-br-${b}`}
              onPress={() => setBranch(b)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 7,
                borderWidth: 1,
                borderColor: branch === b ? PALETTE.orangeStrong : PALETTE.border,
                backgroundColor: branch === b ? PALETTE.orangeStrong : PALETTE.bg,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: branch === b ? '#FFF' : PALETTE.charcoal }}>
                {b}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={isEn ? 'Campaign Title (EN)' : 'ርዕስ (እንግሊዝኛ)'}
          placeholderTextColor={PALETTE.muted}
          style={{
            backgroundColor: PALETTE.bg,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            fontSize: 12.5,
            color: PALETTE.charcoal,
          }}
        />
        <TextInput
          value={titleAm}
          onChangeText={setTitleAm}
          placeholder={isEn ? 'Amharic Title (optional)' : 'ርዕስ (አማርኛ - አማራጭ)'}
          placeholderTextColor={PALETTE.muted}
          style={{
            backgroundColor: PALETTE.bg,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            fontSize: 12,
            color: PALETTE.charcoal,
          }}
        />
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder={isEn ? 'Message to customers…' : 'ለደንበኞች መልዕክት…'}
          placeholderTextColor={PALETTE.muted}
          multiline
          style={{
            backgroundColor: PALETTE.bg,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            minHeight: 60,
            fontSize: 12.5,
            color: PALETTE.charcoal,
          }}
        />
        <TextInput
          value={messageAm}
          onChangeText={setMessageAm}
          placeholder={isEn ? 'Amharic Message (optional)' : 'መልዕክት (አማርኛ - አማራጭ)'}
          placeholderTextColor={PALETTE.muted}
          multiline
          style={{
            backgroundColor: PALETTE.bg,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            minHeight: 48,
            fontSize: 12,
            color: PALETTE.charcoal,
          }}
        />

        {promos.filter((p) => p.active).length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {promos
              .filter((p) => p.active)
              .slice(0, 8)
              .map((p) => (
                <TouchableOpacity
                  key={`mkt-pr-${p.code}`}
                  onPress={() => setPromoCode((prev) => (prev === p.code ? '' : p.code))}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 7,
                    borderWidth: 1,
                    borderColor: promoCode === p.code ? PALETTE.plum : PALETTE.border,
                    backgroundColor: promoCode === p.code ? PALETTE.plum : PALETTE.bg,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: promoCode === p.code ? '#FFF' : PALETTE.charcoal }}>
                    {p.code}
                  </Text>
                </TouchableOpacity>
              ))}
          </ScrollView>
        )}

        <TouchableOpacity
          onPress={() => void sendCampaign()}
          disabled={sendingCampaign}
          style={{
            backgroundColor: PALETTE.charcoal,
            borderRadius: 9,
            paddingVertical: 10,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
            {sendingCampaign
              ? isEn
                ? 'Sending Campaign…'
                : 'በመላክ ላይ…'
              : isEn
                ? 'Send Campaign'
                : 'ዘመቻ ላክ'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Abandoned Carts */}
      {data && (
        <View
          style={{
            backgroundColor: PALETTE.card,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 12,
            padding: 13,
            gap: 9,
          }}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
            {isEn ? 'Abandoned Carts Recovery' : 'ያልተጠናቀቁ ቦርሳዎች'} ({data.abandonedCarts.length})
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <TouchableOpacity
              onPress={() => setIncludeVoucher((v) => !v)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 7,
                borderWidth: 1,
                borderColor: includeVoucher ? PALETTE.success : PALETTE.border,
                backgroundColor: includeVoucher ? '#ECFDF5' : PALETTE.bg,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: includeVoucher ? PALETTE.success : PALETTE.muted }}>
                {includeVoucher ? '✓ Include 7d Voucher' : 'Reminder Only'}
              </Text>
            </TouchableOpacity>

            {includeVoucher && (
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {[5, 10, 15, 20].map((pct) => (
                  <TouchableOpacity
                    key={`pct-${pct}`}
                    onPress={() => setDiscountPercent(pct)}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 5,
                      borderRadius: 6,
                      borderWidth: 1,
                      borderColor: discountPercent === pct ? PALETTE.orangeStrong : PALETTE.border,
                      backgroundColor: discountPercent === pct ? PALETTE.orangeStrong : PALETTE.bg,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: discountPercent === pct ? '#FFF' : PALETTE.charcoal }}>
                      {pct}%
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {data.abandonedCarts.length === 0 ? (
            <Text style={{ fontSize: 12, color: PALETTE.muted }}>
              {isEn ? 'No active abandoned carts right now.' : 'አሁን ያልተጠናቀቀ ቦርሳ የለም።'}
            </Text>
          ) : (
            data.abandonedCarts.map((ac) => (
              <View
                key={`ac-${ac.userId}`}
                style={{
                  backgroundColor: PALETTE.bg,
                  borderWidth: 1,
                  borderColor: PALETTE.border,
                  borderRadius: 9,
                  padding: 10,
                  gap: 5,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: PALETTE.charcoal }}>
                    {ac.customerName}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.plum }}>
                    ETB {ac.subtotalEtb.toLocaleString('en-US')}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                  {ac.customerContact} · {ac.itemCount} item(s)
                </Text>
                {ac.previewItems.map((it, i) => (
                  <Text key={`aci-${ac.userId}-${i}`} style={{ fontSize: 11, color: PALETTE.charcoal }}>
                    • {it.quantity}× {it.productName} {it.size ? `(${it.size}/${it.color})` : ''}
                  </Text>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }}>
                  <Text style={{ fontSize: 10, color: PALETTE.muted }}>
                    {ac.reminderSentAt
                      ? `Reminded ${new Date(ac.reminderSentAt).toLocaleDateString()}`
                      : isEn
                        ? 'No reminder sent yet'
                        : 'ማስታወሻ አልተላከም'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => void recoverCart(ac.userId)}
                    disabled={recoveringUserId === ac.userId}
                    style={{
                      backgroundColor: PALETTE.orangeStrong,
                      borderRadius: 7,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                      {recoveringUserId === ac.userId
                        ? '…'
                        : includeVoucher
                          ? `Send + ${discountPercent}%`
                          : isEn
                            ? 'Send Reminder'
                            : 'ማስታወሻ ላክ'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Sent Campaigns History */}
      {data && data.campaigns.length > 0 && (
        <View
          style={{
            backgroundColor: PALETTE.card,
            borderWidth: 1,
            borderColor: PALETTE.border,
            borderRadius: 12,
            padding: 13,
            gap: 8,
          }}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: PALETTE.charcoal }}>
            {isEn ? 'Recent Campaigns' : 'የቅርብ ዘመቻዎች'}
          </Text>
          {data.campaigns.slice(0, 10).map((cmp) => (
            <View
              key={cmp.id}
              style={{
                borderTopWidth: 1,
                borderTopColor: PALETTE.border,
                paddingTop: 7,
                gap: 2,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: PALETTE.charcoal }}>
                  {isEn ? cmp.title : cmp.titleAm}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: PALETTE.success }}>
                  {cmp.recipientsCount} sent
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: PALETTE.muted }}>
                {cmp.segment} · {cmp.branch} {cmp.promoCode ? `· Code: ${cmp.promoCode}` : ''}
              </Text>
              <Text style={{ fontSize: 11.5, color: PALETTE.charcoal }}>
                {isEn ? cmp.message : cmp.messageAm}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
