import React, { useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  estimateOrderLoyaltyPoints,
  type Language,
  type Product,
} from '../domain';
import {
  COLORS,
  TOP_INSET,
  monogramFor,
  resolveImageSource,
} from '../themeAndCopy';

export interface ExpoCompareModalProps {
  visible: boolean;
  language: Language;
  products: Product[];
  apiBaseUrl: string;
  onClose: () => void;
  onRemoveProduct: (productId: string) => void;
  onViewProduct: (product: Product) => void;
}

export function ExpoCompareModal({
  visible,
  language,
  products,
  apiBaseUrl,
  onClose,
  onRemoveProduct,
  onViewProduct,
}: ExpoCompareModalProps) {
  const [diffOnly, setDiffOnly] = useState(false);
  const isEn = language === 'en';
  const items = products.slice(0, 3);

  const distinctPrices = new Set(items.map((p) => p.price));
  const lowestPrice =
    items.length >= 2 && distinctPrices.size > 1
      ? Math.min(...items.map((p) => p.price))
      : null;

  const ratings = items.map((p) => Number(p.rating ?? 4.8));
  const topRating =
    items.length >= 2 && new Set(ratings).size > 1 ? Math.max(...ratings) : null;

  const colWidth = items.length >= 3 ? 132 : 156;

  const rows: Array<{
    key: string;
    label: string;
    differs: boolean;
    values: Array<{ text: string; highlight?: 'success' | 'accent' }>;
  }> = [
    {
      key: 'price',
      label: isEn ? 'Price (ETB)' : 'ዋጋ (ብር)',
      differs: distinctPrices.size > 1,
      values: items.map((p) => ({
        text:
          lowestPrice !== null && p.price === lowestPrice
            ? `ETB ${p.price.toLocaleString('en-US')} ★`
            : `ETB ${p.price.toLocaleString('en-US')}`,
        highlight: lowestPrice !== null && p.price === lowestPrice ? 'success' : undefined,
      })),
    },
    {
      key: 'dept',
      label: isEn ? 'Department & Category' : 'ክፍል እና ምድብ',
      differs: new Set(items.map((p) => `${p.department}|${p.category}`)).size > 1,
      values: items.map((p) => ({ text: `${p.department} · ${p.category}` })),
    },
    {
      key: 'fabric',
      label: isEn ? 'Material / Fabric' : 'ጨርቅ',
      differs:
        new Set(items.map((p) => (p.fabric || 'Boutique Quality').trim().toLowerCase())).size > 1,
      values: items.map((p) => ({ text: p.fabric || (isEn ? 'Boutique Quality' : 'ጥራት ያለው') })),
    },
    {
      key: 'care',
      label: isEn ? 'Care Instructions' : 'ጥንቃቄ',
      differs:
        new Set(items.map((p) => (p.careInstructions || 'Gentle wash').trim().toLowerCase()))
          .size > 1,
      values: items.map((p) => ({
        text: p.careInstructions || (isEn ? 'Gentle wash' : 'በቀስታ መታጠብ'),
      })),
    },
    {
      key: 'sizes',
      label: isEn ? 'Sizes & Fit' : 'መጠን እና ልክ',
      differs: new Set(items.map((p) => String(p.sizes || '').trim().toLowerCase())).size > 1,
      values: items.map((p) => ({
        text: p.sizeGuidance ? `${p.sizes} · ${p.sizeGuidance}` : String(p.sizes || '—'),
      })),
    },
    {
      key: 'rating',
      label: isEn ? 'Rating & Popularity' : 'ደረጃ እና ሽያጭ',
      differs:
        new Set(items.map((p) => `${Number(p.rating ?? 4.8).toFixed(1)}|${p.soldCount ?? 0}`))
          .size > 1,
      values: items.map((p) => {
        const r = Number(p.rating ?? 4.8);
        const isTop = topRating !== null && r === topRating;
        return {
          text: `★ ${r.toFixed(1)} (${p.reviewCount ?? 0}) · ${p.soldCount ?? 0} ${isEn ? 'sold' : 'ተሸጧል'}`,
          highlight: isTop ? 'accent' : undefined,
        };
      }),
    },
    {
      key: 'stock',
      label: isEn ? 'Total Available Stock' : 'ቀሪ ክምችት',
      differs:
        new Set(items.map((p) => (p.variants ?? []).reduce((s, v) => s + v.stock, 0))).size > 1,
      values: items.map((p) => {
        const qty = (p.variants ?? []).reduce((s, v) => s + v.stock, 0);
        return {
          text: `${qty} ${isEn ? 'pcs' : 'ፍሬ'}`,
          highlight: qty > 0 ? 'success' : undefined,
        };
      }),
    },
    {
      key: 'points',
      label: isEn ? 'Est. Loyalty Points' : 'የታማኝነት ነጥብ',
      differs: new Set(items.map((p) => estimateOrderLoyaltyPoints(p.price))).size > 1,
      values: items.map((p) => ({
        text: `+${estimateOrderLoyaltyPoints(p.price)} ${isEn ? 'pts' : 'ነጥብ'}`,
        highlight: 'accent',
      })),
    },
  ];

  const visibleRows = diffOnly && items.length >= 2 ? rows.filter((r) => r.differs) : rows;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: COLORS.ivory, paddingTop: TOP_INSET }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
            paddingVertical: 12,
            backgroundColor: COLORS.white,
            borderBottomWidth: 1,
            borderBottomColor: COLORS.line,
          }}
        >
          <TouchableOpacity
            onPress={onClose}
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: COLORS.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 20, color: COLORS.ink, fontWeight: '700' }}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.ink }} numberOfLines={1}>
              {isEn ? `Compare Items (${items.length}/3)` : `ምርቶችን ማወዳደሪያ (${items.length}/3)`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setDiffOnly((prev) => !prev)}
            style={{
              paddingHorizontal: 9,
              paddingVertical: 6,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: diffOnly ? COLORS.ink : COLORS.line,
              backgroundColor: diffOnly ? COLORS.ink : COLORS.ivory,
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: diffOnly ? COLORS.white : COLORS.ink,
              }}
            >
              {isEn ? 'Diffs' : 'ልዩነት'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
          {items.length < 2 ? (
            <View
              style={{
                backgroundColor: COLORS.white,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: COLORS.line,
                padding: 20,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 13, color: COLORS.muted, textAlign: 'center' }}>
                {isEn
                  ? 'Select 2 or 3 products to compare pricing, fabric, rating, stock, and loyalty points.'
                  : 'ዋጋ፣ ጨርቅ፣ ደረጃ፣ ክምችት እና የታማኝነት ነጥብ ለማወዳደር 2 ወይም 3 ምርቶችን ይምረጡ።'}
              </Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={items.length >= 3}>
              <View style={{ minWidth: items.length * colWidth + (items.length - 1) * 10 }}>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  {items.map((p) => {
                    const isBestPrice = lowestPrice !== null && p.price === lowestPrice;
                    const isTopRated = topRating !== null && Number(p.rating ?? 4.8) === topRating;
                    return (
                      <View
                        key={`cmp-head-${p.id}`}
                        style={{
                          width: colWidth,
                          backgroundColor: COLORS.white,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: isBestPrice ? COLORS.emerald : COLORS.line,
                          padding: 8,
                        }}
                      >
                        <TouchableOpacity
                          onPress={() => onRemoveProduct(p.id)}
                          accessibilityLabel={isEn ? 'Remove from compare' : 'ከንጽጽር አስወግድ'}
                          style={{
                            position: 'absolute',
                            top: 6,
                            right: 6,
                            zIndex: 4,
                            width: 22,
                            height: 22,
                            borderRadius: 11,
                            backgroundColor: 'rgba(36,36,44,0.82)',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: COLORS.white, fontSize: 12, fontWeight: '800' }}>
                            ×
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            onClose();
                            onViewProduct(p);
                          }}
                        >
                          {p.images?.[0] ? (
                            <Image
                              source={resolveImageSource(p.images[0], apiBaseUrl)}
                              style={{
                                width: '100%',
                                height: 124,
                                borderRadius: 6,
                                backgroundColor: COLORS.surfaceAlt,
                                marginBottom: 7,
                              }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={{
                                width: '100%',
                                height: 124,
                                borderRadius: 6,
                                backgroundColor: p.tint || COLORS.surfaceAlt,
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: 7,
                              }}
                            >
                              <Text style={{ fontSize: 20, fontWeight: '800', color: COLORS.ink }}>
                                {monogramFor(p.name)}
                              </Text>
                            </View>
                          )}
                          {(isBestPrice || isTopRated) && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
                              {isBestPrice && (
                                <View
                                  style={{
                                    backgroundColor: '#ECFDF5',
                                    borderWidth: 1,
                                    borderColor: '#BBF7D0',
                                    borderRadius: 4,
                                    paddingHorizontal: 5,
                                    paddingVertical: 1,
                                  }}
                                >
                                  <Text style={{ fontSize: 9, fontWeight: '800', color: COLORS.emerald }}>
                                    {isEn ? 'BEST PRICE' : 'ምርጥ ዋጋ'}
                                  </Text>
                                </View>
                              )}
                              {isTopRated && (
                                <View
                                  style={{
                                    backgroundColor: COLORS.goldSoft,
                                    borderWidth: 1,
                                    borderColor: COLORS.goldBorder,
                                    borderRadius: 4,
                                    paddingHorizontal: 5,
                                    paddingVertical: 1,
                                  }}
                                >
                                  <Text style={{ fontSize: 9, fontWeight: '800', color: COLORS.accentStrong }}>
                                    {isEn ? 'TOP RATED' : 'ከፍተኛ ደረጃ'}
                                  </Text>
                                </View>
                              )}
                            </View>
                          )}
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 12, fontWeight: '700', color: COLORS.ink, minHeight: 32 }}
                          >
                            {isEn ? p.name : p.nameAm}
                          </Text>
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '800',
                              color: isBestPrice ? COLORS.emerald : COLORS.ink,
                              marginTop: 3,
                            }}
                          >
                            ETB {p.price.toLocaleString('en-US')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>

                {visibleRows.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: COLORS.white,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: COLORS.line,
                      padding: 16,
                    }}
                  >
                    <Text style={{ fontSize: 12, color: COLORS.muted, textAlign: 'center' }}>
                      {isEn
                        ? 'All compared specifications match identically.'
                        : 'ሁሉም የተወዳደሩ ዝርዝሮች ተመሳሳይ ናቸው።'}
                    </Text>
                  </View>
                ) : (
                  visibleRows.map((row) => (
                    <View
                      key={row.key}
                      style={{
                        backgroundColor: COLORS.white,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: COLORS.line,
                        padding: 10,
                        marginBottom: 8,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: COLORS.subtle,
                          letterSpacing: 0.6,
                          textTransform: 'uppercase',
                          marginBottom: 6,
                        }}
                      >
                        {row.label}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {row.values.map((val, idx) => (
                          <Text
                            key={`${row.key}-${idx}`}
                            style={{
                              width: colWidth - 6,
                              fontSize: 11.5,
                              lineHeight: 16,
                              fontWeight: val.highlight ? '800' : '500',
                              color:
                                val.highlight === 'success'
                                  ? COLORS.emerald
                                  : val.highlight === 'accent'
                                    ? COLORS.accentStrong
                                    : COLORS.ink,
                            }}
                          >
                            {val.text}
                          </Text>
                        ))}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
