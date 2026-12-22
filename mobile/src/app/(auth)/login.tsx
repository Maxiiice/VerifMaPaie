import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { success, warning } from '@/lib/haptics';
import { useSession } from '@/lib/session';

export default function Login() {
  const t = useTheme();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (!email.trim() || !password) return setError('Saisissez votre e-mail et votre mot de passe.');
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password, totp);
      success();
    } catch (e) {
      warning();
      if (e instanceof ApiError && (e.code === 'totp_required' || e.code === 'totp_invalid')) setNeedTotp(true);
      setError(e instanceof Error ? e.message : 'Connexion impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen keyboard contentStyle={styles.content}>
      <View style={styles.brand}>
        <Image source={require('@/assets/images/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors accessible={false} />
        <T variant="largeTitle">VérifMaPaie</T>
        <T muted style={{ textAlign: 'center' }}>
          Pointez vos heures, déposez vos bulletins : l&apos;application vérifie que chaque heure est payée.
        </T>
      </View>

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
        {error ? <Banner message={error} /> : null}
        <Button title="Se connecter" onPress={submit} loading={busy} />
      </View>

      <View style={[styles.signup, { borderColor: t.border }]}>
        <T muted>Pas encore de compte ?</T>
        <Button title="Créer un compte gratuit" variant="secondary" onPress={() => router.push('/register')} />
      </View>

      {__DEV__ ? (
        <T variant="caption" muted style={{ textAlign: 'center' }}>
          Serveur : {API_URL}
        </T>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: Spacing.six * 2, gap: Spacing.six, maxWidth: 480 },
  brand: { alignItems: 'center', gap: Spacing.three },
  logo: { width: 76, height: 76, borderRadius: Radius.card + 2 },
  signup: { gap: Spacing.three, alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.five },
});
