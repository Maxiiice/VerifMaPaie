import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

/**
 * Aperçu web : la barre d'onglets native n'existe pas dans un navigateur. Cette barre du bas reproduit
 * celle du téléphone (même ordre, mêmes symboles, mêmes libellés) pour juger l'application telle qu'elle sera.
 */
const TABS: { name: string; href: '/' | '/hours' | '/payslips' | '/account'; label: string; icon: IconName }[] = [
  { name: 'today', href: '/', label: "Aujourd'hui", icon: { ios: 'clock.fill', md: 'schedule' } },
  { name: 'hours', href: '/hours', label: 'Heures', icon: { ios: 'calendar', md: 'calendar_month' } },
  { name: 'payslips', href: '/payslips', label: 'Bulletins', icon: { ios: 'doc.text.fill', md: 'receipt_long' } },
  { name: 'account', href: '/account', label: 'Compte', icon: { ios: 'person.crop.circle.fill', md: 'account_circle' } },
];

export default function AppTabs() {
  const t = useTheme();
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View style={StyleSheet.flatten([styles.bar, { backgroundColor: t.card, borderTopColor: t.border }])}>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton label={tab.label} icon={tab.icon} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}

function TabButton({ label, icon, isFocused, ...props }: Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { label: string; icon: IconName }) {
  const t = useTheme();
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: isFocused }} style={styles.item}>
      <View style={[styles.pill, isFocused && { backgroundColor: t.marker }]}>
        <Icon ios={icon.ios} md={icon.md} size={22} color={isFocused ? t.onMarker : t.textSecondary} />
      </View>
      <Text style={[styles.label, { color: isFocused ? t.text : t.textSecondary, fontWeight: isFocused ? '700' : '500' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, paddingBottom: 8 },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 50 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11 },
});
