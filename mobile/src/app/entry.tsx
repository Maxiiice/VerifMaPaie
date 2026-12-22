import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ModalCancel } from '@/components/modal-cancel';
import { TimeField } from '@/components/time-field';
import { Banner, Button, Card, Choice, Field, Loading, Screen, Section, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { newClientId, syncOps } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { dayKey, duration, timeOf } from '@/lib/format';
import { success, warning } from '@/lib/haptics';
import { buildShift, entryDay, type PauseInput } from '@/lib/shift';
import type { Entry, EntryKind, Me } from '@/lib/types';

const KINDS: { value: EntryKind; label: string }[] = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'NIGHT', label: 'Nuit' },
  { value: 'SUNDAY', label: 'Dimanche' },
  { value: 'HOLIDAY', label: 'Férié' },
  { value: 'ON_CALL', label: 'Astreinte' },
];

function parseEntry(raw: string | undefined): Entry | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Entry;
  } catch {
    return null;
  }
}

/** Ajout ou correction d'un poste : heures, pauses non payées avec horaire (poste de nuit compris), type. */
export default function EntryScreen() {
  const params = useLocalSearchParams<{ entry?: string; date?: string }>();
  const [existing] = useState(() => parseEntry(params.entry));
  const { data } = useApi<Me>('/api/v1/me');

  const timed = existing?.breaks.reduce((s, b) => s + Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60000), 0) ?? 0;
  // Pause saisie en minutes seulement (anciens pointages) : conservée telle quelle
  const untimed = Math.max(0, (existing?.breakMinutes ?? 0) - timed);

  const [contractId, setContractId] = useState<string | null>(existing?.contractId ?? null);
  const [date, setDate] = useState(existing ? entryDay(existing.start) : (params.date ?? dayKey(new Date())));
  const [startTime, setStartTime] = useState(existing ? timeOf(existing.start) : '08:00');
  const [endTime, setEndTime] = useState(existing?.end ? timeOf(existing.end) : '16:00');
  const [pauses, setPauses] = useState<PauseInput[]>(existing?.breaks.map((b) => ({ startTime: timeOf(b.start), endTime: timeOf(b.end) })) ?? []);
  const [kind, setKind] = useState<EntryKind>(existing?.kind ?? 'NORMAL');
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<{ field?: string; index?: number; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Pas plus de 36 h dans le futur (même règle que le serveur)
  const [maxDate] = useState(() => new Date(Date.now() + 36 * 3600_000));

  if (!data) return <Loading />;
  const contracts = data.contracts.filter((c) => c.status !== 'ENDED' || c.id === existing?.contractId);
  const chosen = contractId ?? contracts[0]?.id ?? null;

  const preview = buildShift(date, startTime, endTime, pauses);
  const nightShift = preview.ok && dayKey(preview.end) !== date;

  async function save() {
    const r = buildShift(date, startTime, endTime, pauses);
    if (!r.ok) {
      warning();
      return setError({ field: r.field, index: r.index, message: r.message });
    }
    if (!chosen) return setError({ message: 'Choisissez un contrat.' });
    setBusy(true);
    setError(null);
    try {
      await syncOps([
        {
          type: 'upsertEntry',
          clientId: existing?.clientId ?? newClientId(),
          contractId: chosen,
          missionId: existing && existing.contractId === chosen ? existing.missionId : null,
          start: r.start.toISOString(),
          end: r.end.toISOString(),
          breakMinutes: Math.min(720, r.breakMinutes + untimed),
          breaks: r.breaks,
          kind,
          note: note.trim() || null,
          source: existing?.source ?? 'MANUAL',
        },
      ]);
      success();
      dataChanged();
      router.back();
    } catch (e) {
      warning();
      setError({ message: e instanceof Error ? e.message : 'Enregistrement impossible.' });
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    if (!existing) return;
    const go = async () => {
      setBusy(true);
      try {
        await syncOps([{ type: 'deleteEntry', clientId: existing.clientId }]);
        success();
        dataChanged();
        router.back();
      } catch (e) {
        setError({ message: e instanceof Error ? e.message : 'Suppression impossible.' });
        setBusy(false);
      }
    };
    if (Platform.OS === 'web') return void go();
    Alert.alert('Supprimer ce poste ?', 'Ses heures seront retirées du mois.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: go },
    ]);
  }

  const setPause = (i: number, patch: Partial<PauseInput>) => setPauses((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <Screen keyboard>
      <ModalCancel title={existing ? 'Modifier le poste' : 'Nouveau poste'} />
      {contracts.length > 1 ? <Choice label="Contrat" options={contracts.map((c) => ({ value: c.id, label: c.label }))} value={chosen} onChange={setContractId} /> : null}

      <Section title="Horaires" footer={nightShift ? 'Fin le lendemain : poste de nuit, les heures sont comptées sur les deux jours.' : undefined}>
        <View style={{ gap: Spacing.two }}>
          <TimeField label="Jour" mode="date" value={date} onChange={setDate} maximumDate={maxDate} />
          <TimeField label="Début" mode="time" value={startTime} onChange={setStartTime} error={error?.field === 'start'} />
          <TimeField label="Fin" mode="time" value={endTime} onChange={setEndTime} error={error?.field === 'end'} />
        </View>
      </Section>

      <Section
        title="Pauses non payées"
        footer="Indiquez l'heure de début et de fin : une pause à cheval sur minuit est retirée du bon jour.">
        <View style={{ gap: Spacing.three }}>
          {pauses.map((p, i) => (
            <PauseCard
              key={i}
              index={i}
              pause={p}
              error={error?.field === 'pause' && (error.index === undefined || error.index === i)}
              onChange={(patch) => setPause(i, patch)}
              onRemove={() => setPauses((ps) => ps.filter((_, j) => j !== i))}
            />
          ))}
          {untimed ? <T muted>+ {duration(untimed)} de pause sans horaire (saisie sur le site).</T> : null}
          <Button
            title="Ajouter une pause"
            variant="secondary"
            icon={{ ios: 'plus', md: 'add' }}
            onPress={() => setPauses((ps) => [...ps, { startTime: '12:00', endTime: '12:30' }])}
          />
        </View>
      </Section>

      <Choice label="Type de poste" options={KINDS} value={kind} onChange={setKind} />
      <Field label="Note (facultatif)" value={note} onChangeText={setNote} maxLength={500} multiline style={{ minHeight: 80, paddingTop: 14, textAlignVertical: 'top' }} />

      {preview.ok ? (
        <T muted style={{ textAlign: 'center' }}>
          Temps de travail : {duration((preview.end.getTime() - preview.start.getTime()) / 60000 - preview.breakMinutes - untimed)}
        </T>
      ) : null}
      {error ? <Banner message={error.message} /> : null}
      <Button title="Enregistrer" onPress={save} loading={busy} />
      {existing ? <Button title="Supprimer ce poste" variant="destructive" onPress={remove} disabled={busy} /> : null}
    </Screen>
  );
}

function PauseCard({ index, pause, error, onChange, onRemove }: { index: number; pause: PauseInput; error: boolean; onChange: (p: Partial<PauseInput>) => void; onRemove: () => void }) {
  const t = useTheme();
  return (
    <Card style={[styles.pause, error && { borderColor: t.gap, borderWidth: 1 }]}>
      <View style={styles.pauseHead}>
        <T variant="headline">Pause {index + 1}</T>
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Retirer la pause ${index + 1}`} hitSlop={10}>
          <Icon ios="trash" md="delete" size={20} color={t.gap} />
        </Pressable>
      </View>
      <TimeField label="De" mode="time" value={pause.startTime} onChange={(v) => onChange({ startTime: v })} />
      <TimeField label="À" mode="time" value={pause.endTime} onChange={(v) => onChange({ endTime: v })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  pause: { gap: Spacing.two, padding: Spacing.three },
  pauseHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
