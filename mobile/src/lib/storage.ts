import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Petites valeurs persistantes. Sur téléphone : trousseau iOS / Keystore Android (jeton de connexion compris).
 * Dans l'aperçu web : localStorage (aperçu de développement uniquement).
 */
const web = Platform.OS === 'web';

export async function getItem(key: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key);
}

export async function setItem(key: string, value: string | null): Promise<void> {
  if (web) {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const setJson = (key: string, value: unknown) => setItem(key, value === null ? null : JSON.stringify(value));

export const KEYS = {
  token: 'vmp.token',
  user: 'vmp.user',
  pause: 'vmp.pause',
  lock: 'vmp.lock',
  push: 'vmp.push',
} as const;
