// Regras da aba Progresso › Visão geral (sem interface), testadas em tests/v2-progresso.test.ts.
// Números só do plano: metas por fase e diárias (PDF de metas), envelope de horas e IPE (manual
// A/B), trajetória (guia visual). Tudo vem do concurso ativo.
import type { Contest, Fase } from '@/contests';
import type {
  DayLog,
  EditalProgress,
  Essay,
  PracticeExam,
  QuestionLot,
  SpacedReview,
  StudyLog,
} from '@/data/v2/types';
import { addDays, dayMonth, daysBetween, hoursMinutes } from '@/domain/v2/dates';
import type { ReviewRating } from '@/domain/v2/reviews';
import { dayPlan, phaseOf } from '@/features/hoje/logic';

export interface ProgressData {
  days: DayLog[];
  studies: StudyLog[];
  lots: QuestionLot[];
  doneReviews: SpacedReview[];
  pending: SpacedReview[];
  exams: PracticeExam[];
  essays: Essay[];
  edital: EditalProgress[];
}

export type PeriodId = '8d' | 'fase' | 'tudo' | 'custom';
export interface Range {
  from: string;
  to: string;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const inRange = (d: string, r: Range) => d >= r.from && d <= r.to;
const max = (a: string, b: string) => (a > b ? a : b);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((100 * part) / whole) : 0);
/** 1600 → "1.600". */
export const thousands = (n: number) =>
  (n < 0 ? '−' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const signedInt = (n: number) => (n > 0 ? `+${thousands(n)}` : thousands(n));
const percent1 = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')}%`;

// Cabeçalho e fases -------------------------------------------------------------------------------

/** "Fase I · Aquisição · dia 2 de 90". */
export function headerLine(c: Contest, today: string): string {
  const total = daysBetween(c.datas.inicioPlano, c.datas.prova);
  const day = Math.min(total, Math.max(1, daysBetween(c.datas.inicioPlano, today) + 1));
  const p = phaseOf(c.fases, today);
  const fase = p ? `Fase ${ROMAN[p.n - 1]} · ${p.fase.nome} · ` : '';
  return `${fase}dia ${day} de ${total}`;
}

export interface PhaseCell {
  id: string;
  days: number;
  current: boolean;
  title: string;
  entrega: string;
  metas: string;
}

export function phaseCells(c: Contest, today: string): PhaseCell[] {
  return c.fases.map((f, i) => {
    const days = daysBetween(f.inicio, f.fim) + 1;
    const current = f.inicio <= today && today <= f.fim;
    const q = f.questoes;
    return {
      id: ROMAN[i],
      days,
      current,
      title: `Fase ${ROMAN[i]} · ${f.nome} · ${dayMonth(f.inicio)} a ${dayMonth(f.fim)} (${days} dias)${current ? ' · atual' : ''}`,
      entrega: f.entrega,
      metas: `Metas: ${thousands(q.ineditas)} inéditas, ${thousands(q.repetidas)} repetidas e ${signedInt(q.liquidos)} líquidos; acerto ${percent1(q.acerto)} e aproveitamento ${percent1(q.aproveitamento)}.`,
    };
  });
}

// Período ----------------------------------------------------------------------------------------

/** Dias de uma semana do plano: dois ciclos (2 folgas A, 2 folgas B e 4 plantões). */
export const WEEK_DAYS = 8;

/** Semana do plano (1, 2, …) em que cai o dia. As semanas contam de 8 em 8 desde o início. */
export function weekOf(c: Contest, day: string): number {
  return Math.floor(Math.max(0, daysBetween(c.datas.inicioPlano, day)) / WEEK_DAYS) + 1;
}

export function weekSpan(c: Contest, n: number): Range {
  const from = addDays(c.datas.inicioPlano, (n - 1) * WEEK_DAYS);
  return { from, to: addDays(from, WEEK_DAYS - 1) };
}

/**
 * Intervalo do período. As opções prontas vão até hoje (o dia em andamento conta). Em 8 dias,
 * `week` escolhe uma semana anterior, inteira; sem ela, vale a semana atual até hoje.
 */
export function periodRange(
  c: Contest,
  id: PeriodId,
  today: string,
  custom?: Range | null,
  week?: number | null,
): Range | null {
  if (id === 'custom') return custom && custom.from <= custom.to ? custom : null;
  const start = c.datas.inicioPlano;
  if (today < start) return null;
  if (id === '8d') {
    const current = weekOf(c, today);
    const n = week && week < current ? week : current;
    const w = weekSpan(c, n);
    return n === current ? { from: w.from, to: today } : w;
  }
  if (id === 'fase') {
    const p = phaseOf(c.fases, today);
    return { from: max(start, p?.fase.inicio ?? start), to: today };
  }
  return { from: start, to: today };
}

/** Por que não há números. */
export function emptyPeriodText(id: PeriodId): string {
  if (id === 'custom') return 'Escolha a data inicial e a final.';
  return 'O plano ainda não começou.';
}

interface DayCount {
  folgasA: number;
  folgasB: number;
  plantoes: number;
  unmarked: number;
  total: number;
}

function countDays(days: readonly DayLog[], r: Range): DayCount {
  const total = daysBetween(r.from, r.to) + 1;
  const marked = days.filter((d) => inRange(d.day, r));
  const folgasA = marked.filter((d) => d.kind === 'FOLGA' && d.variant === 'A').length;
  const folgasB = marked.filter((d) => d.kind === 'FOLGA' && d.variant === 'B').length;
  const plantoes = marked.filter((d) => d.kind === 'PLANTAO').length;
  return { folgasA, folgasB, plantoes, unmarked: total - marked.length, total };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function daysText(d: DayCount): string {
  const folgas = d.folgasA + d.folgasB;
  const base = `${plural(folgas, 'folga', 'folgas')} (${d.folgasA} A, ${d.folgasB} B) e ${plural(d.plantoes, 'plantão', 'plantões')}`;
  return d.unmarked ? `${base} · ${plural(d.unmarked, 'dia sem marcar', 'dias sem marcar')}` : base;
}

export function periodNote(
  c: Contest,
  id: PeriodId,
  r: Range,
  days: readonly DayLog[],
  today: string,
): string {
  const span = `${dayMonth(r.from)} a ${dayMonth(r.to)}`;
  const d = countDays(days, r);
  if (id === '8d') {
    const n = weekOf(c, r.from);
    const w = weekSpan(c, n);
    const head = `Semana ${n} · ${dayMonth(w.from)} a ${dayMonth(w.to)}`;
    return r.to === today
      ? `${head} · dia ${daysBetween(w.from, today) + 1} de ${WEEK_DAYS}, hoje em andamento · ${daysText(d)}`
      : `${head} · completa · ${daysText(d)}`;
  }
  if (id === 'fase') {
    const p = phaseOf(c.fases, r.to);
    const name = p
      ? `Fase ${ROMAN[p.n - 1]} (${dayMonth(p.fase.inicio)} a ${dayMonth(p.fase.fim)})`
      : 'Fase';
    return `${name} até hoje: ${span} · ${daysText(d)}`;
  }
  if (id === 'tudo') return `Desde o início do plano: ${span} · ${daysText(d)}`;
  return `${span} · ${plural(d.total, 'dia', 'dias')}: ${daysText(d)}`;
}

// Tempo ------------------------------------------------------------------------------------------

export interface Planned {
  total: number;
  byFrente: Map<string, number>;
  /** Minutos do plano fora das frentes (ex.: erros antigos no plantão). */
  fora: number;
}

/** Minutos previstos pelo Plano A/B nos dias marcados do período. */
export function plannedIn(c: Contest, days: readonly DayLog[], r: Range): Planned {
  const byFrente = new Map<string, number>();
  let total = 0;
  let fora = 0;
  for (const d of days) {
    if (!inRange(d.day, r)) continue;
    for (const item of dayPlan(c, d)) {
      total += item.minutes;
      if (!item.frenteIds.length) {
        fora += item.minutes;
        continue;
      }
      const share = Math.floor(item.minutes / item.frenteIds.length);
      item.frenteIds.forEach((id, i) => {
        const extra = i === 0 ? item.minutes - share * item.frenteIds.length : 0;
        byFrente.set(id, (byFrente.get(id) ?? 0) + share + extra);
      });
    }
  }
  return { total, byFrente, fora };
}

export interface Done {
  /** Estudo do plano + revisões. */
  plan: number;
  extra: number;
  total: number;
  /** Tudo por frente, extra incluído. */
  byFrente: Map<string, number>;
}

export function doneIn(data: Pick<ProgressData, 'studies' | 'doneReviews'>, r: Range): Done {
  const byFrente = new Map<string, number>();
  const add = (id: string, m: number) => byFrente.set(id, (byFrente.get(id) ?? 0) + m);
  let plan = 0;
  let extra = 0;
  for (const s of data.studies) {
    if (!inRange(s.studyDate, r)) continue;
    if (s.extra) extra += s.minutes;
    else plan += s.minutes;
    add(s.frenteId, s.minutes);
  }
  for (const v of data.doneReviews) {
    if (!v.doneOn || !inRange(v.doneOn, r) || !v.minutes) continue;
    plan += v.minutes;
    add(v.frenteId, v.minutes);
  }
  return { plan, extra, total: plan + extra, byFrente };
}

export interface Metric {
  label: string;
  value: string;
  detail: string;
}

export function metrics(c: Contest, data: ProgressData, r: Range, today: string): Metric[] {
  const d = countDays(data.days, r);
  const planned = plannedIn(c, data.days, r);
  const done = doneIn(data, r);
  const q = questions(c, data, r, 'custom');
  const rv = reviewSummary(data, r, today);
  const exams = data.exams.filter((e) => inRange(e.examDate, r));
  const essays = data.essays.filter((e) => inRange(e.essayDate, r));
  const lastExam = exams.at(-1);
  const examNet = lastExam ? lastExam.blocks.reduce((n, b) => n + b.correct - b.wrong, 0) : 0;
  return [
    {
      label: 'TEMPO PLANEJADO',
      value: hoursMinutes(planned.total),
      detail:
        `${plural(d.folgasA + d.folgasB, 'folga', 'folgas')} + ${plural(d.plantoes, 'plantão', 'plantões')}` +
        (d.unmarked ? ` · ${d.unmarked} sem marcar` : ''),
    },
    {
      label: 'TEMPO REALIZADO',
      value: hoursMinutes(done.total),
      detail: `${hoursMinutes(done.plan)} no plano (${pct(done.plan, planned.total)}%) + ${hoursMinutes(done.extra)} extra`,
    },
    {
      label: 'QUESTÕES',
      value: thousands(q.answered),
      detail:
        q.accuracy === null
          ? 'nenhuma inédita registrada'
          : `${percent1(q.accuracy)} de acerto nas inéditas`,
    },
    {
      label: 'REVISÕES FEITAS',
      value: `${rv.done} de ${rv.expected}`,
      detail: `${plural(rv.late, 'atrasada', 'atrasadas')} · ${rv.dueToday} para hoje`,
    },
    {
      label: 'SIMULADOS FEITOS',
      value: String(exams.length),
      detail: lastExam ? `último: ${signedInt(examNet)} líquidos` : 'nenhum registrado ainda',
    },
    {
      label: 'DISCURSIVAS FEITAS',
      value: String(essays.length),
      detail: c.discursiva.liberada ? 'treino de escrita' : 'escrita ainda não liberada no plano',
    },
  ];
}

/** Ritmo: os últimos 8 dias do período, feito × previsto. */
export interface PaceDay {
  day: string;
  tag: string;
  done: number;
  planned: number;
}

/**
 * Referências da nota total: o próximo marco da trajetória (ou o último, depois de todos), a meta
 * e a superação. Os mínimos do edital vão só numa nota discreta. `pick` escolhe outro marco
 * (índice na trajetória); sem ele, vale o automático (`auto`).
 *
 * O guia só dá os marcos para a nota total. Por bloco, o marco é dividido pelo peso do alvo de cada
 * bloco na soma dos alvos (38, 29 e 48 de 115): quando a excelência chega a 115, cada bloco chega
 * ao seu alvo. É uma referência derivada, não um número do guia.
 */
export function totalTargets(
  c: Contest,
  today: string,
  pick?: number,
): {
  index: number;
  auto: number;
  count: number;
  competitivo: number;
  excelencia: number;
  meta: number;
  superacao: string;
  mark: string;
  floor: string;
  blocos: { id: string; competitivo: number; excelencia: number; text: string }[];
} {
  const o = c.objetiva;
  const t = c.trajetoria;
  const count = t.marcoCompetitivo.length;
  const i = t.marcoCompetitivo.findIndex(([d]) => d >= today);
  const auto = i < 0 ? count - 1 : i;
  const k = pick === undefined ? auto : Math.max(0, Math.min(count - 1, pick));
  const [date, comp] = t.marcoCompetitivo[k];
  const name =
    k === auto
      ? i < 0
        ? 'Último marco'
        : 'Próximo marco'
      : date < today
        ? 'Marco já passado'
        : 'Marco adiante';
  const exc = t.excelencia.find(([d]) => d === date)?.[1] ?? 0;
  const alvos = c.blocos.reduce((n, b) => n + b.alvo, 0) || 1;
  return {
    index: k,
    auto,
    count,
    competitivo: comp,
    excelencia: exc,
    meta: o.alvo,
    superacao: o.superacao.join('–'),
    mark: `${name}, ${dayMonth(date)}: competitivo ${comp} · excelência ${exc}`,
    floor: `Mín. do edital: ${c.blocos.map((b) => `${b.curto} ${b.minimoLiquido}`).join(' · ')} · total ${o.minimoLiquido}.`,
    blocos: c.blocos.map((b) => {
      const share = (v: number) => Math.round((10 * v * b.alvo) / alvos) / 10;
      const one = (v: number) => v.toFixed(1).replace('.', ',');
      const bc = share(comp);
      const be = share(exc);
      return {
        id: b.id,
        competitivo: bc,
        excelencia: be,
        text: `competitivo ${one(bc)} · excelência ${one(be)} · alvo ${b.alvo}`,
      };
    }),
  };
}

export function pace(c: Contest, data: ProgressData, r: Range): PaceDay[] {
  const out: PaceDay[] = [];
  const first = max(r.from, addDays(r.to, -7));
  for (let day = first; day <= r.to; day = addDays(day, 1)) {
    const log = data.days.find((d) => d.day === day);
    const one = { from: day, to: day };
    out.push({
      day,
      tag: log ? (log.kind === 'FOLGA' ? log.variant : 'P') : '—',
      done: doneIn(data, one).total,
      planned: plannedIn(c, data.days, one).total,
    });
  }
  return out;
}

export interface TimeSlice {
  frenteId: string;
  name: string;
  bloco: string;
  minutes: number;
}

export interface TimeBloco {
  id: string;
  name: string;
  minutes: number;
  share: number;
  /** Peso do bloco no envelope do plano (174, 144 e 282 das 600h). */
  planShare: number;
}

export function timeBySubject(
  c: Contest,
  data: ProgressData,
  r: Range,
): { total: number; slices: TimeSlice[]; blocos: TimeBloco[] } {
  const done = doneIn(data, r);
  const slices = c.frentes
    .map((f) => ({
      frenteId: f.id,
      name: f.curto,
      bloco: f.bloco,
      minutes: done.byFrente.get(f.id) ?? 0,
    }))
    .filter((s) => s.minutes > 0);
  const total = slices.reduce((n, s) => n + s.minutes, 0);
  const envelope = Object.values(c.orcamento.blocos).reduce((n, m) => n + m, 0);
  const blocos = c.blocos.map((b) => {
    const minutes = slices.filter((s) => s.bloco === b.id).reduce((n, s) => n + s.minutes, 0);
    return {
      id: b.id,
      name: b.curto,
      minutes,
      share: pct(minutes, total),
      planShare: pct(c.orcamento.blocos[b.id] ?? 0, envelope),
    };
  });
  return { total, slices, blocos };
}

export interface BudgetRow {
  id: string;
  name: string;
  done: number;
  total: number;
  share: number;
}

/** Orçamento de horas por bloco. Em "Tudo", previsto = o envelope do plano inteiro. */
export function budget(
  c: Contest,
  data: ProgressData,
  r: Range,
  id: PeriodId,
): { rows: BudgetRow[]; done: number; total: number; note: string } {
  const done = doneIn(data, r);
  const planned = plannedIn(c, data.days, r);
  const whole = id === 'tudo';
  const rows = c.blocos.map((b) => {
    const frentes = c.frentes.filter((f) => f.bloco === b.id);
    const d = frentes.reduce((n, f) => n + (done.byFrente.get(f.id) ?? 0), 0);
    const t = whole
      ? (c.orcamento.blocos[b.id] ?? 0)
      : frentes.reduce((n, f) => n + (planned.byFrente.get(f.id) ?? 0), 0);
    return { id: b.id, name: b.curto, done: d, total: t, share: pct(d, t) };
  });
  const fora = c.orcamento.foraDosBlocos
    .map((x) => `${x.nome.toLowerCase()} ${hoursMinutes(x.minutos)}`)
    .join(' · ');
  const note = whole
    ? `Previsto = o plano inteiro, até a véspera da prova. Fora das disciplinas: ${fora}.`
    : `Previsto = Plano A/B nas folgas e plantões marcados do período.` +
      (planned.fora
        ? ` Os ${hoursMinutes(planned.fora)} de erros antigos do plantão ficam fora dos blocos.`
        : '');
  return {
    rows,
    done: rows.reduce((n, x) => n + x.done, 0),
    total: rows.reduce((n, x) => n + x.total, 0),
    note,
  };
}

// Questões ---------------------------------------------------------------------------------------

export interface GoalRow {
  label: string;
  done: string;
  goal: string;
  share: number;
}

export interface QuestionSummary {
  answered: number;
  ineditas: number;
  repetidas: number;
  ia: number;
  /** Questões dos simulados do período (entram nas inéditas da meta). */
  simulado: number;
  accuracy: number | null;
  net: number;
  aproveitamento: number | null;
  blank: number;
  blankShare: number;
  goalTitle: string;
  goals: GoalRow[];
  note: string;
}

const countOf = (l: Pick<QuestionLot, 'correct' | 'wrong' | 'blank'>) =>
  l.correct + l.wrong + l.blank;

function phaseAt(c: Contest, day: string): { fase: Fase; n: number } {
  return phaseOf(c.fases, day) ?? { fase: c.fases[0], n: 1 };
}

export function questions(c: Contest, data: ProgressData, r: Range, id: PeriodId): QuestionSummary {
  const lots = data.lots.filter((l) => inRange(l.logDate, r));
  const by = (o: QuestionLot['origin']) => lots.filter((l) => l.origin === o);
  const ined = by('INEDITA');
  const correct = ined.reduce((n, l) => n + l.correct, 0);
  const wrong = ined.reduce((n, l) => n + l.wrong, 0);
  const blank = ined.reduce((n, l) => n + l.blank, 0);
  const simulado = data.exams
    .filter((e) => inRange(e.examDate, r))
    .reduce((n, e) => n + e.blocks.reduce((m, b) => m + b.correct + b.wrong + b.blank, 0), 0);
  const ineditas = correct + wrong + blank;
  const repetidas = by('REPETIDA').reduce((n, l) => n + countOf(l), 0);
  const ia = by('IA').reduce((n, l) => n + countOf(l), 0);
  const net = correct - wrong;
  const phase = phaseAt(c, r.to);
  const roman = ROMAN[phase.n - 1];
  const ref = phase.fase.questoes;

  const row = (label: string, done: number, goal: number, sign = false): GoalRow => ({
    label,
    done: sign ? signedInt(done) : thousands(done),
    goal: sign ? signedInt(goal) : thousands(goal),
    share: pct(Math.max(0, done), goal),
  });
  const ined4goal = ineditas + simulado;
  let goalTitle: string;
  let goals: GoalRow[];
  let note: string;
  if (id === 'fase') {
    goalTitle = `META DA FASE ${roman} · ${dayMonth(phase.fase.inicio)} A ${dayMonth(phase.fase.fim)}`;
    goals = [
      row('Inéditas', ined4goal, ref.ineditas),
      row('Repetidas', repetidas, ref.repetidas),
      row('Líquido nas inéditas', net, ref.liquidos, true),
    ];
    note = `Referência da fase ${roman}: ${percent1(ref.acerto)} de acerto e ${percent1(ref.aproveitamento)} de aproveitamento líquido.`;
  } else if (id === 'tudo') {
    const t = c.questoesTotais;
    goalTitle = `META DO PLANO · ATÉ ${dayMonth(c.fases.at(-1)!.fim)}`;
    goals = [
      row('Inéditas', ined4goal, t.ineditas),
      row('Repetidas', repetidas, t.repetidas),
      row('Líquido nas inéditas', net, t.liquidos, true),
    ];
    const next = c.fases.find((f) => f.fim >= r.to) ?? c.fases.at(-1)!;
    const acc = c.fases.filter((f) => f.fim <= next.fim);
    const sum = (k: 'ineditas' | 'repetidas' | 'liquidos') =>
      acc.reduce((n, f) => n + f.questoes[k], 0);
    note = `Próximo marco, ${dayMonth(next.fim)}: ${thousands(sum('ineditas'))} inéditas, ${thousands(sum('ineditas') + sum('repetidas'))} resoluções e ${signedInt(sum('liquidos'))} líquidos.`;
  } else {
    const d = countDays(data.days, r);
    const folgas = d.folgasA + d.folgasB;
    const goal = folgas * c.metaDiaria.folga + d.plantoes * c.metaDiaria.plantao;
    const liq = Math.round((goal * ref.aproveitamento) / 100);
    goalTitle = id === '8d' ? 'META DA SEMANA' : 'META DAS DATAS ESCOLHIDAS';
    goals = [row('Inéditas', ined4goal, goal), row('Líquido nas inéditas', net, liq, true)];
    note = `${c.metaDiaria.folga} inéditas por folga e ${c.metaDiaria.plantao} por plantão (${plural(folgas, 'folga', 'folgas')} e ${plural(d.plantoes, 'plantão', 'plantões')} = ${thousands(goal)}). Líquido = ${percent1(ref.aproveitamento)} das inéditas, o aproveitamento de referência da fase ${roman}.`;
  }
  if (simulado) note += ` As ${thousands(simulado)} questões de simulado entram nas inéditas.`;
  if (ia) note += ` As ${thousands(ia)} de IA ficam à parte.`;
  return {
    answered: ineditas + repetidas + ia + simulado,
    ineditas,
    repetidas,
    ia,
    simulado,
    accuracy: correct + wrong ? (100 * correct) / (correct + wrong) : null,
    net,
    aproveitamento: ineditas ? (100 * net) / ineditas : null,
    blank,
    blankShare: pct(blank, ineditas),
    goalTitle,
    goals,
    note,
  };
}

/** Referências da fase em que o período termina: acerto e aproveitamento. */
export function phaseRefs(c: Contest, r: Range) {
  const p = phaseAt(c, r.to).fase.questoes;
  return { acerto: percent1(p.acerto), aproveitamento: percent1(p.aproveitamento) };
}

export const formatPercent = percent1;
export const formatSigned = signedInt;

// Revisões e cobertura ---------------------------------------------------------------------------

export interface ReviewSummary {
  done: number;
  expected: number;
  late: number;
  dueToday: number;
  ratings: Record<ReviewRating, number>;
  modes: { MEMORIA: number; QUESTOES: number; AUDIO: number };
  /** Subtópicos marcados Fraco no período. */
  weak: string[];
}

export function reviewSummary(data: ProgressData, r: Range, today: string): ReviewSummary {
  const done = data.doneReviews.filter((v) => v.doneOn && inRange(v.doneOn, r));
  const open = data.pending.filter((v) => v.dueOn <= r.to);
  const ratings = { FRACO: 0, PARCIAL: 0, BOM: 0, FORTE: 0 };
  const modes = { MEMORIA: 0, QUESTOES: 0, AUDIO: 0 };
  for (const v of done) {
    if (v.rating) ratings[v.rating] += 1;
    if (v.mode) modes[v.mode] += 1;
  }
  return {
    done: done.length,
    expected: done.length + open.length,
    late: data.pending.filter((v) => v.dueOn < today).length,
    dueToday: data.pending.filter((v) => v.dueOn === today).length,
    ratings,
    modes,
    weak: done.filter((v) => v.rating === 'FRACO').map((v) => v.subtopicRef),
  };
}

export interface CoverageRow {
  id: 'NENHUM' | 'INICIADO' | 'CONSOLIDADO' | 'DOMINADO';
  label: string;
  n: number;
}

/** Situação dos subtópicos do edital, pela sua marcação. Não depende do período. */
export function coverage(c: Contest, edital: readonly EditalProgress[]): CoverageRow[] {
  const total = c.materias.reduce(
    (n, m) => n + m.topics.reduce((k, t) => k + t.items.length, 0),
    0,
  );
  const count = (s: EditalProgress['status']) => edital.filter((e) => e.status === s).length;
  const ini = count('INICIADO');
  const con = count('CONSOLIDADO');
  const dom = count('DOMINADO');
  return [
    { id: 'NENHUM', label: 'Não iniciado', n: total - ini - con - dom },
    { id: 'INICIADO', label: 'Iniciado', n: ini },
    { id: 'CONSOLIDADO', label: 'Consolidado', n: con },
    { id: 'DOMINADO', label: 'Dominado', n: dom },
  ];
}

// Prioridade, projeção e trajetória --------------------------------------------------------------

export interface PriorityRow {
  frenteId: string;
  name: string;
  ipe: number;
  done: number;
  planned: number;
  share: number;
}

/** Frentes pela prioridade estrutural (IPE do plano), com horas feitas × previstas no período. */
export function priority(c: Contest, data: ProgressData, r: Range): PriorityRow[] {
  const done = doneIn(data, r);
  const planned = plannedIn(c, data.days, r);
  return [...c.frentes]
    .sort((a, b) => b.ipe.valor - a.ipe.valor)
    .map((f) => {
      const d = done.byFrente.get(f.id) ?? 0;
      const p = planned.byFrente.get(f.id) ?? 0;
      return {
        frenteId: f.id,
        name: f.curto,
        ipe: f.ipe.valor,
        done: d,
        planned: p,
        share: pct(d, p),
      };
    });
}

export interface ProjectionFrente {
  frenteId: string;
  name: string;
  itens: number;
  n: number;
  net: number;
}

export interface ProjectionBloco {
  id: string;
  name: string;
  itens: number;
  min: number;
  alvo: number;
  net: number;
  frentes: ProjectionFrente[];
}

/**
 * Nota líquida projetada: líquido por questão nas inéditas × itens que a frente deve ter na
 * prova (estimativa do plano). Frente sem questões conta zero.
 */
export function projection(
  c: Contest,
  lots: readonly QuestionLot[],
): { total: number; blocos: ProjectionBloco[] } {
  const ined = lots.filter((l) => l.origin === 'INEDITA');
  const blocos = c.blocos.map((b) => {
    const frentes = c.frentes
      .filter((f) => f.bloco === b.id)
      .map((f) => {
        const mine = ined.filter((l) => l.frenteId === f.id);
        const n = mine.reduce((k, l) => k + countOf(l), 0);
        const liq = mine.reduce((k, l) => k + l.correct - l.wrong, 0);
        return {
          frenteId: f.id,
          name: f.curto,
          itens: f.ipe.itens,
          n,
          net: n ? (liq / n) * f.ipe.itens : 0,
        };
      });
    return {
      id: b.id,
      name: b.curto,
      itens: b.itens,
      min: b.minimoLiquido,
      alvo: b.alvo,
      net: frentes.reduce((k, f) => k + f.net, 0),
      frentes,
    };
  });
  return { total: blocos.reduce((k, b) => k + b.net, 0), blocos };
}

/** "+3,4" / "−1,0". */
export function decimalSigned(x: number): string {
  const v = Math.round(x * 10) / 10;
  const s = Math.abs(v).toFixed(1).replace('.', ',');
  return v < 0 ? `−${s}` : `+${s}`;
}

export interface TrajectoryPoint {
  day: string;
  net: number;
}

/** Sua trajetória: um ponto por semana do plano, com a projeção feita só com as questões dela. */
export function weeklyTrajectory(
  c: Contest,
  lots: readonly QuestionLot[],
  today: string,
): TrajectoryPoint[] {
  const out: TrajectoryPoint[] = [];
  for (let from = c.datas.inicioPlano; from <= today; from = addDays(from, 7)) {
    const to = addDays(from, 6);
    const week = lots.filter((l) => l.origin === 'INEDITA' && l.logDate >= from && l.logDate <= to);
    if (!week.length) continue;
    out.push({ day: to < today ? to : today, net: Math.round(projection(c, week).total) });
  }
  return out;
}

export function examPoints(exams: readonly PracticeExam[]): TrajectoryPoint[] {
  return exams
    .map((e) => ({ day: e.examDate, net: e.blocks.reduce((n, b) => n + b.correct - b.wrong, 0) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}
