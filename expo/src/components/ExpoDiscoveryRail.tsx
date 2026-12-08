import React, { useEffect, useState } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { Department, Language, Product } from '../domain';
import { proxyFetch } from '../proxyApi';
import { COLORS, resolveImageSource } from '../themeAndCopy';

type DiscoverySnapshot = {
  id: string;
  name: string;
  nameAm?: string;
  department?: string;
  category?: string;
  price: number;
  oldPrice?: number;
  thumbnail?: string;
  images?: string[];
  inStock?: boolean;
  soldCount?: number;
  recentSoldCount?: number;
};

type ExpoDiscoveryRailProps = {
  apiBaseUrl: string;
  authToken: string | null;
  department: Department;
  recentlyViewedIds: string[];
  language: Language;
  localProducts: Product[];
  onOpenProductId: (productId: string) => void;
};

export function ExpoDiscoveryRail({
  apiBaseUrl,
  authToken,
  department,
  recentlyViewedIds,
  language,
  localProducts,
  onOpenProductId,
}: ExpoDiscoveryRailProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [railTab, setRailTab] = useState<'trending' | 'recommended' | 'bestsellers' | 'recent'>('trending');
  const [personalized, setPersonalized] = useState(false);
  const [trending, setTrending] = useState<DiscoverySnapshot[]>([]);
  const [recommended, setRecommended] = useState<DiscoverySnapshot[]>([]);
  const [bestSellers, setBestSellers] = useState<DiscoverySnapshot[]>([]);
  const [recentItems, setRecentItems] = useState<DiscoverySnapshot[]>([]);

  useEffect(() => {
    let active = true;
    const recentParam = recentlyViewedIds.slice(0, 12).join(',');
    const url = `${base}/api/discovery/feed?department=${encodeURIComponent(department)}&limit=10${
      recentParam ? `&recent=${encodeURIComponent(recentParam)}` : ''
    }`;
    proxyFetch(url, {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((res) => (res.ok ? (res.json() as Promise<any>) : null))
      .then((data) => {
        if (!active || !data) return;
        setPersonalized(Boolean(data.personalized));
        if (Array.isArray(data.trending)) setTrending(data.trending);
        if (Array.isArray(data.recommended)) setRecommended(data.recommended);
        if (Array.isArray(data.bestSellers)) setBestSellers(data.bestSellers);
        if (Array.isArray(data.recentlyViewed)) setRecentItems(data.recentlyViewed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiBaseUrl, authToken, base, department, recentlyViewedIds]);

  const activeList =
    railTab === 'trending'
      ? trending
      : railTab === 'recommended'
        ? recommended
        : railTab === 'bestsellers'
          ? bestSellers
          : recentItems;

  if (
    trending.length === 0 &&
    recommended.length === 0 &&
    bestSellers.length === 0 &&
    recentItems.length === 0
  ) {
    return null;
  }

  return (
    <View style={{ marginBottom: 16 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
          gap: 8,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: '800',
            color: COLORS.ink,
          }}
        >
          {isEn ? 'Curated Discovery' : 'የተመረጡ ምርቶች'}
        </Text>
        {personalized && (
          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#D9741F' }}>
            {isEn ? 'Personalized' : 'ለእርስዎ የተመረጠ'}
          </Text>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, marginBottom: 10 }}
      >
        {(
          [
            { id: 'trending', en: 'Trending Now', am: 'ተወዳጅ' },
            { id: 'recommended', en: 'For You', am: 'ለእርስዎ' },
            { id: 'bestsellers', en: 'Best Sellers', am: 'ብዙ የተሸጡ' },
            ...(recentItems.length > 0 ? [{ id: 'recent' as const, en: 'Recently Viewed', am: 'በቅርብ የታዩ' }] : []),
          ] as Array<{ id: 'trending' | 'recommended' | 'bestsellers' | 'recent'; en: string; am: string }>
        ).map((tab) => {
          const active = railTab === tab.id;
          return (
            <TouchableOpacity
              key={`disc-tab-${tab.id}`}
              onPress={() => setRailTab(tab.id)}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: active ? COLORS.ink : COLORS.line,
                backgroundColor: active ? COLORS.ink : COLORS.white,
              }}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '700',
                  color: active ? COLORS.white : COLORS.ink,
                }}
              >
                {isEn ? tab.en : tab.am}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {activeList.length === 0 ? (
        <Text style={{ fontSize: 11.5, color: COLORS.muted, paddingVertical: 8 }}>
          {isEn ? 'No picks in this view yet.' : 'በዚህ ክፍል ምንም ምርት የለም።'}
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingRight: 12 }}
        >
          {activeList.map((item) => {
            const localMatch = localProducts.find((p) => p.id === item.id);
            const imgRef = localMatch?.images?.[0] || item.thumbnail || item.images?.[0];
            return (
              <TouchableOpacity
                key={`disc-${railTab}-${item.id}`}
                onPress={() => onOpenProductId(item.id)}
                style={{
                  width: 142,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: COLORS.line,
                  backgroundColor: COLORS.white,
                  overflow: 'hidden',
                }}
              >
                <View style={{ width: '100%', height: 148, backgroundColor: COLORS.sand }}>
                  {imgRef ? (
                    <Image
                      source={resolveImageSource(imgRef, apiBaseUrl)}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="cover"
                    />
                  ) : null}
                  {typeof item.soldCount === 'number' && item.soldCount > 0 && (
                    <View
                      style={{
                        position: 'absolute',
                        left: 6,
                        bottom: 6,
                        backgroundColor: 'rgba(36, 36, 44, 0.85)',
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 4,
                      }}
                    >
                      <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#FFFFFF' }}>
                        {item.soldCount} {isEn ? 'sold' : 'ተሸጧል'}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={{ padding: 8, gap: 3 }}>
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.ink, minHeight: 30 }}
                  >
                    {isEn ? item.name : item.nameAm || item.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, flexWrap: 'wrap' }}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: COLORS.ink }}>
                      ETB {item.price.toLocaleString('en-US')}
                    </Text>
                    {item.oldPrice && item.oldPrice > item.price ? (
                      <Text
                        style={{
                          fontSize: 10,
                          color: COLORS.muted,
                          textDecorationLine: 'line-through',
                        }}
                      >
                        {item.oldPrice.toLocaleString('en-US')}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
