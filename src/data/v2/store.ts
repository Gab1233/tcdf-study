// Acesso aos registros da v2 no Supabase. Não importa o cliente global: recebe-o pronto,
// para poder ser testado sem rede (tests/v2-store.test.ts). No app, use openStore().
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllPages } from './pagination';
import { addDays, firstReviewInterval, nextReviewInterval, reviewSteps } from '@/domain/v2/reviews';
import type {
  DayKind,
  DayLog,
  EditalProgress,
  EditalStatus,
  Essay,
  EssayInput,
  ISODate,
  JournalEntry,
  PracticeExam,
  PracticeExamInput,
  QuestionLot,
  QuestionLotInput,
  ReviewMode,
  ReviewRating,
  SpacedReview,
  StudyInput,
  StudyLog,
  Variant,
} from './types';

export class StoreError extends Error {
  constructor(
    message: string,
    readonly original?: unknown,
  ) {
    super(message);
    this.name = 'StoreError';
  }
}

type Row = Record<string, any>;
type Result<T> = { data: T | null; error: any };

function fail(error: any, action: string): never {
  if (error instanceof StoreError) throw error;
  const code = error?.code;
  if (code === 'PGRST205' || code === '42P01') {
    throw new StoreError(
      'As tabelas novas ainda não existem neste Supabase. Aplique a migração 20261208001400_v2_registros.sql.',
      error,
    );
  }
  if (code === 'P0002') {
    throw new StoreError(error.message ?? `Não foi possível ${action}.`, error);
  }
  if (code === '23505') {
    throw new StoreError(`Não foi possível ${action}: já existe um registro igual.`, error);
  }
  if (code === '42501') {
    throw new StoreError(
      `Não foi possível ${action}: sem permissão. Entre de novo na conta.`,
      error,
    );
  }
  if (code === '23514' || code === '23502' || code === '22P02') {
    throw new StoreError(
      `Não foi possível ${action}: ${error.message ?? 'dados inválidos'}`,
      error,
    );
  }
  throw new StoreError(`Não foi possível ${action}. Confira a conexão e tente novamente.`, error);
}

async function run<T>(query: PromiseLike<Result<T>>, action: string): Promise<T> {
  const { data, error } = await query;
  if (error) fail(error, action);
  return data as T;
}

const study = (r: Row): StudyLog => ({
  id: r.id,
  studyDate: r.study_date,
  frenteId: r.frente_id,
  topicRef: r.topic_ref,
  subtopicRefs: r.subtopic_refs ?? [],
  minutes: r.minutes,
  activity: r.activity,
  extra: r.extra,
  notes: r.notes,
  createdAt: r.created_at,
});

const studyRow = (s: StudyInput) => ({
  study_date: s.studyDate,
  frente_id: s.frenteId,
  topic_ref: s.topicRef,
  subtopic_refs: s.subtopicRefs,
  minutes: s.minutes,
  activity: s.activity,
  extra: s.extra,
  notes: s.notes,
});

const lot = (r: Row): QuestionLot => ({
  id: r.id,
  studyLogId: r.study_log_id,
  reviewId: r.review_id,
  logDate: r.log_date,
  frenteId: r.frente_id,
  subtopicRef: r.subtopic_ref,
  origin: r.origin,
  correct: r.correct,
  wrong: r.wrong,
  blank: r.blank,
  source: r.source,
});

const lotRow = (l: QuestionLotInput) => ({
  subtopic_ref: l.subtopicRef,
  origin: l.origin,
  correct: l.correct,
  wrong: l.wrong,
  blank: l.blank,
  source: l.source,
});

const review = (r: Row): SpacedReview => ({
  id: r.id,
  frenteId: r.frente_id,
  subtopicRef: r.subtopic_ref,
  intervalDays: r.interval_days,
  dueOn: r.due_on,
  previousId: r.previous_id,
  sourceStudyLogId: r.source_study_log_id,
  doneOn: r.done_on,
  minutes: r.minutes,
  mode: r.mode,
  explained: r.explained,
  rating: r.rating,
  notes: r.notes,
});

const exam = (r: Row): PracticeExam => ({
  id: r.id,
  examDate: r.exam_date,
  title: r.title,
  minutes: r.minutes,
  blocks: r.blocks ?? [],
  errorCauses: r.error_causes ?? {},
  notes: r.notes,
});

const examRow = (e: PracticeExamInput) => ({
  exam_date: e.examDate,
  title: e.title,
  minutes: e.minutes,
  blocks: e.blocks,
  error_causes: e.errorCauses,
  notes: e.notes,
});

// numeric chega como texto do PostgREST quando tem casas decimais.
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const essay = (r: Row): Essay => ({
  id: r.id,
  essayDate: r.essay_date,
  theme: r.theme,
  minutes: r.minutes,
  lines: r.lines,
  cac: num(r.cac),
  ot: num(r.ot),
  dlp: num(r.dlp),
  score: num(r.score),
  correctedBy: r.corrected_by,
  body: r.body,
});

const essayRow = (e: EssayInput) => ({
  essay_date: e.essayDate,
  theme: e.theme,
  minutes: e.minutes,
  lines: e.lines,
  cac: e.cac,
  ot: e.ot,
  dlp: e.dlp,
  score: e.score,
  corrected_by: e.correctedBy,
  body: e.body,
});

function checkLots(lots: QuestionLotInput[]) {
  for (const l of lots) {
    const counts = [l.correct, l.wrong, l.blank];
    if (counts.some((n) => !Number.isInteger(n) || n < 0) || l.correct + l.wrong + l.blank === 0) {
      throw new StoreError(
        'Cada lote de questões precisa de certas, erradas ou brancos (inteiros).',
      );
    }
  }
}

export interface StoreContext {
  userId: string;
  contestId: string;
  onMutate?: () => void;
}

const isMissingRpc = (error: any) => error?.code === 'PGRST202' || error?.code === '42883';

export interface CompleteReviewInput {
  reviewId: string;
  doneOn: ISODate;
  minutes: number | null;
  mode: ReviewMode;
  explained: boolean | null;
  rating: ReviewRating;
  notes: string | null;
  lots?: QuestionLotInput[];
  /** Data da próxima revisão escolhida por você; sem ela, vale o intervalo da avaliação. */
  nextDueOn?: ISODate | null;
}

export interface StudyOptions {
  reviewIntervals: readonly number[];
  lots?: QuestionLotInput[];
  statuses?: Record<string, EditalStatus>;
  clearedStatuses?: string[];
}

/** Tabelas da v2 e a coluna que ordena cada uma na exportação. */
const EXPORT_ORDER = [
  ['day_log', 'day'],
  ['study_logs', 'id'],
  ['question_logs', 'id'],
  ['spaced_reviews', 'id'],
  ['practice_exams', 'id'],
  ['essays', 'id'],
  ['journal', 'entry_date'],
  ['edital_progress', 'subtopic_ref'],
  ['user_settings', 'key'],
] as const;

export function createStore(db: SupabaseClient, ctx: StoreContext) {
  const owner = { user_id: ctx.userId, contest_id: ctx.contestId };
  const mine = (table: string, columns = '*') =>
    db
      .from(table)
      .select(columns as '*')
      .eq('user_id', ctx.userId)
      .eq('contest_id', ctx.contestId);

  async function inPeriod(
    table: string,
    dateColumn: string,
    from: ISODate,
    to: ISODate,
    action: string,
  ) {
    try {
      return await readAllPages<Row>((a, b) =>
        mine(table)
          .gte(dateColumn, from)
          .lte(dateColumn, to)
          .order(dateColumn)
          .order('id')
          .range(a, b),
      );
    } catch (error) {
      fail(error, action);
    }
  }

  async function insertLots(
    parent: { study_log_id?: string; review_id?: string },
    lots: QuestionLotInput[],
  ) {
    if (lots.length === 0) return [];
    checkLots(lots);
    const rows = lots.map((l) => ({ ...owner, ...parent, ...lotRow(l) }));
    return (await run(db.from('question_logs').insert(rows).select(), 'salvar as questões')).map(
      lot,
    );
  }

  async function markStatuses(statuses: Record<string, EditalStatus> | undefined) {
    const entries = Object.entries(statuses ?? {});
    if (entries.length === 0) return;
    const marked = entries.map(([subtopic_ref, status]) => ({
      ...owner,
      subtopic_ref,
      status,
      marked_at: new Date().toISOString(),
    }));
    await run(
      db.from('edital_progress').upsert(marked, { onConflict: 'user_id,contest_id,subtopic_ref' }),
      'salvar a situação dos subtópicos',
    );
  }

  /** D1 para os subtópicos que nunca tiveram revisão (Revisão livre não cria). */
  async function createFirstReviews(saved: StudyLog, intervals: readonly number[]) {
    const refs = saved.subtopicRefs;
    if (saved.activity === 'REVISAO_LIVRE' || refs.length === 0) return [];
    const existing = await run(
      mine('spaced_reviews', 'subtopic_ref').in('subtopic_ref', refs),
      'conferir a fila de revisões',
    );
    const known = new Set((existing as Row[]).map((r) => r.subtopic_ref));
    const first = firstReviewInterval(intervals);
    const rows = refs
      .filter((ref) => !known.has(ref))
      .map((subtopic_ref) => ({
        ...owner,
        frente_id: saved.frenteId,
        subtopic_ref,
        interval_days: first,
        due_on: addDays(saved.studyDate, first),
        source_study_log_id: saved.id,
      }));
    if (rows.length === 0) return [];
    return (await run(db.from('spaced_reviews').insert(rows).select(), 'criar as revisões')).map(
      review,
    );
  }

  function checkStudy(input: StudyInput, options: StudyOptions) {
    if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 1440) {
      throw new StoreError('Os minutos do estudo precisam ficar entre 1 e 1440.');
    }
    checkLots(options.lots ?? []);
    return { ...input, subtopicRefs: [...new Set(input.subtopicRefs)] };
  }

  return {
    // Hoje: folga ou plantão.
    async getDay(day: ISODate): Promise<DayLog | null> {
      const row = await run<Row | null>(
        mine('day_log').eq('day', day).maybeSingle(),
        'carregar o dia',
      );
      return row ? { day: row.day, kind: row.kind, variant: row.variant } : null;
    },
    async setDay(day: ISODate, kind: DayKind, variant: Variant): Promise<void> {
      await run(
        db
          .from('day_log')
          .upsert({ ...owner, day, kind, variant }, { onConflict: 'user_id,contest_id,day' }),
        'salvar o dia',
      );
      ctx.onMutate?.();
    },
    async listDays(from: ISODate, to: ISODate): Promise<DayLog[]> {
      const rows = await inPeriod('day_log', 'day', from, to, 'carregar os dias');
      return rows.map((r) => ({ day: r.day, kind: r.kind, variant: r.variant }));
    },

    // Registrar > Estudo.
    async listStudies(from: ISODate, to: ISODate): Promise<StudyLog[]> {
      return (await inPeriod('study_logs', 'study_date', from, to, 'carregar os estudos')).map(
        study,
      );
    },
    async listQuestionLots(from: ISODate, to: ISODate): Promise<QuestionLot[]> {
      return (await inPeriod('question_logs', 'log_date', from, to, 'carregar as questões')).map(
        lot,
      );
    },
    /**
     * Salva o estudo, os lotes de questões e a situação dos subtópicos, e cria a revisão D1 dos
     * subtópicos que ainda não têm nenhuma revisão (Revisão livre não cria). Se algo falhar
     * depois de salvar o estudo, o estudo e os lotes são apagados.
     */
    async registerStudy(
      input: StudyInput,
      options: StudyOptions,
    ): Promise<{ study: StudyLog; lots: QuestionLot[]; reviews: SpacedReview[] }> {
      const clean = checkStudy(input, options);
      const first = firstReviewInterval(options.reviewIntervals);
      const rpc = (db as any).rpc;
      if (typeof rpc === 'function') {
        const res = await rpc.call(db, 'v2_register_study', {
          p_contest_id: ctx.contestId,
          p_study: studyRow(clean),
          p_lots: (options.lots ?? []).map(lotRow),
          p_statuses: options.statuses ?? {},
          p_first_interval: first,
        });
        if (!res.error && res.data) {
          ctx.onMutate?.();
          return {
            study: study(res.data.study),
            lots: (res.data.lots ?? []).map(lot),
            reviews: (res.data.reviews ?? []).map(review),
          };
        }
        if (res.error && !isMissingRpc(res.error)) fail(res.error, 'salvar o estudo');
      }
      const saved = study(
        await run(
          db
            .from('study_logs')
            .insert({ ...owner, ...studyRow(clean) })
            .select()
            .single(),
          'salvar o estudo',
        ),
      );
      try {
        const lots = await insertLots({ study_log_id: saved.id }, options.lots ?? []);
        await markStatuses(options.statuses);
        const reviews = await createFirstReviews(saved, options.reviewIntervals);
        ctx.onMutate?.();
        return { study: saved, lots, reviews };
      } catch (error) {
        try {
          await db
            .from('study_logs')
            .delete()
            .eq('id', saved.id)
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId);
        } catch {
          // Não mascarar o erro original.
        }
        throw error;
      }
    },
    /** O estudo com os lotes de questões dele, para corrigir pelo Histórico. */
    async getStudy(id: string): Promise<{ study: StudyLog; lots: QuestionLot[] } | null> {
      const row = await run<Row | null>(
        mine('study_logs').eq('id', id).maybeSingle(),
        'carregar o estudo',
      );
      if (!row) return null;
      const lots = await run(
        mine('question_logs').eq('study_log_id', id).order('created_at').order('id'),
        'carregar as questões do estudo',
      );
      return { study: study(row), lots: (lots as Row[]).map(lot) };
    },
    /**
     * Corrige um estudo: troca os dados e os lotes, marca a situação e cria D1 para subtópicos
     * novos que nunca tiveram revisão. Revisões já criadas não mudam.
     */
    async editStudy(
      id: string,
      input: StudyInput,
      options: StudyOptions,
    ): Promise<{ study: StudyLog; lots: QuestionLot[]; reviews: SpacedReview[] }> {
      const clean = checkStudy(input, options);
      const first = firstReviewInterval(options.reviewIntervals);
      const rpc = (db as any).rpc;
      if (typeof rpc === 'function') {
        const res = await rpc.call(db, 'v2_edit_study', {
          p_contest_id: ctx.contestId,
          p_study_id: id,
          p_study: studyRow(clean),
          p_lots: (options.lots ?? []).map(lotRow),
          p_statuses: options.statuses ?? {},
          p_cleared_refs: options.clearedStatuses ?? [],
          p_first_interval: first,
        });
        if (!res.error && res.data) {
          ctx.onMutate?.();
          return {
            study: study(res.data.study),
            lots: (res.data.lots ?? []).map(lot),
            reviews: (res.data.reviews ?? []).map(review),
          };
        }
        if (res.error && !isMissingRpc(res.error)) fail(res.error, 'corrigir o estudo');
      }
      const prevLots = (
        (await run(
          mine('question_logs').eq('study_log_id', id).order('created_at').order('id'),
          'carregar as questões anteriores',
        )) as Row[]
      ).map(lot);
      const saved = study(
        await run(
          db
            .from('study_logs')
            .update(studyRow(clean))
            .eq('id', id)
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
            .select()
            .single(),
          'corrigir o estudo',
        ),
      );
      await run(
        db
          .from('question_logs')
          .delete()
          .eq('study_log_id', id)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId),
        'trocar as questões',
      );
      let lots: QuestionLot[];
      try {
        lots = await insertLots({ study_log_id: id }, options.lots ?? []);
      } catch (error) {
        if (prevLots.length > 0) {
          try {
            await db
              .from('question_logs')
              .insert(prevLots.map((l) => ({ ...owner, study_log_id: id, ...lotRow(l) })));
          } catch {
            // Melhor esforço para restaurar os lotes anteriores.
          }
        }
        throw error;
      }
      await markStatuses(options.statuses);
      if (options.clearedStatuses?.length) {
        await run(
          db
            .from('edital_progress')
            .delete()
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
            .in('subtopic_ref', options.clearedStatuses),
          'tirar a situação',
        );
      }
      const reviews = await createFirstReviews(saved, options.reviewIntervals);
      ctx.onMutate?.();
      return { study: saved, lots, reviews };
    },
    /** Apaga o estudo, os lotes dele e a D1 que ele criou, se ainda não foi feita. */
    async deleteStudy(id: string): Promise<void> {
      await run(
        db
          .from('spaced_reviews')
          .delete()
          .eq('source_study_log_id', id)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId)
          .is('done_on', null)
          .is('previous_id', null),
        'apagar a revisão criada pelo estudo',
      );
      await run(
        db
          .from('study_logs')
          .delete()
          .eq('id', id)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId),
        'apagar o estudo',
      );
      ctx.onMutate?.();
    },

    // Registrar > Revisão.
    async listPendingReviews(): Promise<SpacedReview[]> {
      try {
        const rows = await readAllPages<Row>((a, b) =>
          mine('spaced_reviews').is('done_on', null).order('due_on').order('id').range(a, b),
        );
        return rows.map(review);
      } catch (error) {
        fail(error, 'carregar a fila de revisões');
      }
    },
    /** Todas as revisões (feitas e pendentes) dos subtópicos informados. */
    async listReviewsForSubtopics(refs: readonly string[]): Promise<SpacedReview[]> {
      if (refs.length === 0) return [];
      try {
        const rows = await readAllPages<Row>((a, b) =>
          mine('spaced_reviews')
            .in('subtopic_ref', [...new Set(refs)])
            .order('due_on')
            .order('id')
            .range(a, b),
        );
        return rows.map(review);
      } catch (error) {
        fail(error, 'carregar as revisões');
      }
    },
    async listDoneReviews(from: ISODate, to: ISODate): Promise<SpacedReview[]> {
      return (await inPeriod('spaced_reviews', 'done_on', from, to, 'carregar as revisões')).map(
        review,
      );
    },
    /**
     * Registra a revisão feita, os lotes de questões dela e põe a próxima na fila conforme a
     * avaliação. Se algo falhar, a revisão volta a ficar pendente.
     */
    async completeReview(
      input: CompleteReviewInput,
      options: { reviewIntervals: readonly number[] },
    ): Promise<{ review: SpacedReview; lots: QuestionLot[]; next: SpacedReview | null }> {
      checkLots(input.lots ?? []);
      reviewSteps(options.reviewIntervals);
      const rpc = (db as any).rpc;
      if (typeof rpc === 'function') {
        const cur = await run<Row | null>(
          mine('spaced_reviews', 'interval_days')
            .eq('id', input.reviewId)
            .is('done_on', null)
            .maybeSingle(),
          'registrar a revisão',
        );
        if (!cur) throw new StoreError('Esta revisão já foi registrada ou não existe mais.');
        const nextInterval = nextReviewInterval(
          options.reviewIntervals,
          cur.interval_days,
          input.rating,
        );
        const res = await rpc.call(db, 'v2_complete_review', {
          p_contest_id: ctx.contestId,
          p_review_id: input.reviewId,
          p_done_on: input.doneOn,
          p_minutes: input.minutes,
          p_mode: input.mode,
          p_explained: input.explained,
          p_rating: input.rating,
          p_notes: input.notes,
          p_lots: (input.lots ?? []).map(lotRow),
          p_next_interval: nextInterval,
          p_next_due_on: input.nextDueOn ?? null,
        });
        if (!res.error && res.data) {
          ctx.onMutate?.();
          return {
            review: review(res.data.review),
            lots: (res.data.lots ?? []).map(lot),
            next: res.data.next ? review(res.data.next) : null,
          };
        }
        if (res.error && !isMissingRpc(res.error)) fail(res.error, 'registrar a revisão');
      }
      const doneRow = await run(
        db
          .from('spaced_reviews')
          .update({
            done_on: input.doneOn,
            minutes: input.minutes,
            mode: input.mode,
            explained: input.explained,
            rating: input.rating,
            notes: input.notes,
          })
          .eq('id', input.reviewId)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId)
          .is('done_on', null)
          .select()
          .maybeSingle(),
        'registrar a revisão',
      );
      if (!doneRow) throw new StoreError('Esta revisão já foi registrada ou não existe mais.');
      const done = review(doneRow);
      let lots: QuestionLot[] = [];
      try {
        lots = await insertLots({ review_id: done.id }, input.lots ?? []);
        const days = nextReviewInterval(options.reviewIntervals, done.intervalDays, input.rating);
        let next: SpacedReview | null = null;
        if (days !== null) {
          next = review(
            await run(
              db
                .from('spaced_reviews')
                .insert({
                  ...owner,
                  frente_id: done.frenteId,
                  subtopic_ref: done.subtopicRef,
                  interval_days: days,
                  due_on: input.nextDueOn ?? addDays(input.doneOn, days),
                  previous_id: done.id,
                  source_study_log_id: done.sourceStudyLogId,
                })
                .select()
                .single(),
              'pôr a próxima revisão na fila',
            ),
          );
        }
        ctx.onMutate?.();
        return { review: done, lots, next };
      } catch (error) {
        try {
          if (lots.length > 0) {
            await db
              .from('question_logs')
              .delete()
              .eq('review_id', done.id)
              .eq('user_id', ctx.userId)
              .eq('contest_id', ctx.contestId);
          }
          await db
            .from('spaced_reviews')
            .update({
              done_on: null,
              minutes: null,
              mode: null,
              explained: null,
              rating: null,
              notes: null,
            })
            .eq('id', done.id)
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId);
        } catch {
          // Não mascarar o erro original.
        }
        throw error;
      }
    },

    // Registrar > Simulado.
    async listExams(from: ISODate, to: ISODate): Promise<PracticeExam[]> {
      return (await inPeriod('practice_exams', 'exam_date', from, to, 'carregar os simulados')).map(
        exam,
      );
    },
    async saveExam(input: PracticeExamInput, id?: string): Promise<PracticeExam> {
      const query = id
        ? db
            .from('practice_exams')
            .update(examRow(input))
            .eq('id', id)
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
        : db.from('practice_exams').insert({ ...owner, ...examRow(input) });
      const saved = exam(await run(query.select().single(), 'salvar o simulado'));
      ctx.onMutate?.();
      return saved;
    },
    async getExam(id: string): Promise<PracticeExam | null> {
      const row = await run<Row | null>(
        mine('practice_exams').eq('id', id).maybeSingle(),
        'carregar o simulado',
      );
      return row ? exam(row) : null;
    },
    async deleteExam(id: string): Promise<void> {
      await run(
        db
          .from('practice_exams')
          .delete()
          .eq('id', id)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId),
        'apagar o simulado',
      );
      ctx.onMutate?.();
    },

    // Registrar > Discursiva.
    async listEssays(from: ISODate, to: ISODate): Promise<Essay[]> {
      return (await inPeriod('essays', 'essay_date', from, to, 'carregar as discursivas')).map(
        essay,
      );
    },
    async saveEssay(input: EssayInput, id?: string): Promise<Essay> {
      const query = id
        ? db
            .from('essays')
            .update(essayRow(input))
            .eq('id', id)
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
        : db.from('essays').insert({ ...owner, ...essayRow(input) });
      const saved = essay(await run(query.select().single(), 'salvar a discursiva'));
      ctx.onMutate?.();
      return saved;
    },
    async getEssay(id: string): Promise<Essay | null> {
      const row = await run<Row | null>(
        mine('essays').eq('id', id).maybeSingle(),
        'carregar a discursiva',
      );
      return row ? essay(row) : null;
    },
    async deleteEssay(id: string): Promise<void> {
      await run(
        db
          .from('essays')
          .delete()
          .eq('id', id)
          .eq('user_id', ctx.userId)
          .eq('contest_id', ctx.contestId),
        'apagar a discursiva',
      );
      ctx.onMutate?.();
    },

    // Mais > Diário. Texto vazio apaga o dia.
    async getJournal(date: ISODate): Promise<JournalEntry | null> {
      const row = await run<Row | null>(
        mine('journal').eq('entry_date', date).maybeSingle(),
        'carregar o diário',
      );
      return row ? { entryDate: row.entry_date, body: row.body, updatedAt: row.updated_at } : null;
    },
    async saveJournal(date: ISODate, body: string): Promise<void> {
      if (body.trim() === '') {
        await run(
          db
            .from('journal')
            .delete()
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
            .eq('entry_date', date),
          'apagar o diário',
        );
        ctx.onMutate?.();
        return;
      }
      await run(
        db
          .from('journal')
          .upsert(
            { ...owner, entry_date: date, body },
            { onConflict: 'user_id,contest_id,entry_date' },
          ),
        'salvar o diário',
      );
      ctx.onMutate?.();
    },
    async listJournal(from: ISODate, to: ISODate): Promise<JournalEntry[]> {
      const rows = await inPeriod('journal', 'entry_date', from, to, 'carregar o diário');
      return rows.map((r) => ({ entryDate: r.entry_date, body: r.body, updatedAt: r.updated_at }));
    },

    // Situação dos subtópicos (Iniciado, Consolidado, Dominado). null tira a marcação.
    async listEditalProgress(): Promise<EditalProgress[]> {
      try {
        const rows = await readAllPages<Row>((a, b) =>
          mine('edital_progress').order('subtopic_ref').range(a, b),
        );
        return rows.map((r) => ({
          subtopicRef: r.subtopic_ref,
          status: r.status,
          markedAt: r.marked_at,
        }));
      } catch (error) {
        fail(error, 'carregar a situação dos subtópicos');
      }
    },
    async setEditalStatus(subtopicRef: string, status: EditalStatus | null): Promise<void> {
      if (status === null) {
        await run(
          db
            .from('edital_progress')
            .delete()
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
            .eq('subtopic_ref', subtopicRef),
          'tirar a situação',
        );
        ctx.onMutate?.();
        return;
      }
      await run(
        db
          .from('edital_progress')
          .upsert(
            { ...owner, subtopic_ref: subtopicRef, status, marked_at: new Date().toISOString() },
            { onConflict: 'user_id,contest_id,subtopic_ref' },
          ),
        'salvar a situação',
      );
      ctx.onMutate?.();
    },

    // Exportação: todas as suas linhas deste concurso, tabela por tabela, como estão no banco.
    async exportAll(): Promise<Record<string, Row[]>> {
      const out: Record<string, Row[]> = {};
      for (const [table, order] of EXPORT_ORDER) {
        try {
          out[table] = await readAllPages<Row>((a, b) => mine(table).order(order).range(a, b));
        } catch (error) {
          fail(error, 'exportar os dados');
        }
      }
      return out;
    },

    // Ajustes seus (ex.: metas editadas). null = usar o valor do pacote do concurso.
    async getSetting<T>(key: string): Promise<T | null> {
      const row = await run<Row | null>(
        mine('user_settings').eq('key', key).maybeSingle(),
        'carregar o ajuste',
      );
      return row ? (row.value as T) : null;
    },
    async setSetting(key: string, value: unknown): Promise<void> {
      if (value === null || value === undefined) {
        await run(
          db
            .from('user_settings')
            .delete()
            .eq('user_id', ctx.userId)
            .eq('contest_id', ctx.contestId)
            .eq('key', key),
          'apagar o ajuste',
        );
        ctx.onMutate?.();
        return;
      }
      await run(
        db
          .from('user_settings')
          .upsert({ ...owner, key, value }, { onConflict: 'user_id,contest_id,key' }),
        'salvar o ajuste',
      );
      ctx.onMutate?.();
    },
  };
}

export type Store = ReturnType<typeof createStore>;
