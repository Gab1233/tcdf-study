import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createStore, StoreError, type Store } from '@/data/v2/store';
import type { StudyInput } from '@/data/v2/types';
import { FakeSupabase } from './support/fake-supabase';

const INTERVALS = [0, 1, 3, 7, 14, 30];
const USER = '00000000-0000-4000-8000-0000000000aa';
const CONTEST = 'confef-412-2026';

let fake: FakeSupabase;
let store: Store;

beforeEach(() => {
  fake = new FakeSupabase();
  store = createStore(fake as unknown as SupabaseClient, { userId: USER, contestId: CONTEST });
});

const rlm = (over: Partial<StudyInput> = {}): StudyInput => ({
  studyDate: '2026-12-08',
  frenteId: 'rlm',
  topicRef: '18.2.2.2/1',
  subtopicRefs: ['18.2.2.2/1.1', '18.2.2.2/1.2'],
  minutes: 180,
  activity: 'QUESTOES',
  extra: false,
  notes: 'Travei em porcentagem.',
  ...over,
});

const lot = (correct: number, wrong: number, subtopicRef: string | null = '18.2.2.2/1.1') => ({
  subtopicRef,
  origin: 'INEDITA' as const,
  correct,
  wrong,
  blank: 0,
  source: null,
});

describe('Registrar > Estudo', () => {
  it('salva estudo, lotes e situação, e cria D1 só para subtópicos sem revisão', async () => {
    await fake.from('spaced_reviews').insert({
      user_id: USER,
      contest_id: CONTEST,
      frente_id: 'rlm',
      subtopic_ref: '18.2.2.2/1.2',
      interval_days: 3,
      due_on: '2026-12-10',
    });
    const result = await store.registerStudy(rlm(), {
      reviewIntervals: INTERVALS,
      lots: [lot(8, 2)],
      statuses: { '18.2.2.2/1.1': 'INICIADO' },
    });
    expect(result.study).toMatchObject({
      frenteId: 'rlm',
      minutes: 180,
      notes: 'Travei em porcentagem.',
    });
    expect(result.lots).toEqual([
      expect.objectContaining({ logDate: '2026-12-08', frenteId: 'rlm', correct: 8, wrong: 2 }),
    ]);
    expect(result.reviews).toEqual([
      expect.objectContaining({
        subtopicRef: '18.2.2.2/1.1',
        intervalDays: 1,
        dueOn: '2026-12-09',
      }),
    ]);
    expect(await store.listEditalProgress()).toEqual([
      expect.objectContaining({ subtopicRef: '18.2.2.2/1.1', status: 'INICIADO' }),
    ]);
  });

  it('estudo novo tira a situação do subtópico desmarcado no formulário', async () => {
    await store.setEditalStatus('18.2.2.2/1.1', 'INICIADO');
    await store.registerStudy(rlm(), {
      reviewIntervals: INTERVALS,
      clearedStatuses: ['18.2.2.2/1.1'],
    });
    expect(await store.listEditalProgress()).toEqual([]);
  });

  it('revisão livre soma tempo e questões mas não cria revisão', async () => {
    const result = await store.registerStudy(rlm({ activity: 'REVISAO_LIVRE' }), {
      reviewIntervals: INTERVALS,
    });
    expect(result.reviews).toEqual([]);
    expect(await store.listPendingReviews()).toEqual([]);
  });

  it('estudo lançado depois: D1 conta a partir do dia do estudo', async () => {
    const { reviews } = await store.registerStudy(rlm({ studyDate: '2026-12-31' }), {
      reviewIntervals: INTERVALS,
    });
    expect(reviews[0].dueOn).toBe('2027-01-01');
  });

  it('se criar as revisões falhar, desfaz o estudo e os lotes', async () => {
    fake.failNext('spaced_reviews', 'insert');
    await expect(
      store.registerStudy(rlm(), { reviewIntervals: INTERVALS, lots: [lot(1, 0)] }),
    ).rejects.toThrow(/criar as revisões/);
    expect(fake.rows('study_logs')).toEqual([]);
    expect(fake.rows('question_logs')).toEqual([]);
  });

  it('recusa minutos e lotes inválidos antes de gravar', async () => {
    await expect(
      store.registerStudy(rlm({ minutes: 0 }), { reviewIntervals: INTERVALS }),
    ).rejects.toThrow(StoreError);
    await expect(
      store.registerStudy(rlm(), { reviewIntervals: INTERVALS, lots: [lot(0, 0)] }),
    ).rejects.toThrow(/certas, erradas ou brancos/);
    expect(fake.rows('study_logs')).toEqual([]);
  });

  it('lista estudos e questões do período, mesmo com mais de uma página', async () => {
    for (let i = 0; i < 620; i++) {
      fake.rows('study_logs').push({
        id: `s-${String(i).padStart(4, '0')}`,
        user_id: USER,
        contest_id: CONTEST,
        study_date: i < 600 ? '2026-12-10' : '2027-01-20',
        frente_id: 'afo',
        subtopic_refs: [],
        minutes: 30,
        activity: 'TEORIA',
        extra: false,
      });
    }
    expect(await store.listStudies('2026-12-07', '2027-01-16')).toHaveLength(600);
  });
});

describe('Histórico > corrigir e apagar estudo', () => {
  it('corrigir troca os lotes e cria D1 só para o subtópico novo', async () => {
    const first = await store.registerStudy(rlm({ subtopicRefs: ['18.2.2.2/1.1'] }), {
      reviewIntervals: INTERVALS,
      lots: [lot(5, 5)],
    });
    expect(await store.getStudy(first.study.id)).toMatchObject({
      study: { id: first.study.id },
      lots: [expect.objectContaining({ correct: 5 })],
    });
    const edited = await store.editStudy(first.study.id, rlm({ minutes: 90 }), {
      reviewIntervals: INTERVALS,
      lots: [lot(9, 1), lot(3, 0, null)],
    });
    expect(edited.study.minutes).toBe(90);
    expect(edited.reviews.map((r) => r.subtopicRef)).toEqual(['18.2.2.2/1.2']);
    const again = await store.getStudy(first.study.id);
    expect(again?.lots.map((l) => [l.correct, l.subtopicRef])).toEqual([
      [9, '18.2.2.2/1.1'],
      [3, null],
    ]);
    expect(await store.listPendingReviews()).toHaveLength(2);
  });

  it('apagar leva a D1 pendente que o estudo criou, mas não revisões já feitas', async () => {
    const { study, reviews } = await store.registerStudy(rlm({ subtopicRefs: ['18.2.2.2/1.1'] }), {
      reviewIntervals: INTERVALS,
      lots: [lot(2, 1)],
    });
    await store.deleteStudy(study.id);
    expect(fake.rows('study_logs')).toEqual([]);
    expect(fake.rows('question_logs')).toEqual([]);
    expect(fake.rows('spaced_reviews').map((r) => r.id)).not.toContain(reviews[0].id);
    expect(await store.getStudy(study.id)).toBeNull();

    const kept = await store.registerStudy(rlm({ subtopicRefs: ['18.2.2.2/1.1'] }), {
      reviewIntervals: INTERVALS,
    });
    const { next } = await store.completeReview(
      {
        reviewId: kept.reviews[0].id,
        doneOn: '2026-12-09',
        minutes: 10,
        mode: 'MEMORIA',
        explained: true,
        rating: 'FORTE',
        notes: null,
      },
      { reviewIntervals: INTERVALS },
    );
    await store.deleteStudy(kept.study.id);
    const left = await store.listReviewsForSubtopics(['18.2.2.2/1.1']);
    expect(left.map((r) => [r.intervalDays, r.doneOn])).toEqual([
      [1, '2026-12-09'],
      [3, null],
    ]);
    expect(left[1].id).toBe(next!.id);
  });
});

describe('Registrar > Revisão', () => {
  async function pendingD1() {
    const { reviews } = await store.registerStudy(rlm({ subtopicRefs: ['18.2.2.2/1.1'] }), {
      reviewIntervals: INTERVALS,
    });
    return reviews[0];
  }

  it('Forte avança para D3 e guarda as questões da revisão', async () => {
    const d1 = await pendingD1();
    const { review, lots, next } = await store.completeReview(
      {
        reviewId: d1.id,
        doneOn: '2026-12-09',
        minutes: 25,
        mode: 'QUESTOES',
        explained: true,
        rating: 'FORTE',
        notes: null,
        lots: [lot(9, 1)],
      },
      { reviewIntervals: INTERVALS },
    );
    expect(review).toMatchObject({ doneOn: '2026-12-09', rating: 'FORTE', mode: 'QUESTOES' });
    expect(lots[0]).toMatchObject({ reviewId: d1.id, logDate: '2026-12-09', frenteId: 'rlm' });
    expect(next).toMatchObject({ intervalDays: 3, dueOn: '2026-12-12', previousId: d1.id });
    expect(await store.listPendingReviews()).toEqual([expect.objectContaining({ id: next!.id })]);
  });

  it('Forte no D30 encerra a fila do subtópico', async () => {
    const {
      data: [d30],
    } = await fake
      .from('spaced_reviews')
      .insert({
        user_id: USER,
        contest_id: CONTEST,
        frente_id: 'rlm',
        subtopic_ref: '18.2.2.2/9.9',
        interval_days: 30,
        due_on: '2027-02-01',
      })
      .select();
    const { next } = await store.completeReview(
      {
        reviewId: d30.id,
        doneOn: '2027-02-01',
        minutes: 10,
        mode: 'MEMORIA',
        explained: true,
        rating: 'FORTE',
        notes: null,
      },
      { reviewIntervals: INTERVALS },
    );
    expect(next).toBeNull();
  });

  it('a data da próxima revisão pode ser trocada na hora de registrar', async () => {
    const d1 = await pendingD1();
    const { next } = await store.completeReview(
      {
        reviewId: d1.id,
        doneOn: '2026-12-09',
        minutes: 15,
        mode: 'MEMORIA',
        explained: true,
        rating: 'FORTE',
        notes: null,
        nextDueOn: '2026-12-13',
      },
      { reviewIntervals: INTERVALS },
    );
    expect(next).toMatchObject({ intervalDays: 3, dueOn: '2026-12-13' });
  });

  it('não registra a mesma revisão duas vezes', async () => {
    const d1 = await pendingD1();
    const input = {
      reviewId: d1.id,
      doneOn: '2026-12-09',
      minutes: 10,
      mode: 'AUDIO' as const,
      explained: false,
      rating: 'BOM' as const,
      notes: null,
    };
    await store.completeReview(input, { reviewIntervals: INTERVALS });
    await expect(store.completeReview(input, { reviewIntervals: INTERVALS })).rejects.toThrow(
      /já foi registrada/,
    );
  });

  it('se pôr a próxima na fila falhar, a revisão volta a ficar pendente', async () => {
    const d1 = await pendingD1();
    fake.failNext('spaced_reviews', 'insert');
    await expect(
      store.completeReview(
        {
          reviewId: d1.id,
          doneOn: '2026-12-09',
          minutes: 20,
          mode: 'QUESTOES',
          explained: true,
          rating: 'PARCIAL',
          notes: null,
          lots: [lot(5, 3)],
        },
        { reviewIntervals: INTERVALS },
      ),
    ).rejects.toThrow(/próxima revisão/);
    expect(await store.listPendingReviews()).toEqual([
      expect.objectContaining({ id: d1.id, doneOn: null, rating: null }),
    ]);
    expect(fake.rows('question_logs').filter((q) => q.review_id === d1.id)).toEqual([]);
  });
});

describe('demais registros', () => {
  it('dia, diário, simulado, discursiva e ajustes', async () => {
    await store.setDay('2026-12-08', 'FOLGA', 'A');
    await store.setDay('2026-12-08', 'PLANTAO', 'A');
    expect(await store.getDay('2026-12-08')).toEqual({
      day: '2026-12-08',
      kind: 'PLANTAO',
      variant: 'A',
    });

    await store.saveJournal('2026-12-08', 'Dia produtivo.');
    expect((await store.getJournal('2026-12-08'))?.body).toBe('Dia produtivo.');
    await store.saveJournal('2026-12-08', '   ');
    expect(await store.getJournal('2026-12-08')).toBeNull();

    const exam = await store.saveExam({
      examDate: '2026-12-20',
      title: 'Simulado Quadrix 1 (IA)',
      minutes: 240,
      blocks: [{ bloco: 'basicos', correct: 30, wrong: 6, blank: 4 }],
      errorCauses: { conteudo: 4, leitura: 2 },
      notes: null,
    });
    expect((await store.listExams('2026-12-01', '2026-12-31'))[0]).toMatchObject({
      id: exam.id,
      blocks: [{ bloco: 'basicos', correct: 30 }],
    });

    const essay = await store.saveEssay({
      essayDate: '2026-12-21',
      theme: 'Controle interno',
      minutes: 60,
      lines: 28,
      cac: 8,
      ot: 7.5,
      dlp: 6,
      score: 21.5,
      correctedBy: 'IA',
      body: null,
    });
    expect(essay.ot).toBe(7.5);
    expect(await store.getExam(exam.id)).toMatchObject({ title: 'Simulado Quadrix 1 (IA)' });
    expect(await store.getEssay(essay.id)).toMatchObject({ theme: 'Controle interno' });
    await store.deleteExam(exam.id);
    await store.deleteEssay(essay.id);
    expect(await store.getExam(exam.id)).toBeNull();
    expect(await store.getEssay(essay.id)).toBeNull();

    await store.setSetting('metas', { ineditasPorFolga: 80 });
    expect(await store.getSetting('metas')).toEqual({ ineditasPorFolga: 80 });
    await store.setSetting('metas', null);
    expect(await store.getSetting('metas')).toBeNull();
  });

  it('fallback de editStudy restaura os lotes antigos se inserir os novos falhar', async () => {
    const created = await store.registerStudy(rlm(), {
      reviewIntervals: INTERVALS,
      lots: [lot(7, 3)],
      statuses: { '18.2.2.2/1.1': 'INICIADO' },
    });
    fake.failNext('question_logs', 'insert');
    await expect(
      store.editStudy(created.study.id, rlm({ minutes: 120 }), {
        reviewIntervals: INTERVALS,
        lots: [lot(9, 1)],
      }),
    ).rejects.toThrow();
    const after = await store.getStudy(created.study.id);
    expect(after?.lots).toHaveLength(1);
    expect(after?.lots[0].correct).toBe(7);
  });

  it('isola mutações por contest_id', async () => {
    const otherStore = createStore(fake as unknown as SupabaseClient, {
      userId: USER,
      contestId: 'outro-concurso',
    });
    const trackedStore = createStore(fake as unknown as SupabaseClient, {
      userId: USER,
      contestId: CONTEST,
    });
    const otherExam = await otherStore.saveExam({
      examDate: '2026-12-20',
      title: 'Outro concurso',
      minutes: 60,
      blocks: [{ bloco: 'basicos', correct: 10, wrong: 0, blank: 0 }],
      errorCauses: {},
      notes: null,
    });
    await trackedStore.deleteExam(otherExam.id);
    expect(await otherStore.getExam(otherExam.id)).not.toBeNull();
  });

  it('usa RPC transacional quando disponível no banco', async () => {
    fake.mockRpc('v2_register_study', async (args) => ({
      data: {
        study: {
          id: 'rpc-study-1',
          created_at: '2026-12-08T10:00:00Z',
          ...args.p_study,
        },
        lots: [],
        reviews: [],
      },
      error: null,
    }));
    const res = await store.registerStudy(rlm(), { reviewIntervals: INTERVALS });
    expect(res.study.id).toBe('rpc-study-1');
  });

  it('avisa quando a migração ainda não foi aplicada', async () => {
    fake.failNext(
      'study_logs',
      'select',
      'PGRST205',
      "Could not find the table 'public.study_logs'",
    );
    await expect(store.listStudies('2026-12-07', '2026-12-08')).rejects.toThrow(
      /Aplique a migração/,
    );
  });
});
