import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type TextInput } from 'react-native';

import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { success, warning } from '@/lib/haptics';
import { useSession } from '@/lib/session';
import { appleAvailable, signInWithApple, signInWithGoogle, SocialUnavailable, type Provider, type ProviderResult } from '@/lib/social';

const BUTTON_HEIGHT = 52;

/**
 * Première page : Apple (sur iPhone) puis Google, et l'e-mail en option.
 * Un compte est créé automatiquement à la première connexion avec Google ou Apple.
 */
export default function Login() {
  const t = useTheme();
  const dark = useColorScheme() === 'dark';
  const { signIn, signInWithProvider } = useSession();
  const [mode, setMode] = useState<'choice' | 'email'>('choice');
  const [apple, setApple] = useState(Platform.OS === 'web');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState<{ message: string; tone: 'gap' | 'unset' } | null>(null);
  const [busy, setBusy] = useState<Provider | 'email' | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    void appleAvailable().then((ok) => ok && setApple(true));
  }, []);

  async function social(provider: Provider) {
    if (busy) return;
    if (Platform.OS === 'web' && provider === 'apple') {
      return setError({ tone: 'unset', message: "Le bouton Apple s'affiche ici pour l'aperçu : la connexion avec Apple se fait sur iPhone ou iPad. Utilisez votre e-mail dans l'aperçu." });
    }
    setBusy(provider);
    setError(null);
    try {
      const r: ProviderResult = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      if ('cancelled' in r) return;
      await signInWithProvider(provider, r.idToken, r.name);
      success();
    } catch (e) {
      warning();
      const unavailable = e instanceof SocialUnavailable || (e instanceof ApiError && e.code === 'not_configured');
      setError({ tone: unavailable ? 'unset' : 'gap', message: e instanceof Error ? e.message : 'Connexion impossible.' });
      if (e instanceof ApiError && ['admin', 'email_required', 'email_unverified'].includes(e.code ?? '')) setMode('email');
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!email.trim() || !password) return setError({ tone: 'gap', message: 'Saisissez votre e-mail et votre mot de passe.' });
    setBusy('email');
    setError(null);
    try {
      await signIn(email, password, totp);
      success();
    } catch (e) {
      warning();
      if (e instanceof ApiError && (e.code === 'totp_required' || e.code === 'totp_invalid')) setNeedTotp(true);
      setError({ tone: 'gap', message: e instanceof Error ? e.message : 'Connexion impossible.' });
    } finally {
      setBusy(null);
    }
  }

  const privacy = () => WebBrowser.openBrowserAsync(`${API_URL}/confidentialite`);

  return (
    <Screen keyboard contentStyle={styles.content}>
      <View style={styles.brand}>
        <Image source={require('@/assets/images/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors accessible={false} />
        <T variant="largeTitle">VérifMaPaie</T>
        <T muted style={{ textAlign: 'center' }}>
          Pointez vos heures, déposez vos bulletins : l&apos;application vérifie que chaque heure est payée.
        </T>
      </View>

      {mode === 'choice' ? (
        <View style={{ gap: Spacing.three }}>
          {apple ? (
            Platform.OS === 'ios' ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={Radius.small + 4}
                style={[styles.provider, busy === 'apple' && { opacity: 0.5 }]}
                onPress={() => void social('apple')}
              />
            ) : (
              <ProviderButton label="Continuer avec Apple" onPress={() => void social('apple')} busy={busy === 'apple'} apple />
            )
          ) : null}
          <ProviderButton label="Continuer avec Google" onPress={() => void social('google')} busy={busy === 'google'} />

          <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.rule, { backgroundColor: t.border }]} />
            <T variant="caption" muted>
              ou
            </T>
            <View style={[styles.rule, { backgroundColor: t.border }]} />
          </View>

          <Button
            title="Continuer avec un e-mail"
            variant="secondary"
            icon={{ ios: 'envelope', md: 'mail' }}
            onPress={() => {
              setError(null);
              setMode('email');
            }}
          />
          {error ? <Banner tone={error.tone} message={error.message} /> : null}
        </View>
      ) : (
        <View style={{ gap: Spacing.four }}>
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            placeholder="vous@exemple.fr"
          />
          <Field
            ref={passwordRef}
            label="Mot de passe"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType={needTotp ? 'next' : 'go'}
            onSubmitEditing={needTotp ? undefined : submit}
          />
          {needTotp ? (
            <Field
              label="Code de vérification"
              value={totp}
              onChangeText={setTotp}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              hint="Le code à 6 chiffres de votre application d'authentification."
            />
          ) : null}
          {error ? <Banner tone={error.tone} message={error.message} /> : null}
          <Button title="Se connecter" onPress={submit} loading={busy === 'email'} />
          <View style={styles.links}>
            <Link label="Créer un compte" onPress={() => router.push('/register')} />
            <Link label="Mot de passe oublié" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/mot-de-passe-oublie`)} />
          </View>
          <Button
            title="Autres options de connexion"
            variant="plain"
            onPress={() => {
              setError(null);
              setMode('choice');
            }}
          />
        </View>
      )}

      <Pressable onPress={privacy} accessibilityRole="link" accessibilityHint="Ouvre la politique de confidentialité">
        <T variant="caption" muted style={{ textAlign: 'center' }}>
          En continuant, vous acceptez la <Text style={{ color: t.text, textDecorationLine: 'underline' }}>politique de confidentialité</Text>. Avec Google ou
          Apple, seuls votre nom et votre e-mail sont reçus.
        </T>
      </Pressable>

      {__DEV__ ? (
        <T variant="caption" muted style={{ textAlign: 'center' }}>
          Serveur : {API_URL}
        </T>
      ) : null}
    </Screen>
  );
}

/** Bouton « Continuer avec Google » aux couleurs demandées par Google (fond clair, logo G) ; Apple hors iPhone, pour l'aperçu. */
function ProviderButton({ label, onPress, busy, apple }: { label: string; onPress: () => void; busy: boolean; apple?: boolean }) {
  const dark = useColorScheme() === 'dark';
  const bg = apple ? (dark ? '#ffffff' : '#000000') : dark ? '#131314' : '#ffffff';
  const fg = apple ? (dark ? '#000000' : '#ffffff') : dark ? '#e3e3e3' : '#1f1f1f';
  const border = apple ? bg : dark ? '#8e918f' : '#747775';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      style={({ pressed }) => [styles.provider, styles.providerCustom, { backgroundColor: bg, borderColor: border, opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}>
      {apple ? null : <Image source={require('@/assets/images/google.png')} style={styles.g} accessible={false} />}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.6} style={[styles.providerText, { color: fg }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
      <T variant="callout" style={{ color: t.text, textDecorationLine: 'underline' }}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: Spacing.six * 2, gap: Spacing.six, maxWidth: 480 },
  brand: { alignItems: 'center', gap: Spacing.three },
  logo: { width: 76, height: 76, borderRadius: Radius.card + 2 },
  provider: { height: BUTTON_HEIGHT, width: '100%' },
  providerCustom: {
    borderRadius: Radius.small + 4,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  providerText: { fontSize: 17, fontWeight: '600' },
  g: { width: 20, height: 20 },
  or: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginVertical: Spacing.one },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.three },
});
