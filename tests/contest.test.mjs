import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const CONTEST_DIR = 'src/contests/confef-412-2026';
const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });

let tmp;
function copyContest() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'contest-'));
  fs.cpSync(CONTEST_DIR, tmp, { recursive: true });
  return tmp;
}
afterEach(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

describe('pacote do concurso CONFEF 412', () => {
  it('passa no verificador do pacote', () => {
    const result = node('scripts/check-contest.mjs', CONTEST_DIR);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/^OK /);
  });

  it('edital.json está em dia com edital-conteudo.txt', () => {
    const dir = copyContest();
    const result = node('scripts/edital-to-json.mjs', dir);
    expect(result.status, result.stderr).toBe(0);
    const regenerated = fs.readFileSync(path.join(dir, 'edital.json'), 'utf8');
    const committed = fs.readFileSync(path.join(CONTEST_DIR, 'edital.json'), 'utf8');
    expect(regenerated.replace(/\r\n/g, '\n')).toBe(committed.replace(/\r\n/g, '\n'));
  });

  it('o verificador recusa um tópico do edital que ficou sem frente', () => {
    const dir = copyContest();
    const file = path.join(dir, 'contest.json');
    const contest = JSON.parse(fs.readFileSync(file, 'utf8'));
    contest.frentes[0].edital = contest.frentes[0].edital.slice(1);
    fs.writeFileSync(file, JSON.stringify(contest));
    const result = node('scripts/check-contest.mjs', dir);
    expect(result.status).not.toBe(0);
  });
});
