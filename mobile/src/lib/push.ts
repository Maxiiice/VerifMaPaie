import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { getItem, KEYS, setItem } from '@/lib/storage';

/**
 * Rappels de pointage en notification native : le jeton APNs (iPhone) ou FCM (Android) de l'appareil
 * est confié au serveur (/api/push/native), qui envoie lui-même les rappels (scripts/send-reminders.ts).
 */
const native = Platform.OS === 'ios' || Platform.OS === 'android';
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function configureNotifications() {
  if (!native) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function pushEnabled(): Promise<boolean> {
  return !!(await getItem(KEYS.push));
}

export async function registerPush(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!native) return { ok: false, message: "Les rappels sont disponibles dans l'application installée sur le téléphone." };
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('rappels', { name: 'Rappels de pointage', importance: AndroidImportance.DEFAULT });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return { ok: false, message: 'Notifications refusées. Autorisez-les pour VérifMaPaie dans les Réglages du téléphone.' };
  let token: Notifications.DevicePushToken;
  try {
    token = await Notifications.getDevicePushTokenAsync();
  } catch {
    return {
      ok: false,
      message: inExpoGo
        ? "Expo Go ne reçoit pas les notifications de l'application : installez la version de développement (voir mobile/README.md)."
        : "Le téléphone n'a pas fourni de jeton de notification. Réessayez plus tard.",
    };
  }
  if (typeof token.data !== 'string') return { ok: false, message: "Ce navigateur ne reçoit pas les rappels de l'application." };
  await api('/api/push/native', { method: 'POST', body: { platform: Platform.OS, token: token.data } });
  await setItem(KEYS.push, token.data);
  return { ok: true };
}

export async function unregisterPush() {
  const token = await getItem(KEYS.push);
  if (!token) return;
  await setItem(KEYS.push, null);
  await api('/api/push/native', { method: 'DELETE', body: { token } });
}
