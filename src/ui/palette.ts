// Cores do app nos modos claro e escuro. Sem dependências de tela, para os testes lerem.

/** Cores do esboço (modo claro). */
const light = {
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
  dangerSoft: '#FDECEA',
  dangerBorder: '#F2C4BF',
  /** Texto e ícones sobre o verde (botões, marcados). */
  onPrimary: '#FFFFFF',
  /** Texto sobre fundo cor de tinta (chips escolhidos, fase atual). */
  onInk: '#FFFFFF',
  /** Cartão escuro do cronômetro e faixa acima das abas (escuro nos dois modos). */
  panel: '#17211E',
};

export type Palette = Record<keyof typeof light, string>;

/**
 * Modo escuro: os mesmos tons do esboço sobre fundos escuros, com contraste conferido
 * (texto ≥ 4,5:1 sobre o cartão; o verde como texto 4,8:1 e o texto escuro sobre ele 4,8:1).
 */
const dark: Palette = {
  bg: '#0E1311',
  surface: '#161C1A',
  ink: '#E6EBE8',
  muted: '#A4AEA9',
  faint: '#7D8883',
  line: '#29322F',
  lineStrong: '#36403C',
  track: '#252E2B',
  divider: '#1F2724',
  box: '#4B5652',
  primary: '#25977F',
  primaryDark: '#7FD3BE',
  primarySoft: '#16332C',
  primaryBorder: '#24483F',
  primaryLine: '#3D6B60',
  primaryWash: '#131C19',
  orange: '#E58A50',
  orangeSoft: '#3A2416',
  orangeWash: '#241A13',
  orangeInk: '#F2A774',
  orangeEdge: '#C9763F',
  blue: '#6AA6EE',
  blueSoft: '#1A2B42',
  blueWash: '#141D29',
  blueInk: '#AFCDF4',
  danger: '#F08A7E',
  dangerSoft: '#3B1D1A',
  dangerBorder: '#6B2D27',
  onPrimary: '#06201A',
  onInk: '#111715',
  panel: '#26312D',
};

export type Scheme = 'light' | 'dark';
let scheme: Scheme = 'light';

/** Modo em vigor. */
export const currentScheme = () => scheme;

/**
 * Troca as cores do app. As telas leem as cores ao desenhar; quem chama refaz a árvore (key no
 * layout raiz) para todas desenharem de novo.
 */
export function applyScheme(next: Scheme) {
  scheme = next;
}

/**
 * Valor que depende do modo (objeto de cores, tabela de tons…): `make` roda uma vez por modo,
 * na primeira leitura.
 */
export function themed<T extends object>(make: () => T): T {
  const cache: Partial<Record<Scheme, T>> = {};
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get((cache[scheme] ??= make()), key),
  });
}

/** Cores em vigor (claro ou escuro). */
export const colors: Palette = themed(() => (scheme === 'dark' ? dark : light));

/** Cor do botão de avaliação escolhido (Fraco, Parcial, Bom, Forte). */
export const ratingColors = themed(() => ({
  FRACO: { bg: '#c2410c', fg: '#FFFFFF' },
  PARCIAL: scheme === 'dark' ? { bg: '#3A2416', fg: '#F2A774' } : { bg: '#FDEBDD', fg: '#8A3A0C' },
  BOM: scheme === 'dark' ? { bg: '#1A2B42', fg: '#AFCDF4' } : { bg: '#E3EEFC', fg: '#1b4f94' },
  FORTE: { bg: '#1b64be', fg: '#FFFFFF' },
}));

/** Com fonte própria, o peso vem da família (fontWeight não troca o arquivo no Android). */
