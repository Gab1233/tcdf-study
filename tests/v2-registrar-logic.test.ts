import { describe, expect, it } from 'vitest';
import { activeContest as c } from '@/contests';
import type { QuestionLot, SpacedReview, StudyLog } from '@/data/v2/types';
import {
  buildHistory,
  editTargetOf,
  groupByDay,
  joinPt,
  matchesFilter,
  queueLabel,
  reviewHistory,
  reviewQuestionLine,
  reviewSummary,
  studyCallout,
} from '@/features/registrar/logic';

const TODAY = '2026-12-08';
const topic = c.frente('rlm')!.topics[0];
const [i1, i2] = topic.items;

const review = (over: Partial<SpacedReview>): SpacedReview => ({
  id: 'r1',
  frenteId: 'rlm',
  subtopicRef: i1.ref,
  intervalDays: 1,
  dueOn: TODAY,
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

describe('textos do Registrar', () => {
  it('junta listas em português', () => {
    expect(joinPt([])).toBe('');
    expect(joinPt(['1.2'])).toBe('1.2');
    expect(joinPt(['1.2', '1.3', '1.4'])).toBe('1.2, 1.3 e 1.4');
  });

  it('situação do subtópico na fila', () => {
    expect(queueLabel([])).toEqual({ text: 'novo', fresh: true });
    expect(queueLabel([review({ intervalDays: 7 })]).text).toBe('na fila · D7');
    expect(queueLabel([review({ doneOn: TODAY, rating: 'FORTE' })]).text).toBe('fila concluída');
  });

  it('aviso de revisões do estudo', () => {
    const base = { intervals: c.reviewIntervals, studyDate: TODAY, today: TODAY };
    expect(studyCallout({ ...base, activity: 'REVISAO_LIVRE', picked: [] })).toMatchObject({
      tone: 'orange',
      text: expect.stringContaining('(D1, D3, D7…)'),
    });
    expect(studyCallout({ ...base, activity: 'MISTO', picked: [] }).text).toMatch(
      /marque ao menos/,
    );
    expect(
      studyCallout({
        ...base,
        activity: 'MISTO',
        picked: [
          { n: '1.2', queued: true },
          { n: '1.3', queued: false },
          { n: '1.4', queued: false },
        ],
      }).text,
    ).toBe('1.3 e 1.4 entram na fila com D1 amanhã. 1.2 já estava na fila e segue a data marcada.');
    expect(
      studyCallout({
        ...base,
        studyDate: '2026-12-01',
        activity: 'TEORIA',
        picked: [{ n: '1.1', queued: false }],
      }).text,
    ).toBe('1.1 entra na fila com D1 em 02/12.');
  });

  it('linha de questões da revisão separa novas e refeitas', () => {
    expect(reviewQuestionLine([])).toBe('Nenhuma questão lançada.');
    expect(
      reviewQuestionLine([
        { origin: 'INEDITA', correct: 7, wrong: 1, blank: 0 },
        { origin: 'REPETIDA', correct: 2, wrong: 0, blank: 0 },
      ]),
    ).toBe(
      '10 questões · novas: 7 de 8 (88%) · refeitas: 2 de 2. Entram no Progresso pela origem.',
    );
  });

  it('histórico da revisão conta desde o estudo e mostra a nota anterior', () => {
    const d1 = review({ id: 'a', dueOn: '2026-12-05', doneOn: '2026-12-05', rating: 'BOM' });
    const d1b = review({
      id: 'b',
      dueOn: '2026-12-06',
      previousId: 'a',
      doneOn: '2026-12-06',
      rating: 'FORTE',
    });
    const d3 = review({ id: 'c', intervalDays: 3, dueOn: TODAY, previousId: 'b' });
    expect(reviewHistory(d3, [d1, d1b, d3], TODAY)).toBe('Estudado há 4 dias · D1: Forte');
    expect(reviewHistory(review({ dueOn: TODAY }), [], TODAY)).toBe('Estudado ontem · D0 ok');
  });

  it('contagem do topo da aba Revisão', () => {
    const pending = [
      review({ id: '1', dueOn: '2026-12-07' }),
      review({ id: '2', dueOn: TODAY }),
      review({ id: '3', dueOn: '2026-12-15' }),
      review({ id: '4', dueOn: '2026-12-16' }),
    ];
    expect(reviewSummary(pending, TODAY)).toEqual({ late: 1, now: 1, week: 1, due: 2 });
  });
});

describe('Histórico', () => {
  const study: StudyLog = {
    id: 's1',
    createdAt: '2026-12-08T10:00:00Z',
    studyDate: TODAY,
    frenteId: 'rlm',
    topicRef: topic.ref,
    subtopicRefs: [i1.ref, i2.ref],
    minutes: 178,
    activity: 'MISTO',
    extra: false,
    notes: 'Travei na PG infinita.',
  };
  const lot = (over: Partial<QuestionLot>): QuestionLot => ({
    id: 'l1',
    studyLogId: 's1',
    reviewId: null,
    logDate: TODAY,
    frenteId: 'rlm',
    subtopicRef: i1.ref,
    origin: 'INEDITA',
    correct: 30,
    wrong: 8,
    blank: 3,
    source: null,
    ...over,
  });
  const done = review({
    id: 'r9',
    subtopicRef: i2.ref,
    intervalDays: 7,
    dueOn: '2026-12-07',
    doneOn: '2026-12-07',
    minutes: 20,
    mode: 'QUESTOES',
    explained: true,
    rating: 'FORTE',
  });

  const items = buildHistory({
    contest: c,
    today: TODAY,
    studies: [study],
    lots: [
      lot({}),
      lot({
        id: 'l2',
        studyLogId: null,
        reviewId: 'r9',
        logDate: '2026-12-07',
        correct: 9,
        wrong: 1,
        blank: 0,
      }),
    ],
    doneReviews: [done],
    reviews: [
      review({ id: 'n1', sourceStudyLogId: 's1', subtopicRef: i1.ref, dueOn: '2026-12-09' }),
      done,
      review({
        id: 'n2',
        previousId: 'r9',
        subtopicRef: i2.ref,
        intervalDays: 14,
        dueOn: '2026-12-21',
      }),
    ],
    exams: [
      {
        id: 'e1',
        examDate: TODAY,
        title: 'IA nº 3',
        minutes: 225,
        blocks: [{ bloco: 'basicos', correct: 31, wrong: 5, blank: 4 }],
        errorCauses: {},
        notes: null,
      },
    ],
    essays: [],
  });

  it('monta estudo, revisão e simulado com os textos do esboço', () => {
    const estudo = items.find((i) => i.kind === 'estudo')!;
    expect(estudo).toMatchObject({
      time: '2h58',
      title: `RLM · ${topic.n} ${topic.name}`,
      what: `${i1.n} e ${i2.n} · Misto`,
      q: '41 questões inéditas · acerto 79% · líquido +22',
      note: 'Travei na PG infinita.',
      rev: `Revisão: ${i1.n} entra com D1 amanhã`,
      edit: { tipo: 'estudo', id: 's1' },
    });
    expect(items.find((i) => i.kind === 'revisao')).toMatchObject({
      what: 'Revisão D7 · Questões · Forte',
      q: '10 questões: 10 novas (9 certas) · explicou a regra',
      rev: 'Avançou para D14',
    });
    expect(items.find((i) => i.kind === 'simulado')?.what).toBe(
      'Líquido +26 de 120 · 31 C · 5 E · 4 B',
    );
  });

  it('agrupa por dia com folga ou plantão e filtra por tipo', () => {
    const groups = groupByDay(items, [{ day: TODAY, kind: 'FOLGA', variant: 'A' }], TODAY);
    expect(groups.map((g) => [g.title, g.items.length])).toEqual([
      ['HOJE · FOLGA A', 2],
      ['ONTEM', 1],
    ]);
    expect(matchesFilter('extra', 'estudo')).toBe(true);
    expect(matchesFilter('revisao', 'estudo')).toBe(false);
  });

  it('no mesmo dia, o estudo registrado por último vem primeiro', () => {
    const later = { ...study, id: 's2', createdAt: '2026-12-08T15:00:00Z', extra: true };
    const list = buildHistory({
      contest: c,
      today: TODAY,
      studies: [study, later],
      lots: [],
      doneReviews: [],
      reviews: [],
      exams: [],
      essays: [],
    });
    expect(list.map((i) => i.key)).toEqual(['estudo-s2', 'estudo-s1']);
    expect(list[0].kind).toBe('extra');
  });

  it('abre a correção só com tipo e id válidos', () => {
    expect(editTargetOf('estudo', 's1')).toEqual({ tipo: 'estudo', id: 's1' });
    expect(editTargetOf('discursiva', 'd1')).toEqual({ tipo: 'discursiva', id: 'd1' });
    expect(editTargetOf('revisao', 'r1')).toBeNull();
    expect(editTargetOf('estudo', undefined)).toBeNull();
    expect(editTargetOf(undefined, 's1')).toBeNull();
  });
});
