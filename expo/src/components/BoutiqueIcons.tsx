import React from "react";
import { Text, View } from "react-native";
import { COLORS, HUB_COLORS } from "../themeAndCopy";
import { styles } from "../styles";

export function BoutiqueSearchIcon({ color = COLORS.muted }: { color?: string }) {
  return (
    <View style={{ width: 18, height: 18, justifyContent: 'center', alignItems: 'center', marginRight: 8 }}>
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          borderWidth: 1.8,
          borderColor: color,
          transform: [{ translateX: -1 }, { translateY: -1 }],
        }}
      />
      <View
        style={{
          width: 6,
          height: 1.8,
          backgroundColor: color,
          position: 'absolute',
          right: 1,
          bottom: 2,
          borderRadius: 1,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

export function BoutiqueHomeIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 15,
          height: 5,
          borderWidth: 1.5,
          borderColor: color,
          borderBottomWidth: 0,
        }}
      />
      <View
        style={{
          width: 13,
          height: 9,
          borderWidth: 1.5,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'flex-end',
        }}
      >
        <View style={{ width: 4, height: 4.5, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function BoutiqueCategoriesIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 2.5, marginBottom: 2.5 }}>
        <View style={{ width: 6, height: 6, borderWidth: 1.5, borderColor: color }} />
        <View style={{ width: 6, height: 6, borderWidth: 1.5, borderColor: color }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 2.5 }}>
        <View style={{ width: 6, height: 6, borderWidth: 1.5, borderColor: color }} />
        <View style={{ width: 6, height: 6, borderWidth: 1.5, borderColor: color }} />
      </View>
    </View>
  );
}

export function BoutiqueCameraIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 6, height: 2.5, backgroundColor: color, marginBottom: 0.5 }} />
      <View
        style={{
          width: 15,
          height: 11,
          borderWidth: 1.6,
          borderColor: color,
          borderRadius: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: 1.4, borderColor: color }} />
      </View>
    </View>
  );
}

export function BoutiqueUserIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 6.5, height: 6.5, borderRadius: 3.5, borderWidth: 1.5, borderColor: color, marginBottom: 1.5 }} />
      <View
        style={{
          width: 12,
          height: 6,
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
          borderWidth: 1.5,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function BoutiqueBagIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 17, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View
        style={{
          width: 7,
          height: 4.5,
          borderTopLeftRadius: 3.5,
          borderTopRightRadius: 3.5,
          borderWidth: 1.5,
          borderBottomWidth: 0,
          borderColor: color,
          marginBottom: -1,
        }}
      />
      <View
        style={{
          width: 12.5,
          height: 10.5,
          borderWidth: 1.5,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function BoutiquePinIcon({ color = COLORS.accentStrong }: { color?: string }) {
  return (
    <View style={{ width: 13, height: 15, alignItems: 'center', justifyContent: 'flex-start' }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          borderWidth: 1.5,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: color }} />
      </View>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: 3.5,
          borderRightWidth: 3.5,
          borderTopWidth: 4.5,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderTopColor: color,
          marginTop: -1,
        }}
      />
    </View>
  );
}

export function BoutiquePhoneIcon({ color = COLORS.ink }: { color?: string }) {
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 10,
          height: 12,
          borderWidth: 1.5,
          borderColor: color,
          borderRadius: 2,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 1.5,
        }}
      >
        <View style={{ width: 4, height: 1.2, backgroundColor: color }} />
        <View style={{ width: 2.2, height: 2.2, borderRadius: 1.1, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function BoutiqueExternalLinkIcon({ color = COLORS.white }: { color?: string }) {
  return (
    <View style={{ width: 13, height: 13, justifyContent: 'flex-end', alignItems: 'flex-start' }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderWidth: 1.4,
          borderColor: color,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: 6,
          height: 6,
          borderTopWidth: 1.5,
          borderRightWidth: 1.5,
          borderColor: color,
          backgroundColor: 'transparent',
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 3,
          right: 1,
          width: 6.5,
          height: 1.5,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

export function BoutiqueSendIcon({ color = COLORS.accentStrong }: { color?: string }) {
  return (
    <View style={{ width: 13, height: 13, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderTopWidth: 1.6,
          borderRightWidth: 1.6,
          borderColor: color,
          transform: [{ rotate: '45deg' }, { translateX: -1 }],
        }}
      />
    </View>
  );
}

export function BoutiqueMessageIcon({ color = COLORS.accentStrong }: { color?: string }) {
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 12,
          height: 9.5,
          borderWidth: 1.4,
          borderColor: color,
          borderRadius: 4,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 0.5,
          left: 3,
          width: 3.5,
          height: 3.5,
          borderLeftWidth: 1.4,
          borderBottomWidth: 1.4,
          borderColor: color,
          transform: [{ rotate: '-20deg' }],
        }}
      />
    </View>
  );
}

export function BoutiquePackageIcon({ color = COLORS.accentStrong }: { color?: string }) {
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 11.5,
          height: 10.5,
          borderWidth: 1.4,
          borderColor: color,
          borderRadius: 1.5,
          alignItems: 'center',
        }}
      >
        <View style={{ width: '100%', height: 1.3, backgroundColor: color, marginTop: 3 }} />
        <View style={{ width: 1.3, height: 3, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function BoutiqueUploadIcon({ color = COLORS.ink }: { color?: string }) {
  return (
    <View style={{ width: 15, height: 15, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 6,
          height: 6,
          borderTopWidth: 1.6,
          borderLeftWidth: 1.6,
          borderColor: color,
          transform: [{ rotate: '45deg' }, { translateY: 1.5 }],
        }}
      />
      <View style={{ width: 1.6, height: 7, backgroundColor: color, marginTop: -3 }} />
      <View
        style={{
          width: 11,
          height: 4,
          borderWidth: 1.5,
          borderTopWidth: 0,
          borderColor: color,
          marginTop: 1,
        }}
      />
    </View>
  );
}

export function HubDressEmblem({ color = '#FFFFFF' }: { color?: string }) {
  return (
    <View style={{ width: 32, height: 32, position: 'relative' }}>
      <View
        style={{
          position: 'absolute',
          top: 2,
          left: 2,
          width: 18,
          height: 18,
          borderTopWidth: 4,
          borderLeftWidth: 4,
          borderColor: color,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 6,
          top: 15,
          width: 10,
          height: 4,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2,
          right: 2,
          width: 18,
          height: 18,
          borderBottomWidth: 4,
          borderRightWidth: 4,
          borderColor: HUB_COLORS.accentBright,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 6,
          bottom: 15,
          width: 10,
          height: 4,
          backgroundColor: HUB_COLORS.accentBright,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

export function HubShieldCheckIcon({ size = 24, color = HUB_COLORS.ink }: { size?: number; color?: string }) {
  return (
    <View
      style={{
        width: size,
        height: Math.round(size * 1.12),
        backgroundColor: color,
        borderTopLeftRadius: 4,
        borderTopRightRadius: 4,
        borderBottomLeftRadius: size * 0.52,
        borderBottomRightRadius: size * 0.52,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: Math.round(size * 0.54), fontWeight: '900' }}>✓</Text>
    </View>
  );
}

export function HubLockIcon({ color = HUB_COLORS.ink }: { color?: string }) {
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 11,
          height: 8,
          borderWidth: 2.2,
          borderBottomWidth: 0,
          borderColor: color,
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
          marginBottom: -1,
        }}
      />
      <View
        style={{
          width: 16,
          height: 12,
          backgroundColor: color,
          borderRadius: 3,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 3, height: 5, backgroundColor: '#FFFFFF', borderRadius: 1.5 }} />
      </View>
    </View>
  );
}

export function HubBellIcon({ color = '#FFFFFF', filled = false }: { color?: string; filled?: boolean }) {
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 4, height: 3, backgroundColor: color, borderRadius: 2, marginBottom: -1 }} />
      <View
        style={{
          width: 15,
          height: 12,
          backgroundColor: filled ? color : 'transparent',
          borderWidth: filled ? 0 : 1.9,
          borderColor: color,
          borderTopLeftRadius: 8,
          borderTopRightRadius: 8,
          borderBottomLeftRadius: 2,
          borderBottomRightRadius: 2,
        }}
      />
      <View style={{ width: 18, height: 2, backgroundColor: color, borderRadius: 1, marginTop: -0.5 }} />
      <View style={{ width: 4, height: 2.5, backgroundColor: color, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, marginTop: 1 }} />
    </View>
  );
}

export function HubSolidBagIcon({ color = HUB_COLORS.ink, size = 22 }: { color?: string; size?: number }) {
  const handleW = Math.round(size * 0.45);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: handleW,
          height: Math.round(size * 0.3),
          borderWidth: 2,
          borderBottomWidth: 0,
          borderColor: color,
          borderTopLeftRadius: handleW / 2,
          borderTopRightRadius: handleW / 2,
          marginBottom: -1,
        }}
      />
      <View
        style={{
          width: Math.round(size * 0.82),
          height: Math.round(size * 0.62),
          backgroundColor: color,
          borderRadius: 4,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: Math.round(size * 0.34), height: 2, backgroundColor: '#FFFFFF', borderRadius: 1, marginTop: -3 }} />
      </View>
    </View>
  );
}

export function TibebStrip() {
  return (
    <View style={styles.tibebStrip}>
      <View style={[styles.tibebSegment, { backgroundColor: COLORS.terracotta, flex: 2 }]} />
      <View style={[styles.tibebSegment, { backgroundColor: COLORS.ink, flex: 4 }]} />
      <View style={[styles.tibebSegment, { backgroundColor: COLORS.terracotta, flex: 2 }]} />
    </View>
  );
}
