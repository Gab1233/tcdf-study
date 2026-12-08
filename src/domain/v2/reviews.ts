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

export type ReviewModeId = 'MEMORIA' | 'QUESTOES' | 'AUDIO';

export interface ReviewLot {
  origin: 'INEDITA' | 'REPETIDA' | 'IA';
  correct: number;
  wrong: number;
}

export const RATING_LABEL: Record<ReviewRating, string> = {
  FRACO: 'Fraco',
  PARCIAL: 'Parcial',
  BOM: 'Bom',
  FORTE: 'Forte',
};

/**
 * Sugestão de avaliação (PLANO, guia pp. 20 e 22): 85%+ nas novas e explicou = Forte; 85%+ sem
 * explicar, ou só refeitas = Bom; 65–84% = Parcial; abaixo de 65% = Fraco. Sem questões, não há
 * sugestão: você avalia pelo que recuperou de memória.
 */
export function suggestRating(input: {
  mode: ReviewModeId;
  lots: readonly ReviewLot[];
  explained: boolean;
}): { rating: ReviewRating | null; why: string } {
  if (input.mode !== 'QUESTOES') {
    return {
      rating: null,
      why: 'Sem questões: escolha pelo que você conseguiu recuperar de memória.',
    };
  }
  const pct = (lots: readonly ReviewLot[]) => {
    const c = lots.reduce((s, l) => s + l.correct, 0);
    const answered = lots.reduce((s, l) => s + l.correct + l.wrong, 0);
    return answered ? Math.round((100 * c) / answered) : null;
  };
  const fresh = pct(input.lots.filter((l) => l.origin !== 'REPETIDA'));
  const all = pct(input.lots);
  if (fresh === null && all === null) {
    return { rating: null, why: 'Lance as questões para ver uma sugestão.' };
  }
  if (fresh === null) {
    const rating: ReviewRating = all! < 65 ? 'FRACO' : all! < 85 ? 'PARCIAL' : 'BOM';
    return { rating, why: 'só questões refeitas: acerto por reconhecimento não passa de Bom' };
  }
  if (fresh >= 85) {
    return input.explained
      ? { rating: 'FORTE', why: `${fresh}% nas novas e explicou a regra` }
      : { rating: 'BOM', why: `${fresh}% nas novas, mas sem explicar a regra` };
  }
  return { rating: fresh >= 65 ? 'PARCIAL' : 'FRACO', why: `${fresh}% nas novas` };
}

/** Título e explicação do que acontece com a fila depois da avaliação. */
export function ratingVerdict(
  intervalosDias: readonly number[],
  currentDays: number,
  rating: ReviewRating,
): { title: string; text: string; next: number | null } {
  const next = nextReviewInterval(intervalosDias, currentDays, rating);
  switch (rating) {
    case 'FORTE':
      return next === null
        ? {
            title: 'Fila concluída',
            text: 'Acertou e justificou no último intervalo: o subtópico sai da fila.',
            next,
          }
        : {
            title: `Avança para D${next}`,
            text: 'Acertou e justificou: o plano manda ampliar o intervalo.',
            next,
          };
    case 'BOM':
      return {
        title: `Repete D${next} com outra pergunta`,
        text: 'Acerto sem justificar, ou por reconhecimento, pede outra pergunta antes de alongar.',
        next,
      };
    case 'PARCIAL':
      return {
        title: `Volta para D${next}`,
        text: 'Travou ou confundiu em parte: falha encurta o intervalo. Traga uma variante.',
        next,
      };
    case 'FRACO':
      return {
        title: `Volta para D${next}`,
        text: 'Não recuperou a regra: volte à fonte, refaça um exemplo guiado e retome amanhã.',
        next,
      };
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
