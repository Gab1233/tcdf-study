#!/usr/bin/env node
// Confere um arquivo gerado em Conta › Gerar exportação JSON (formato 1.2.0) antes de arquivá-lo.
// Uso: node scripts/check-export.mjs caminho/tcdf-study-export-....json
// Mostra só contagens, datas e o hash do arquivo; nunca imprime o conteúdo dos registros.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const EXPECTED = {
  format_version: '1.2.0',
  app_identifier: 'tcdf-study',
  contest: 'TCEGO_A01_2026',
};
const DATE_FIELDS = [
  'study_date',
  'scheduled_date',
  'planned_date',
  'observed_date',
  'started_at_utc',
  'measured_at_utc',
  'effective_at_utc',
  'created_at',
];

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
  if (data.app_identifier !== EXPECTED.app_identifier)
    problems.push(
      `app_identifier é "${data.app_identifier}", esperado "${EXPECTED.app_identifier}"`,
    );
  if (data.format_version !== EXPECTED.format_version)
    warnings.push(
      `formato ${data.format_version}; este verificador foi feito para ${EXPECTED.format_version}`,
    );
  if (data.scope?.contest !== EXPECTED.contest)
    problems.push(`concurso é "${data.scope?.contest}", esperado "${EXPECTED.contest}"`);
  if (!data.export_completed_at)
    problems.push('falta export_completed_at: a exportação pode não ter terminado');

  const records = data.records && typeof data.records === 'object' ? data.records : null;
  const counts =
    data.counts_by_type && typeof data.counts_by_type === 'object' ? data.counts_by_type : null;
  if (!records) problems.push('falta o bloco records');
  if (!counts) problems.push('falta o bloco counts_by_type');

  const tables = [];
  if (records && counts) {
    const names = [...new Set([...Object.keys(records), ...Object.keys(counts)])].sort();
    for (const name of names) {
      const rows = records[name];
      if (!Array.isArray(rows)) {
        problems.push(`${name}: aparece em counts_by_type mas não em records`);
        continue;
      }
      if (counts[name] !== rows.length)
        problems.push(`${name}: counts_by_type diz ${counts[name]}, records tem ${rows.length}`);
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
  }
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
