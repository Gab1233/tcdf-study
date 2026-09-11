export type StudyDayVariant = 'A_WITH_ESSAY' | 'A_WITHOUT_ESSAY' | 'B_WITH_ESSAY' | 'B_WITHOUT_ESSAY';
export const ESSAY_BUDGET_KEY = 'ESSAY' as const;
export type DurationGrid = Record<string, number>;

const P = 'official-notice:tcdf:analista:v2';
const ADMIN = `${P}/section:15.1.3/subject:direito-administrativo`;
const AFO = `${P}/section:15.1.3/subject:administracao-financeira-e-orcamentaria`;
const RLM = `${P}/section:15.1.1/subject:raciocinio-logico-e-matematica-financeira`;
const PORTUGUESE = `${P}/section:15.1.1/subject:lingua-portuguesa`;
const CONSTITUTIONAL = `${P}/section:15.1.2/subject:direito-constitucional`;
const TCDF = `${P}/section:15.1.2/subject:lei-organica-do-tcdf-e-regimento-interno`;
const DF = `${P}/section:15.1.1/subject:conhecimentos-do-distrito-federal-e-politica-para-mulheres`;
const FIRST_AID = `${P}/section:15.1.1/subject:nocoes-de-primeiros-socorros`;
const CONTRACTS = `${P}/section:15.1.3/subject:gestao-de-contratos`;
const GENERAL_ADMIN = `${P}/section:15.1.3/subject:administracao-geral-e-publica`;
const LC840 = `${P}/section:15.1.3/subject:regime-juridico-dos-servidores-publicos-civis-do-distrito-federal`;
const DATA = `${P}/section:15.1.2/subject:analise-de-dados-nocoes-de-estatistica-e-inteligencia-artificial`;
const PENSION = `${P}/section:15.1.2/subject:direito-previdenciario`;
const TAX = `${P}/section:15.1.2/subject:nocoes-de-direito-tributario`;
const LODF = `${P}/section:15.1.1/subject:lei-organica-do-distrito-federal`;
const CIVIL = `${P}/section:15.1.2/subject:nocoes-de-direito-civil`;

export const INITIAL_DURATION_GRIDS: Readonly<Record<StudyDayVariant, DurationGrid>> = {
  A_WITH_ESSAY: { [ADMIN]: 140, [AFO]: 130, [RLM]: 95, [PORTUGUESE]: 75, [CONSTITUTIONAL]: 65, [TCDF]: 55, [DF]: 45, [FIRST_AID]: 25, ESSAY: 150 },
  A_WITHOUT_ESSAY: { [ADMIN]: 180, [AFO]: 170, [RLM]: 125, [PORTUGUESE]: 90, [CONSTITUTIONAL]: 75, [TCDF]: 65, [DF]: 50, [FIRST_AID]: 25, ESSAY: 0 },
  B_WITHOUT_ESSAY: { [CONTRACTS]: 140, [GENERAL_ADMIN]: 140, [LC840]: 120, [DATA]: 115, [PENSION]: 105, [TAX]: 60, [LODF]: 55, [CIVIL]: 45, ESSAY: 0 },
  B_WITH_ESSAY: { [CONTRACTS]: 120, [GENERAL_ADMIN]: 120, [LC840]: 100, [DATA]: 100, [PENSION]: 80, [TAX]: 40, [LODF]: 40, [CIVIL]: 30, ESSAY: 150 },
};

export type SeptemberSuggestion = { cycle: 'A' | 'B'; hasEssay: boolean; kind: 'REGULAR' } | { cycle: null; hasEssay: false; kind: 'TRANSITION' };
export function september2026Suggestion(localDate: string): SeptemberSuggestion | null {
  if (!/^2026-09-(?:1[2-9]|2\d|30)$/.test(localDate)) return null;
  if (localDate === '2026-09-30') return { cycle: null, hasEssay: false, kind: 'TRANSITION' };
  const day = Number(localDate.slice(-2));
  return { cycle: (day - 12) % 2 === 0 ? 'A' : 'B', hasEssay: (day - 12) % 3 === 0, kind: 'REGULAR' };
}

export function variantForSuggestion(suggestion: Extract<SeptemberSuggestion, { kind: 'REGULAR' }>): StudyDayVariant {
  return `${suggestion.cycle}_${suggestion.hasEssay ? 'WITH' : 'WITHOUT'}_ESSAY`;
}

export function durationGridStorageKey(userId: string, planId: string) { return `tcdf-study:${userId}:${planId}:duration-grids`; }
export function totalGridMinutes(grid: DurationGrid) { return Object.values(grid).reduce((sum, minutes) => sum + minutes, 0); }
export function restoreDurationGrids(stored: string | null): Record<StudyDayVariant, DurationGrid> {
  const defaults = Object.fromEntries(Object.entries(INITIAL_DURATION_GRIDS).map(([key, grid]) => [key, { ...grid }])) as Record<StudyDayVariant, DurationGrid>;
  if (!stored) return defaults;
  const parsed = JSON.parse(stored) as Partial<Record<StudyDayVariant, DurationGrid>>;
  for (const variant of Object.keys(defaults) as StudyDayVariant[]) if (parsed[variant]) defaults[variant] = { ...defaults[variant], ...parsed[variant] };
  return defaults;
}
