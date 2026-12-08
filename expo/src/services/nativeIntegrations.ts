import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import type { DeliveryCoordinates } from '../domain';
import { proxyFetch } from '../proxyApi';

let notificationHandlerConfigured = false;

export function ensureExpoNotificationHandler(): void {
  if (notificationHandlerConfigured || Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    notificationHandlerConfigured = true;
  } catch {
    // Safe fallback if notification module is unavailable in simulator/web
  }
}

export async function registerPushTokenSafely(
  apiBaseUrl: string,
  authToken: string,
): Promise<{ ok: boolean; token?: string }> {
  if (!authToken || Platform.OS === 'web') {
    return { ok: false };
  }
  try {
    ensureExpoNotificationHandler();
    if (!Device.isDevice) {
      return { ok: false };
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Belika Store',
        importance: Notifications.AndroidImportance.DEFAULT,
      }).catch(() => {});
    }

    const existingPerm = await Notifications.getPermissionsAsync();
    let finalStatus = existingPerm.status;
    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') {
      return { ok: false };
    }

    const extraEasId = (Constants?.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId;
    const easConfigId = (Constants as unknown as { easConfig?: { projectId?: string } })?.easConfig
      ?.projectId;
    const projectId = extraEasId || easConfigId;

    const pushTokenResult = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = String(pushTokenResult?.data ?? '').trim();
    if (!token.startsWith('ExponentPushToken[')) {
      return { ok: false };
    }

    const base = apiBaseUrl.replace(/\/+$/, '');
    const res = await proxyFetch(`${base}/api/auth/push-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ expoPushToken: token }),
    });
    return { ok: res.ok, token };
  } catch {
    return { ok: false };
  }
}

export async function getNativeGpsCoordinates(): Promise<{
  ok: boolean;
  coords?: DeliveryCoordinates;
  reason?: 'denied' | 'unavailable';
}> {
  if (Platform.OS !== 'web') {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        return { ok: false, reason: 'denied' };
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (
        Number.isFinite(pos?.coords?.latitude) &&
        Number.isFinite(pos?.coords?.longitude)
      ) {
        return {
          ok: true,
          coords: {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          },
        };
      }
    } catch {
      // Fall through to browser/runtime geolocation fallback
    }
  }

  const geo = (globalThis as { navigator?: { geolocation?: { getCurrentPosition?: Function } } })
    ?.navigator?.geolocation;
  if (!geo?.getCurrentPosition) {
    return { ok: false, reason: 'unavailable' };
  }

  return await new Promise((resolve) => {
    try {
      geo.getCurrentPosition(
        (pos: { coords: { latitude: number; longitude: number } }) => {
          resolve({
            ok: true,
            coords: {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
            },
          });
        },
        (err: { code?: number } | undefined) => {
          resolve({
            ok: false,
            reason: err?.code === 1 ? 'denied' : 'unavailable',
          });
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      );
    } catch {
      resolve({ ok: false, reason: 'unavailable' });
    }
  });
}
