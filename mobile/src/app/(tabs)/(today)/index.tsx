import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner, Button, Card, Choice, Empty, Group, Loading, Row, Screen, Section, T } from '@/components/ui';
import { MonoDigits, Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { newClientId } from '@/lib/api';
import { clock, dayLabel, duration, greeting, timeOf, workedMinutes } from '@/lib/format';
import { success, tap, warning } from '@/lib/haptics';
import { readPause, resumeTimer, startTimer, stopTimer, writePause, type LocalPause } from '@/lib/timer';
import type { Entry, Me } from '@/lib/types';

const KIND_LABEL: Record<Entry['kind'], string> = { NORMAL: 'Normal', NIGHT: 'Nuit', SUNDAY: 'Dimanche', HOLIDAY: 'Férié', ON_CALL: 'Astreinte' };

export default function Today() {
  const t = useTheme();
  const { data, error, refreshing, refresh, reload } = useApi<Me>('/api/v1/me');
  const [pause, setPause] = useState<LocalPause | null>(null);
  const [contractId, setContractId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'gap'; message: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const running = data?.running ?? null;
  const contracts = (data?.contracts ?? []).filter((c) => c.status !== 'ENDED');
  const chosen = contractId && contracts.some((c) => c.id === contractId) ? contractId : (contracts[0]?.id ?? null);
  const paused = !!(running && pause && pause.clientId === running.clientId);

  useFocusEffect(
    useCallback(() => {
      readPause().then(setPause);
    }, []),
  );

  // Le chrono avance chaque seconde tant qu'un pointage est ouvert
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  async function act(fn: () => Promise<string | void>) {
    setBusy(true);
    setNotice(null);
    try {
      const message = await fn();
      success();
      if (message) setNotice({ tone: 'ok', message });
      setPause(await readPause());
      await reload();
    } catch (e) {
      warning();
      setNotice({ tone: 'gap', message: e instanceof Error ? e.message : 'Action impossible.' });
    } finally {
      setBusy(false);
    }
  }

  const start = () => act(async () => void (await startTimer(newClientId(), chosen!, null)));
  const pauseNow = async () => {
    if (!running) return;
    tap();
    const p = { clientId: running.clientId, since: new Date().toISOString() };
    await writePause(p);
    setPause(p);
    setNotice({ tone: 'ok', message: 'Pause non payée en cours. Touchez « Je reprends » à votre retour.' });
  };
  const resume = () => act(async () => `Reprise : ${duration(await resumeTimer(running!, pause!))} de pause déduites.`);
  const stop = () => act(async () => (await stopTimer(running!, paused ? pause : null), 'Journée enregistrée. Bon repos !'));

  if (!data && !error) return <Loading />;

  const elapsed = running
    ? Math.max(0, ((paused ? Date.parse(pause!.since) : now) - Date.parse(running.start)) / 1000 - running.breakMinutes * 60)
    : 0;
  const done = (data?.todayEntries ?? []).filter((e) => e.end);
  const totalToday = done.reduce((s, e) => s + workedMinutes(e), 0);
  const contractOf = (id: string) => data?.contracts.find((c) => c.id === id)?.label ?? '';

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {error && !data ? <Banner message={error.message} onRetry={reload} /> : null}
      {data ? (
        <>
          <View style={{ gap: Spacing.one }}>
            <T variant="title">
              {greeting()}
              {data.user.name ? `, ${data.user.name}` : ''}
            </T>
            <T muted>{dayLabel(data.today)}</T>
          </View>

          {contracts.length === 0 ? (
            <Card>
              <Empty
                title="Ajoutez votre contrat"
                message="Indiquez votre employeur ou votre agence et votre durée de travail : le chrono et le calcul des heures en ont besoin."
                action={<Button title="Ajouter un contrat" variant="marker" onPress={() => router.push('/contract')} style={{ alignSelf: 'stretch' }} />}
              />
            </Card>
          ) : (
            <Card style={[styles.timer, running && !paused && { borderColor: t.marker, borderWidth: 2 }]}>
              <T variant="footnote" muted style={{ textAlign: 'center' }}>
                {running ? (paused ? 'EN PAUSE (NON PAYÉE)' : `EN COURS DEPUIS ${timeOf(running.start)}`) : 'PRÊT À POINTER'}
              </T>
              <T
                variant="largeTitle"
                style={[styles.clock, MonoDigits, paused && { opacity: 0.5 }]}
                accessibilityLabel={running ? `Temps travaillé : ${duration(elapsed / 60)}` : undefined}>
                {clock(elapsed)}
              </T>
              {running ? (
                <T muted style={{ textAlign: 'center' }}>
                  {contractOf(running.contractId)}
                  {running.breakMinutes ? ` · ${duration(running.breakMinutes)} de pause` : ''}
                </T>
              ) : contracts.length > 1 ? (
                <Choice options={contracts.map((c) => ({ value: c.id, label: c.label }))} value={chosen} onChange={setContractId} />
              ) : (
                <T muted style={{ textAlign: 'center' }}>
                  {contracts[0].label}
                </T>
              )}
              {!running ? (
                <Button title="Je commence" variant="marker" size="large" icon={{ ios: 'play.fill', md: 'play_arrow' }} onPress={start} loading={busy} />
              ) : (
                <View style={styles.actions}>
                  {paused ? (
                    <Button title="Je reprends" variant="marker" size="large" onPress={resume} loading={busy} style={{ flex: 1 }} />
                  ) : (
                    <Button title="Pause" variant="secondary" size="large" onPress={pauseNow} disabled={busy} style={{ flex: 1 }} />
                  )}
                  <Button title="Je termine" size="large" onPress={stop} loading={busy && !paused} disabled={busy} style={{ flex: 1 }} />
                </View>
              )}
            </Card>
          )}

          {notice ? <Banner tone={notice.tone} message={notice.message} /> : null}

          <Section
            title={done.length ? `Aujourd'hui · ${duration(totalToday)}` : "Aujourd'hui"}
            action={
              contracts.length ? (
                <Button title="Ajouter" variant="plain" icon={{ ios: 'plus', md: 'add' }} onPress={() => router.push({ pathname: '/entry', params: { date: data.today } })} />
              ) : undefined
            }>
            {done.length ? (
              <Group>
                {done.map((e, i) => (
                  <Row
                    key={e.id}
                    last={i === done.length - 1}
                    title={`${timeOf(e.start)} – ${timeOf(e.end!)}`}
                    subtitle={[contractOf(e.contractId), e.kind !== 'NORMAL' ? KIND_LABEL[e.kind] : null, e.breakMinutes ? `${duration(e.breakMinutes)} de pause` : null].filter(Boolean).join(' · ')}
                    value={duration(workedMinutes(e))}
                    onPress={() => router.push({ pathname: '/entry', params: { entry: JSON.stringify(e) } })}
                  />
                ))}
              </Group>
            ) : (
              <T muted style={{ paddingHorizontal: Spacing.two }}>
                Aucun poste terminé aujourd&apos;hui. Lancez le chrono en arrivant, ou ajoutez un poste après coup.
              </T>
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  timer: { paddingVertical: Spacing.five, gap: Spacing.four },
  clock: { fontSize: 56, lineHeight: 64, textAlign: 'center', fontWeight: '600', letterSpacing: -1 },
  actions: { flexDirection: 'row', gap: Spacing.three },
});
