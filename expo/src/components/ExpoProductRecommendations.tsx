import React, { useEffect, useState } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { Language, Product } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { COLORS, resolveImageSource } from '../themeAndCopy';

type RecSnapshot = {
  id: string;
  name: string;
  nameAm?: string;
  price: number;
  oldPrice?: number;
  thumbnail?: string;
  images?: string[];
  pairedFromOrders?: boolean;
};

type ExpoProductRecommendationsProps = {
  apiBaseUrl: string;
  productId: string;
  language: Language;
  localProducts: Product[];
  onOpenProductId: (productId: string) => void;
};

export function ExpoProductRecommendations({
  apiBaseUrl,
  productId,
  language,
  localProducts,
  onOpenProductId,
}: ExpoProductRecommendationsProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [fbt, setFbt] = useState<RecSnapshot[]>([]);
  const [similar, setSimilar] = useState<RecSnapshot[]>([]);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    safeFetchJson<{
      frequentlyBoughtTogether?: RecSnapshot[];
      similar?: RecSnapshot[];
    }>(`${base}/api/products/${encodeURIComponent(productId)}/recommendations`)
      .then((data) => {
        if (!active || !data) return;
        setFbt(Array.isArray(data.frequentlyBoughtTogether) ? data.frequentlyBoughtTogether : []);
        setSimilar(Array.isArray(data.similar) ? data.similar : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [base, productId]);

  if (fbt.length === 0 && similar.length === 0) return null;

  const renderShelf = (title: string, items: RecSnapshot[], keyPrefix: string) => (
    <View style={{ marginTop: 14, gap: 7 }}>
      <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.ink }}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>
        {items.map((item) => {
          const local = localProducts.find((p) => p.id === item.id);
          const img = local?.images?.[0] || item.thumbnail || item.images?.[0];
          return (
            <TouchableOpacity
              key={`${keyPrefix}-${item.id}`}
              onPress={() => onOpenProductId(item.id)}
              style={{
                width: 126,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: COLORS.line,
                backgroundColor: COLORS.white,
                overflow: 'hidden',
              }}
            >
              <View style={{ width: '100%', height: 122, backgroundColor: COLORS.sand }}>
                {img ? (
                  <Image
                    source={resolveImageSource(img, apiBaseUrl)}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                  />
                ) : null}
                {item.pairedFromOrders && (
                  <View
                    style={{
                      position: 'absolute',
                      left: 5,
                      bottom: 5,
                      backgroundColor: '#D9741F',
                      borderRadius: 4,
                      paddingHorizontal: 5,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800' }}>
                      {isEn ? 'Paired' : 'ተጣማጅ'}
                    </Text>
                  </View>
                )}
              </View>
              <View style={{ padding: 7, gap: 2 }}>
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: COLORS.ink }}>
                  {isEn ? item.name : item.nameAm || item.name}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '900', color: COLORS.ink }}>
                  ETB {item.price.toLocaleString('en-US')}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View>
      {fbt.length > 0 &&
        renderShelf(
          isEn ? 'Complete the Look (Server Picks)' : 'አብረው የሚሄዱ ምርቶች',
          fbt,
          'fbt-srv',
        )}
      {similar.length > 0 &&
        renderShelf(
          isEn ? 'Similar Boutique Styles' : 'ተመሳሳይ ስታይሎች',
          similar,
          'sim-srv',
        )}
    </View>
  );
}
