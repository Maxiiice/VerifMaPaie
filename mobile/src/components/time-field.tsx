import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, dayLabel, timeOf } from '@/lib/format';
import { at } from '@/lib/shift';

type Props = {
  label: string;
  mode: 'date' | 'time';
  /** « AAAA-MM-JJ » (date) ou « HH:MM » (heure) */
  value: string;
  onChange: (value: string) => void;
  error?: boolean;
  maximumDate?: Date;
};

const toDate = (mode: Props['mode'], value: string) => (mode === 'date' ? at(value, '12:00') : at(dayKey(new Date()), value || '00:00'));
const fromDate = (mode: Props['mode'], d: Date) => (mode === 'date' ? dayKey(d) : timeOf(d));

/** Sélecteur système : roue/calendrier iOS compact, boîte de dialogue Android, saisie libre dans l'aperçu web. */
export function TimeField({ label, mode, value, onChange, error, maximumDate }: Props) {
  const t = useTheme();
  const scheme = useColorScheme();
  const border = { borderColor: error ? t.gap : t.border, backgroundColor: t.card };

  if (Platform.OS === 'ios') {
    return (
      <View style={[styles.row, border]}>
        <T style={{ flex: 1 }}>{label}</T>
        <DateTimePicker
          value={toDate(mode, value)}
          mode={mode}
          display="compact"
          locale="fr-FR"
          maximumDate={maximumDate}
          themeVariant={scheme === 'dark' ? 'dark' : 'light'}
          accessibilityLabel={label}
          onChange={(_e: DateTimePickerEvent, d?: Date) => d && onChange(fromDate(mode, d))}
        />
      </View>
    );
  }

  if (Platform.OS === 'android') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${mode === 'date' ? dayLabel(value) : value}`}
        onPress={() =>
          DateTimePickerAndroid.open({
            value: toDate(mode, value),
            mode,
            is24Hour: true,
            maximumDate,
            onChange: (e, d) => {
              if (e.type === 'set' && d) onChange(fromDate(mode, d));
            },
          })
        }
        style={({ pressed }) => [styles.row, border, { opacity: pressed ? 0.75 : 1 }]}>
        <T style={{ flex: 1 }}>{label}</T>
        <T variant="headline">{mode === 'date' ? dayLabel(value) : value}</T>
      </Pressable>
    );
  }

  return (
    <View style={[styles.row, border]}>
      <T style={{ flex: 1 }}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={mode === 'date' ? 'AAAA-MM-JJ' : 'HH:MM'}
        placeholderTextColor={t.textSecondary}
        style={[styles.web, { color: t.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.small + 2, paddingHorizontal: Spacing.four, paddingVertical: Spacing.one },
  web: { fontSize: 17, fontWeight: '600', textAlign: 'right', minWidth: 110, paddingVertical: Spacing.two },
});
