import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge, Banner, Button, Card, Group, Loading, Row, Screen, Section, T } from '@/components/ui';
import { MonoDigits, Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { shareReport } from '@/lib/files';
import { decimal, money, monthLabel } from '@/lib/format';
import { FINDING, findingValue, scoreTone } from '@/lib/payslip-status';
import type { Finding, PayslipDetail } from '@/lib/types';

const GROUPS: Record<Finding['group'], string> = {
  EXPECTED: 'Comparaison avec vos heures',
  HOURS: 'Heures payées',
  ARITHMETIC: 'Calculs des lignes',
  TOTALS: 'Totaux',
  RATE_CHANGE: 'Taux modifiés',
};

export default function PayslipScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh, reload } = useApi<PayslipDetail>(`/api/v1/payslips/${id}`);
  const [showOk, setShowOk] = useState(false);
  const [showLines, setShowLines] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  if (!data && !error) return <Loading />;
  if (!data) return <Screen><Banner message={error!.message} onRetry={reload} /></Screen>;

  const check = data.check;
  const issues = check?.findings.filter((f) => f.status === 'MISMATCH' || f.status === 'MISSING').length ?? 0;
  const tone = scoreTone(check?.score ?? null, issues);
  const toneColor = { ok: t.ok, gap: t.gap, missing: t.missing, unset: t.unset }[tone];
  const findings = check?.findings.filter((f) => showOk || f.status !== 'OK') ?? [];
  const okCount = check?.findings.filter((f) => f.status === 'OK').length ?? 0;

  async function report() {
    setSharing(true);
    setShareError(null);
    try {
      await shareReport(data!.id, data!.month);
    } catch (e) {
      setShareError(e instanceof Error ? e.message : 'Rapport indisponible.');
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: monthLabel(data.month) }} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {data.status === 'FAILED' ? <Banner message={data.parseError ?? "Le bulletin n'a pas pu être lu. Essayez avec le PDF d'origine ou une photo plus nette."} /> : null}

        <Card>
          <T variant="footnote" muted>
            {[data.contract?.label, data.contract?.employerName].filter(Boolean).join(' · ').toUpperCase()}
          </T>
          {check?.score != null ? (
            <View style={styles.score}>
              <T variant="largeTitle" color={toneColor} style={[MonoDigits, { fontSize: 48, lineHeight: 56 }]}>
                {check.score} %
              </T>
              <T muted>des contrôles conformes</T>
            </View>
          ) : (
            <Badge tone="unset" label="Pas encore vérifié" />
          )}
          {check?.summary ? <T>{check.summary}</T> : null}
          <View style={[styles.totals, { borderTopColor: t.border }]}>
            {(
              [
                ['Brut', data.totals.gross],
                ['Net avant impôt', data.totals.netBeforeTax],
                ['Impôt prélevé', data.totals.withholding],
                ['Net payé', data.totals.netPaid],
              ] as const
            )
              .filter(([, v]) => v != null)
              .map(([label, v]) => (
                <View key={label} style={styles.line}>
                  <T variant="callout" muted>
                    {label}
                  </T>
                  <T variant="headline" style={MonoDigits}>
                    {money(v)}
                  </T>
                </View>
              ))}
            {data.totals.hoursPaid != null ? (
              <View style={styles.line}>
                <T variant="callout" muted>
                  Heures payées
                </T>
                <T variant="headline" style={MonoDigits}>
                  {decimal(data.totals.hoursPaid)} h
                </T>
              </View>
            ) : null}
          </View>
        </Card>

        <Button title="Partager le rapport PDF" variant="secondary" icon={{ ios: 'square.and.arrow.up', md: 'share' }} onPress={report} loading={sharing} />
        {shareError ? <Banner message={shareError} /> : null}

        {check ? (
          <Section
            title={issues ? `Points à regarder (${issues})` : 'Contrôles'}
            footer={okCount && !showOk ? `${okCount} contrôle${okCount > 1 ? 's' : ''} conforme${okCount > 1 ? 's' : ''} masqué${okCount > 1 ? 's' : ''}.` : undefined}>
            {findings.length ? (
              <View style={{ gap: Spacing.three }}>
                {findings.map((f, i) => (
                  <FindingCard key={`${f.code}-${i}`} f={f} />
                ))}
              </View>
            ) : (
              <Banner tone="ok" message="Aucun écart : tout ce qui a pu être contrôlé est conforme." />
            )}
            {okCount ? <Button title={showOk ? 'Masquer les contrôles conformes' : 'Afficher les contrôles conformes'} variant="plain" onPress={() => setShowOk((v) => !v)} /> : null}
          </Section>
        ) : null}

        {data.lines.length ? (
          <Section title={`Lignes lues (${data.lines.length})`}>
            {showLines ? (
              <Group>
                {data.lines.map((l, i) => (
                  <Row
                    key={i}
                    last={i === data.lines.length - 1}
                    title={l.label}
                    subtitle={[l.codeLabel, l.base != null && l.rate != null ? `${decimal(l.base)} × ${decimal(l.rate, 4)}` : null].filter(Boolean).join(' · ') || undefined}
                    value={l.amount != null ? money(l.amount) : undefined}
                  />
                ))}
              </Group>
            ) : null}
            <Button title={showLines ? 'Masquer les lignes' : 'Afficher les lignes du bulletin'} variant="plain" onPress={() => setShowLines((v) => !v)} />
          </Section>
        ) : null}
      </Screen>
    </>
  );
}

function FindingCard({ f }: { f: Finding }) {
  const meta = FINDING[f.status];
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.findingHead}>
        <Badge tone={meta.tone} label={meta.label} />
        <T variant="caption" muted>
          {GROUPS[f.group]}
        </T>
      </View>
      <T variant="headline">{f.label}</T>
      {f.expected != null || f.actual != null ? (
        <View style={styles.compare}>
          <View style={{ flex: 1 }}>
            <T variant="caption" muted>
              ATTENDU
            </T>
            <T style={MonoDigits}>{findingValue(f.code, f.expected, money, decimal)}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T variant="caption" muted>
              SUR LE BULLETIN
            </T>
            <T style={MonoDigits}>{findingValue(f.code, f.actual, money, decimal)}</T>
          </View>
        </View>
      ) : null}
      {f.explanation ? (
        <T variant="callout" muted>
          {f.explanation}
        </T>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  score: { gap: Spacing.one },
  totals: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three, gap: Spacing.two },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Spacing.three },
  findingHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  compare: { flexDirection: 'row', gap: Spacing.four },
});
