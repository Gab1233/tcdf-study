import { describe, expect, it } from 'vitest';
import { activeContest as c } from '@/contests';
import type { DayLog, QuestionLot, SpacedReview, StudyLog } from '@/data/v2/types';
import {
  clock,
  elapsedMs,
  parseTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  timerMinutes,
} from '@/domain/v2/timer';
import {
  cycleOf,
  dayName,
  dayPlan,
  daySummary,
  doneByItem,
  examCountdown,
  extraTarget,
  itemTime,
  longDate,
  phaseLine,
  planTarget,
  variantFor,
} from '@/features/hoje/logic';
import { presetOf, presetParams } from '@/features/registrar/logic';

const TODAY = '2026-12-08';
const at = (iso: string) => new Date(iso);

describe('Cronômetro', () => {
  const target = { label: 'RLM', frenteId: 'rlm', topicRef: null, extra: false };

  it('conta pelo relógio, com pausa e retomada', () => {
    const t0 = startTimer(target, at('2026-12-08T10:00:00Z'));
    expect(elapsedMs(t0, at('2026-12-08T10:30:00Z'))).toBe(30 * 60_000);
    const paused = pauseTimer(t0, at('2026-12-08T11:00:00Z'));
    // Pausado, o tempo não anda.
    expect(elapsedMs(paused, at('2026-12-08T15:00:00Z'))).toBe(60 * 60_000);
    const again = resumeTimer(paused, at('2026-12-08T15:00:00Z'));
    expect(timerMinutes(again, at('2026-12-08T16:58:10Z'))).toBe(178);
    expect(clock(elapsedMs(again, at('2026-12-08T16:58:10Z')))).toBe('02:58:10');
    expect(again.id).toBe(t0.id);
  });

  it('arredonda os minutos e para em 24 h', () => {
    const t0 = startTimer(target, at('2026-12-08T10:00:00Z'));
    expect(timerMinutes(t0, at('2026-12-08T10:00:20Z'))).toBe(0);
    expect(timerMinutes(t0, at('2026-12-08T10:00:40Z'))).toBe(1);
    expect(timerMinutes(t0, at('2026-12-10T10:00:00Z'))).toBe(1440);
  });

  it('só aceita do banco um cronômetro bem formado', () => {
    const t0 = startTimer(target, at('2026-12-08T10:00:00Z'));
    expect(parseTimer(JSON.parse(JSON.stringify(t0)))).toEqual(t0);
    expect(parseTimer(null)).toBeNull();
    expect(parseTimer({ ...t0, elapsedMs: 'x' })).toBeNull();
    expect(parseTimer({ ...t0, extra: undefined })).toBeNull();
  });
});

describe('Folga ou plantão', () => {
  const d = (day: string, kind: DayLog['kind'], variant: DayLog['variant']): DayLog => ({
    day,
    kind,
    variant,
  });

  it('alterna A/B a cada folga e o plantão segue a folga anterior', () => {
    expect(variantFor('FOLGA', [])).toBe('A');
    expect(variantFor('PLANTAO', [])).toBe('A');
    const hist = [d('2026-12-07', 'FOLGA', 'A')];
    expect(variantFor('PLANTAO', hist)).toBe('A');
    expect(variantFor('FOLGA', hist)).toBe('B');
    const more = [...hist, d('2026-12-08', 'PLANTAO', 'A'), d('2026-12-09', 'FOLGA', 'B')];
    expect(variantFor('PLANTAO', more)).toBe('B');
    expect(variantFor('FOLGA', more)).toBe('A');
    // Reta final: folgas seguidas alternam todo dia.
    expect(variantFor('FOLGA', [d('2027-02-21', 'FOLGA', 'B')])).toBe('A');
  });

  it('nome do dia e posição no ciclo de 4 dias', () => {
    expect(dayName({ kind: 'FOLGA', variant: 'A' })).toBe('Folga A');
    expect(dayName({ kind: 'PLANTAO', variant: 'B' })).toBe('Plantão após B');
    const days = [
      d('2026-12-07', 'FOLGA', 'A'),
      d('2026-12-08', 'PLANTAO', 'A'),
      d('2026-12-09', 'FOLGA', 'B'),
      d('2026-12-10', 'PLANTAO', 'B'),
    ];
    expect(cycleOf(days, days[1])).toEqual({ cycle: 1, step: 2 });
    expect(cycleOf(days, days[3])).toEqual({ cycle: 1, step: 4 });
    expect(cycleOf(days, d('2026-12-11', 'FOLGA', 'A'))).toEqual({ cycle: 2, step: 1 });
    expect(cycleOf([], d('2026-12-08', 'PLANTAO', 'A'))).toEqual({ cycle: 1, step: 2 });
  });

  it('topo: data, contagem até a prova e fase', () => {
    expect(longDate('2026-12-07')).toBe('Segunda, 7 de dezembro');
    expect(longDate(TODAY)).toBe('Terça, 8 de dezembro');
    expect(examCountdown(TODAY, '2027-03-07')).toBe('89 dias · prova 07/03');
    expect(examCountdown('2027-03-06', '2027-03-07')).toBe('1 dia · prova 07/03');
    expect(phaseLine(c.fases, TODAY)).toBe('Fase I · Aquisição, até 16/01');
    expect(phaseLine(c.fases, '2027-02-21')).toBe('Fase IV · Lapidação final, até 06/03');
  });
});

describe('Roteiro do dia', () => {
  it('folgas e plantões somam a carga do ciclo', () => {
    for (const variant of ['A', 'B'] as const) {
      const folga = dayPlan(c, { kind: 'FOLGA', variant });
      expect(folga.reduce((n, i) => n + i.minutes, 0)).toBe(c.ciclo.minutosFolga);
      const plantao = dayPlan(c, { kind: 'PLANTAO', variant });
      expect(plantao.reduce((n, i) => n + i.minutes, 0)).toBe(c.ciclo.minutosPlantao);
    }
  });

  it('folga A traz as 6 frentes do dia; a B tem a ponte de RLM no fim', () => {
    const a = dayPlan(c, { kind: 'FOLGA', variant: 'A' });
    expect(a.map((i) => i.key)).toEqual([
      'rlm',
      'afo',
      'etica',
      'governanca',
      'confef',
      'relatorios',
    ]);
    expect(a[0]).toMatchObject({ label: 'Raciocínio Lógico e Matemática', detail: 'Básicos' });
    const b = dayPlan(c, { kind: 'FOLGA', variant: 'B' });
    expect(b.at(-1)).toMatchObject({ key: 'rlm-ponte', detail: 'Básicos · ponte', minutes: 30 });
  });

  it('plantão mostra janela, frentes e tarefa', () => {
    const p = dayPlan(c, { kind: 'PLANTAO', variant: 'A' });
    expect(p[3]).toMatchObject({
      janela: 'Casa',
      label: 'AFO · Governança/Riscos · Relatórios',
      detail: 'Recuperar a folga A',
      minutes: 75,
    });
    expect(p.at(-1)).toMatchObject({ label: 'Erros antigos', detail: '', frenteIds: [] });
  });

  const study = (over: Partial<StudyLog>): StudyLog => ({
    id: 's',
    createdAt: '2026-12-08T10:00:00Z',
    studyDate: TODAY,
    frenteId: 'rlm',
    topicRef: null,
    subtopicRefs: [],
    minutes: 30,
    activity: 'TEORIA',
    extra: false,
    notes: null,
    ...over,
  });

  it('minutos feitos enchem os itens na ordem, sem contar o extra', () => {
    const p = dayPlan(c, { kind: 'PLANTAO', variant: 'A' });
    // RLM aparece no início (30) e na prática (15): 50 min enchem 30 + 15 e sobram 5 na prática.
    const done = doneByItem(p, [
      study({ minutes: 50 }),
      study({ frenteId: 'afo', minutes: 40 }),
      study({ frenteId: 'portugues', minutes: 60, extra: true }),
    ]);
    expect(done.get('plantao-0')).toBe(30);
    expect(done.get('plantao-4')).toBe(20);
    expect(done.get('plantao-3')).toBe(40);
    expect(itemTime(178, 180)).toBe('2h58 de 3h00');
    expect(itemTime(0, 180)).toBe('3h00');
  });

  it('resumo do dia: roteiro, extra, inéditas e revisões vencidas', () => {
    const lot = (over: Partial<QuestionLot>): QuestionLot => ({
      id: 'l',
      studyLogId: 's',
      reviewId: null,
      logDate: TODAY,
      frenteId: 'rlm',
      subtopicRef: null,
      origin: 'INEDITA',
      correct: 20,
      wrong: 5,
      blank: 1,
      source: null,
      ...over,
    });
    const review = (over: Partial<SpacedReview>): SpacedReview => ({
      id: 'r',
      frenteId: 'rlm',
      subtopicRef: 'x',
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
    expect(
      daySummary({
        today: TODAY,
        studies: [study({ minutes: 100 }), study({ minutes: 40, extra: true })],
        doneReviews: [
          review({ doneOn: TODAY, minutes: 15 }),
          review({ doneOn: '2026-12-07', minutes: 99 }),
        ],
        lots: [lot({}), lot({ origin: 'REPETIDA' }), lot({ logDate: '2026-12-07' })],
        pending: [review({ dueOn: '2026-12-07' }), review({}), review({ dueOn: '2026-12-09' })],
      }),
    ).toEqual({ done: 115, extra: 40, ineditas: 26, dueReviews: 2 });
  });
});

describe('Do cronômetro ao Registrar', () => {
  it('▶ de uma frente leva a matéria; de várias, deixa para escolher', () => {
    const [rlm] = dayPlan(c, { kind: 'FOLGA', variant: 'A' });
    expect(planTarget(c, rlm)).toEqual({
      label: 'RLM',
      frenteId: 'rlm',
      topicRef: null,
      extra: false,
    });
    const casa = dayPlan(c, { kind: 'PLANTAO', variant: 'A' })[3];
    expect(planTarget(c, casa)).toMatchObject({ label: casa.label, frenteId: null });
    const topic = c.frente('afo')!.topics[0];
    expect(extraTarget(c, 'afo', topic.ref)).toEqual({
      label: 'AFO',
      frenteId: 'afo',
      topicRef: topic.ref,
      extra: true,
    });
  });

  it('os parâmetros da rota voltam iguais e descartam o que não existe', () => {
    const topic = c.frente('afo')!.topics[0];
    const preset = {
      minutes: 95,
      frenteId: 'afo',
      topicRef: topic.ref,
      extra: true,
      timerId: 't1',
    };
    expect(presetOf(presetParams(preset), c)).toEqual(preset);
    expect(presetOf({ minutos: '30', cronometro: 't2' }, c)).toEqual({
      minutes: 30,
      frenteId: null,
      topicRef: null,
      extra: false,
      timerId: 't2',
    });
    // Tópico de outra frente não vale.
    const alheio = c.frente('rlm')!.topics[0].ref;
    expect(
      presetOf({ minutos: '30', cronometro: 't', frente: 'afo', topico: alheio }, c)?.topicRef,
    ).toBeNull();
    expect(presetOf({ minutos: '9999', cronometro: 't' }, c)).toBeNull();
    expect(presetOf({ minutos: '30' }, c)).toBeNull();
  });
});
