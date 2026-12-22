import type { Palette } from '@/constants/theme';

/** En-tête natif des onglets : grand titre iOS qui se replie au défilement, barre simple sur Android. */
export function tabStackOptions(t: Palette) {
  return {
    headerLargeTitle: true,
    headerLargeTitleShadowVisible: false,
    headerShadowVisible: false,
    headerTintColor: t.text,
    headerStyle: { backgroundColor: t.background },
    headerTitleStyle: { color: t.text },
    headerLargeTitleStyle: { color: t.text },
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: t.background },
  };
}
