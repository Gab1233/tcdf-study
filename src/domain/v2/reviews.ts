// Regras da fila de revisões espaçadas (docs/v2/PLANO.md, "Cronômetro, registro e revisões").
// Os intervalos vêm do pacote do concurso (contest.json > revisoes.intervalosDias).

export type ReviewRating = 'FRACO' | 'PARCIAL' | 'BOM' | 'FORTE';

/** Intervalos que entram na fila, em ordem: D0 é o próprio estudo e não vira revisão. */
export function reviewSteps(intervalosDias: readonly number[]): number[] {
  const steps = [...new Set(intervalosDias)].filter((d) => Number.isInteger(d) && d > 0);
  if (steps.length === 0) throw new Error('O concurso não tem intervalos de revisão.');
  return steps.sort((a, b) => a - b);
}

/** Primeira revisão de um subtópico (D1 no plano atual). */
export function firstReviewInterval(intervalosDias: readonly number[]): number {
  return reviewSteps(intervalosDias)[0];
}

/**
 * Próximo intervalo depois de uma revisão feita, ou null quando a fila do subtópico termina
 * (Forte no último intervalo).
 * Forte avança um intervalo; Bom repete o intervalo; Parcial volta um; Fraco volta para o primeiro.
 */
export function nextReviewInterval(
  intervalosDias: readonly number[],
  currentDays: number,
  rating: ReviewRating,
): number | null {
  const steps = reviewSteps(intervalosDias);
  let index = steps.indexOf(currentDays);
  if (index < 0) index = Math.max(0, steps.filter((d) => d <= currentDays).length - 1);
  switch (rating) {
    case 'FORTE':
      return index + 1 < steps.length ? steps[index + 1] : null;
    case 'BOM':
      return steps[index];
    case 'PARCIAL':
      return steps[Math.max(0, index - 1)];
    case 'FRACO':
      return steps[0];
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Soma dias a uma data civil 'AAAA-MM-DD', sem depender do fuso do aparelho. */
export function addDays(date: string, days: number): string {
  if (!ISO_DATE.test(date)) throw new Error(`Data inválida: ${date}`);
  const [y, m, d] = date.split('-').map(Number);
  const result = new Date(Date.UTC(y, m - 1, d + days));
  return result.toISOString().slice(0, 10);
}
