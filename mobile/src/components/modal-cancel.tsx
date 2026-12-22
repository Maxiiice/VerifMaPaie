import { router, Stack } from 'expo-router';
import { Platform, Pressable } from 'react-native';

import { T } from '@/components/ui';

/** « Annuler » en haut à gauche des feuilles modales iOS (sur Android, la flèche retour du système suffit). */
export function ModalCancel({ title }: { title?: string }) {
  return (
    <Stack.Screen
      options={{
        ...(title ? { title } : {}),
        headerLeft:
          Platform.OS === 'ios'
            ? () => (
                <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
                  <T>Annuler</T>
                </Pressable>
              )
            : undefined,
      }}
    />
  );
}
