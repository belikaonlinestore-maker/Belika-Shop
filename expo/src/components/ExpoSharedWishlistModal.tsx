import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Language } from '../domain';
import { safeFetchJson } from '../proxyApi';
import { COLORS, hubFormatShortDate, resolveImageSource } from '../themeAndCopy';

type SharedSnapshot = {
  id: string;
  name: string;
  nameAm?: string;
  price: number;
  oldPrice?: number;
  thumbnail?: string;
  images?: string[];
  inStock?: boolean;
};

type ExpoSharedWishlistModalProps = {
  visible: boolean;
  token: string | null;
  apiBaseUrl: string;
  language: Language;
  onClose: () => void;
  onOpenProductId: (productId: string) => void;
};

export function ExpoSharedWishlistModal({
  visible,
  token,
  apiBaseUrl,
  language,
  onClose,
  onOpenProductId,
}: ExpoSharedWishlistModalProps) {
  const isEn = language === 'en';
  const base = apiBaseUrl.replace(/\/+$/, '');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [items, setItems] = useState<SharedSnapshot[]>([]);

  useEffect(() => {
    if (!visible || !token) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    safeFetchJson<{
      title?: string;
      updatedAt?: string;
      products?: SharedSnapshot[];
    }>(`${base}/api/wishlist/shared/${encodeURIComponent(token)}`)
      .then((data) => {
        if (!active) return;
        setTitle(data?.title || (isEn ? 'Shared Belika Wishlist' : 'የተጋራ የምኞት ዝርዝር'));
        setUpdatedAt(data?.updatedAt || '');
        setItems(Array.isArray(data?.products) ? data.products : []);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Shared wishlist not found or revoked.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [base, isEn, token, visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(18, 18, 22, 0.56)',
          justifyContent: 'flex-end',
        }}
      >
        <View
          style={{
            backgroundColor: '#FAF8F5',
            borderTopLeftRadius: 18,
            borderTopRightRadius: 18,
            maxHeight: '85%',
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              backgroundColor: '#24242C',
              paddingHorizontal: 16,
              paddingVertical: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#F5A25A', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 }}>
                {isEn ? 'SHARED WISHLIST' : 'የተጋራ የምኞት ዝርዝር'}
              </Text>
              <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 2 }}>
                {title || (isEn ? 'Belika Wishlist' : 'የቤሊካ ምኞት ዝርዝር')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: 'rgba(255,255,255,0.16)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
            {updatedAt ? (
              <Text style={{ fontSize: 11, color: COLORS.muted }}>
                {isEn ? 'Updated:' : 'የተሻሻለው፡'} {hubFormatShortDate(updatedAt)} · {items.length}{' '}
                {isEn ? 'items' : 'ዕቃዎች'}
              </Text>
            ) : null}

            {loading ? (
              <View style={{ paddingVertical: 28, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={COLORS.ink} />
              </View>
            ) : errorMsg ? (
              <View style={{ backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#FECACA' }}>
                <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '700' }}>{errorMsg}</Text>
              </View>
            ) : items.length === 0 ? (
              <Text style={{ fontSize: 12.5, color: COLORS.muted, textAlign: 'center', paddingVertical: 20 }}>
                {isEn ? 'No public items in this wishlist yet.' : 'በዚህ ዝርዝር ውስጥ ምንም ዕቃ የለም።'}
              </Text>
            ) : (
              items.map((item) => {
                const imgRef = item.thumbnail || item.images?.[0];
                return (
                  <View
                    key={`shw-${item.id}`}
                    style={{
                      flexDirection: 'row',
                      gap: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#ECE8E2',
                      borderRadius: 12,
                      padding: 10,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 68,
                        height: 82,
                        borderRadius: 8,
                        backgroundColor: COLORS.sand,
                        overflow: 'hidden',
                      }}
                    >
                      {imgRef ? (
                        <Image
                          source={resolveImageSource(imgRef, apiBaseUrl)}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text numberOfLines={2} style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.ink }}>
                        {isEn ? item.name : item.nameAm || item.name}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: '#D9741F' }}>
                        ETB {item.price.toLocaleString('en-US')}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: item.inStock ? '#1F7A4D' : '#71717A' }}>
                        {item.inStock
                          ? isEn ? 'In Stock' : 'በክምችት አለ'
                          : isEn ? 'Out of Stock' : 'አልቋል'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        onClose();
                        onOpenProductId(item.id);
                      }}
                      style={{
                        backgroundColor: '#24242C',
                        borderRadius: 8,
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                        {isEn ? 'View' : 'እይ'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
