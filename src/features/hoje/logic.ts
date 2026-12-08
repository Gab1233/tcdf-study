// Regras de texto e de cálculo da aba Hoje, sem interface (testadas em tests/v2-hoje-logic.test.ts).
import type { Contest, Fase, Variant } from '@/contests';
import type { DayKind, DayLog, QuestionLot, SpacedReview, StudyLog } from '@/data/v2/types';
import { dayMonth, daysBetween, hoursMinutes } from '@/domain/v2/dates';
import type { TimerTarget } from '@/domain/v2/timer';

// Folga ou plantão ---------------------------------------------------------------------------------

/**
 * Variante do dia (PLANO, "Como o app sabe se hoje é Folga A ou B"): a folga alterna A/B a cada
 * folga; o plantão herda a variante da folga anterior. Sem folga anterior, começa em A.
 */
export function variantFor(kind: DayKind, before: readonly DayLog[]): Variant {
  const lastFolga = [...before]
    .filter((d) => d.kind === 'FOLGA')
    .sort((a, b) => a.day.localeCompare(b.day))
    .at(-1);
  if (!lastFolga) return 'A';
  if (kind === 'PLANTAO') return lastFolga.variant;
  return lastFolga.variant === 'A' ? 'B' : 'A';
}

export const other = (v: Variant): Variant => (v === 'A' ? 'B' : 'A');

/** "Folga A" ou "Plantão após A". */
export function dayName(day: Pick<DayLog, 'kind' | 'variant'>): string {
  return day.kind === 'FOLGA' ? `Folga ${day.variant}` : `Plantão após ${day.variant}`;
}

/**
 * Posição no ciclo de 4 dias (Folga A → Plantão após A → Folga B → Plantão após B). O número do
 * ciclo conta as folgas A até hoje; não reinicia na virada da semana.
 */
export function cycleOf(days: readonly DayLog[], today: DayLog): { cycle: number; step: number } {
  const step =
    today.kind === 'FOLGA' ? (today.variant === 'A' ? 1 : 3) : today.variant === 'A' ? 2 : 4;
  const upToToday = [...days.filter((d) => d.day < today.day), today];
  const folgasA = upToToday.filter((d) => d.kind === 'FOLGA' && d.variant === 'A').length;
  return { cycle: Math.max(1, folgasA), step };
}

export function phaseOf(fases: readonly Fase[], today: string): { fase: Fase; n: number } | null {
  const i = fases.findIndex((f) => f.inicio <= today && today <= f.fim);
  return i < 0 ? null : { fase: fases[i], n: i + 1 };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** "Fase I · Aquisição, até 16/01". */
export function phaseLine(fases: readonly Fase[], today: string): string | null {
  const p = phaseOf(fases, today);
  return p ? `Fase ${ROMAN[p.n - 1] ?? p.n} · ${p.fase.nome}, até ${dayMonth(p.fase.fim)}` : null;
}

// Topo --------------------------------------------------------------------------------------------

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** '2026-12-08' → "Terça, 8 de dezembro". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d} de ${MONTHS[m - 1]}`;
}

/** "89 dias · prova 07/03". */
export function examCountdown(today: string, prova: string): string {
  const n = daysBetween(today, prova);
  if (n === 0) return 'Prova hoje';
  if (n < 0) return `Prova em ${dayMonth(prova)}`;
  return `${n} ${n === 1 ? 'dia' : 'dias'} · prova ${dayMonth(prova)}`;
}

// Roteiro do dia ----------------------------------------------------------------------------------

export interface PlanItem {
  key: string;
  /** Nome da frente (folga) ou frentes do item (plantão). */
  label: string;
  /** Bloco (folga) ou tarefa (plantão). */
  detail: string;
  /** Janela do plantão (Início, Almoço, Casa). */
  janela?: string;
  minutes: number;
  frenteIds: string[];
}

/** Frentes da folga ou itens do plantão, na ordem do plano (recomendada, não rígida). */
export function dayPlan(c: Contest, day: Pick<DayLog, 'kind' | 'variant'>): PlanItem[] {
  const blocoOf = (id: string) => c.blocos.find((b) => b.id === id)?.curto ?? '';
  if (day.kind === 'FOLGA') {
    const main = c.frentes
      .filter((f) => f.dia === day.variant)
      .map((f) => ({
        key: f.id,
        label: f.nome,
        detail: blocoOf(f.bloco),
        minutes: f.minutosFolga,
        frenteIds: [f.id],
      }));
    const ponte = c.frentes
      .filter((f) => f.dia !== day.variant && f.minutosPonte > 0)
      .map((f) => ({
        key: `${f.id}-ponte`,
        label: f.nome,
        detail: `${blocoOf(f.bloco)} · ponte`,
        minutes: f.minutosPonte,
        frenteIds: [f.id],
      }));
    return [...main, ...ponte];
  }
  return c.ciclo.plantoes[day.variant].map((p, i) => ({
    key: `plantao-${i}`,
    label: p.frentes.length
      ? p.frentes.map((id) => c.frente(id)?.curto ?? id).join(' · ')
      : p.tarefa,
    detail: p.frentes.length ? p.tarefa : '',
    janela: p.janela,
    minutes: p.minutos,
    frenteIds: p.frentes,
  }));
}

export function plannedMinutes(c: Contest, kind: DayKind): number {
  return kind === 'FOLGA' ? c.ciclo.minutosFolga : c.ciclo.minutosPlantao;
}

/**
 * Minutos feitos em cada item, pelos estudos do roteiro (sem os extras). Uma frente que aparece em
 * mais de um item enche os itens na ordem; o que passar fica no último item dela.
 */
export function doneByItem(items: readonly PlanItem[], studies: readonly StudyLog[]) {
  const pool = new Map<string, number>();
  for (const s of studies) {
    if (!s.extra) pool.set(s.frenteId, (pool.get(s.frenteId) ?? 0) + s.minutes);
  }
  const done = new Map<string, number>();
  const lastItemOf = new Map<string, string>();
  for (const item of items) {
    let room = item.minutes;
    let got = 0;
    for (const id of item.frenteIds) {
      lastItemOf.set(id, item.key);
      const take = Math.min(room, pool.get(id) ?? 0);
      pool.set(id, (pool.get(id) ?? 0) - take);
      room -= take;
      got += take;
    }
    done.set(item.key, got);
  }
  for (const [id, left] of pool) {
    const key = lastItemOf.get(id);
    if (key && left > 0) done.set(key, (done.get(key) ?? 0) + left);
  }
  return done;
}

/** "2h58 de 3h00" ou só "3h00" quando nada foi feito. */
export function itemTime(done: number, planned: number): string {
  return done > 0 ? `${hoursMinutes(done)} de ${hoursMinutes(planned)}` : hoursMinutes(planned);
}

export interface DaySummary {
  /** Minutos do roteiro: estudos (sem extra) e revisões feitas hoje. */
  done: number;
  extra: number;
  /** Questões inéditas respondidas hoje (estudos e revisões). */
  ineditas: number;
  /** Revisões vencidas (hoje ou antes). */
  dueReviews: number;
}

export function daySummary(input: {
  today: string;
  studies: readonly StudyLog[];
  doneReviews: readonly SpacedReview[];
  lots: readonly QuestionLot[];
  pending: readonly SpacedReview[];
}): DaySummary {
  const todays = input.studies.filter((s) => s.studyDate === input.today);
  return {
    done:
      todays.filter((s) => !s.extra).reduce((n, s) => n + s.minutes, 0) +
      input.doneReviews
        .filter((r) => r.doneOn === input.today)
        .reduce((n, r) => n + (r.minutes ?? 0), 0),
    extra: todays.filter((s) => s.extra).reduce((n, s) => n + s.minutes, 0),
    ineditas: input.lots
      .filter((l) => l.logDate === input.today && l.origin === 'INEDITA')
      .reduce((n, l) => n + l.correct + l.wrong + l.blank, 0),
    dueReviews: input.pending.filter((r) => r.dueOn <= input.today).length,
  };
}

// Cronômetro --------------------------------------------------------------------------------------

/** O que um ▶ do roteiro cronometra. Com várias frentes (ou nenhuma), a matéria fica para o Registrar. */
export function planTarget(c: Contest, item: PlanItem): TimerTarget {
  const only = item.frenteIds.length === 1 ? c.frente(item.frenteIds[0]) : undefined;
  return {
    label: only ? only.curto : item.label,
    frenteId: only?.id ?? null,
    topicRef: null,
    extra: false,
  };
}

export function extraTarget(c: Contest, frenteId: string, topicRef: string | null): TimerTarget {
  const f = c.frente(frenteId);
  return { label: f?.curto ?? frenteId, frenteId, topicRef, extra: true };
}
