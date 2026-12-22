import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { success, warning } from '@/lib/haptics';
import { useSession } from '@/lib/session';

export default function Register() {
  const t = useTheme();
  const { register } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!consent) return setError(new ApiError(400, 'consent', "Acceptez la politique de confidentialité pour créer votre compte."));
    setBusy(true);
    setError(null);
    try {
      await register({ name, email, password });
      success();
    } catch (e) {
      warning();
      setError(e instanceof ApiError ? e : new ApiError(0, 'error', 'Inscription impossible.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen keyboard contentStyle={{ maxWidth: 480 }}>
      <T muted>Gratuit, sans publicité. Vos données restent les vôtres : export et suppression à tout moment.</T>
      <View style={{ gap: Spacing.four }}>
        <Field label="Prénom (facultatif)" value={name} onChangeText={setName} autoComplete="given-name" textContentType="givenName" />
        <Field
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          error={error?.field('email')}
        />
        <Field
          label="Mot de passe"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules="minlength: 10; required: lower; required: digit;"
          hint="10 caractères minimum, lettres et chiffres."
          error={error?.field('password')}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          <Switch value={consent} onValueChange={setConsent} accessibilityLabel="J'accepte la politique de confidentialité" trackColor={{ true: t.ok }} />
          <Pressable style={{ flex: 1 }} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/confidentialite`)} accessibilityRole="link">
            <T variant="callout">
              J&apos;accepte la <T variant="callout" style={{ textDecorationLine: 'underline' }}>politique de confidentialité</T>
            </T>
          </Pressable>
        </View>
        {error && !error.field('email') && !error.field('password') ? <Banner message={error.message} /> : null}
        <Button title="Créer mon compte" onPress={submit} loading={busy} />
      </View>
    </Screen>
  );
}
