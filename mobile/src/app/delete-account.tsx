import { useState } from 'react';

import { ModalCancel } from '@/components/modal-cancel';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { api, ApiError } from '@/lib/api';
import { success, warning } from '@/lib/haptics';
import { setLockEnabled } from '@/lib/lock';
import { unregisterPush } from '@/lib/push';
import { useSession } from '@/lib/session';
import type { Me } from '@/lib/types';

const WORD = 'SUPPRIMER';

/**
 * Suppression définitive du compte depuis l'application (exigence App Store et Google Play).
 * Compte ouvert avec Google ou Apple, donc sans mot de passe connu : on fait taper « SUPPRIMER ».
 */
export default function DeleteAccount() {
  const { signOut, user } = useSession();
  const { data } = useApi<Me>('/api/v1/me');
  const social = (data?.user.identities ?? user?.identities ?? []).length > 0;
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = user?.isDemo || (social ? confirm.trim().toUpperCase() === WORD : !!password);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await unregisterPush().catch(() => {});
      await api('/api/v1/me', { method: 'DELETE', body: social ? { confirm: confirm.trim() } : { password } });
      success();
      await setLockEnabled(false);
      await signOut({ remote: false });
    } catch (e) {
      warning();
      setError(e instanceof ApiError ? e : new ApiError(0, 'error', 'Suppression impossible.'));
      setBusy(false);
    }
  }

  return (
    <Screen keyboard>
      <ModalCancel />
      <T variant="title">Supprimer définitivement votre compte ?</T>
      <T muted>
        Vos pointages, contrats, bulletins déposés et rapports seront effacés tout de suite. Cette action ne peut pas être annulée. Pensez à exporter vos données
        depuis le site avant, si vous souhaitez les garder.
      </T>
      {user?.isDemo ? null : social ? (
        <Field
          label={`Tapez ${WORD} pour confirmer`}
          value={confirm}
          onChangeText={setConfirm}
          autoCapitalize="characters"
          autoCorrect={false}
          error={error?.field('password')}
          hint="Votre compte est relié à Google ou Apple : pas de mot de passe à saisir."
        />
      ) : (
        <Field
          label="Mot de passe"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          error={error?.field('password')}
          hint="Pour confirmer que c'est bien vous."
        />
      )}
      {error && !error.field('password') ? <Banner message={error.message} /> : null}
      <Button title="Supprimer mon compte" variant="destructive" onPress={remove} loading={busy} disabled={!ready} />
    </Screen>
  );
}
