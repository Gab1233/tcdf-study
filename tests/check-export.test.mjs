import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkExport } from '../scripts/check-export.mjs';

function sample() {
  return {
    format_version: '1.2.0',
    app_identifier: 'tcdf-study',
    export_started_at: '2026-12-08T12:00:00.000Z',
    export_completed_at: '2026-12-08T12:00:05.000Z',
    scope: { contest: 'TCEGO_A01_2026', plans: 'TCEGO_OWNED_INCLUDING_ARCHIVED' },
    counts_by_type: { study_plans: 1, study_sessions: 2, reviews: 0 },
    records: {
      study_plans: [{ id: 'plan-1', created_at: '2026-01-01T00:00:00Z' }],
      study_sessions: [
        { id: 's1', started_at_utc: '2026-03-02T10:00:00Z' },
        { id: 's2', started_at_utc: '2026-02-01T10:00:00Z' },
      ],
      reviews: [],
    },
    limitations: ['exemplo'],
    local_preferences: { origin: 'LOCAL_DEVICE', note: '', entries: [] },
  };
}

const check = (data) => checkExport(JSON.stringify(data));

describe('verificador da exportação (check-export)', () => {
  it('aceita uma exportação completa e mostra o período de cada tabela', () => {
    const result = check(sample());
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.total).toBe(3);
    expect(result.tables.find((t) => t.name === 'study_sessions')).toMatchObject({
      rows: 2,
      first: '2026-02-01',
      last: '2026-03-02',
    });
  });

  it.each([
    ['contagem diferente', (d) => (d.counts_by_type.study_sessions = 5), /contagem diz 5/],
    ['exportação sem fim', (d) => delete d.export_completed_at, /export_completed_at/],
    ['outro concurso', (d) => (d.scope.contest = 'OUTRO'), /concurso/],
    ['tabela faltando', (d) => delete d.records.reviews, /reviews/],
    ['outro app', (d) => (d.app_identifier = 'outro'), /app_identifier/],
    [
      'nenhum plano',
      (d) => {
        d.records.study_plans = [];
        d.counts_by_type.study_plans = 0;
      },
      /nenhum plano/,
    ],
  ])('recusa: %s', (_name, breakIt, message) => {
    const data = sample();
    breakIt(data);
    const result = check(data);
    expect(result.ok).toBe(false);
    expect(result.problems.join('\n')).toMatch(message);
  });

  it('recusa arquivo cortado', () => {
    const result = checkExport(JSON.stringify(sample()).slice(0, 200));
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/JSON válido/);
  });

  it('pela linha de comando, sai com 0 ou 1 e nunca imprime o conteúdo dos registros', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-export-'));
    const good = sample();
    good.records.study_sessions[0].note = 'anotacao-pessoal';
    const bad = sample();
    bad.counts_by_type.reviews = 9;
    fs.writeFileSync(path.join(dir, 'bom.json'), JSON.stringify(good));
    fs.writeFileSync(path.join(dir, 'ruim.json'), JSON.stringify(bad));
    const run = (file) =>
      spawnSync(process.execPath, ['scripts/check-export.mjs', path.join(dir, file)], {
        encoding: 'utf8',
      });
    try {
      const ok = run('bom.json');
      expect(ok.status).toBe(0);
      expect(ok.stdout).toMatch(/Resultado: conferido/);
      expect(ok.stdout).toMatch(/SHA-256: [0-9a-f]{64}/);
      expect(ok.stdout).not.toContain('anotacao-pessoal');
      const fail = run('ruim.json');
      expect(fail.status).toBe(1);
      expect(fail.stdout).toMatch(/NÃO conferido/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('aceita exportação v2 (study-v2) e recusa tabela ou contagem divergente', () => {
    const v2 = {
      formato: 'study-v2',
      versao: 1,
      geradoEm: '2026-12-09T03:00:00.000Z',
      app: '1.0.0',
      concurso: { id: 'confef-412-2026', nome: 'CONFEF — Controlador (412)' },
      contagem: {
        day_log: 1,
        study_logs: 0,
        question_logs: 0,
        spaced_reviews: 0,
        practice_exams: 0,
        essays: 0,
        journal: 0,
        edital_progress: 0,
        user_settings: 0,
      },
      tabelas: {
        day_log: [{ day: '2026-12-08', kind: 'FOLGA', variant: 'A' }],
        study_logs: [],
        question_logs: [],
        spaced_reviews: [],
        practice_exams: [],
        essays: [],
        journal: [],
        edital_progress: [],
        user_settings: [],
      },
    };
    const ok = check(v2);
    expect(ok.ok).toBe(true);
    expect(ok.total).toBe(1);
    expect(ok.tables.find((t) => t.name === 'day_log')).toMatchObject({
      first: '2026-12-08',
      last: '2026-12-08',
    });

    const broken = structuredClone(v2);
    broken.contagem.day_log = 9;
    delete broken.tabelas.journal;
    const bad = check(broken);
    expect(bad.ok).toBe(false);
    expect(bad.problems.join('\n')).toMatch(/day_log: contagem diz 9/);
    expect(bad.problems.join('\n')).toMatch(/tabela journal ausente/);
  });
});
