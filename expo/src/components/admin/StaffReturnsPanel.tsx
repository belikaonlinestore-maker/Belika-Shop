import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Language, Product, ReturnRequest } from '../../domain';
import { safeFetchJson } from '../../proxyApi';
import { hubFormatShortDate, resolveImageSource } from '../../themeAndCopy';

type StaffReturnsPanelProps = {
  apiBaseUrl: string;
  authToken: string | null;
  language: Language;
  onProductsUpdated?: (rawProducts: Product[]) => void;
};

export function StaffReturnsPanel({
  apiBaseUrl,
  authToken,
  language,
  onProductsUpdated,
}: StaffReturnsPanelProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [returnsList, setReturnsList] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'requested' | 'approved' | 'completed' | 'rejected'>('all');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [restockById, setRestockById] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReturns = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{ returns?: ReturnRequest[] }>(`${base}/api/returns`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setReturnsList(Array.isArray(data?.returns) ? data.returns : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load returns queue.');
    } finally {
      setLoading(false);
    }
  }, [authToken, base]);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);

  const processReturn = async (
    id: string,
    status: 'approved' | 'rejected' | 'completed',
  ) => {
    if (!authToken) return;
    setBusyId(id);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const shouldRestock = status === 'completed' ? (restockById[id] ?? true) : false;
      const resolutionNote = (notesById[id] ?? '').trim() || undefined;
      const res = await safeFetchJson<{
        ok?: boolean;
        returnRequest?: ReturnRequest;
        restocked?: boolean;
        products?: Product[];
      }>(`${base}/api/returns/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          status,
          restock: shouldRestock,
          resolutionNote,
        }),
      });
      if (res?.returnRequest) {
        setReturnsList((prev) =>
          prev.map((r) => (r.id === id ? res.returnRequest! : r)),
        );
      } else {
        await loadReturns();
      }
      if (Array.isArray(res?.products) && onProductsUpdated) {
        onProductsUpdated(res.products);
      }
      setFeedback(
        isEn
          ? `Request ${id} marked ${status}${res?.restocked ? ' & restocked' : ''}.`
          : `ጥያቄ ${id} (${status}) ተዘምኗል።`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update return request.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? returnsList
        : returnsList.filter((r) => r.status === filter),
    [filter, returnsList],
  );

  if (!authToken) return null;

  return (
    <View
      style={{
        marginTop: 18,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#ECE8E2',
        backgroundColor: '#FFFFFF',
        padding: 13,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: '#24242C', flex: 1 }}>
          {isEn ? 'Returns & Size Exchanges' : 'ተመላሾች እና የመጠን መቀየር'} ({returnsList.length})
        </Text>
        <TouchableOpacity
          onPress={() => void loadReturns()}
          style={{
            borderWidth: 1,
            borderColor: '#E4E4E7',
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#24242C' }}>
            {isEn ? '↻ Refresh' : '↻ አድስ'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(['all', 'requested', 'approved', 'completed', 'rejected'] as const).map((tab) => {
          const active = filter === tab;
          return (
            <TouchableOpacity
              key={`ret-f-${tab}`}
              onPress={() => setFilter(tab)}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: active ? '#24242C' : '#E4E4E7',
                backgroundColor: active ? '#24242C' : '#FAF8F5',
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: active ? '#FFFFFF' : '#24242C',
                  textTransform: 'capitalize',
                }}
              >
                {tab}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {errorMsg && (
        <View style={{ backgroundColor: '#FEF2F2', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#FECACA' }}>
          <Text style={{ fontSize: 11.5, color: '#B91C1C', fontWeight: '600' }}>{errorMsg}</Text>
        </View>
      )}
      {feedback && (
        <View style={{ backgroundColor: '#ECFDF5', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#BBF7D0' }}>
          <Text style={{ fontSize: 11.5, color: '#1F7A4D', fontWeight: '600' }}>{feedback}</Text>
        </View>
      )}

      {loading && returnsList.length === 0 ? (
        <View style={{ paddingVertical: 14, alignItems: 'center' }}>
          <ActivityIndicator size="small" color="#24242C" />
        </View>
      ) : filtered.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: '#71717A' }}>
          {isEn ? 'No return or exchange requests in this view.' : 'በዚህ ክፍል ምንም ጥያቄ የለም።'}
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.slice(0, 25).map((rr) => {
            const isBusy = busyId === rr.id;
            const restockChecked = restockById[rr.id] ?? true;
            return (
              <View
                key={rr.id}
                style={{
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#ECE8E2',
                  backgroundColor: '#FAF8F5',
                  padding: 11,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#24242C', flex: 1 }}>
                    {rr.id} · {rr.type === 'exchange' ? 'EXCHANGE' : 'RETURN'}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#D9741F', textTransform: 'uppercase' }}>
                    {rr.status}
                  </Text>
                </View>

                <Text style={{ fontSize: 11.5, color: '#52525B' }}>
                  {rr.customerName} ({rr.customerPhone}) · Order {rr.orderId} · {hubFormatShortDate(rr.createdAt)}
                </Text>

                {rr.items.map((it, idx) => (
                  <Text key={`${rr.id}-i-${idx}`} style={{ fontSize: 11.5, fontWeight: '700', color: '#24242C' }}>
                    {it.quantity}× {it.productName} ({it.size} · {it.color})
                    {it.requestedSize || it.requestedColor
                      ? ` → Requested: ${[it.requestedSize, it.requestedColor].filter(Boolean).join(' / ')}`
                      : ''}
                  </Text>
                ))}

                <Text style={{ fontSize: 11.5, color: '#52525B' }}>
                  Reason: {rr.reason}
                  {rr.note ? ` — "${rr.note}"` : ''}
                </Text>

                {rr.refundAmount > 0 && (
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1F7A4D' }}>
                    Refund Amount: ETB {rr.refundAmount.toLocaleString('en-US')}
                  </Text>
                )}

                {rr.proofImage ? (
                  <Image
                    source={resolveImageSource(rr.proofImage, apiBaseUrl)}
                    style={{ width: 84, height: 84, borderRadius: 8, borderWidth: 1, borderColor: '#ECE8E2' }}
                    resizeMode="cover"
                  />
                ) : null}

                {rr.resolutionNote ? (
                  <Text style={{ fontSize: 11, color: '#71717A' }}>
                    Resolution: {rr.resolutionNote}
                    {rr.reviewedBy ? ` (by ${rr.reviewedBy})` : ''}
                  </Text>
                ) : null}

                {(rr.status === 'requested' || rr.status === 'approved') && (
                  <View style={{ gap: 7, marginTop: 4 }}>
                    <TextInput
                      value={notesById[rr.id] ?? ''}
                      onChangeText={(txt) => setNotesById((prev) => ({ ...prev, [rr.id]: txt }))}
                      placeholder={isEn ? 'Resolution note for customer (optional)…' : 'ለደንበኛው ማስታወሻ…'}
                      placeholderTextColor="#71717A"
                      style={{
                        borderWidth: 1,
                        borderColor: '#E4E4E7',
                        borderRadius: 8,
                        paddingHorizontal: 9,
                        paddingVertical: 7,
                        fontSize: 11.5,
                        backgroundColor: '#FFFFFF',
                        color: '#24242C',
                      }}
                    />

                    {rr.status === 'approved' && (
                      <TouchableOpacity
                        onPress={() =>
                          setRestockById((prev) => ({ ...prev, [rr.id]: !restockChecked }))
                        }
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#24242C' }}>
                          {restockChecked ? '☑' : '☐'}{' '}
                          {isEn
                            ? 'Restock returned items back into inventory'
                            : 'የተመለሱ ዕቃዎችን ወደ ክምችት መልስ'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {rr.status === 'requested' && (
                        <TouchableOpacity
                          disabled={isBusy}
                          onPress={() => void processReturn(rr.id, 'approved')}
                          style={{
                            backgroundColor: '#24242C',
                            borderRadius: 8,
                            paddingHorizontal: 11,
                            paddingVertical: 8,
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                            {isEn ? '✓ Approve' : '✓ ፍቀድ'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {rr.status === 'approved' && (
                        <TouchableOpacity
                          disabled={isBusy}
                          onPress={() => void processReturn(rr.id, 'completed')}
                          style={{
                            backgroundColor: '#1F7A4D',
                            borderRadius: 8,
                            paddingHorizontal: 11,
                            paddingVertical: 8,
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                            {isEn ? '✓ Complete & Process' : '✓ አጠናቅቅ'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        disabled={isBusy}
                        onPress={() => void processReturn(rr.id, 'rejected')}
                        style={{
                          borderWidth: 1,
                          borderColor: '#FECACA',
                          backgroundColor: '#FFFFFF',
                          borderRadius: 8,
                          paddingHorizontal: 11,
                          paddingVertical: 8,
                          opacity: isBusy ? 0.6 : 1,
                        }}
                      >
                        <Text style={{ color: '#B91C1C', fontSize: 11.5, fontWeight: '700' }}>
                          {isEn ? '✕ Decline' : '✕ አትቀበል'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
