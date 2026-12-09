// Metas de questões editáveis (Mais › Metas e faixas). Os números iniciais vêm do PDF de metas
// (contest.json); as suas edições ficam em user_settings e valem no celular e na Web.
//
// As regras leem as metas do concurso ativo (c.fases[].questoes, c.metaDiaria,
// c.questoesTotais). setGoals troca esses campos e avisa as telas: a rota do Progresso usa
// useGoalsVersion() como key para se refazer; telas pequenas leem useGoals().
import { activeContest, type Contest, type Fase } from './index';

export const GOALS_KEY = 'metas';

export type PhaseGoals = Fase['questoes'];

export interface Goals {
  fases: PhaseGoals[];
  /** Inéditas por dia. */
  metaDiaria: { folga: number; plantao: number };
}

export function goalsOf(c: Contest): Goals {
  return {
    fases: c.fases.map((f) => ({ ...f.questoes })),
    metaDiaria: { ...c.metaDiaria },
  };
}

/** As metas do plano (PDF de metas), guardadas antes de qualquer edição. */
export const PLAN_GOALS: Goals = goalsOf(activeContest);

export const sameGoals = (a: Goals, b: Goals) => JSON.stringify(a) === JSON.stringify(b);

const count = (n: unknown, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
const percent = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;

/** Confere metas salvas; devolve null se o formato não serve para este concurso. */
export function checkGoals(value: unknown, phases: number): Goals | null {
  if (!value || typeof value !== 'object') return null;
  const g = value as Partial<Goals>;
  if (!Array.isArray(g.fases) || g.fases.length !== phases || !g.metaDiaria) return null;
  const ok =
    g.fases.every(
      (f) =>
        f &&
        count(f.ineditas, 100000) &&
        count(f.repetidas, 100000) &&
        count(f.liquidos, 100000) &&
        f.liquidos <= f.ineditas &&
        percent(f.acerto) &&
        percent(f.aproveitamento),
    ) &&
    count(g.metaDiaria.folga, 1000) &&
    count(g.metaDiaria.plantao, 1000);
  if (!ok) return null;
  return {
    fases: g.fases.map((f) => ({
      ineditas: f.ineditas,
      repetidas: f.repetidas,
      liquidos: f.liquidos,
      acerto: f.acerto,
      aproveitamento: f.aproveitamento,
    })),
    metaDiaria: { folga: g.metaDiaria.folga, plantao: g.metaDiaria.plantao },
  };
}

/** Troca as metas do concurso: as fases, a meta do dia e os totais (a soma das fases). */
export function applyGoals(c: Contest, g: Goals): void {
  c.fases = c.fases.map((f, i) => ({ ...f, questoes: { ...g.fases[i] } }));
  c.metaDiaria = { ...g.metaDiaria };
  const sum = (k: 'ineditas' | 'repetidas' | 'liquidos') => g.fases.reduce((n, f) => n + f[k], 0);
  c.questoesTotais = {
    ineditas: sum('ineditas'),
    repetidas: sum('repetidas'),
    liquidos: sum('liquidos'),
  };
}

// Aviso às telas -------------------------------------------------------------------------------

let current: Goals = PLAN_GOALS;
let version = 0;
const listeners = new Set<() => void>();

/** Aplica as metas no concurso ativo e avisa as telas. */
export function setGoals(g: Goals): void {
  applyGoals(activeContest, g);
  current = goalsOf(activeContest);
  version += 1;
  listeners.forEach((l) => l());
}

export const currentGoals = () => current;
export const goalsVersion = () => version;
export function subscribeGoals(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
