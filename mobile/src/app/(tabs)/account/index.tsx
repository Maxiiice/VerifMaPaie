import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Alert, Platform, Switch, View } from 'react-native';

import { Banner, Button, Field, Group, Loading, Row, Screen, Section, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { API_URL, APP_VERSION } from '@/lib/config';
import { success, warning } from '@/lib/haptics';
import { authenticate, biometry, lockEnabled, setLockEnabled, type Biometry } from '@/lib/lock';
import { pushEnabled, registerPush, unregisterPush } from '@/lib/push';
import { useSession } from '@/lib/session';
import type { Me } from '@/lib/types';

const TYPE_LABEL: Record<string, string> = { INTERIM: 'Intérim', CDI: 'CDI', CDD: 'CDD', TEMPS_PARTIEL: 'Temps partiel', SAISONNIER: 'Saisonnier', APPRENTI: 'Apprenti' };
const STATUS_LABEL = { PLANNED: 'à venir', ACTIVE: 'en cours', ENDED: 'terminé' } as const;

export default function Account() {
  const t = useTheme();
  const { signOut, setUser } = useSession();
  const { data, error, refreshing, refresh, reload } = useApi<Me>('/api/v1/me');
  const [name, setName] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [bio, setBio] = useState<Biometry | null>(null);
  const [lock, setLock] = useState(false);
  const [push, setPush] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'gap'; message: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      biometry().then(setBio);
      lockEnabled().then(setLock);
      pushEnabled().then(setPush);
    }, []),
  );

  if (!data && !error) return <Loading />;
  if (!data) return <Screen><Banner message={error!.message} onRetry={reload} /></Screen>;

  const currentName = name ?? data.user.name ?? '';

  async function saveName() {
    setSavingName(true);
    try {
      await api('/api/v1/me', { method: 'PATCH', body: { name: currentName } });
      setUser({ ...data!.user, name: currentName.trim() || null });
      success();
      setName(null);
      setNotice({ tone: 'ok', message: 'Prénom enregistré.' });
      await reload();
    } catch (e) {
      setNotice({ tone: 'gap', message: e instanceof Error ? e.message : 'Enregistrement impossible.' });
    } finally {
      setSavingName(false);
    }
  }

  async function toggleLock(on: boolean) {
    // Activer comme désactiver demande la vérification : personne d'autre ne peut retirer le verrou
    if (!(await authenticate(on ? 'Activer le verrouillage' : 'Désactiver le verrouillage'))) return;
    await setLockEnabled(on);
    setLock(on);
    success();
  }

  async function togglePush(on: boolean) {
    setNotice(null);
    if (!on) {
      await unregisterPush().catch(() => {});
      setPush(false);
      return;
    }
    const r = await registerPush().catch((e: Error) => ({ ok: false as const, message: e.message }));
    if (r.ok) {
      setPush(true);
      success();
      setNotice({ tone: 'ok', message: 'Rappels activés. Réglez leurs horaires sur le site (Compte › Rappels).' });
    } else {
      warning();
      setNotice({ tone: 'gap', message: r.message });
    }
  }

  function confirmSignOut() {
    if (Platform.OS === 'web') return void signOut();
    Alert.alert('Se déconnecter ?', 'Vos données restent sur votre compte. Reconnectez-vous à tout moment.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} keyboard>
      <Section title="Profil">
        <View style={{ gap: Spacing.three }}>
          <Field label="Prénom" value={currentName} onChangeText={setName} autoComplete="given-name" textContentType="givenName" returnKeyType="done" onSubmitEditing={saveName} />
          {name !== null && name !== (data.user.name ?? '') ? <Button title="Enregistrer le prénom" onPress={saveName} loading={savingName} /> : null}
          <T variant="footnote" muted style={{ paddingHorizontal: Spacing.two }}>
            Connecté avec {data.user.email}
          </T>
        </View>
      </Section>

      {notice ? <Banner tone={notice.tone} message={notice.message} /> : null}

      <Section title="Contrats" footer="Les taux (heures sup., nuit, dimanche…) viennent de vos bulletins : rien n'est inventé.">
        <Group>
          {data.contracts.map((c) => (
            <Row
              key={c.id}
              title={c.label}
              subtitle={[TYPE_LABEL[c.type], c.employerName, c.weeklyHours ? `${String(c.weeklyHours).replace('.', ',')} h/sem.` : null, STATUS_LABEL[c.status]].filter(Boolean).join(' · ')}
            />
          ))}
          <Row title="Ajouter un contrat" icon={{ ios: 'plus.circle.fill', md: 'add_circle', color: t.text }} onPress={() => router.push('/contract')} last />
        </Group>
      </Section>

      <Section title="Sécurité et rappels">
        <Group>
          {bio?.available ? (
            <Row
              title={`Verrouiller avec ${bio.label}`}
              subtitle="Demandé à l'ouverture de l'application."
              icon={{ ios: 'faceid', md: 'fingerprint' }}
              accessory={<Switch value={lock} onValueChange={toggleLock} trackColor={{ true: t.ok }} accessibilityLabel={`Verrouiller avec ${bio.label}`} />}
            />
          ) : null}
          <Row
            title="Rappels de pointage"
            subtitle="Une notification si vous oubliez de pointer."
            icon={{ ios: 'bell.badge', md: 'notifications' }}
            accessory={<Switch value={push} onValueChange={togglePush} trackColor={{ true: t.ok }} accessibilityLabel="Rappels de pointage" />}
            last
          />
        </Group>
      </Section>

      <Section title="Plus">
        <Group>
          <Row title="Ouvrir le site complet" subtitle="Simulateur, congés, frais, export de vos données…" icon={{ ios: 'safari', md: 'open_in_browser' }} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/app`)} />
          <Row title="Confidentialité" icon={{ ios: 'hand.raised', md: 'privacy_tip' }} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/confidentialite`)} last />
        </Group>
      </Section>

      <View style={{ gap: Spacing.three }}>
        <Button title="Se déconnecter" variant="secondary" onPress={confirmSignOut} />
        {data.user.role !== 'SUPER_ADMIN' ? <Button title="Supprimer mon compte" variant="destructive" onPress={() => router.push('/delete-account')} /> : null}
        <T variant="caption" muted style={{ textAlign: 'center' }}>
          VérifMaPaie {APP_VERSION}
        </T>
      </View>
    </Screen>
  );
}
