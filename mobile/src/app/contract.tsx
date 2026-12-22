import { router } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { ModalCancel } from '@/components/modal-cancel';
import { TimeField } from '@/components/time-field';
import { Banner, Button, Choice, Field, Screen, Section, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { dayKey } from '@/lib/format';
import { success, warning } from '@/lib/haptics';
import type { ContractType } from '@/lib/types';

const TYPES: { value: ContractType; label: string }[] = [
  { value: 'INTERIM', label: 'Intérim' },
  { value: 'CDI', label: 'CDI' },
  { value: 'CDD', label: 'CDD' },
  { value: 'TEMPS_PARTIEL', label: 'Temps partiel' },
  { value: 'SAISONNIER', label: 'Saisonnier' },
  { value: 'APPRENTI', label: 'Apprenti' },
];

/** Nouveau contrat : les taux viendront des bulletins déposés, rien n'est inventé. */
export default function ContractScreen() {
  const t = useTheme();
  const [type, setType] = useState<ContractType>('INTERIM');
  const [label, setLabel] = useState('');
  const [employerName, setEmployerName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [startDate, setStartDate] = useState(dayKey(new Date()));
  const [hasEnd, setHasEnd] = useState(false);
  const [endDate, setEndDate] = useState(dayKey(new Date()));
  const [weeklyHours, setWeeklyHours] = useState('35');
  const [alsace, setAlsace] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api('/api/v1/contracts', {
        method: 'POST',
        body: {
          type,
          label: label.trim() || (type === 'INTERIM' && clientCompany.trim() ? `Mission ${clientCompany.trim()}` : employerName.trim()),
          employerName,
          clientCompany: clientCompany.trim() || undefined,
          startDate,
          endDate: hasEnd ? endDate : undefined,
          weeklyHours: Number(weeklyHours.replace(',', '.')),
          holidayRegion: alsace ? 'ALSACE_MOSELLE' : 'STANDARD',
        },
      });
      success();
      dataChanged();
      router.back();
    } catch (e) {
      warning();
      setError(e instanceof ApiError ? e : new ApiError(0, 'error', 'Enregistrement impossible.'));
    } finally {
      setBusy(false);
    }
  }

  const interim = type === 'INTERIM';
  return (
    <Screen keyboard>
      <ModalCancel />
      <Choice label="Type de contrat" options={TYPES} value={type} onChange={setType} />
      <View style={{ gap: Spacing.four }}>
        <Field
          label={interim ? "Agence d'intérim" : 'Employeur'}
          value={employerName}
          onChangeText={setEmployerName}
          autoCapitalize="words"
          error={error?.field('employerName')}
          placeholder={interim ? 'Ex. : Agence Centre' : 'Ex. : Boulangerie Martin'}
        />
        {interim ? <Field label="Entreprise utilisatrice (facultatif)" value={clientCompany} onChangeText={setClientCompany} autoCapitalize="words" /> : null}
        <Field label="Nom affiché (facultatif)" value={label} onChangeText={setLabel} error={error?.field('label')} hint="Pour reconnaître le contrat dans l'application." />
        <Field
          label="Heures par semaine"
          value={weeklyHours}
          onChangeText={setWeeklyHours}
          keyboardType="decimal-pad"
          error={error?.field('weeklyHours')}
          hint="Durée prévue au contrat (35 pour un temps plein)."
        />
      </View>
      <Section title="Dates">
        <View style={{ gap: Spacing.two }}>
          <TimeField label="Début" mode="date" value={startDate} onChange={setStartDate} error={!!error?.field('startDate')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.two }}>
            <T>Date de fin connue</T>
            <Switch value={hasEnd} onValueChange={setHasEnd} trackColor={{ true: t.ok }} accessibilityLabel="Date de fin connue" />
          </View>
          {hasEnd ? <TimeField label="Fin" mode="date" value={endDate} onChange={setEndDate} error={!!error?.field('endDate')} /> : null}
        </View>
      </Section>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three }}>
        <View style={{ flex: 1 }}>
          <T>Alsace-Moselle</T>
          <T variant="footnote" muted>
            Ajoute le Vendredi saint et la Saint-Étienne aux jours fériés.
          </T>
        </View>
        <Switch value={alsace} onValueChange={setAlsace} trackColor={{ true: t.ok }} accessibilityLabel="Alsace-Moselle" />
      </View>
      {error && !error.field('employerName') && !error.field('weeklyHours') ? <Banner message={error.message} /> : null}
      <Button title="Enregistrer le contrat" onPress={save} loading={busy} />
    </Screen>
  );
}
