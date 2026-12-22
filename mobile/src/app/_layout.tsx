import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { LockGate } from '@/components/lock-gate';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { configureNotifications } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync().catch(() => {});
configureNotifications();

function navTheme(dark: boolean): Theme {
  const c = Colors[dark ? 'dark' : 'light'];
  const base = dark ? DarkTheme : DefaultTheme;
  return { ...base, colors: { ...base.colors, primary: c.text, background: c.background, card: c.background, text: c.text, border: c.border } };
}

function RootStack() {
  const { status } = useSession();
  const t = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  // Un rappel touché ouvre l'onglet Aujourd'hui
  useEffect(() => {
    if (Platform.OS === 'web' || status !== 'signedIn') return;
    const sub = Notifications.addNotificationResponseReceivedListener(() => router.navigate('/'));
    return () => sub.remove();
  }, [status]);

  if (status === 'loading') return null;

  const modal = { presentation: 'modal' as const, headerShown: true, headerTintColor: t.text, headerStyle: { backgroundColor: t.background }, contentStyle: { backgroundColor: t.background } };

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.background } }}>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="entry" options={{ ...modal, title: 'Pointage' }} />
          <Stack.Screen name="contract" options={{ ...modal, title: 'Nouveau contrat' }} />
          <Stack.Screen name="upload" options={{ ...modal, title: 'Vérifier un bulletin' }} />
          <Stack.Screen name="delete-account" options={{ ...modal, title: 'Supprimer le compte' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      <LockGate active={status === 'signedIn'} />
    </>
  );
}

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  return (
    <ThemeProvider value={navTheme(dark)}>
      <SessionProvider>
        <StatusBar style="auto" />
        <RootStack />
      </SessionProvider>
    </ThemeProvider>
  );
}
