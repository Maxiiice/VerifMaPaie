import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * Barre d'onglets du système (UITabBar sur iPhone, barre Material 3 sur Android) :
 * l'iPhone Duo la place lui-même sur le côté quand l'écran déplié le demande.
 */
export default function TabsLayout() {
  const t = useTheme();
  // iPhone : onglet actif en couleur de texte ; Android et web : texte sur le surligneur jaune
  const selected = Platform.OS === 'ios' ? t.text : t.onMarker;
  return (
    <NativeTabs tintColor={selected} labelStyle={{ selected: { color: selected } }} indicatorColor={t.marker} iconColor={{ selected }}>
      <NativeTabs.Trigger name="(today)">
        <NativeTabs.Trigger.Label>Aujourd&apos;hui</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'clock', selected: 'clock.fill' }} md="schedule" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="hours">
        <NativeTabs.Trigger.Label>Heures</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="payslips">
        <NativeTabs.Trigger.Label>Bulletins</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'doc.text', selected: 'doc.text.fill' }} md="receipt_long" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Label>Compte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
