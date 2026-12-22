import { Platform } from 'react-native';

/**
 * Couleurs de VérifMaPaie, reprises du site (globals.css, oklch converti en hex) :
 * encre bleu nuit, papier crème et surligneur jaune-vert pour l'action principale.
 */
export const Colors = {
  light: {
    background: '#fcf9f2',
    card: '#fffdfa',
    text: '#141e31',
    textSecondary: '#525b6c',
    border: '#ddd9cf',
    fill: '#f2ede4',
    primary: '#141e31',
    onPrimary: '#fcf9f2',
    marker: '#e9f15a',
    onMarker: '#141e31',
    ok: '#006d42',
    okSoft: '#d3f5e0',
    gap: '#c2181d',
    gapSoft: '#ffe5e0',
    missing: '#925000',
    missingSoft: '#ffecc9',
    unset: '#5c6372',
    unsetSoft: '#e8ebf2',
  },
  dark: {
    background: '#0a101d',
    card: '#121928',
    text: '#f2eee6',
    textSecondary: '#a9b1c2',
    border: '#2e3545',
    fill: '#1e2637',
    primary: '#e1e950',
    onPrimary: '#0d1528',
    marker: '#e1e950',
    onMarker: '#0d1528',
    ok: '#6cd79d',
    okSoft: '#153524',
    gap: '#ff7e72',
    gapSoft: '#4a231f',
    missing: '#f5b75b',
    missingSoft: '#422f13',
    unset: '#a7aebb',
    unsetSoft: '#242933',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export const Spacing = { one: 4, two: 8, three: 12, four: 16, five: 24, six: 32 } as const;
export const Radius = { small: 10, card: 16, pill: 999 } as const;

/** Chiffres à chasse fixe pour le chrono et les montants. */
export const MonoDigits = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };

export const Fonts = {
  rounded: Platform.select({ ios: 'ui-rounded', default: undefined }),
};
