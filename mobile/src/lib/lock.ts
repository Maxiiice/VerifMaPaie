import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { getItem, KEYS, setItem } from '@/lib/storage';

/** Verrouillage de l'application par Face ID, Touch ID, empreinte ou code du téléphone. */
export type Biometry = { available: boolean; label: string };

export async function biometry(): Promise<Biometry> {
  if (Platform.OS === 'web') return { available: false, label: 'Verrouillage' };
  const [hardware, enrolled, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);
  const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const label = Platform.OS === 'ios' ? (face ? 'Face ID' : 'Touch ID') : face ? 'Reconnaissance faciale' : 'Empreinte digitale';
  // Sans biométrie enregistrée, le code du téléphone reste possible
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return { available: (hardware && enrolled) || level !== LocalAuthentication.SecurityLevel.NONE, label: hardware && enrolled ? label : 'Code du téléphone' };
}

export const lockEnabled = async () => (await getItem(KEYS.lock)) === '1';
export const setLockEnabled = (on: boolean) => setItem(KEYS.lock, on ? '1' : null);

export async function authenticate(reason = 'Déverrouiller VérifMaPaie'): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Annuler', fallbackLabel: 'Utiliser le code' });
  return r.success;
}
