import { describe, expect, it } from 'vitest';

import { activeContest as c } from '@/contests';
import type { QuestionLot, SpacedReview } from '@/data/v2/types';
import { diagnosticText, SECTIONS, type SectionId } from '@/features/progresso/diagnostico';
import type { ProgressData } from '@/features/progresso/logic';
import { byMateria } from '@/features/progresso/materias';

const rlm = c.frente('rlm')!;
const [s11, s12] = rlm.topics[0].items;
const lot = (
  ref: string,
  correct: number,
  wrong: number,
  origin: QuestionLot['origin'] = 'INEDITA',
): QuestionLot => ({
  id: `${ref}-${correct}-${origin}`,
  studyLogId: null,
  reviewId: null,
  logDate: '2026-12-07',
  frenteId: 'rlm',
  subtopicRef: ref,
  origin,
  correct,
  wrong,
  blank: 1,
  source: null,
});
const pending = (ref: string, dueOn: string, intervalDays: number): SpacedReview => ({
  id: ref + dueOn,
  frenteId: 'rlm',
  subtopicRef: ref,
  intervalDays,
  dueOn,
  previousId: null,
  sourceStudyLogId: null,
  doneOn: null,
  minutes: null,
  mode: null,
  explained: null,
  rating: null,
  notes: null,
});

const data: ProgressData = {
  days: [{ day: '2026-12-07', kind: 'FOLGA', variant: 'A' }],
  studies: [
    {
      id: 's',
      createdAt: '2026-12-07T10:00:00Z',
      studyDate: '2026-12-07',
      frenteId: 'rlm',
      topicRef: rlm.topics[0].ref,
      subtopicRefs: [s11.ref, s12.ref],
      minutes: 170,
      activity: 'MISTO',
      extra: false,
      notes: 'Travei na PG\ninfinita.',
    },
  ],
  lots: [lot(s11.ref, 16, 2), lot(s12.ref, 3, 5), lot(s12.ref, 4, 0, 'REPETIDA')],
  doneReviews: [],
  pending: [pending(s11.ref, '2026-12-06', 1), pending(s12.ref, '2026-12-10', 3)],
  exams: [],
  essays: [],
  edital: [{ subtopicRef: s11.ref, status: 'CONSOLIDADO', markedAt: '' }],
};

describe('Progresso › Por matéria', () => {
  it('frente, tópico e subtópico com situação, acerto, n e revisão', () => {
    const { rows, marked, total } = byMateria(c, data, 'acc', '2026-12-08');
    expect([marked, total]).toEqual([1, 75]);
    const f = rows[0];
    expect(f).toMatchObject({
      id: 'rlm',
      acc: '73%',
      nLabel: 'n=26',
      source: 'Raciocínio Lógico e Matemática',
    });
    expect(f.meta).toBe('Básicos · Folga A · 1 de 13 marcados');
    const t = f.topics[0];
    expect(t).toMatchObject({ acc: '73%', nLabel: 'n=26', summary: '4 subtópicos · 1 marcado' });
    expect(t.subs[0]).toMatchObject({
      statusLabel: 'Consolidado',
      accText: 'Acerto 89% · n=18',
      review: 'D1 atrasada',
    });
    expect(t.subs[1]).toMatchObject({
      statusLabel: 'Não iniciado',
      accText: 'Acerto 38% · n=8',
      review: 'D3',
    });
    expect(t.subs[2].accText).toBe('sem questões');
  });

  it('ordena por IPE ou pelo pior acerto (sem questões no fim)', () => {
    expect(byMateria(c, data, 'ipe', '2026-12-08').rows[0].id).toBe('portugues');
    expect(byMateria(c, data, 'acc', '2026-12-08').rows[0].id).toBe('rlm');
  });
});

describe('Diagnóstico', () => {
  const all = new Set<SectionId>(SECTIONS.map((s) => s.id));
  const base = {
    c,
    data,
    journal: [{ entryDate: '2026-12-07', body: 'Plantão  pesado.', updatedAt: '' }],
    range: { from: '2026-12-07', to: '2026-12-07' },
    period: '8d' as const,
    today: '2026-12-08',
    question: '',
  };

  it('monta o texto com as seções escolhidas, sem dados pessoais', () => {
    const text = diagnosticText({ ...base, sections: all, question: ' O que priorizo? ' });
    expect(text.split('\n').slice(0, 2)).toEqual([
      'Diagnóstico · CONFEF — Controlador (412)',
      '07/12 a 07/12 · semana de 8 dias (dois ciclos) · fase aquisição · dia 2 de 90 · prova em 07/03',
    ]);
    expect(text).toContain('- Planejado 12h30 · feito no plano 2h50 (23%) · extra 0h00');
    expect(text).toContain(
      '- Inéditas: 19 certas, 7 erradas, 2 em branco → acerto 73,1%, líquido +12',
    );
    expect(text).toContain('- RLM 1.2 (Razão, proporção, porcentagem e regra de três…): 38%, n=8');
    expect(text).toContain('- 07/12 RLM 1.1, 1.2 (2h50): Travei na PG infinita.');
    expect(text).toContain('- 07/12: Plantão pesado.');
    expect(text.endsWith('PERGUNTA: O que priorizo?')).toBe(true);
  });

  it('seções desligadas ficam de fora', () => {
    const text = diagnosticText({ ...base, sections: new Set<SectionId>(['questoes']) });
    expect(text).toContain('QUESTÕES');
    expect(text).not.toContain('EXECUÇÃO');
    expect(text).not.toContain('DIÁRIO');
  });
});
