import { describe, expect, it } from 'vitest';
import { addDays, firstReviewInterval, nextReviewInterval, reviewSteps } from '@/domain/v2/reviews';

const PLAN = [0, 1, 3, 7, 14, 30]; // contest.json > revisoes.intervalosDias

describe('intervalos de revisão', () => {
  it('D0 é o próprio estudo; a fila começa em D1', () => {
    expect(reviewSteps(PLAN)).toEqual([1, 3, 7, 14, 30]);
    expect(firstReviewInterval(PLAN)).toBe(1);
  });

  it.each([
    [1, 'FORTE', 3],
    [7, 'FORTE', 14],
    [30, 'FORTE', null],
    [7, 'BOM', 7],
    [7, 'PARCIAL', 3],
    [1, 'PARCIAL', 1],
    [14, 'FRACO', 1],
  ] as const)('D%i + %s → %s', (current, rating, expected) => {
    expect(nextReviewInterval(PLAN, current, rating)).toBe(expected);
  });

  it('intervalo fora da lista usa o degrau anterior', () => {
    expect(nextReviewInterval(PLAN, 10, 'FORTE')).toBe(14);
  });

  it('soma dias em datas civis, inclusive na virada do ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-02-27', 3)).toBe('2027-03-02');
    expect(() => addDays('31/12/2026', 1)).toThrow();
  });
});
