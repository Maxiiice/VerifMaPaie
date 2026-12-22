import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Adresse du serveur VérifMaPaie.
 * - EXPO_PUBLIC_API_URL si elle est définie (mobile/.env.local, ou profil EAS) ;
 * - en développement : l'ordinateur qui fait tourner « expo start », port 3000 (« npm run dev » à la racine) ;
 * - sinon le site de production.
 */
function devServer(): string {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:3000` : 'http://localhost:3000';
}

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? devServer() : 'https://verifmapaie.fr')).replace(/\/+$/, '');

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

/** Identification de l'application auprès du serveur (en-tête x-vmp-client, statistiques d'usage). */
export const CLIENT = Platform.OS === 'ios' || Platform.OS === 'android' ? `${Platform.OS}/${APP_VERSION}` : null;

export const DEVICE_PLATFORM: 'ios' | 'android' | 'web' = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
