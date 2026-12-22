import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';

export type IconName = { ios: SFSymbol; md: AndroidSymbol };

type Props = IconName & { size?: number; color: ColorValue };

/** Icône système : SF Symbols sur iPhone, Material Symbols sur Android. Décorative (le texte voisin porte le sens). */
export function Icon({ ios, md, size = 20, color }: Props) {
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color} accessibilityElementsHidden importantForAccessibility="no" />;
}
