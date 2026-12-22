import { Platform } from 'react-native';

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
    // Aperçu web : les onglets flottent en haut de la page, le titre passe dessous
    ...(Platform.OS === 'web' ? { headerStatusBarHeight: 76 } : {}),
  };
}
