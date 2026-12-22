import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

export type Provider = 'google' | 'apple';

/** Résultat d'une connexion chez Google ou Apple : le jeton d'identité signé, à faire vérifier par le serveur. */
export type ProviderResult = { idToken: string; name?: string } | { cancelled: true };

export class SocialUnavailable extends Error {}

const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** Expo Go et le navigateur n'embarquent pas le module Google : il faut une version de développement. */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const googleReady = Platform.OS !== 'web' && !inExpoGo && !!WEB_CLIENT_ID && (Platform.OS !== 'ios' || !!IOS_CLIENT_ID);

/** Apple n'existe que sur iPhone et iPad (sur Android, Google et l'e-mail suffisent). */
export const appleSupported = Platform.OS === 'ios';

export async function appleAvailable(): Promise<boolean> {
  if (!appleSupported) return false;
  const Apple = await import('expo-apple-authentication');
  return Apple.isAvailableAsync().catch(() => false);
}

export async function signInWithApple(): Promise<ProviderResult> {
  const Apple = await import('expo-apple-authentication');
  try {
    const c = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL] });
    if (!c.identityToken) throw new Error("Apple n'a pas renvoyé d'identité. Réessayez.");
    // Apple ne communique le nom qu'à la toute première autorisation
    const name = [c.fullName?.givenName, c.fullName?.familyName].filter(Boolean).join(' ') || undefined;
    return { idToken: c.identityToken, name };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return { cancelled: true };
    throw e;
  }
}

let configured = false;

export async function signInWithGoogle(): Promise<ProviderResult> {
  if (!googleReady) {
    throw new SocialUnavailable(
      inExpoGo || Platform.OS === 'web'
        ? "La connexion avec Google fonctionne dans l'application installée (version de développement ou des stores), pas dans Expo Go ni l'aperçu. Utilisez votre e-mail ici."
        : "La connexion avec Google n'est pas encore activée. Utilisez votre e-mail.",
    );
  }
  // Chargé à la demande : le module natif est absent d'Expo Go
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = await import('@react-native-google-signin/google-signin');
  if (!configured) {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, iosClientId: IOS_CLIENT_ID });
    configured = true;
  }
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await GoogleSignin.signIn();
    if (!isSuccessResponse(r)) return { cancelled: true };
    if (!r.data.idToken) throw new Error("Google n'a pas renvoyé d'identité. Réessayez.");
    // Pas de session Google gardée dans l'application : la nôtre suffit, et « Changer de compte » reste possible
    await GoogleSignin.signOut().catch(() => {});
    return { idToken: r.data.idToken, name: r.data.user.name ?? undefined };
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) return { cancelled: true };
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error('Les services Google Play sont nécessaires pour continuer avec Google.');
    }
    throw e;
  }
}
