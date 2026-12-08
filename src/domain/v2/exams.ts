// Simulados e discursivas.

/** Causas dos erros de simulado (esboço aprovado em 08/12/2026). */
export const ERROR_CAUSES = [
  { id: 'regra', label: 'Desconhecia a regra ou o procedimento' },
  { id: 'reteste', label: 'Sabia, mas esqueceu (falhou no reteste)' },
  { id: 'contexto', label: 'Errou ao mudar o contexto do enunciado' },
  { id: 'leitura', label: 'Leitura ou comando do item' },
  { id: 'seguranca', label: 'Marcação: palpite ou excesso de confiança' },
  { id: 'tempo', label: 'Pressa ou falta de tempo' },
] as const;

export interface BlockResult {
  bloco: string;
  correct: number;
  wrong: number;
  blank: number;
}

export function examTotals(blocks: readonly BlockResult[]) {
  const correct = blocks.reduce((s, b) => s + b.correct, 0);
  const wrong = blocks.reduce((s, b) => s + b.wrong, 0);
  const blank = blocks.reduce((s, b) => s + b.blank, 0);
  return { correct, wrong, blank, answered: correct + wrong + blank, net: correct - wrong };
}

/** Problemas de preenchimento de um bloco (respostas além dos itens do bloco). */
export function blockProblem(b: BlockResult, itens: number): string | null {
  const total = b.correct + b.wrong + b.blank;
  return total > itens ? `${total} respostas para ${itens} itens` : null;
}

export interface Criterion {
  id: string;
  peso: number;
}

/** Nota da discursiva = soma(critério × peso) ÷ divisor (Quadrix: [(CAC×7)+(OT×1,5)+(DLP×1,5)] ÷ 3). */
export function essayScore(
  values: Record<string, number | null>,
  criteria: readonly Criterion[],
  divisor: number,
): number | null {
  if (criteria.some((c) => values[c.id] === null || values[c.id] === undefined)) return null;
  return criteria.reduce((s, c) => s + (values[c.id] as number) * c.peso, 0) / divisor;
}

export function decimal(n: number, digits = 2): string {
  return n.toFixed(digits).replace('.', ',');
}
