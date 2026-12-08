import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, Text, TouchableOpacity, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { colorSwatchHex, type Language, type Product } from "../domain";
import {
  COLORS,
  GALLERY_WIDTH,
  PDP_SLIDE_HEIGHT,
  SCREEN_WIDTH,
  monogramFor,
  resolveImageSource,
} from "../themeAndCopy";
import { styles } from "../styles";

export function ZoomablePhoto({
  source,
  resizeMode,
  slideHeight = PDP_SLIDE_HEIGHT,
  resetKey,
  language = 'en',
  onZoomChange,
}: {
  source: any;
  resizeMode: 'contain' | 'cover';
  slideHeight?: number;
  resetKey?: string | number;
  language?: Language;
  onZoomChange?: (zoomed: boolean) => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const currentScale = useRef(1);
  const startScale = useRef(1);
  const currentPan = useRef({ x: 0, y: 0 });
  const startPan = useRef({ x: 0, y: 0 });
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomScaleNum, setZoomScaleNum] = useState(1);

  const clampPan = (x: number, y: number, s: number) => {
    const maxX = Math.max(0, ((s - 1) * GALLERY_WIDTH) / 2);
    const maxY = Math.max(0, ((s - 1) * slideHeight) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const updateZoomState = (nextScale: number) => {
    const zoomed = nextScale > 1.05;
    setIsZoomed(zoomed);
    setZoomScaleNum(Number(nextScale.toFixed(1)));
    onZoomChange?.(zoomed);
  };

  const resetZoom = () => {
    currentScale.current = 1;
    startScale.current = 1;
    currentPan.current = { x: 0, y: 0 };
    startPan.current = { x: 0, y: 0 };
    updateZoomState(1);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    resetZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const setScaleTo = (next: number) => {
    const clampedScale = Math.min(3.5, Math.max(1, Number(next.toFixed(1))));
    if (clampedScale <= 1.05) {
      resetZoom();
      return;
    }
    currentScale.current = clampedScale;
    startScale.current = clampedScale;
    const clamped = clampPan(currentPan.current.x, currentPan.current.y, clampedScale);
    currentPan.current = clamped;
    updateZoomState(clampedScale);
    Animated.parallel([
      Animated.spring(scale, { toValue: clampedScale, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: clamped.x, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: clamped.y, useNativeDriver: true }),
    ]).start();
  };

  const toggleDoubleTapZoom = () => {
    if (currentScale.current > 1.1) {
      resetZoom();
    } else {
      setScaleTo(2.2);
    }
  };

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onBegin(() => {
          startScale.current = currentScale.current;
        })
        .onUpdate((event) => {
          const nextScale = Math.min(3.5, Math.max(1, startScale.current * event.scale));
          currentScale.current = nextScale;
          scale.setValue(nextScale);
          const clamped = clampPan(currentPan.current.x, currentPan.current.y, nextScale);
          currentPan.current = clamped;
          translateX.setValue(clamped.x);
          translateY.setValue(clamped.y);
          updateZoomState(nextScale);
        })
        .onEnd(() => {
          startScale.current = currentScale.current;
          if (currentScale.current <= 1.05) {
            resetZoom();
          }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scale, translateX, translateY, slideHeight],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(isZoomed)
        .maxPointers(1)
        .onBegin(() => {
          startPan.current = { ...currentPan.current };
        })
        .onUpdate((event) => {
          if (currentScale.current <= 1.05) return;
          const clamped = clampPan(
            startPan.current.x + event.translationX,
            startPan.current.y + event.translationY,
            currentScale.current,
          );
          currentPan.current = clamped;
          translateX.setValue(clamped.x);
          translateY.setValue(clamped.y);
        })
        .onEnd(() => {
          startPan.current = { ...currentPan.current };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isZoomed, translateX, translateY, slideHeight],
  );

  const doubleTapGesture = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(2)
        .runOnJS(true)
        .onEnd(() => {
          toggleDoubleTapZoom();
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const composedGesture = useMemo(
    () => Gesture.Simultaneous(pinchGesture, panGesture, doubleTapGesture),
    [pinchGesture, panGesture, doubleTapGesture],
  );

  return (
    <View style={styles.zoomWrapper}>
      <GestureDetector gesture={composedGesture}>
        <View style={styles.zoomTouchArea} collapsable={false}>
          <Animated.Image
            source={source}
            style={[
              styles.detailRealPhoto,
              {
                transform: [{ translateX }, { translateY }, { scale }],
              },
            ]}
            resizeMode={resizeMode}
          />
        </View>
      </GestureDetector>
      <View style={styles.zoomHintBadge}>
        <Text style={styles.zoomHintText}>
          {isZoomed
            ? language === 'en'
              ? `${zoomScaleNum}× · Drag to inspect weave`
              : `${zoomScaleNum}× · ለማየት ይጎትቱ`
            : language === 'en'
              ? 'Pinch or 2× tap to zoom'
              : 'ለማጉላት ይቆንጥጡ ወይም 2× ይንኩ'}
        </Text>
      </View>
      <View style={styles.zoomControlsBar}>
        <TouchableOpacity
          onPress={() => setScaleTo(zoomScaleNum - 0.5)}
          style={styles.zoomCtrlBtn}
          accessibilityLabel="Zoom out"
        >
          <Text style={styles.zoomCtrlBtnText}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={isZoomed ? resetZoom : () => setScaleTo(2.0)}
          style={styles.zoomCtrlReadout}
        >
          <Text style={styles.zoomCtrlReadoutText}>
            {isZoomed ? `${zoomScaleNum}× Reset` : '1.0×'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setScaleTo(zoomScaleNum + 0.5)}
          style={styles.zoomCtrlBtn}
          accessibilityLabel="Zoom in"
        >
          <Text style={styles.zoomCtrlBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function TrackerStepRow({
  label,
  done,
  isCurrent,
}: {
  label: string;
  done: boolean;
  isCurrent: boolean;
}) {
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isCurrent) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 850,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 850,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [isCurrent, pulseAnim]);

  const dotScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.2],
  });

  const haloScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.9],
  });

  const haloOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0.1],
  });

  return (
    <View style={styles.trackerStepRow}>
      <View style={styles.trackerDotWrap}>
        {isCurrent && (
          <Animated.View
            style={[
              styles.trackerDotPulseRing,
              {
                transform: [{ scale: haloScale }],
                opacity: haloOpacity,
              },
            ]}
          />
        )}
        <Animated.View
          style={[
            styles.trackerDot,
            done && styles.trackerDotActive,
            isCurrent && styles.trackerDotCurrent,
            isCurrent && { transform: [{ scale: dotScale }] },
          ]}
        />
      </View>
      <Text
        style={[
          styles.trackerStepText,
          done && styles.trackerStepTextActive,
          isCurrent && styles.trackerStepTextCurrent,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export const computeEatRemainingSeconds = () => {
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const msPerDay = 24 * 60 * 60 * 1000;
  const nowEat = Date.now() + eatOffsetMs;
  return Math.max(0, Math.floor((msPerDay - (nowEat % msPerDay)) / 1000));
};

export const FlashCountdownBadge = React.memo(function FlashCountdownBadge() {
  const [secsLeft, setSecsLeft] = useState(computeEatRemainingSeconds);
  useEffect(() => {
    const timer = setInterval(() => {
      setSecsLeft(computeEatRemainingSeconds());
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const hrs = Math.floor(secsLeft / 3600);
  const mins = Math.floor((secsLeft % 3600) / 60);
  const secs = secsLeft % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return (
    <View style={styles.countdownBadge}>
      <Text style={styles.countdownText}>
        <Text style={{ color: COLORS.accentStrong }}>◷ </Text>
        {pad2(hrs)}:{pad2(mins)}:{pad2(secs)}
      </Text>
    </View>
  );
});

export const ExpoProductCard = React.memo(function ExpoProductCard({
  product,
  language,
  isSaved,
  apiBaseUrl,
  samplePhotoLabel,
  deptLabel,
  onOpenDetails,
  onToggleFavorite,
}: {
  product: Product;
  language: Language;
  isSaved: boolean;
  apiBaseUrl: string;
  samplePhotoLabel: string;
  deptLabel: string;
  onOpenDetails: (p: Product) => void;
  onToggleFavorite: (id: string) => void;
}) {
  const hasRealPhoto = Boolean(product.images && product.images.length > 0);
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;
  const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
  const displayImg = product.images?.[0];
  const kickerText = product.brand || product.category;

  const { swatches, totalSwatchCount } = useMemo(() => {
    if (product.colorSwatches && product.colorSwatches.length > 0) {
      return {
        swatches: product.colorSwatches.slice(0, 3).map((sw) => ({
          name: sw.name,
          hex: sw.hex || colorSwatchHex(sw.name),
        })),
        totalSwatchCount: product.colorSwatches.length,
      };
    }
    const seen = new Set<string>();
    const list: Array<{ name: string; hex: string }> = [];
    for (const v of product.variants ?? []) {
      const key = (v.color || '').trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ name: v.color, hex: colorSwatchHex(v.color) });
    }
    return {
      swatches: list.slice(0, 3),
      totalSwatchCount: list.length,
    };
  }, [product.colorSwatches, product.variants]);

  return (
    <View style={styles.card}>
      <View style={styles.productPhoto}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.photoTapArea}
          onPress={() => onOpenDetails(product)}
        >
          {hasRealPhoto && displayImg ? (
            <Image
              source={resolveImageSource(displayImg, apiBaseUrl)}
              style={[styles.productRealPhoto, totalStock <= 0 && { opacity: 0.65 }]}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placardWrap}>
              <View style={styles.placardHairline} />
              <Text style={styles.placardDept}>{deptLabel.toUpperCase()}</Text>
              <View style={styles.placardMonogramCircle}>
                <Text style={styles.placardMonogram}>{monogramFor(product.name)}</Text>
              </View>
              <Text style={styles.placardNote}>{samplePhotoLabel}</Text>
            </View>
          )}
        </TouchableOpacity>
        {totalStock <= 0 ? (
          <View style={[styles.badgeTag, { backgroundColor: COLORS.ink, borderColor: COLORS.ink }]}>
            <Text style={styles.badgeTagTextWhite}>
              {language === 'en' ? 'SOLD OUT' : 'አልቋል'}
            </Text>
          </View>
        ) : discountPct ? (
          <View style={[styles.badgeTag, { backgroundColor: COLORS.accentStrong, borderColor: COLORS.accentStrong }]}>
            <Text style={styles.badgeTagTextWhite}>−{discountPct}%</Text>
          </View>
        ) : product.badge ? (
          <View style={styles.badgeTag}>
            <Text style={styles.badgeTagText}>{product.badge}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.heartButton}
          onPress={() => onToggleFavorite(product.id)}
          accessibilityLabel={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Text style={[styles.heartText, isSaved && styles.heartTextActive]}>
            {isSaved ? '♥' : '♡'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cardBody}>
        <View>
          {/* Quiet Metadata Kicker + Rating */}
          <View style={styles.cardMetaTopRow}>
            <Text style={styles.cardMetaSource} numberOfLines={1}>
              {kickerText}
            </Text>
            {product.rating && product.rating > 0 ? (
              <Text style={styles.ratingMini}>
                <Text style={{ color: COLORS.accentStrong }}>★</Text> {product.rating.toFixed(1)}
              </Text>
            ) : null}
          </View>

          <TouchableOpacity onPress={() => onOpenDetails(product)}>
            <Text style={styles.productName} numberOfLines={2}>
              {language === 'en' ? product.name : product.nameAm}
            </Text>
          </TouchableOpacity>
        </View>

        <View>
          {/* Price + Color Swatch Dots */}
          <View style={styles.cardBottom}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
              <Text style={[styles.price, discountPct ? { color: COLORS.accentStrong } : null]} numberOfLines={1}>
                ETB {product.price.toLocaleString('en-US')}
              </Text>
              {product.compareAtPrice && product.compareAtPrice > product.price ? (
                <Text style={styles.strikePrice} numberOfLines={1}>
                  {product.compareAtPrice.toLocaleString('en-US')}
                </Text>
              ) : null}
            </View>

            {swatches.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                {swatches.map((sw) => (
                  <View
                    key={`${product.id}-sw-${sw.name}`}
                    style={[styles.cardSwatchDot, { backgroundColor: sw.hex }]}
                  />
                ))}
                {totalSwatchCount > swatches.length && (
                  <Text style={{ fontSize: 9.5, color: COLORS.subtle, fontWeight: '600' }}>
                    +{totalSwatchCount - swatches.length}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Primary Action Button */}
          <View style={styles.cardActionsRow}>
            {totalStock <= 0 ? (
              <TouchableOpacity
                style={styles.cardNotifyPill}
                onPress={() => onOpenDetails(product)}
              >
                <Text style={styles.cardNotifyPillText} numberOfLines={1}>
                  {language === 'en' ? 'Notify When Back' : 'ሲመጣ አሳውቁኝ'}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.cardQuickAddPill}
                onPress={() => onOpenDetails(product)}
              >
                <Text style={styles.cardQuickAddPillText} numberOfLines={1}>
                  {language === 'en' ? 'Select Options' : 'መጠን ይምረጡ'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </View>
  );
});
