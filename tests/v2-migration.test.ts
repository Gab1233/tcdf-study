// Aplica a migração v2 num Postgres local (PGlite) com uma imitação mínima do Supabase
// (esquema auth, auth.uid() e papéis anon/authenticated) e confere RLS, restrições e gatilhos.
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import MIGRATION from '../supabase/migrations/20261208001400_v2_registros.sql?raw';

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
});
