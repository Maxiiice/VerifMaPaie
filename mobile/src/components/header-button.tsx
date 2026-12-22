import { Pressable } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

/** Bouton d'action de la barre de navigation (icône seule, libellé pour VoiceOver/TalkBack). */
export function HeaderButton({ label, ios, md, onPress }: IconName & { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 6 })}>
      <Icon ios={ios} md={md} size={22} color={t.text} />
    </Pressable>
  );
}
