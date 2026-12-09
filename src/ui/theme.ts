// Cores, fontes, contexto de tema e medidas do esboço aprovado (etapa 3 do PLANO).
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { createContext, createElement, useContext, useMemo, type PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';

import { paletteOf, themedCache, type Palette, type Scheme } from './palette';

export { paletteOf, palettes, ratingColorsOf, type Palette, type Scheme } from './palette';

export interface ThemeValue {
  scheme: Scheme;
  colors: Palette;
  setScheme: (next: Scheme) => void;
}

const ThemeContext = createContext<ThemeValue>({
  scheme: 'light',
  colors: paletteOf('light'),
  setScheme: () => {},
});

export function ThemeProvider({
  scheme,
  setScheme,
  children,
}: PropsWithChildren<{ scheme: Scheme; setScheme: (next: Scheme) => void }>) {
  const value = useMemo<ThemeValue>(
    () => ({ scheme, colors: paletteOf(scheme), setScheme }),
    [scheme, setScheme],
  );
  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

/** Cria um StyleSheet em cache por modo (claro/escuro), sem mutação global. */
export function createThemedStyles<T extends StyleSheet.NamedStyles<T>>(
  make: (colors: Palette, scheme: Scheme) => T,
): (scheme: Scheme) => T {
  return themedCache((colors, scheme) => StyleSheet.create(make(colors, scheme)));
}

export function useThemedStyles<T>(stylesFor: (scheme: Scheme) => T): T {
  const { scheme } = useTheme();
  return stylesFor(scheme);
}

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  numbers: 'SpaceGrotesk_600SemiBold',
  display: 'SpaceGrotesk_700Bold',
} as const;

export const fontAssets = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
};
