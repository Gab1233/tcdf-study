// Aplica a migração v2 num Postgres local (PGlite) com uma imitação mínima do Supabase
// (esquema auth, auth.uid() e papéis anon/authenticated) e confere RLS, restrições e gatilhos.
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import MIGRATION from '../supabase/migrations/20261208001400_v2_registros.sql?raw';
import MIGRATION_SECURITY from '../supabase/migrations/20261209001500_v2_security_rpcs.sql?raw';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = 'confef-412-2026';

const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  insert into auth.users values ('${A}'), ('${B}');
`;

let db: PGlite;

async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(user ? 'set role authenticated' : 'set role anon');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  try {
    return await db.query<Record<string, any>>(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

async function newStudy(user: string, date = '2026-12-08', frente = 'rlm') {
  const { rows } = await as(
    user,
    `insert into study_logs (contest_id, study_date, frente_id, topic_ref, subtopic_refs, minutes, activity)
     values ($1, $2, $3, '18.2.2.2/1', '{18.2.2.2/1.1}', 60, 'QUESTOES') returning id`,
    [C, date, frente],
  );
  return rows[0].id as string;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(MIGRATION);
  await db.exec(MIGRATION_SECURITY);
});

describe('migração v2 (registros)', () => {
  it('cria as nove tabelas com RLS ligada', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    );
    expect(rows.map((r) => r.relname)).toEqual([
      'day_log',
      'edital_progress',
      'essays',
      'journal',
      'practice_exams',
      'question_logs',
      'spaced_reviews',
      'study_logs',
      'user_settings',
    ]);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it('cada usuário só vê e grava as próprias linhas', async () => {
    await newStudy(A);
    expect((await as(A, 'select * from study_logs')).rows).toHaveLength(1);
    expect((await as(B, 'select * from study_logs')).rows).toHaveLength(0);
    await expect(
      as(
        B,
        `insert into journal (user_id, contest_id, entry_date, body) values ($1, $2, '2026-12-08', 'x')`,
        [A, C],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(as(null, 'select * from study_logs')).rejects.toThrow(/permission denied/);
  });

  it('lote de questões copia data e frente do estudo e acompanha mudanças', async () => {
    const study = await newStudy(A, '2026-12-09', 'afo');
    const { rows } = await as(
      A,
      `insert into question_logs (contest_id, study_log_id, origin, correct, wrong, blank)
       values ($1, $2, 'INEDITA', 8, 2, 0) returning log_date::text, frente_id`,
      [C, study],
    );
    expect(rows[0]).toEqual({ log_date: '2026-12-09', frente_id: 'afo' });
    await as(
      A,
      `update study_logs set study_date = '2026-12-07', frente_id = 'rlm' where id = $1`,
      [study],
    );
    const after = await as(
      A,
      'select log_date::text, frente_id from question_logs where study_log_id = $1',
      [study],
    );
    expect(after.rows[0]).toEqual({ log_date: '2026-12-07', frente_id: 'rlm' });
  });

  it('não aceita lote ligado ao estudo de outro usuário', async () => {
    const study = await newStudy(A);
    await expect(
      as(
        B,
        `insert into question_logs (contest_id, study_log_id, origin, correct) values ($1, $2, 'INEDITA', 1)`,
        [C, study],
      ),
    ).rejects.toThrow(/não encontrado/);
  });

  it('lote sem origem, com duas origens ou vazio é recusado', async () => {
    const study = await newStudy(A);
    await expect(
      as(A, `insert into question_logs (contest_id, origin, correct) values ($1, 'INEDITA', 1)`, [
        C,
      ]),
    ).rejects.toThrow();
    await expect(
      as(
        A,
        `insert into question_logs (contest_id, study_log_id, origin) values ($1, $2, 'INEDITA')`,
        [C, study],
      ),
    ).rejects.toThrow(/question_logs_not_empty/);
  });

  it('uma revisão pendente por subtópico; questões só depois de feita', async () => {
    const insertPending = () =>
      as(
        A,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on)
         values ($1, 'rlm', '18.2.2.2/2.1', 1, '2026-12-10') returning id`,
        [C],
      );
    const review = (await insertPending()).rows[0].id;
    await expect(insertPending()).rejects.toThrow(/spaced_reviews_one_pending/);
    const lot = `insert into question_logs (contest_id, review_id, origin, correct) values ($1, $2, 'INEDITA', 3)`;
    await expect(as(A, lot, [C, review])).rejects.toThrow(/revisões já feitas/);
    await expect(
      as(A, `update spaced_reviews set done_on = '2026-12-10' where id = $1`, [review]),
    ).rejects.toThrow(/spaced_reviews_done_fields/);
    await as(
      A,
      `update spaced_reviews set done_on = '2026-12-10', mode = 'QUESTOES', rating = 'FORTE' where id = $1`,
      [review],
    );
    await as(A, lot, [C, review]);
    await expect(
      as(A, `update spaced_reviews set done_on = null, mode = null, rating = null where id = $1`, [
        review,
      ]),
    ).rejects.toThrow(/reabrir/);
    // Feita a anterior, a próxima pode entrar na fila.
    await insertPending();
  });

  it('apagar um estudo apaga os lotes dele e mantém as revisões', async () => {
    const study = await newStudy(A);
    await as(
      A,
      `insert into question_logs (contest_id, study_log_id, origin, correct) values ($1, $2, 'IA', 1)`,
      [C, study],
    );
    const review = await as(
      A,
      `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id)
       values ($1, 'rlm', '18.2.2.2/3.1', 1, '2026-12-09', $2) returning id`,
      [C, study],
    );
    await as(A, 'delete from study_logs where id = $1', [study]);
    expect(
      (await as(A, 'select 1 from question_logs where study_log_id = $1', [study])).rows,
    ).toHaveLength(0);
    const kept = await as(A, 'select source_study_log_id from spaced_reviews where id = $1', [
      review.rows[0].id,
    ]);
    expect(kept.rows[0].source_study_log_id).toBeNull();
  });

  it('updated_at é atualizado pelo banco', async () => {
    await as(
      A,
      `insert into user_settings (contest_id, key, value) values ($1, 'metas', '{"inedita": 70}')`,
      [C],
    );
    await as(
      A,
      `update user_settings set value = '{"inedita": 80}', updated_at = '2000-01-01' where key = 'metas'`,
    );
    const { rows } = await as(A, `select updated_at > '2020-01-01' as ok from user_settings`);
    expect(rows[0].ok).toBe(true);
  });

  it('recusa valores fora do previsto', async () => {
    await expect(
      as(
        A,
        `insert into day_log (contest_id, day, kind, variant) values ($1, '2026-12-08', 'FERIAS', 'A')`,
        [C],
      ),
    ).rejects.toThrow(/check/);
    await expect(
      as(
        A,
        `insert into study_logs (contest_id, study_date, frente_id, minutes, activity) values ($1, '2026-12-08', 'rlm', 0, 'TEORIA')`,
        [C],
      ),
    ).rejects.toThrow(/check/);
    await expect(
      as(
        A,
        `insert into edital_progress (contest_id, subtopic_ref, status) values ('CONFEF 412', 'x', 'INICIADO')`,
      ),
    ).rejects.toThrow(/check/);
  });

  it('bloqueia previous_id e source_study_log_id de outro usuário ou concurso sem DoS', async () => {
    const studyA = await newStudy(A, '2026-12-08', 'rlm');
    const revA = (
      await as(
        A,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id)
         values ($1, 'rlm', '18.2.2.2/8.1', 1, '2026-12-09', $2) returning id`,
        [C, studyA],
      )
    ).rows[0].id as string;

    // B tenta apontar previous_id para a revisão de A (e depois source_study_log_id para o estudo de A).
    await expect(
      as(
        B,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, previous_id)
         values ($1, 'rlm', '18.2.2.2/8.1', 3, '2026-12-12', $2)`,
        [C, revA],
      ),
    ).rejects.toThrow(/Revisão anterior não encontrada/);

    await expect(
      as(
        B,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, previous_id)
         values ($1, 'rlm', '18.2.2.2/8.1', 3, '2026-12-12', '00000000-0000-4000-8000-999999999999')`,
        [C],
      ),
    ).rejects.toThrow(/Revisão anterior não encontrada/);

    await expect(
      as(
        B,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id)
         values ($1, 'rlm', '18.2.2.2/8.2', 1, '2026-12-09', $2)`,
        [C, studyA],
      ),
    ).rejects.toThrow(/Estudo de origem não encontrado/);

    // A continua podendo concluir sua revisão e criar a próxima normalmente (sem DoS no UNIQUE).
    await as(
      A,
      `update spaced_reviews set done_on = '2026-12-09', mode = 'MEMORIA', rating = 'FORTE' where id = $1`,
      [revA],
    );
    const nextA = await as(
      A,
      `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, previous_id, source_study_log_id)
       values ($1, 'rlm', '18.2.2.2/8.1', 3, '2026-12-12', $2, $3) returning id`,
      [C, revA, studyA],
    );
    expect(nextA.rows).toHaveLength(1);
  });

  it('impede alterar contest_id após a criação em study_logs, question_logs e spaced_reviews', async () => {
    const studyId = await newStudy(A, '2026-12-08', 'rlm');
    const lotId = (
      await as(
        A,
        `insert into question_logs (contest_id, study_log_id, origin, correct) values ($1, $2, 'INEDITA', 3) returning id`,
        [C, studyId],
      )
    ).rows[0].id;
    const revId = (
      await as(
        A,
        `insert into spaced_reviews (contest_id, frente_id, subtopic_ref, interval_days, due_on, source_study_log_id)
         values ($1, 'rlm', '18.2.2.2/9.1', 1, '2026-12-09', $2) returning id`,
        [C, studyId],
      )
    ).rows[0].id;

    await expect(
      as(A, `update study_logs set contest_id = 'outro' where id = $1`, [studyId]),
    ).rejects.toThrow(/não pode ser alterado/);
    await expect(
      as(A, `update question_logs set contest_id = 'outro' where id = $1`, [lotId]),
    ).rejects.toThrow(/outro usuário ou concurso|não pode ser alterado/);
    await expect(
      as(A, `update spaced_reviews set contest_id = 'outro' where id = $1`, [revId]),
    ).rejects.toThrow(/não pode ser alterado/);
  });

  it('RPCs transacionais salvam e fazem rollback atômico sem perder dados', async () => {
    const reg = await as(
      A,
      `select public.v2_register_study($1, $2::jsonb, $3::jsonb, $4::jsonb, 1) as res`,
      [
        C,
        JSON.stringify({
          study_date: '2026-12-10',
          frente_id: 'afo',
          topic_ref: '18.2.5.13/1',
          subtopic_refs: ['18.2.5.13/1.1'],
          minutes: 60,
          activity: 'QUESTOES',
          extra: false,
          notes: 'ok',
        }),
        JSON.stringify([
          {
            subtopic_ref: '18.2.5.13/1.1',
            origin: 'INEDITA',
            correct: 8,
            wrong: 2,
            blank: 0,
            source: null,
          },
        ]),
        JSON.stringify({ '18.2.5.13/1.1': 'INICIADO' }),
      ],
    );
    const created = reg.rows[0].res;
    expect(created.study.minutes).toBe(60);
    expect(created.lots).toHaveLength(1);
    expect(created.reviews).toHaveLength(1);

    // Se v2_edit_study falhar no insert do novo lote (0/0/0), os lotes antigos NÃO se perdem.
    await expect(
      as(
        A,
        `select public.v2_edit_study($1, $2::uuid, $3::jsonb, $4::jsonb, $5::jsonb, $6::text[], 1)`,
        [
          C,
          created.study.id,
          JSON.stringify({
            study_date: '2026-12-10',
            frente_id: 'afo',
            topic_ref: '18.2.5.13/1',
            subtopic_refs: ['18.2.5.13/1.1'],
            minutes: 90,
            activity: 'QUESTOES',
            extra: false,
            notes: 'falha',
          }),
          JSON.stringify([
            {
              subtopic_ref: '18.2.5.13/1.1',
              origin: 'INEDITA',
              correct: 0,
              wrong: 0,
              blank: 0,
              source: null,
            },
          ]),
          '{}',
          [],
        ],
      ),
    ).rejects.toThrow(/question_logs_not_empty/);

    const intactStudy = await as(A, `select minutes from study_logs where id = $1`, [
      created.study.id,
    ]);
    const intactLots = await as(A, `select correct from question_logs where study_log_id = $1`, [
      created.study.id,
    ]);
    expect(intactStudy.rows[0].minutes).toBe(60);
    expect(intactLots.rows.map((r) => r.correct)).toEqual([8]);

    // Edição válida substitui lote, limpa status removido e retorna tudo consistente.
    const edited = await as(
      A,
      `select public.v2_edit_study($1, $2::uuid, $3::jsonb, $4::jsonb, '{}'::jsonb, $5::text[], 1) as res`,
      [
        C,
        created.study.id,
        JSON.stringify({
          study_date: '2026-12-10',
          frente_id: 'afo',
          topic_ref: '18.2.5.13/1',
          subtopic_refs: ['18.2.5.13/1.1'],
          minutes: 90,
          activity: 'MISTO',
          extra: false,
          notes: 'corrigido',
        }),
        JSON.stringify([
          {
            subtopic_ref: '18.2.5.13/1.1',
            origin: 'INEDITA',
            correct: 9,
            wrong: 1,
            blank: 0,
            source: null,
          },
        ]),
        ['18.2.5.13/1.1'],
      ],
    );
    expect(edited.rows[0].res.study.minutes).toBe(90);
    expect(edited.rows[0].res.lots[0].correct).toBe(9);
    const progAfter = await as(
      A,
      `select 1 from edital_progress where contest_id = $1 and subtopic_ref = '18.2.5.13/1.1'`,
      [C],
    );
    expect(progAfter.rows).toHaveLength(0);

    // Concluir revisão via RPC com lote inválido faz rollback completo (revisão segue pendente).
    const revId = created.reviews[0].id as string;
    await expect(
      as(
        A,
        `select public.v2_complete_review($1, $2::uuid, '2026-12-11', 20, 'QUESTOES', true, 'FORTE', null, $3::jsonb, 3, null)`,
        [
          C,
          revId,
          JSON.stringify([
            {
              subtopic_ref: '18.2.5.13/1.1',
              origin: 'INEDITA',
              correct: 0,
              wrong: 0,
              blank: 0,
              source: null,
            },
          ]),
        ],
      ),
    ).rejects.toThrow(/question_logs_not_empty/);
    const stillPending = await as(A, `select done_on from spaced_reviews where id = $1`, [revId]);
    expect(stillPending.rows[0].done_on).toBeNull();

    // Conclusão válida via RPC.
    const doneRes = (
      await as(
        A,
        `select public.v2_complete_review($1, $2::uuid, '2026-12-11', 20, 'QUESTOES', true, 'FORTE', 'boa', $3::jsonb, 3, null) as res`,
        [
          C,
          revId,
          JSON.stringify([
            {
              subtopic_ref: '18.2.5.13/1.1',
              origin: 'INEDITA',
              correct: 9,
              wrong: 1,
              blank: 0,
              source: null,
            },
          ]),
        ],
      )
    ).rows[0].res;
    expect(doneRes.review.done_on).toBe('2026-12-11');
    expect(doneRes.review.notes).toBe('boa');
    expect(doneRes.lots).toHaveLength(1);
    expect(doneRes.next.interval_days).toBe(3);
    expect(doneRes.next.due_on).toBe('2026-12-14');
  });
});
