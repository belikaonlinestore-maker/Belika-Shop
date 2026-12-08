import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type {
  Language,
  Product,
  ReturnRequest,
  ReturnRequestType,
  StoreOrder,
} from '../domain';
import { safeFetchJson } from '../proxyApi';
import { HUB_COLORS, hubFormatShortDate } from '../themeAndCopy';

const RETURN_REASONS: Array<{ id: string; en: string; am: string }> = [
  { id: 'Wrong size / Doesn’t fit', en: 'Wrong size / Doesn’t fit', am: 'መጠኑ አልተስማማም' },
  { id: 'Defective or damaged item', en: 'Defective or damaged item', am: 'እቃው ጉድለት አለበት' },
  { id: 'Color or style mismatch', en: 'Color or style mismatch', am: 'ቀለም ወይም ዲዛይን ተለያይቷል' },
  { id: 'Changed mind', en: 'Changed my mind', am: 'ሃሳቤን ቀይሬያለሁ' },
];

type SelectedLineDraft = {
  selected: boolean;
  quantity: number;
  requestedSize: string;
  requestedColor: string;
};

type CustomerReturnsSectionProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
  orders: StoreOrder[];
  products?: Product[];
  focusOrder?: StoreOrder | null;
  onRequireAuth?: () => void;
};

export function CustomerReturnsSection({
  apiBaseUrl,
  authToken,
  language,
  orders,
  products = [],
  focusOrder,
  onRequireAuth,
}: CustomerReturnsSectionProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [returnsList, setReturnsList] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>(focusOrder?.id ?? '');
  const [reqType, setReqType] = useState<ReturnRequestType>('exchange');
  const [reason, setReason] = useState<string>(RETURN_REASONS[0].id);
  const [note, setNote] = useState('');
  const [proofImage, setProofImage] = useState<string | undefined>(undefined);
  const [lineDrafts, setLineDrafts] = useState<Record<string, SelectedLineDraft>>({});
  const [submitting, setSubmitting] = useState(false);

  const completedOrders = useMemo(() => {
    if (focusOrder) {
      return focusOrder.status === 'completed' ? [focusOrder] : [];
    }
    return orders.filter((o) => o.status === 'completed');
  }, [focusOrder, orders]);

  useEffect(() => {
    if (focusOrder?.id) {
      setSelectedOrderId(focusOrder.id);
    } else if (!selectedOrderId && completedOrders[0]?.id) {
      setSelectedOrderId(completedOrders[0].id);
    }
  }, [focusOrder?.id, completedOrders, selectedOrderId]);

  const activeOrder = useMemo(
    () => completedOrders.find((o) => o.id === selectedOrderId) ?? completedOrders[0] ?? null,
    [completedOrders, selectedOrderId],
  );

  const loadReturns = useCallback(async () => {
    if (!authToken) {
      setReturnsList([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{ returns?: ReturnRequest[] }>(`${base}/api/returns`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setReturnsList(Array.isArray(data?.returns) ? data.returns : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not load return requests.'
            : 'የተመላሽ ጥያቄዎችን ማምጣት አልተቻለም።',
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, base, isEn]);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);

  const visibleReturns = useMemo(() => {
    if (focusOrder) {
      return returnsList.filter((r) => r.orderId === focusOrder.id);
    }
    return returnsList;
  }, [focusOrder, returnsList]);

  const remainingQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeOrder) return map;
    const prior = returnsList.filter(
      (r) => r.orderId === activeOrder.id && r.status !== 'rejected',
    );
    const used = new Map<string, number>();
    for (const r of prior) {
      for (const it of r.items) {
        const k = `${it.productId}::${it.variantId}`;
        used.set(k, (used.get(k) ?? 0) + it.quantity);
      }
    }
    for (const line of activeOrder.items) {
      const k = `${line.productId}::${line.variantId}`;
      map.set(k, Math.max(0, line.quantity - (used.get(k) ?? 0)));
    }
    return map;
  }, [activeOrder, returnsList]);

  useEffect(() => {
    if (!activeOrder) {
      setLineDrafts({});
      return;
    }
    const next: Record<string, SelectedLineDraft> = {};
    let pickedOne = false;
    for (const line of activeOrder.items) {
      const k = `${line.productId}::${line.variantId}`;
      const rem = remainingQtyMap.get(k) ?? 0;
      const shouldPick = !pickedOne && rem > 0;
      if (shouldPick) pickedOne = true;
      next[k] = {
        selected: shouldPick,
        quantity: Math.max(1, Math.min(1, rem)),
        requestedSize: '',
        requestedColor: '',
      };
    }
    setLineDrafts(next);
  }, [activeOrder, remainingQtyMap]);

  const pickProofPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg(
          isEn
            ? 'Allow photo library access to attach a proof photo.'
            : 'ማረጋገጫ ፎቶ ለመምረጥ የፎቶ ፈቃድ ይስጡ።',
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.35,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]?.base64) return;
      const asset = result.assets[0];
      const mime = asset.mimeType || 'image/jpeg';
      const dataUri = `data:${mime};base64,${asset.base64}`;
      if (dataUri.length > 590_000) {
        setErrorMsg(
          isEn
            ? 'Selected photo is too large (limit 450 KB). Choose a smaller image.'
            : 'የተመረጠው ፎቶ በጣም ትልቅ ነው (ከ450 KB በታች ይምረጡ)።',
        );
        return;
      }
      setErrorMsg(null);
      setProofImage(dataUri);
    } catch {
      setErrorMsg(isEn ? 'Could not pick proof image.' : 'ፎቶ መምረጥ አልተቻለም።');
    }
  };

  const handleSubmit = async () => {
    if (!authToken) {
      onRequireAuth?.();
      return;
    }
    if (!activeOrder) return;
    const itemsPayload: Array<{
      productId: string;
      variantId: string;
      quantity: number;
      requestedSize?: string;
      requestedColor?: string;
    }> = [];

    for (const line of activeOrder.items) {
      const k = `${line.productId}::${line.variantId}`;
      const draft = lineDrafts[k];
      const rem = remainingQtyMap.get(k) ?? 0;
      if (!draft?.selected || rem <= 0) continue;
      itemsPayload.push({
        productId: line.productId,
        variantId: line.variantId,
        quantity: Math.max(1, Math.min(rem, draft.quantity)),
        requestedSize: reqType === 'exchange' ? draft.requestedSize.trim() || undefined : undefined,
        requestedColor: reqType === 'exchange' ? draft.requestedColor.trim() || undefined : undefined,
      });
    }

    if (itemsPayload.length === 0) {
      setErrorMsg(
        isEn
          ? 'Select at least one delivered item with remaining returnable quantity.'
          : 'ቢያንስ አንድ የደረሰዎትን ዕቃ ይምረጡ።',
      );
      return;
    }
    if (reason.trim().length < 2) {
      setErrorMsg(
        isEn ? 'Select or enter a return/exchange reason.' : 'እባክዎ ምክንያት ይምረጡ ወይም ያስገቡ።',
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await safeFetchJson<{ ok?: boolean; returnRequest?: ReturnRequest }>(
        `${base}/api/orders/${encodeURIComponent(activeOrder.id)}/returns`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            type: reqType,
            reason: reason.trim(),
            note: note.trim() || undefined,
            proofImage,
            items: itemsPayload,
          }),
        },
      );
      if (res?.returnRequest) {
        setReturnsList((prev) => [res.returnRequest!, ...prev]);
      } else {
        await loadReturns();
      }
      setFormOpen(false);
      setNote('');
      setProofImage(undefined);
      setSuccessMsg(
        isEn
          ? `${reqType === 'exchange' ? 'Size exchange' : 'Return'} request submitted successfully.`
          : 'ጥያቄዎ በተሳካ ሁኔታ ተልኳል።',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not submit request.'
            : 'ጥያቄውን መላክ አልተቻለም።',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusColors = (status: ReturnRequest['status']) => {
    if (status === 'completed') return { bg: '#ECFDF5', text: '#1F7A4D', border: '#BBF7D0' };
    if (status === 'approved') return { bg: '#FFF7ED', text: '#D9741F', border: '#FED7AA' };
    if (status === 'rejected') return { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' };
    return { bg: '#F4F4F5', text: '#24242C', border: '#E4E4E7' };
  };

  const hasEligibleCompleted = completedOrders.some((ord) =>
    ord.items.some((line) => {
      const used = returnsList
        .filter((r) => r.orderId === ord.id && r.status !== 'rejected')
        .flatMap((r) => r.items)
        .filter((it) => it.productId === line.productId && it.variantId === line.variantId)
        .reduce((s, it) => s + it.quantity, 0);
      return line.quantity - used > 0;
    }),
  );

  if (!authToken) {
    if (focusOrder && focusOrder.status !== 'completed') return null;
    return (
      <View
        style={{
          marginTop: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#ECE8E2',
          backgroundColor: '#FAF8F5',
          padding: 12,
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '800', color: '#24242C' }}>
          {isEn ? 'Returns & Size Exchanges' : 'ተመላሽ እና የመጠን መቀየር'}
        </Text>
        <Text style={{ fontSize: 11.5, color: '#52525B' }}>
          {isEn
            ? 'Sign in to submit or track return and size exchange requests for delivered orders.'
            : 'ለደረሱ ትዕዛዞች የተመላሽ ወይም የመጠን መቀየር ጥያቄ ለማቅረብ ይግቡ።'}
        </Text>
        {onRequireAuth && (
          <TouchableOpacity
            onPress={onRequireAuth}
            style={{
              backgroundColor: '#24242C',
              borderRadius: 10,
              paddingVertical: 9,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
              {isEn ? 'Sign In' : 'ይግቡ'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View
      style={{
        marginTop: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#ECE8E2',
        backgroundColor: '#FFFFFF',
        padding: 13,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#24242C' }}>
            {isEn ? 'Returns & Size Exchanges' : 'ተመላሽ እና የመጠን መቀየር'}
          </Text>
          <Text style={{ fontSize: 11, color: '#71717A', marginTop: 2 }}>
            {isEn
              ? 'Delivered orders are eligible for size swap or return review.'
              : 'የደረሱ ትዕዛዞች መጠን ለመቀየር ወይም ለመመለስ ጥያቄ ማቅረብ ይችላሉ።'}
          </Text>
        </View>
        {hasEligibleCompleted && (
          <TouchableOpacity
            onPress={() => {
              setFormOpen((v) => !v);
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            style={{
              backgroundColor: formOpen ? '#F4F4F5' : '#D9741F',
              borderRadius: 10,
              paddingHorizontal: 11,
              paddingVertical: 7,
            }}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                color: formOpen ? '#24242C' : '#FFFFFF',
              }}
            >
              {formOpen
                ? isEn ? 'Close' : 'ዝጋ'
                : isEn ? '+ Request' : '+ ጥያቄ'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 10, padding: 9, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ color: '#B91C1C', fontSize: 11.5, fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {successMsg && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 10, padding: 9, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ color: '#1F7A4D', fontSize: 11.5, fontWeight: '600' }}>{successMsg}</Text>
        </View>
      )}

      {formOpen && activeOrder && (
        <View
          style={{
            backgroundColor: '#FAF8F5',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#ECE8E2',
            padding: 11,
            gap: 10,
          }}
        >
          {!focusOrder && completedOrders.length > 1 && (
            <View style={{ gap: 5 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
                {isEn ? 'Select Delivered Order' : 'የደረሰ ትዕዛዝ ይምረጡ'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {completedOrders.map((ord) => {
                  const active = ord.id === activeOrder.id;
                  return (
                    <TouchableOpacity
                      key={ord.id}
                      onPress={() => setSelectedOrderId(ord.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? '#D9741F' : '#E4E4E7',
                        backgroundColor: active ? '#FFF7ED' : '#FFFFFF',
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#D9741F' : '#24242C' }}>
                        {ord.id}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* Type switcher */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['exchange', 'return'] as const).map((kind) => {
              const active = reqType === kind;
              return (
                <TouchableOpacity
                  key={kind}
                  onPress={() => setReqType(kind)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: active ? '#24242C' : '#E4E4E7',
                    backgroundColor: active ? '#24242C' : '#FFFFFF',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : '#24242C' }}>
                    {kind === 'exchange'
                      ? isEn ? 'Size Exchange' : 'መጠን መቀየር'
                      : isEn ? 'Return & Refund' : 'መመለስ (Refund)'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Items picker */}
          <View style={{ gap: 7 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
              {isEn ? 'Items in Order' : 'በትዕዛዙ ውስጥ ያሉ ዕቃዎች'}
            </Text>
            {activeOrder.items.map((line) => {
              const k = `${line.productId}::${line.variantId}`;
              const rem = remainingQtyMap.get(k) ?? 0;
              const draft = lineDrafts[k] ?? {
                selected: false,
                quantity: 1,
                requestedSize: '',
                requestedColor: '',
              };
              const disabled = rem <= 0;
              const matchedProd = products.find((p) => p.id === line.productId);
              const lineObj = line as unknown as { productName?: string; unitPrice?: number };
              const lineTitle = lineObj.productName || matchedProd?.name || line.productId;
              const linePrice = Number(lineObj.unitPrice ?? matchedProd?.price ?? 0);
              return (
                <View
                  key={k}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: draft.selected && !disabled ? '#D9741F' : '#ECE8E2',
                    padding: 9,
                    gap: 6,
                    opacity: disabled ? 0.55 : 1,
                  }}
                >
                  <TouchableOpacity
                    disabled={disabled}
                    onPress={() =>
                      setLineDrafts((prev) => ({
                        ...prev,
                        [k]: { ...draft, selected: !draft.selected },
                      }))
                    }
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#24242C' }}>
                        {draft.selected && !disabled ? '☑ ' : '☐ '}
                        {lineTitle}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#71717A', marginTop: 1 }}>
                        {line.color} · {line.size} · ETB {linePrice.toLocaleString('en-US')} ({rem} {isEn ? 'eligible' : 'ቀሪ'})
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {draft.selected && !disabled && (
                    <View style={{ gap: 6, paddingTop: 2 }}>
                      {rem > 1 && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Text style={{ fontSize: 11, color: '#52525B', fontWeight: '600' }}>
                            {isEn ? 'Qty:' : 'ብዛት፡'}
                          </Text>
                          <TouchableOpacity
                            onPress={() =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [k]: { ...draft, quantity: Math.max(1, draft.quantity - 1) },
                              }))
                            }
                            style={{ width: 26, height: 26, borderRadius: 6, backgroundColor: '#F4F4F5', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Text style={{ fontWeight: '800', color: '#24242C' }}>−</Text>
                          </TouchableOpacity>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#24242C' }}>{draft.quantity}</Text>
                          <TouchableOpacity
                            onPress={() =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [k]: { ...draft, quantity: Math.min(rem, draft.quantity + 1) },
                              }))
                            }
                            style={{ width: 26, height: 26, borderRadius: 6, backgroundColor: '#F4F4F5', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Text style={{ fontWeight: '800', color: '#24242C' }}>+</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                      {reqType === 'exchange' && (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TextInput
                            value={draft.requestedSize}
                            onChangeText={(txt) =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [k]: { ...draft, requestedSize: txt },
                              }))
                            }
                            placeholder={isEn ? 'Desired size (e.g. L)' : 'የሚፈለግ መጠን'}
                            placeholderTextColor="#71717A"
                            style={{
                              flex: 1,
                              borderWidth: 1,
                              borderColor: '#E4E4E7',
                              borderRadius: 8,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                              fontSize: 11.5,
                              backgroundColor: '#FAF8F5',
                              color: '#24242C',
                            }}
                          />
                          <TextInput
                            value={draft.requestedColor}
                            onChangeText={(txt) =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [k]: { ...draft, requestedColor: txt },
                              }))
                            }
                            placeholder={isEn ? 'Color (optional)' : 'ቀለም (አማራጭ)'}
                            placeholderTextColor="#71717A"
                            style={{
                              flex: 1,
                              borderWidth: 1,
                              borderColor: '#E4E4E7',
                              borderRadius: 8,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                              fontSize: 11.5,
                              backgroundColor: '#FAF8F5',
                              color: '#24242C',
                            }}
                          />
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          {/* Reason selection */}
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
              {isEn ? 'Reason' : 'ምክንያት'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {RETURN_REASONS.map((r) => {
                const active = reason === r.id;
                return (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => setReason(r.id)}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: active ? '#D9741F' : '#E4E4E7',
                      backgroundColor: active ? '#FFF7ED' : '#FFFFFF',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: active ? '#D9741F' : '#24242C' }}>
                      {isEn ? r.en : r.am}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={isEn ? 'Additional note (optional)…' : 'ተጨማሪ ማስታወሻ (አማራጭ)…'}
              placeholderTextColor="#71717A"
              multiline
              style={{
                borderWidth: 1,
                borderColor: '#E4E4E7',
                borderRadius: 9,
                paddingHorizontal: 10,
                paddingVertical: 8,
                fontSize: 12,
                backgroundColor: '#FFFFFF',
                color: '#24242C',
                minHeight: 54,
              }}
            />
          </View>

          {/* Proof photo */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <TouchableOpacity
              onPress={() => void pickProofPhoto()}
              style={{
                borderWidth: 1,
                borderColor: '#D4D4D8',
                backgroundColor: '#FFFFFF',
                borderRadius: 9,
                paddingHorizontal: 11,
                paddingVertical: 8,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
                {proofImage
                  ? isEn ? 'Change Photo' : 'ፎቶ ቀይር'
                  : isEn ? 'Attach Photo (Optional)' : 'ፎቶ ያያይዙ (አማራጭ)'}
              </Text>
            </TouchableOpacity>
            {proofImage && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Image
                  source={{ uri: proofImage }}
                  style={{ width: 34, height: 34, borderRadius: 6, borderWidth: 1, borderColor: '#ECE8E2' }}
                />
                <TouchableOpacity onPress={() => setProofImage(undefined)}>
                  <Text style={{ fontSize: 11, color: '#B91C1C', fontWeight: '700' }}>
                    {isEn ? 'Remove' : 'አጥፋ'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <TouchableOpacity
            disabled={submitting}
            onPress={() => void handleSubmit()}
            style={{
              backgroundColor: '#24242C',
              borderRadius: 11,
              paddingVertical: 11,
              alignItems: 'center',
              opacity: submitting ? 0.6 : 1,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
              {submitting
                ? isEn ? 'Submitting…' : 'በመላክ ላይ…'
                : isEn ? 'Submit Return / Exchange Request' : 'ጥያቄውን ላክ'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && returnsList.length === 0 ? (
        <View style={{ paddingVertical: 10, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={HUB_COLORS.wine} />
        </View>
      ) : visibleReturns.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: '#71717A' }}>
          {isEn ? 'No return or exchange requests yet.' : 'እስካሁን የተመላሽ ወይም የመቀየር ጥያቄ የለም።'}
        </Text>
      ) : (
        <View style={{ gap: 8 }}>
          {visibleReturns.map((rr) => {
            const pill = renderStatusColors(rr.status);
            return (
              <View
                key={rr.id}
                style={{
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: '#ECE8E2',
                  backgroundColor: '#FAF8F5',
                  padding: 10,
                  gap: 4,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#24242C', flex: 1 }} numberOfLines={1}>
                    {rr.id} · {rr.type === 'exchange' ? (isEn ? 'Exchange' : 'መቀየር') : (isEn ? 'Return' : 'መመለስ')}
                  </Text>
                  <View
                    style={{
                      backgroundColor: pill.bg,
                      borderColor: pill.border,
                      borderWidth: 1,
                      borderRadius: 8,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: pill.text, textTransform: 'capitalize' }}>
                      {rr.status}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 11, color: '#52525B' }}>
                  {isEn ? 'Order' : 'ትዕዛዝ'} {rr.orderId} · {hubFormatShortDate(rr.createdAt)}
                </Text>
                {rr.items.map((it, i) => (
                  <Text key={`${rr.id}-${i}`} style={{ fontSize: 11.5, color: '#24242C', fontWeight: '600' }}>
                    {it.quantity}× {it.productName} ({it.size} · {it.color})
                    {it.requestedSize || it.requestedColor
                      ? ` → ${[it.requestedSize, it.requestedColor].filter(Boolean).join(' / ')}`
                      : ''}
                  </Text>
                ))}
                <Text style={{ fontSize: 11, color: '#52525B' }}>
                  {isEn ? 'Reason:' : 'ምክንያት፡'} {rr.reason}
                </Text>
                {rr.refundAmount > 0 && (
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1F7A4D' }}>
                    {isEn ? 'Refund Value:' : 'የተመላሽ መጠን፡'} ETB {rr.refundAmount.toLocaleString('en-US')}
                  </Text>
                )}
                {rr.resolutionNote && (
                  <Text style={{ fontSize: 11, color: '#D9741F', fontWeight: '600' }}>
                    {isEn ? 'Boutique Note:' : 'የሱቅ ማስታወሻ፡'} {rr.resolutionNote}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
