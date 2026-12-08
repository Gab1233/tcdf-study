// Contas das questões (docs/v2/PLANO.md, "Como o acerto é calculado"). Regra Quadrix:
// certa +1, errada −1, branco 0.

export type Origin = 'INEDITA' | 'REPETIDA' | 'IA';

export interface Counts {
  correct: number;
  wrong: number;
  blank: number;
}

export interface Lot extends Counts {
  origin: Origin;
}

export const ORIGIN_LABEL: Record<Origin, string> = {
  INEDITA: 'Inéditas',
  REPETIDA: 'Repetidas',
  IA: 'IA',
};

export function sum<T extends Counts>(lots: readonly T[]): Counts & { total: number } {
  const correct = lots.reduce((s, l) => s + l.correct, 0);
  const wrong = lots.reduce((s, l) => s + l.wrong, 0);
  const blank = lots.reduce((s, l) => s + l.blank, 0);
  return { correct, wrong, blank, total: correct + wrong + blank };
}

/** Acerto = certas ÷ (certas + erradas), em %, ou null sem respostas. Brancos não entram. */
export function accuracy(c: Counts): number | null {
  const answered = c.correct + c.wrong;
  return answered ? (100 * c.correct) / answered : null;
}

/** Bruto = certas ÷ total, em %. */
export function gross(c: Counts): number | null {
  const total = c.correct + c.wrong + c.blank;
  return total ? (100 * c.correct) / total : null;
}

/** Líquido = certas − erradas. */
export const net = (c: Counts) => c.correct - c.wrong;

export function percent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}%`;
}

export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/** Faixa de acerto do pacote do concurso (questoes.faixasAcuracia). */
export function band<T extends { ate: number }>(
  acc: number | null,
  faixas: readonly T[],
): T | null {
  if (acc === null) return null;
  const rounded = Math.round(acc);
  return faixas.find((f) => rounded <= f.ate) ?? null;
}

export function bandRange(faixas: readonly { ate: number }[], index: number): string {
  const from = index === 0 ? null : faixas[index - 1].ate + 1;
  const to = faixas[index].ate;
  if (from === null) return `Abaixo de ${to + 1}%`;
  return from === to ? `${to}%` : `${from}–${to}%`;
}
