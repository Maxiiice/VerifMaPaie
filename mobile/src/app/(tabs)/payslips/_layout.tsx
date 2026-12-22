import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/stack-options';
import { useTheme } from '@/hooks/use-theme';

export default function Layout() {
  const t = useTheme();
  return (
    <Stack screenOptions={tabStackOptions(t)}>
      <Stack.Screen name="index" options={{ title: "Bulletins" }} />
      <Stack.Screen name="[id]" options={{ title: 'Bulletin', headerLargeTitle: false }} />
    </Stack>
  );
}
