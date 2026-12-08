// Cores, fontes e medidas do esboço aprovado (etapa 3 do PLANO).
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { StyleSheet } from 'react-native';

import { themed } from './palette';

export * from './palette';

/** StyleSheet.create que acompanha o modo claro/escuro. */
export function themedStyles<T extends StyleSheet.NamedStyles<T>>(make: () => T): T {
  return themed(() => StyleSheet.create(make()));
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
