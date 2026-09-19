import type { QuestionOutcome, StructuralPriorityComponent } from './models';

export function normalizeToPercentage(value: number, minimum: number, maximum: number) {
  if (maximum <= minimum || value < minimum || value > maximum) {
    throw new RangeError('O valor e a escala informados são inválidos.');
  }

  return ((value - minimum) / (maximum - minimum)) * 100;
}

export function calculateStructuralPriority(
  components: readonly Pick<StructuralPriorityComponent, 'normalizedValue' | 'weight'>[],
) {
  if (components.some(({ normalizedValue }) => normalizedValue === null)) return null;

  const totalWeight = components.reduce((sum, component) => sum + component.weight, 0);
  if (Math.abs(totalWeight - 1) > Number.EPSILON * 10) {
    throw new RangeError('Os pesos dos componentes do IPE devem somar 1.');
  }

  return components.reduce((sum, component) => sum + component.normalizedValue! * component.weight, 0);
}

export function calculateCebraspeResult(outcomes: readonly QuestionOutcome[]) {
  const correctCount = outcomes.filter((outcome) => outcome === 'CORRECT').length;
  const wrongCount = outcomes.filter((outcome) => outcome === 'WRONG').length;
  const blankCount = outcomes.filter((outcome) => outcome === 'BLANK').length;
  const totalCount = outcomes.length;
  const answeredCount = correctCount + wrongCount;
  const cebraspeNetScore = correctCount - wrongCount;

  return {
    totalCount,
    correctCount,
    wrongCount,
    blankCount,
    grossAccuracyPercent: totalCount === 0 ? null : (correctCount / totalCount) * 100,
    answeredAccuracyPercent: answeredCount === 0 ? null : (correctCount / answeredCount) * 100,
    cebraspeNetScore,
    cebraspeNetPercent: totalCount === 0 ? null : (cebraspeNetScore / totalCount) * 100,
  };
}

export type ScoringPolicyCode = 'CEBRASPE_RIGHT_MINUS_WRONG' | 'FCC_CORRECT_COUNT';
export function scoringPolicyForNotice(stableKey: string): ScoringPolicyCode { return stableKey.startsWith('official-notice:tcego:') ? 'FCC_CORRECT_COUNT' : 'CEBRASPE_RIGHT_MINUS_WRONG'; }
export function calculateQuestionResult(outcomes: readonly QuestionOutcome[], policy: ScoringPolicyCode) {
  const base = calculateCebraspeResult(outcomes);
  return { ...base, scoringPolicyCode: policy, score: policy === 'FCC_CORRECT_COUNT' ? base.correctCount : base.cebraspeNetScore, scorePercent: policy === 'FCC_CORRECT_COUNT' ? base.grossAccuracyPercent : base.cebraspeNetPercent };
}
