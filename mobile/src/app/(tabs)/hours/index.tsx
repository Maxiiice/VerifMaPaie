import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HeaderButton } from '@/components/header-button';
import { Badge, Banner, Button, Card, Empty, Group, Loading, Row, Screen, Section, T } from '@/components/ui';
import { MonoDigits, Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, dayLabel, duration, money, monthKeyOf, monthLabel, shiftMonth, timeOf, workedMinutes } from '@/lib/format';
import { entryDay } from '@/lib/shift';
import type { Entry, Month } from '@/lib/types';

const KIND_LABEL: Record<Entry['kind'], string> = { NORMAL: 'Normal', NIGHT: 'Nuit', SUNDAY: 'Dimanche', HOLIDAY: 'Férié', ON_CALL: 'Astreinte' };

export default function Hours() {
  const t = useTheme();
  const current = monthKeyOf(new Date());
  const [month, setMonth] = useState(current);
  const { data, error, refreshing, refresh, reload } = useApi<Month>(`/api/v1/hours?mois=${month}`);
  const shown = data?.month === month ? data : null;

  const today = dayKey(new Date());
  const newEntry = () => router.push({ pathname: '/entry', params: { date: month === current ? today : `${month}-01` } });

  const byDay = new Map<string, Entry[]>();
  for (const e of [...(shown?.entries ?? [])].sort((a, b) => b.start.localeCompare(a.start))) {
    const k = entryDay(e.start);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const contractLabel = (id: string) => shown?.contracts.find((c) => c.contract.id === id)?.contract.label ?? '';

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <HeaderButton label="Ajouter un poste" ios="plus" md="add" onPress={newEntry} /> }} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <View style={styles.monthBar}>
          <HeaderButton label="Mois précédent" ios="chevron.left" md="chevron_left" onPress={() => setMonth(shiftMonth(month, -1))} />
          <T variant="headline" accessibilityRole="header">
            {monthLabel(month)}
          </T>
          {month < current ? <HeaderButton label="Mois suivant" ios="chevron.right" md="chevron_right" onPress={() => setMonth(shiftMonth(month, 1))} /> : <View style={{ width: 34 }} />}
        </View>

        {error && !shown ? <Banner message={error.message} onRetry={reload} /> : null}
        {!shown && !error ? <Loading /> : null}

        {shown ? (
          <>
            {shown.contracts.map(({ contract, counters, expected }) => {
              const extras = [
                ...counters.overtime.filter((x) => x.minutes > 0).map((x) => [x.label, x.minutes] as const),
                ...counters.complementary.filter((x) => x.minutes > 0).map((x) => [x.label, x.minutes] as const),
                ['Heures de nuit', counters.nightMinutes] as const,
                ['Dimanche', counters.sundayMinutes] as const,
                ['Jours fériés', counters.holidayMinutes] as const,
                ['Astreinte', counters.onCallMinutes] as const,
              ].filter(([, m]) => m > 0);
              return (
                <Card key={contract.id}>
                  <T variant="footnote" muted>
                    {contract.label.toUpperCase()}
                  </T>
                  <View style={styles.big}>
                    <T variant="largeTitle" style={MonoDigits}>
                      {duration(counters.workedMinutes)}
                    </T>
                    <T muted>
                      {counters.daysWorked} jour{counters.daysWorked > 1 ? 's' : ''} travaillé{counters.daysWorked > 1 ? 's' : ''}
                    </T>
                  </View>
                  {extras.map(([label, minutes]) => (
                    <View key={label} style={styles.line}>
                      <T variant="callout" muted>
                        {label}
                      </T>
                      <T variant="callout" style={MonoDigits}>
                        {duration(minutes)}
                      </T>
                    </View>
                  ))}
                  {counters.overtimeUnconfigured ? <Badge tone="unset" label="Seuils d'heures sup. non paramétrés" /> : null}
                  {expected ? (
                    <View style={[styles.expected, { borderTopColor: t.border }]}>
                      <View style={styles.line}>
                        <T variant="callout" muted>
                          Brut attendu{expected.grossPartial ? ' (partiel)' : ''}
                        </T>
                        <T variant="headline" style={MonoDigits}>
                          {money(expected.gross)}
                        </T>
                      </View>
                      {expected.netPaid != null ? (
                        <View style={styles.line}>
                          <T variant="callout" muted>
                            Net à payer estimé
                          </T>
                          <T variant="headline" style={MonoDigits}>
                            {money(expected.netPaid)}
                          </T>
                        </View>
                      ) : null}
                      {expected.unconfigured.length ? (
                        <T variant="footnote" muted>
                          Non paramétré : {expected.unconfigured.join(', ')}. Déposez un bulletin pour compléter les taux.
                        </T>
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            })}

            {shown.alerts.map((a) => (
              <Banner key={`${a.kind}-${a.date}`} tone="missing" message={`${dayLabel(a.date)} : ${a.message}`} />
            ))}

            {byDay.size === 0 ? (
              <Empty
                title="Aucun poste ce mois-ci"
                message="Les postes pointés avec le chrono ou ajoutés à la main apparaissent ici."
                action={<Button title="Ajouter un poste" variant="secondary" onPress={newEntry} />}
              />
            ) : (
              [...byDay.entries()].map(([day, entries]) => (
                <Section key={day} title={`${dayLabel(day)} · ${duration(entries.reduce((s, e) => s + workedMinutes(e), 0))}`}>
                  <Group>
                    {entries.map((e, i) => (
                      <Row
                        key={e.id}
                        last={i === entries.length - 1}
                        title={`${timeOf(e.start)} – ${e.end ? timeOf(e.end) : 'en cours'}`}
                        subtitle={[contractLabel(e.contractId), e.missionLabel, e.kind !== 'NORMAL' ? KIND_LABEL[e.kind] : null, e.breakMinutes ? `${duration(e.breakMinutes)} de pause` : null]
                          .filter(Boolean)
                          .join(' · ')}
                        value={duration(workedMinutes(e))}
                        onPress={e.end ? () => router.push({ pathname: '/entry', params: { entry: JSON.stringify(e) } }) : undefined}
                      />
                    ))}
                  </Group>
                </Section>
              ))
            )}
          </>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  big: { gap: Spacing.one },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Spacing.three },
  expected: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three, gap: Spacing.two },
});
