import { forwardRef, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { selection } from '@/lib/haptics';

/** Largeur de lecture : sur iPad, iPhone Duo déplié ou en paysage, le contenu reste centré et lisible. */
const MAX_WIDTH = 680;

type ScreenProps = {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  keyboard?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

/** Écran défilant sous l'en-tête natif (grand titre iOS), avec « tirer pour actualiser ». */
export function Screen({ children, refreshing, onRefresh, keyboard, contentStyle }: ScreenProps) {
  const t = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.background }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={keyboard ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.textSecondary} /> : undefined}
      contentContainerStyle={[styles.screen, contentStyle]}>
      {children}
    </ScrollView>
  );
}

type TextVariant = 'largeTitle' | 'title' | 'headline' | 'body' | 'callout' | 'footnote' | 'caption';

const TEXT: Record<TextVariant, TextStyle> = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  callout: { fontSize: 16, lineHeight: 21 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
};

type TProps = Pick<TextProps, 'numberOfLines' | 'selectable' | 'accessibilityLabel' | 'accessibilityRole'> & {
  variant?: TextVariant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
};

export function T({ variant = 'body', muted, color, style, children, ...rest }: TProps) {
  const t = useTheme();
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={variant === 'largeTitle' ? 1.6 : 2.4}
      style={[TEXT[variant], { color: color ?? (muted ? t.textSecondary : t.text) }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

/** Groupe titré, façon Réglages. */
export function Section({ title, footer, children, action }: { title?: string; footer?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      {(title || action) && (
        <View style={styles.sectionHeader}>
          {title ? (
            <T variant="footnote" muted style={styles.sectionTitle}>
              {title.toUpperCase()}
            </T>
          ) : (
            <View />
          )}
          {action}
        </View>
      )}
      {children}
      {footer ? (
        <T variant="footnote" muted style={styles.sectionFooter}>
          {footer}
        </T>
      ) : null}
    </View>
  );
}

type ButtonVariant = 'primary' | 'marker' | 'secondary' | 'plain' | 'destructive';

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  size?: 'regular' | 'large';
  accessibilityHint?: string;
};

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style, size = 'regular', accessibilityHint }: ButtonProps) {
  const t = useTheme();
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: t.primary, fg: t.onPrimary },
    marker: { bg: t.marker, fg: t.onMarker },
    secondary: { bg: t.fill, fg: t.text },
    plain: { bg: 'transparent', fg: t.text },
    destructive: { bg: t.gapSoft, fg: t.gap },
  };
  const c = palette[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        size === 'large' && styles.buttonLarge,
        { backgroundColor: c.bg, opacity: off ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <>
          {icon ? <Icon ios={icon.ios} md={icon.md} color={c.fg} size={size === 'large' ? 22 : 18} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.8} style={[styles.buttonText, size === 'large' && styles.buttonTextLarge, { color: c.fg }]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

type FieldProps = TextInputProps & { label: string; error?: string; hint?: string };

export const Field = forwardRef<ComponentRef<typeof TextInput>, FieldProps>(function Field({ label, error, hint, style, ...input }, ref) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <T variant="footnote" muted>
        {label}
      </T>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={t.textSecondary}
        maxFontSizeMultiplier={2}
        style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: error ? t.gap : t.border }, style]}
        {...input}
      />
      {error ? (
        <T variant="footnote" color={t.gap}>
          {error}
        </T>
      ) : hint ? (
        <T variant="footnote" muted>
          {hint}
        </T>
      ) : null}
    </View>
  );
});

/** Choix exclusif en pastilles (contrat, type de poste…). */
export function Choice<V extends string>({ options, value, onChange, label }: { options: { value: V; label: string }[]; value: V | null; onChange: (v: V) => void; label?: string }) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      {label ? (
        <T variant="footnote" muted>
          {label}
        </T>
      ) : null}
      <View style={styles.chips} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                selection();
                onChange(o.value);
              }}
              style={({ pressed }) => [styles.chip, { backgroundColor: on ? t.primary : t.fill, opacity: pressed ? 0.75 : 1 }]}>
              <Text maxFontSizeMultiplier={1.8} style={[styles.chipText, { color: on ? t.onPrimary : t.text }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  icon?: IconName & { color?: string };
  accessory?: ReactNode;
  destructive?: boolean;
  last?: boolean;
};

/** Ligne de liste, avec chevron quand elle ouvre un écran. */
export function Row({ title, subtitle, value, onPress, icon, accessory, destructive, last }: RowProps) {
  const t = useTheme();
  const body = (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
      {icon ? <Icon ios={icon.ios} md={icon.md} color={icon.color ?? t.textSecondary} size={22} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T color={destructive ? t.gap : undefined}>{title}</T>
        {subtitle ? (
          <T variant="footnote" muted>
            {subtitle}
          </T>
        ) : null}
      </View>
      {value ? (
        <T muted style={styles.rowValue}>
          {value}
        </T>
      ) : null}
      {accessory}
      {onPress && !accessory ? <Icon ios="chevron.right" md="chevron_right" size={14} color={t.textSecondary} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: pressed ? t.fill : 'transparent' })}>
      {body}
    </Pressable>
  );
}

export function Group({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={[styles.group, { backgroundColor: t.card, borderColor: t.border }]}>{children}</View>;
}

type Tone = 'ok' | 'gap' | 'missing' | 'unset';

export function Badge({ tone, label }: { tone: Tone; label: string }) {
  const t = useTheme();
  const colors = { ok: [t.okSoft, t.ok], gap: [t.gapSoft, t.gap], missing: [t.missingSoft, t.missing], unset: [t.unsetSoft, t.unset] }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[0] }]}>
      <Text maxFontSizeMultiplier={1.6} style={[styles.badgeText, { color: colors[1] }]}>
        {label}
      </Text>
    </View>
  );
}

/** Message dans l'écran (pas d'alerte) : erreur, information ou succès. */
export function Banner({ tone = 'gap', message, onRetry }: { tone?: Tone; message: string; onRetry?: () => void }) {
  const t = useTheme();
  const colors = { ok: [t.okSoft, t.ok], gap: [t.gapSoft, t.gap], missing: [t.missingSoft, t.missing], unset: [t.unsetSoft, t.unset] }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: colors[0] }]} accessibilityRole="alert">
      <T variant="callout" color={colors[1]} style={{ flex: 1 }}>
        {message}
      </T>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
          <T variant="headline" color={colors[1]}>
            Réessayer
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <T variant="headline" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T muted style={{ textAlign: 'center' }}>
        {message}
      </T>
      {action}
    </View>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={t.textSecondary} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: Spacing.four, paddingBottom: Spacing.six * 2, gap: Spacing.five, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  card: { borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.four, gap: Spacing.three },
  section: { gap: Spacing.two },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.two },
  sectionTitle: { letterSpacing: 0.4 },
  sectionFooter: { paddingHorizontal: Spacing.two },
  button: { minHeight: 50, borderRadius: Radius.small + 4, paddingHorizontal: Spacing.five, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  buttonLarge: { minHeight: 64, borderRadius: Radius.card + 4, paddingHorizontal: Spacing.four },
  buttonText: { fontSize: 17, fontWeight: '600' },
  buttonTextLarge: { fontSize: 20, fontWeight: '700' },
  field: { gap: Spacing.two },
  input: { minHeight: 50, borderWidth: 1, borderRadius: Radius.small + 2, paddingHorizontal: Spacing.four, fontSize: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { minHeight: 40, paddingHorizontal: Spacing.four, borderRadius: Radius.pill, justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '600' },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three, paddingRight: Spacing.four, marginLeft: Spacing.four },
  rowValue: { textAlign: 'right', flexShrink: 1 },
  group: { borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  badge: { alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: Spacing.three, paddingVertical: 3 },
  badgeText: { fontSize: 13, fontWeight: '600' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.four, borderRadius: Radius.card },
  empty: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.six, paddingHorizontal: Spacing.four },
  loading: { paddingVertical: Spacing.six * 2, alignItems: 'center' },
});
