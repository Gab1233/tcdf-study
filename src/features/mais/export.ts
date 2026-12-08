// Exportação da v2: todas as suas linhas deste concurso num arquivo JSON (backup).
// Sem user_id nem contest_id em cada linha; o concurso vai uma vez, no topo.
import { todayISO } from '@/domain/v2/dates';

/** Tabelas da v2, na ordem do arquivo, com o nome que aparece na tela. */
export const EXPORT_TABLES = [
  { table: 'day_log', label: 'Dias marcados' },
  { table: 'study_logs', label: 'Estudos' },
  { table: 'question_logs', label: 'Lotes de questões' },
  { table: 'spaced_reviews', label: 'Revisões' },
  { table: 'practice_exams', label: 'Simulados' },
  { table: 'essays', label: 'Discursivas' },
  { table: 'journal', label: 'Diário' },
  { table: 'edital_progress', label: 'Situação dos subtópicos' },
  { table: 'user_settings', label: 'Ajustes' },
] as const;

type Row = Record<string, unknown>;

const strip = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'user_id' && k !== 'contest_id'));

export function buildExport(
  tables: Readonly<Record<string, readonly Row[]>>,
  meta: { contestId: string; contestName: string; app: string; now: Date },
) {
  const tabelas = Object.fromEntries(
    EXPORT_TABLES.map(({ table }) => [table, (tables[table] ?? []).map(strip)]),
  );
  const counts = EXPORT_TABLES.map(({ table, label }) => ({
    table,
    label,
    n: tabelas[table].length,
  }));
  const data = {
    formato: 'study-v2',
    versao: 1,
    geradoEm: meta.now.toISOString(),
    app: meta.app,
    concurso: { id: meta.contestId, nome: meta.contestName },
    contagem: Object.fromEntries(counts.map((c) => [c.table, c.n])),
    tabelas,
  };
  return {
    json: JSON.stringify(data, null, 2),
    // O .gitignore ignora tcdf-study-export-*.json: o repositório é público.
    fileName: `tcdf-study-export-v2-${todayISO(meta.now)}.json`,
    counts,
  };
}
