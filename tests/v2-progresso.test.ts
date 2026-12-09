import { describe, expect, it } from 'vitest';

import { activeContest as c } from '@/contests';
import type { DayLog, QuestionLot, SpacedReview, StudyLog } from '@/data/v2/types';
import { diagnosticSections } from '@/features/progresso/diagnostico';
import {
  budget,
  coverage,
  doneIn,
  examPoints,
  headerLine,
  metrics,
  pace,
  periodNote,
  periodRange,
  phaseCells,
  plannedIn,
  priority,
  projection,
  questions,
  reviewSummary,
  thousands,
  timeBySubject,
  totalTargets,
  weekOf,
  weeklyTrajectory,
  type ProgressData,
} from '@/features/progresso/logic';

const day = (d: string, kind: DayLog['kind'], variant: DayLog['variant']): DayLog => ({
  day: d,
  kind,
  variant,
});
const study = (d: string, frenteId: string, minutes: number, extra = false): StudyLog => ({
  id: `${d}-${frenteId}-${minutes}`,
  createdAt: `${d}T10:00:00Z`,
  studyDate: d,
  frenteId,
  topicRef: null,
  subtopicRefs: [],
  minutes,
  activity: 'TEORIA',
  extra,
  notes: null,
});
const lot = (
  d: string,
  frenteId: string,
  correct: number,
  wrong: number,
  blank = 0,
  origin: QuestionLot['origin'] = 'INEDITA',
): QuestionLot => ({
  id: `${d}-${frenteId}-${correct}-${origin}`,
  studyLogId: null,
  reviewId: null,
  logDate: d,
  frenteId,
  subtopicRef: null,
  origin,
  correct,
  wrong,
  blank,
  source: null,
});
const review = (over: Partial<SpacedReview>): SpacedReview => ({
  id: Math.random().toString(),
  frenteId: 'rlm',
  subtopicRef: '18.2.2.2/1.1',
  intervalDays: 1,
  dueOn: '2026-12-09',
  previousId: null,
  sourceStudyLogId: null,
  doneOn: null,
  minutes: null,
  mode: null,
  explained: null,
  rating: null,
  notes: null,
  ...over,
});

const realRefs = c.frente('rlm')!.topics[0].items.map((i) => i.ref);

const data: ProgressData = {
  days: [
    day('2026-12-07', 'FOLGA', 'A'),
    day('2026-12-08', 'PLANTAO', 'A'),
    day('2026-12-09', 'FOLGA', 'B'),
    day('2026-12-10', 'PLANTAO', 'B'),
  ],
  studies: [
    study('2026-12-07', 'rlm', 170),
    study('2026-12-07', 'afo', 120),
    study('2026-12-09', 'portugues', 100),
    study('2026-12-09', 'informatica', 40, true),
  ],
  lots: [
    lot('2026-12-07', 'rlm', 30, 10, 2),
    lot('2026-12-07', 'afo', 20, 0),
    lot('2026-12-09', 'portugues', 15, 5),
    lot('2026-12-09', 'portugues', 5, 0, 0, 'REPETIDA'),
    lot('2026-12-09', 'portugues', 8, 2, 0, 'IA'),
  ],
  doneReviews: [
    review({ doneOn: '2026-12-08', minutes: 20, rating: 'BOM', mode: 'QUESTOES' }),
    review({
      doneOn: '2026-12-09',
      minutes: 15,
      rating: 'FRACO',
      mode: 'MEMORIA',
      subtopicRef: '18.2.2.2/2.1',
    }),
  ],
  pending: [review({ dueOn: '2026-12-10' }), review({ dueOn: '2026-12-12' })],
  exams: [],
  essays: [],
  edital: [
    { subtopicRef: realRefs[0], status: 'INICIADO', markedAt: '' },
    { subtopicRef: realRefs[1] ?? '18.2.2.2/1.2', status: 'INICIADO', markedAt: '' },
    { subtopicRef: '18.2.5.13/1.1', status: 'DOMINADO', markedAt: '' },
  ],
};
const R = { from: '2026-12-07', to: '2026-12-10' };

describe('Progresso › períodos', () => {
  it('8 dias = semana do plano, de 8 em 8 desde 07/12; as opções prontas vão até hoje', () => {
    expect(periodRange(c, '8d', '2026-12-06')).toBeNull();
    expect(periodRange(c, '8d', '2026-12-08')).toEqual({ from: '2026-12-07', to: '2026-12-08' });
    expect(periodRange(c, '8d', '2026-12-14')).toEqual({ from: '2026-12-07', to: '2026-12-14' });
    expect(periodRange(c, '8d', '2026-12-15')).toEqual({ from: '2026-12-15', to: '2026-12-15' });
    expect(weekOf(c, '2026-12-14')).toBe(1);
    expect(weekOf(c, '2026-12-15')).toBe(2);
    // Semana anterior escolhida nas setas: inteira. Semana futura: volta para a atual.
    expect(periodRange(c, '8d', '2026-12-20', null, 1)).toEqual({
      from: '2026-12-07',
      to: '2026-12-14',
    });
    expect(periodRange(c, '8d', '2026-12-20', null, 5)).toEqual({
      from: '2026-12-15',
      to: '2026-12-20',
    });
    expect(periodRange(c, 'tudo', '2026-12-20')).toEqual({ from: '2026-12-07', to: '2026-12-20' });
    expect(
      periodRange(c, 'custom', '2026-12-20', { from: '2026-12-10', to: '2026-12-08' }),
    ).toBeNull();
  });

  it('a nota do período mostra a semana e conta folgas e plantões', () => {
    expect(periodNote(c, '8d', R, data.days, '2026-12-10')).toBe(
      'Semana 1 · 07/12 a 14/12 · dia 4 de 8, hoje em andamento · 2 folgas (1 A, 1 B) e 2 plantões',
    );
    expect(
      periodNote(c, '8d', { from: '2026-12-07', to: '2026-12-14' }, data.days, '2026-12-20'),
    ).toBe(
      'Semana 1 · 07/12 a 14/12 · completa · 2 folgas (1 A, 1 B) e 2 plantões · 4 dias sem marcar',
    );
    expect(
      periodNote(c, 'tudo', { from: '2026-12-07', to: '2026-12-11' }, data.days, '2026-12-11'),
    ).toMatch(/2 plantões · 1 dia sem marcar$/);
  });

  it('nota total: próximo marco, meta e superação; mínimos só numa nota', () => {
    expect(totalTargets(c, '2026-12-08')).toEqual({
      index: 0,
      auto: 0,
      count: 5,
      competitivo: 60,
      excelencia: 75,
      meta: 115,
      superacao: '117–119',
      mark: 'Próximo marco, 17/01: competitivo 60 · excelência 75',
      floor: 'Mín. do edital: Básicos 10 · Complementares 8 · Específicos 12 · total 34.',
      blocos: [
        {
          id: c.blocos[0].id,
          competitivo: 19.8,
          excelencia: 24.8,
          text: 'competitivo 19,8 · excelência 24,8 · alvo 38',
        },
        {
          id: c.blocos[1].id,
          competitivo: 15.1,
          excelencia: 18.9,
          text: 'competitivo 15,1 · excelência 18,9 · alvo 29',
        },
        {
          id: c.blocos[2].id,
          competitivo: 25,
          excelencia: 31.3,
          text: 'competitivo 25,0 · excelência 31,3 · alvo 48',
        },
      ],
    });
    // Setas: outro marco, com o nome conforme a data; o índice fica dentro da trajetória.
    expect(totalTargets(c, '2026-12-08', 1).mark).toBe(
      'Marco adiante, 31/01: competitivo 75 · excelência 90',
    );
    expect(totalTargets(c, '2027-02-01', 0).mark).toBe(
      'Marco já passado, 17/01: competitivo 60 · excelência 75',
    );
    expect(totalTargets(c, '2027-02-01').mark).toBe(
      'Próximo marco, 14/02: competitivo 85 · excelência 105',
    );
    expect(totalTargets(c, '2026-12-08', 9).index).toBe(4);
    // Na janela de 21/02 a excelência (115) chega exatamente ao alvo de cada bloco.
    expect(totalTargets(c, '2027-02-20').blocos.map((b) => b.excelencia)).toEqual([38, 29, 48]);
    expect(totalTargets(c, '2027-03-01').mark).toBe(
      'Último marco, 28/02: competitivo 105 · excelência 118',
    );
  });

  it('cabeçalho e fases', () => {
    expect(headerLine(c, '2026-12-08')).toBe('Fase I · Aquisição · dia 2 de 90');
    const cells = phaseCells(c, '2026-12-08');
    expect(cells.map((p) => p.days)).toEqual([41, 20, 15, 14]);
    expect(cells[0].title).toBe('Fase I · Aquisição · 07/12 a 16/01 (41 dias) · atual');
    expect(cells[0].metas).toMatch(/^Metas: 1\.600 inéditas, 400 repetidas e \+800 líquidos/);
  });
});

describe('Progresso › tempo', () => {
  it('previsto = Plano A/B dos dias marcados; fora das frentes à parte', () => {
    const p = plannedIn(c, data.days, R);
    expect(p.total).toBe(750 * 2 + 210 * 2);
    expect(p.byFrente.get('rlm')).toBe(180 + 30 + 30 + 15 + 30); // folga A + ponte B + plantões
    expect([...p.byFrente.values()].reduce((a, b) => a + b, 0) + p.fora).toBe(p.total);
  });

  it('feito = estudo + revisões; extra à parte', () => {
    const d = doneIn(data, R);
    expect(d).toMatchObject({ plan: 170 + 120 + 100 + 35, extra: 40, total: 465 });
    expect(d.byFrente.get('rlm')).toBe(170 + 35);
  });

  it('cartões do topo', () => {
    const m = metrics(c, data, R, '2026-12-11');
    expect(m.map((x) => x.value)).toEqual(['32h00', '7h45', '97', '2 de 3', '0', '0']);
    expect(m[1].detail).toBe('7h05 no plano (22%) + 0h40 extra');
    expect(m[3].detail).toBe('1 atrasada · 0 para hoje');
  });

  it('ritmo, tempo por matéria e orçamento', () => {
    expect(pace(c, data, R).map((p) => `${p.tag}:${p.done}/${p.planned}`)).toEqual([
      'A:290/750',
      'P:20/210',
      'B:155/750',
      'P:0/210',
    ]);
    const t = timeBySubject(c, data, R);
    expect(t.total).toBe(465);
    expect(t.blocos.map((b) => b.planShare)).toEqual([29, 24, 47]);
    const whole = budget(c, data, R, 'tudo');
    expect(whole.rows.map((r) => r.total)).toEqual([10440, 8640, 16920]);
    expect(whole.note).toMatch(/reserva adaptativa 29h42/);
  });
});

describe('Progresso › questões, revisões e cobertura', () => {
  it('acerto e líquido só nas inéditas; meta pelo tipo de dia', () => {
    const q = questions(c, data, R, '8d');
    expect(q).toMatchObject({ ineditas: 82, repetidas: 5, ia: 10, net: 50, blank: 2 });
    expect(q.accuracy).toBeCloseTo((100 * 65) / 80);
    expect(q.goals.map((g) => `${g.label} ${g.done}/${g.goal}`)).toEqual([
      'Inéditas 82/180',
      'Líquido nas inéditas +50/+90',
    ]);
    expect(questions(c, data, R, 'tudo').note).toMatch(
      /^Próximo marco, 16\/01: 1\.600 inéditas, 2\.000 resoluções e \+800 líquidos\./,
    );
  });

  it('revisões do período e situação do edital', () => {
    const r = reviewSummary(data, R, '2026-12-11');
    expect(r).toMatchObject({ done: 2, expected: 3, late: 1, dueToday: 0 });
    expect(r.ratings).toEqual({ FRACO: 1, PARCIAL: 0, BOM: 1, FORTE: 0 });
    expect(r.weak).toEqual(['18.2.2.2/2.1']);
    expect(coverage(c, data.edital).map((x) => x.n)).toEqual([72, 2, 0, 1]);
    // Subtópico órfão fora do edital não entra nem deixa "Não iniciado" negativo.
    expect(
      coverage(c, [
        ...data.edital,
        { subtopicRef: 'orfao-inexistente', status: 'DOMINADO', markedAt: '' },
      ]).map((x) => x.n),
    ).toEqual([72, 2, 0, 1]);

    // Revisão atrasada de uma semana anterior não infla a meta prevista da semana seguinte.
    const nextWeek = { from: '2026-12-15', to: '2026-12-22' };
    expect(reviewSummary(data, nextWeek, '2026-12-20')).toMatchObject({
      done: 0,
      expected: 0,
      late: 2,
    });
  });
});

describe('Progresso › prioridade, projeção e trajetória', () => {
  it('frentes pelo IPE do plano', () => {
    const p = priority(c, data, R);
    expect(p[0]).toMatchObject({ name: 'Português', ipe: 90 });
    expect(p.at(-1)?.ipe).toBe(38.9);
  });

  it('projeção = líquido por questão × itens estimados da frente', () => {
    const p = projection(c, data.lots);
    const rlm = p.blocos[0].frentes.find((f) => f.frenteId === 'rlm')!;
    expect(rlm.net).toBeCloseTo((20 / 42) * 12);
    expect(p.blocos.map((b) => b.itens)).toEqual([40, 30, 50]);
    expect(p.blocos.every((b) => b.frentes.reduce((n, f) => n + f.itens, 0) === b.itens)).toBe(
      true,
    );
  });

  it('trajetória: um ponto por semana de 8 dias com questões; simulados à parte', () => {
    const pts = weeklyTrajectory(c, [...data.lots, lot('2026-12-15', 'rlm', 10, 0)], '2026-12-16');
    expect(pts.map((p) => p.day)).toEqual(['2026-12-14', '2026-12-16']);
    expect(pts[1].net).toBe(12);
    expect(
      examPoints([
        {
          id: 'x',
          examDate: '2027-01-17',
          title: 'x',
          minutes: null,
          blocks: [{ bloco: 'basicos', correct: 30, wrong: 5, blank: 5 }],
          errorCauses: {},
          notes: null,
        },
      ]),
    ).toEqual([{ day: '2027-01-17', net: 25 }]);
    expect(thousands(2745)).toBe('2.745');
  });

  it('diagnóstico mostra tempo em dias sem marcação para fechar a soma', () => {
    const secs = diagnosticSections({
      c,
      data: {
        ...data,
        studies: [...data.studies, study('2026-12-11', 'rlm', 45)],
      },
      journal: [],
      range: { from: '2026-12-07', to: '2026-12-11' },
      period: '8d',
      today: '2026-12-11',
      sections: new Set(['exec']),
      question: '',
    });
    expect(secs[0].lines[1]).toContain('Sem marcação 0h45');
  });
});
