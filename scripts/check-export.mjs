#!/usr/bin/env node
// Confere um arquivo gerado em Mais › Exportar dados (study-v2) ou no formato legado 1.2.0.
// Uso: node scripts/check-export.mjs caminho/tcdf-study-export-....json
// Mostra só contagens, datas e o hash do arquivo; nunca imprime o conteúdo dos registros.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const EXPECTED_V1 = {
  format_version: '1.2.0',
  app_identifier: 'tcdf-study',
  contest: 'TCEGO_A01_2026',
};
const V2_TABLES = [
  'day_log',
  'study_logs',
  'question_logs',
  'spaced_reviews',
  'practice_exams',
  'essays',
  'journal',
  'edital_progress',
  'user_settings',
];
const DATE_FIELDS = [
  'day',
  'study_date',
  'log_date',
  'done_on',
  'due_on',
  'exam_date',
  'essay_date',
  'entry_date',
  'scheduled_date',
  'planned_date',
  'observed_date',
  'started_at_utc',
  'measured_at_utc',
  'effective_at_utc',
  'marked_at',
  'created_at',
  'updated_at',
];

function collectTables(records, counts, problems) {
  const tables = [];
  if (!records || !counts) return tables;
  const names = [...new Set([...Object.keys(records), ...Object.keys(counts)])].sort();
  for (const name of names) {
    const rows = records[name];
    if (!Array.isArray(rows)) {
      problems.push(`${name}: aparece nas contagens mas não nas tabelas`);
      continue;
    }
    if (counts[name] !== rows.length)
      problems.push(`${name}: contagem diz ${counts[name]}, registros têm ${rows.length}`);
    let first = null;
    let last = null;
    for (const row of rows) {
      for (const field of DATE_FIELDS) {
        const value = row?.[field];
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
          const day = value.slice(0, 10);
          if (!first || day < first) first = day;
          if (!last || day > last) last = day;
          break;
        }
      }
    }
    tables.push({ name, rows: rows.length, first, last });
  }
  return tables;
}

function checkV2(data) {
  const problems = [];
  const warnings = [];
  if (data.versao !== 1) warnings.push(`versão ${data.versao}; verificador feito para versão 1`);
  if (!data.concurso?.id) problems.push('falta concurso.id');
  if (!data.geradoEm) problems.push('falta geradoEm: a exportação pode não ter terminado');

  const records = data.tabelas && typeof data.tabelas === 'object' ? data.tabelas : null;
  const counts = data.contagem && typeof data.contagem === 'object' ? data.contagem : null;
  if (!records) problems.push('falta o bloco tabelas');
  if (!counts) problems.push('falta o bloco contagem');

  if (records) {
    for (const table of V2_TABLES) {
      if (!(table in records)) problems.push(`tabela ${table} ausente`);
    }
  }
  const tables = collectTables(records, counts, problems);
  const total = tables.reduce((sum, t) => sum + t.rows, 0);
  return {
    ok: problems.length === 0,
    problems,
    warnings,
    tables,
    total,
    startedAt: data.geradoEm ?? null,
    completedAt: data.geradoEm ?? null,
    limitations: 0,
    localPreferences: 0,
  };
}

export function checkExport(raw) {
  const problems = [];
  const warnings = [];
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      problems: [`não é um JSON válido (${error.message})`],
      warnings,
      tables: [],
      total: 0,
    };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      ok: false,
      problems: ['a raiz do arquivo não é um objeto'],
      warnings,
      tables: [],
      total: 0,
    };
  }
  if (data.formato === 'study-v2') return checkV2(data);

  if (data.app_identifier !== EXPECTED_V1.app_identifier)
    problems.push(
      `app_identifier é "${data.app_identifier}", esperado "${EXPECTED_V1.app_identifier}"`,
    );
  if (data.format_version !== EXPECTED_V1.format_version)
    warnings.push(
      `formato ${data.format_version}; este verificador foi feito para ${EXPECTED_V1.format_version}`,
    );
  if (data.scope?.contest !== EXPECTED_V1.contest)
    problems.push(`concurso é "${data.scope?.contest}", esperado "${EXPECTED_V1.contest}"`);
  if (!data.export_completed_at)
    problems.push('falta export_completed_at: a exportação pode não ter terminado');

  const records = data.records && typeof data.records === 'object' ? data.records : null;
  const counts =
    data.counts_by_type && typeof data.counts_by_type === 'object' ? data.counts_by_type : null;
  if (!records) problems.push('falta o bloco records');
  if (!counts) problems.push('falta o bloco counts_by_type');

  const tables = collectTables(records, counts, problems);
  if (records && !(records.study_plans?.length > 0))
    problems.push('nenhum plano em study_plans: confira se a conta certa estava conectada');
  const total = tables.reduce((sum, t) => sum + t.rows, 0);
  return {
    ok: problems.length === 0,
    problems,
    warnings,
    tables,
    total,
    startedAt: data.export_started_at ?? null,
    completedAt: data.export_completed_at ?? null,
    limitations: Array.isArray(data.limitations) ? data.limitations.length : 0,
    localPreferences: Array.isArray(data.local_preferences?.entries)
      ? data.local_preferences.entries.length
      : 0,
  };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Uso: node scripts/check-export.mjs caminho/do/arquivo.json');
    process.exit(2);
  }
  let raw;
  try {
    raw = readFileSync(file);
  } catch (error) {
    console.error(`Não consegui ler ${file}: ${error.message}`);
    process.exit(2);
  }
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const result = checkExport(raw.toString('utf8'));
  console.log(`Arquivo: ${basename(file)} (${raw.length} bytes)`);
  console.log(`SHA-256: ${sha256}`);
  if (result.completedAt) console.log(`Gerado: ${result.startedAt} → ${result.completedAt}`);
  if (result.tables.length) {
    console.log('');
    console.log('Tabela'.padEnd(36) + 'Registros'.padStart(10) + '  Datas');
    for (const t of result.tables) {
      const span = t.first ? `${t.first} a ${t.last}` : '';
      console.log(t.name.padEnd(36) + String(t.rows).padStart(10) + '  ' + span);
    }
    console.log('-'.repeat(36) + '-'.repeat(10));
    console.log('Total'.padEnd(36) + String(result.total).padStart(10));
    console.log(
      `Preferências locais: ${result.localPreferences} · limitações anotadas: ${result.limitations}`,
    );
  }
  for (const w of result.warnings) console.log(`Aviso: ${w}`);
  if (!result.ok) {
    console.log('');
    for (const p of result.problems) console.log(`Problema: ${p}`);
    console.log('Resultado: NÃO conferido. Gere a exportação de novo antes de arquivar.');
    process.exit(1);
  }
  console.log('Resultado: conferido. Guarde o arquivo fora do repositório (ele é público).');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
