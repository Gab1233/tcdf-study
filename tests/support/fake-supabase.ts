// Supabase falso em memória para testar src/data/v2/store.ts sem rede. Imita o que a migração
// v2 faz no banco (padrões, gatilho dos lotes, revisão pendente única, cascatas) e deixa
// simular falhas por tabela e operação. O banco de verdade é testado em v2-migration.test.ts.
type Row = Record<string, any>;
type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete';
type Failure = { table: string; op: Op; error: { code: string; message: string } };

export class FakeSupabase {
  tables = new Map<string, Row[]>();
  failures: Failure[] = [];
  rpcs = new Map<
    string,
    (args: Row) => Promise<{ data: any; error: any }> | { data: any; error: any }
  >();
  private seq = 0;

  mockRpc(
    name: string,
    fn: (args: Row) => Promise<{ data: any; error: any }> | { data: any; error: any },
  ) {
    this.rpcs.set(name, fn);
  }

  async rpc(name: string, args: Row): Promise<{ data: any; error: any }> {
    const handler = this.rpcs.get(name);
    if (!handler) {
      return {
        data: null,
        error: { code: 'PGRST202', message: `Could not find the function public.${name}` },
      };
    }
    return await handler(args);
  }

  rows(table: string): Row[] {
    if (!this.tables.has(table)) this.tables.set(table, []);
    return this.tables.get(table)!;
  }

  failNext(table: string, op: Op, code = 'XX000', message = 'falha simulada') {
    this.failures.push({ table, op, error: { code, message } });
  }

  from(table: string) {
    return new FakeQuery(this, table);
  }

  newId() {
    this.seq += 1;
    return `00000000-0000-4000-8000-${String(this.seq).padStart(12, '0')}`;
  }

  /** Aplica padrões e regras do banco a uma linha nova ou alterada. */
  prepare(table: string, row: Row): Row {
    const now = new Date().toISOString();
    const full: Row = { id: this.newId(), created_at: now, ...row, updated_at: now };
    if (table === 'question_logs') {
      const parent = full.study_log_id
        ? this.rows('study_logs').find((r) => r.id === full.study_log_id)
        : this.rows('spaced_reviews').find((r) => r.id === full.review_id);
      if (!parent)
        throw { code: '23503', message: 'Registro de origem do lote de questões não encontrado.' };
      const date = full.study_log_id ? parent.study_date : parent.done_on;
      if (!date) throw { code: '23514', message: 'Questões só entram em revisões já feitas.' };
      full.log_date = date;
      full.frente_id = parent.frente_id;
    }
    if (table === 'spaced_reviews') {
      full.done_on ??= null;
      const clash = this.rows('spaced_reviews').some(
        (r) =>
          r.id !== full.id &&
          r.done_on === null &&
          full.done_on === null &&
          r.user_id === full.user_id &&
          r.contest_id === full.contest_id &&
          r.subtopic_ref === full.subtopic_ref,
      );
      if (clash) throw { code: '23505', message: 'spaced_reviews_one_pending' };
    }
    return full;
  }

  remove(table: string, doomed: Row[]) {
    const ids = new Set(doomed.map((r) => r.id));
    this.tables.set(
      table,
      this.rows(table).filter((r) => !ids.has(r.id)),
    );
    if (table === 'study_logs') {
      this.tables.set(
        'question_logs',
        this.rows('question_logs').filter((r) => !ids.has(r.study_log_id)),
      );
      for (const r of this.rows('spaced_reviews')) {
        if (ids.has(r.source_study_log_id)) r.source_study_log_id = null;
      }
    }
    if (table === 'spaced_reviews') {
      this.tables.set(
        'question_logs',
        this.rows('question_logs').filter((r) => !ids.has(r.review_id)),
      );
    }
  }
}

class FakeQuery implements PromiseLike<{ data: any; error: any }> {
  private op: Op = 'select';
  private payload: Row | Row[] | undefined;
  private conflict: string[] = [];
  private filters: ((r: Row) => boolean)[] = [];
  private orders: string[] = [];
  private window: [number, number] | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private returning = false;

  constructor(
    private db: FakeSupabase,
    private table: string,
  ) {}

  select() {
    if (this.op !== 'select') this.returning = true;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = 'insert';
    this.payload = rows;
    return this;
  }
  update(patch: Row) {
    this.op = 'update';
    this.payload = patch;
    return this;
  }
  upsert(rows: Row | Row[], options: { onConflict: string }) {
    this.op = 'upsert';
    this.payload = rows;
    this.conflict = options.onConflict.split(',');
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((r) => r[column] === value);
    return this;
  }
  is(column: string, value: null) {
    this.filters.push((r) => (r[column] ?? null) === value);
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[column]));
    return this;
  }
  gte(column: string, value: string) {
    this.filters.push((r) => r[column] !== null && r[column] >= value);
    return this;
  }
  lte(column: string, value: string) {
    this.filters.push((r) => r[column] !== null && r[column] <= value);
    return this;
  }
  order(column: string) {
    this.orders.push(column);
    return this;
  }
  range(from: number, to: number) {
    this.window = [from, to];
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybe';
    return this;
  }

  then<A = { data: any; error: any }, B = never>(
    onFulfilled?: ((value: { data: any; error: any }) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: any) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.execute()).then(onFulfilled, onRejected);
  }

  private execute(): { data: any; error: any } {
    const failure = this.db.failures.findIndex((f) => f.table === this.table && f.op === this.op);
    if (failure >= 0) {
      const [{ error }] = this.db.failures.splice(failure, 1);
      return { data: null, error };
    }
    try {
      return { data: this.shape(this.run()), error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  private run(): Row[] {
    const all = this.db.rows(this.table);
    const matching = () => all.filter((r) => this.filters.every((f) => f(r)));
    switch (this.op) {
      case 'select': {
        let rows = matching().map((r) => ({ ...r }));
        for (const column of [...this.orders].reverse()) {
          rows = rows.sort((a, b) => String(a[column]).localeCompare(String(b[column])));
        }
        return this.window ? rows.slice(this.window[0], this.window[1] + 1) : rows;
      }
      case 'insert': {
        const prepared = [this.payload as Row | Row[]]
          .flat()
          .map((r) => this.db.prepare(this.table, r));
        all.push(...prepared);
        return prepared.map((r) => ({ ...r }));
      }
      case 'upsert': {
        const out: Row[] = [];
        for (const row of [this.payload as Row | Row[]].flat()) {
          const existing = all.find((r) => this.conflict.every((c) => r[c] === row[c]));
          if (existing) Object.assign(existing, row, { updated_at: new Date().toISOString() });
          else all.push(this.db.prepare(this.table, row));
          out.push({ ...(existing ?? all[all.length - 1]) });
        }
        return out;
      }
      case 'update': {
        const rows = matching();
        for (const r of rows) {
          const next = { ...r, ...(this.payload as Row) };
          if (this.table === 'spaced_reviews' && next.done_on === null) {
            if (this.db.rows('question_logs').some((q) => q.review_id === r.id)) {
              throw {
                code: '23514',
                message: 'Apague os lotes de questões antes de reabrir a revisão.',
              };
            }
          }
          Object.assign(r, next, { updated_at: new Date().toISOString() });
        }
        return rows.map((r) => ({ ...r }));
      }
      case 'delete': {
        const rows = matching();
        this.db.remove(this.table, rows);
        return rows;
      }
    }
  }

  private shape(rows: Row[]) {
    if (this.op !== 'select' && !this.returning) return null;
    if (this.mode === 'many') return rows;
    if (rows.length > 1) throw { code: 'PGRST116', message: 'mais de uma linha' };
    if (this.mode === 'single' && rows.length === 0)
      throw { code: 'PGRST116', message: 'nenhuma linha' };
    return rows[0] ?? null;
  }
}
