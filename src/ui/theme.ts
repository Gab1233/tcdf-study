// Cores, fontes e medidas do esboço aprovado (etapa 3 do PLANO).
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';

export const colors = {
  bg: '#F4F5F2',
  surface: '#FFFFFF',
  ink: '#17211E',
  muted: '#5B6661',
  faint: '#8C9792',
  line: '#E2E5E0',
  lineStrong: '#D5DAD4',
  track: '#E6E8E3',
  divider: '#EEF0EC',
  box: '#C4CBC5',
  primary: '#0F6B5C',
  primaryDark: '#0A4F44',
  primarySoft: '#E3F0EC',
  primaryBorder: '#CFE3DC',
  primaryLine: '#9DBFB4',
  primaryWash: '#F7FAF8',
  orange: '#B4480E',
  orangeSoft: '#FBEDE3',
  orangeWash: '#FDF3EB',
  orangeInk: '#8A3A0C',
  orangeEdge: '#C9763F',
  blue: '#1b64be',
  blueSoft: '#E3EEFC',
  blueWash: '#F0F5FC',
  blueInk: '#123F7A',
  danger: '#B42318',
} as const;

/** Cor do botão de avaliação escolhido (Fraco, Parcial, Bom, Forte). */
export const ratingColors = {
  FRACO: { bg: '#c2410c', fg: '#FFFFFF' },
  PARCIAL: { bg: '#FDEBDD', fg: '#8A3A0C' },
  BOM: { bg: '#E3EEFC', fg: '#1b4f94' },
  FORTE: { bg: '#1b64be', fg: '#FFFFFF' },
} as const;

/** Com fonte própria, o peso vem da família (fontWeight não troca o arquivo no Android). */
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
