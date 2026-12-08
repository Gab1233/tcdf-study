// Textos e contas das telas do Registrar e do Histórico, sem interface (testados em tests/).
import type { Contest, Frente } from '@/contests';
import type {
  Activity,
  DayLog,
  EditalStatus,
  Essay,
  PracticeExam,
  QuestionLot,
  QuestionOrigin,
  ReviewMode,
  SpacedReview,
  StudyLog,
} from '@/data/v2/types';
import {
  addDays,
  dayMonth,
  dayTitle,
  daysBetween,
  dueLabel,
  hoursMinutes,
} from '@/domain/v2/dates';
import { decimal, examTotals } from '@/domain/v2/exams';
import { accuracy, net, ORIGIN_LABEL, percent, signed, sum } from '@/domain/v2/questions';
import { RATING_LABEL, reviewSteps } from '@/domain/v2/reviews';

export const ACTIVITY_LABEL: Record<Activity, string> = {
  TEORIA: 'Teoria',
  QUESTOES: 'Questões',
  REVISAO_LIVRE: 'Revisão livre',
  MISTO: 'Misto',
};

export const MODE_LABEL: Record<ReviewMode, string> = {
  MEMORIA: 'De memória',
  QUESTOES: 'Questões',
  AUDIO: 'Áudio',
};

export const MODE_HINT: Record<ReviewMode, string> = {
  MEMORIA:
    'Feche o material e explique a regra ou o raciocínio de memória; depois confira na fonte. Não usa questões.',
  QUESTOES:
    'Resolva questões do subtópico: de preferência novas (outro enunciado, outro caso) e refaça as que você errou antes.',
  AUDIO: 'Ouça a pergunta, pause, responda de memória e confira a explicação.',
};

export const STATUS_LABEL: Record<EditalStatus, string> = {
  INICIADO: 'Iniciado',
  CONSOLIDADO: 'Consolidado',
  DOMINADO: 'Dominado',
};

export const GRADERS = [
  { id: 'EU', label: 'Eu' },
  { id: 'IA', label: 'IA' },
  { id: 'PROFESSOR', label: 'Professor' },
] as const;

/** "1.2", "1.2 e 1.3", "1.2, 1.3 e 1.4". */
export function joinPt(items: readonly string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/** Nome curto da frente para títulos ("RLM", "Contabilidade"). */
export const frenteShort = (f: Frente | undefined) => f?.curto ?? 'Matéria removida';

/** Situação do subtópico na fila de revisões. */
export function queueLabel(reviews: readonly SpacedReview[]): { text: string; fresh: boolean } {
  const pending = reviews.find((r) => r.doneOn === null);
  if (pending) return { text: `na fila · D${pending.intervalDays}`, fresh: false };
  if (reviews.length > 0) return { text: 'fila concluída', fresh: false };
  return { text: 'novo', fresh: true };
}

/** Aviso do formulário de estudo sobre o que entra na fila. */
export function studyCallout(input: {
  activity: Activity | null;
  picked: readonly { n: string; queued: boolean }[];
  intervals: readonly number[];
  studyDate: string;
  today: string;
}): { tone: 'primary' | 'orange'; lead: string; text: string } {
  const steps = reviewSteps(input.intervals);
  if (input.activity === 'REVISAO_LIVRE') {
    const marked = steps.slice(0, 3).map((d) => `D${d}`);
    return {
      tone: 'orange',
      lead: 'Revisão por conta própria:',
      text: `soma tempo e questões, mas não cria nem muda revisões. As revisões marcadas (${marked.join(', ')}…) se registram na aba Revisão.`,
    };
  }
  if (input.picked.length === 0) {
    return {
      tone: 'primary',
      lead: 'Revisões:',
      text: 'marque ao menos um subtópico para o app saber o que entra na fila.',
    };
  }
  const fresh = input.picked.filter((p) => !p.queued).map((p) => p.n);
  const old = input.picked.filter((p) => p.queued).map((p) => p.n);
  const due = addDays(input.studyDate, steps[0]);
  const when = due > input.today ? dueLabel(due, input.today) : `em ${dayMonth(due)}`;
  const parts: string[] = [];
  if (fresh.length) {
    parts.push(
      `${joinPt(fresh)} ${fresh.length > 1 ? 'entram' : 'entra'} na fila com D${steps[0]} ${when}.`,
    );
  }
  if (old.length) {
    parts.push(
      old.length > 1
        ? `${joinPt(old)} já estavam na fila e seguem as datas marcadas.`
        : `${old[0]} já estava na fila e segue a data marcada.`,
    );
  }
  return { tone: 'primary', lead: 'Revisões:', text: parts.join(' ') };
}

interface LotLike {
  origin: QuestionOrigin;
  correct: number;
  wrong: number;
  blank: number;
}

export const lotText = (l: LotLike) =>
  `${ORIGIN_LABEL[l.origin]} · ${l.correct} C · ${l.wrong} E · ${l.blank} B`;

const answered = (lots: readonly LotLike[]) => sum(lots).total;

/** Resumo das questões de uma revisão, separando novas e refeitas. */
export function reviewQuestionLine(lots: readonly LotLike[]): string {
  if (lots.length === 0) return 'Nenhuma questão lançada.';
  const fresh = lots.filter((l) => l.origin !== 'REPETIDA');
  const redo = lots.filter((l) => l.origin === 'REPETIDA');
  let line = `${answered(lots)} questões`;
  if (fresh.length) {
    const acc = accuracy(sum(fresh));
    line += ` · novas: ${sum(fresh).correct} de ${answered(fresh)}`;
    if (acc !== null) line += ` (${percent(acc)})`;
  }
  if (redo.length) line += ` · refeitas: ${sum(redo).correct} de ${answered(redo)}`;
  return `${line}. Entram no Progresso pela origem.`;
}

/** "Estudado há 3 dias · D1: Bom" para o cartão da revisão. */
export function reviewHistory(
  review: SpacedReview,
  all: readonly SpacedReview[],
  today: string,
): string {
  const byId = new Map(all.map((r) => [r.id, r]));
  let root = review;
  for (let guard = 0; root.previousId && byId.has(root.previousId) && guard < 50; guard++) {
    root = byId.get(root.previousId)!;
  }
  const studied = addDays(root.dueOn, -root.intervalDays);
  const days = daysBetween(studied, today);
  const when =
    days <= 0 ? 'Estudado hoje' : days === 1 ? 'Estudado ontem' : `Estudado há ${days} dias`;
  const previous = review.previousId ? byId.get(review.previousId) : undefined;
  const last =
    previous?.rating != null
      ? `D${previous.intervalDays}: ${RATING_LABEL[previous.rating]}`
      : review.previousId
        ? 'revisão anterior feita'
        : 'D0 ok';
  return `${when} · ${last}`;
}

/** Contagem do topo da aba Revisão. */
export function reviewSummary(pending: readonly SpacedReview[], today: string) {
  const late = pending.filter((r) => r.dueOn < today).length;
  const now = pending.filter((r) => r.dueOn === today).length;
  const week = pending.filter((r) => r.dueOn > today && daysBetween(today, r.dueOn) <= 7).length;
  return { late, now, week, due: late + now };
}

// Histórico --------------------------------------------------------------------------------------

export type HistoryKind = 'estudo' | 'extra' | 'revisao' | 'simulado' | 'discursiva';
export type HistoryFilter = 'tudo' | 'estudo' | 'revisao' | 'simulado' | 'discursiva';
export type EditTarget = { tipo: 'estudo' | 'simulado' | 'discursiva'; id: string };

export interface HistoryItem {
  key: string;
  kind: HistoryKind;
  date: string;
  time: string;
  title: string;
  what: string;
  q?: string;
  note?: string;
  rev?: string;
  edit?: EditTarget;
}

/** Lê os parâmetros `editar` e `id` da rota do Registrar. */
export function editTargetOf(tipo: string | undefined, id: string | undefined): EditTarget | null {
  if (!id || (tipo !== 'estudo' && tipo !== 'simulado' && tipo !== 'discursiva')) return null;
  return { tipo, id };
}

/** Estudo que chega do cronômetro da aba Hoje, já com minutos e matéria. */
export interface StudyPreset {
  minutes: number;
  frenteId: string | null;
  topicRef: string | null;
  extra: boolean;
  /** Cronômetro que deu origem; ao salvar, ele é encerrado. */
  timerId: string;
}

export type PresetParams = {
  minutos?: string;
  frente?: string;
  topico?: string;
  extra?: string;
  cronometro?: string;
};

/** Parâmetros da rota /registrar para "Finalizar e registrar". */
export function presetParams(p: StudyPreset): PresetParams {
  return {
    minutos: String(p.minutes),
    cronometro: p.timerId,
    ...(p.frenteId ? { frente: p.frenteId } : {}),
    ...(p.topicRef ? { topico: p.topicRef } : {}),
    ...(p.extra ? { extra: '1' } : {}),
  };
}

/** Lê os parâmetros do cronômetro; descarta matéria ou tópico que não existam no concurso. */
export function presetOf(p: PresetParams, c: Contest): StudyPreset | null {
  if (!p.cronometro || !p.minutos || !/^\d{1,4}$/.test(p.minutos)) return null;
  const minutes = Number(p.minutos);
  if (minutes > 1440) return null;
  const frente = p.frente ? c.frente(p.frente) : undefined;
  const topic = frente && p.topico ? frente.topics.find((t) => t.ref === p.topico) : undefined;
  return {
    minutes,
    frenteId: frente?.id ?? null,
    topicRef: topic?.ref ?? null,
    extra: p.extra === '1',
    timerId: p.cronometro,
  };
}

export const KIND_LABEL: Record<HistoryKind, string> = {
  estudo: 'Estudo',
  extra: 'Estudo extra',
  revisao: 'Revisão',
  simulado: 'Simulado',
  discursiva: 'Discursiva',
};

export function matchesFilter(kind: HistoryKind, filter: HistoryFilter): boolean {
  if (filter === 'tudo') return true;
  if (filter === 'estudo') return kind === 'estudo' || kind === 'extra';
  return kind === filter;
}

function studyQuestions(lots: readonly QuestionLot[]): string | undefined {
  if (lots.length === 0) return undefined;
  const t = sum(lots);
  const origins = new Set(lots.map((l) => l.origin));
  const kind =
    origins.size === 1
      ? { INEDITA: ' inéditas', REPETIDA: ' repetidas', IA: ' de IA' }[lots[0].origin]
      : '';
  return `${t.total} questões${kind} · acerto ${percent(accuracy(t))} · líquido ${signed(net(t))}`;
}

function reviewQuestions(lots: readonly QuestionLot[], explained: boolean | null) {
  const parts: string[] = [];
  if (lots.length) {
    const fresh = lots.filter((l) => l.origin !== 'REPETIDA');
    const redo = lots.filter((l) => l.origin === 'REPETIDA');
    const bits: string[] = [];
    if (fresh.length) bits.push(`${answered(fresh)} novas (${sum(fresh).correct} certas)`);
    if (redo.length) bits.push(`${answered(redo)} refeitas (${sum(redo).correct} certas)`);
    parts.push(`${answered(lots)} questões: ${joinPt(bits)}`);
  }
  if (explained) parts.push(lots.length ? 'explicou a regra' : 'Explicou a regra');
  return parts.length ? parts.join(' · ') : undefined;
}

function nextStep(review: SpacedReview, next: SpacedReview | undefined): string | undefined {
  if (!review.rating) return undefined;
  if (!next) return review.rating === 'FORTE' ? 'Fila concluída' : undefined;
  const d = `D${next.intervalDays}`;
  if (review.rating === 'FORTE') return `Avançou para ${d}`;
  if (review.rating === 'BOM') return `Repete ${d}`;
  return `Voltou para ${d}`;
}

export function buildHistory(input: {
  contest: Contest;
  today: string;
  studies: readonly StudyLog[];
  lots: readonly QuestionLot[];
  doneReviews: readonly SpacedReview[];
  reviews: readonly SpacedReview[];
  exams: readonly PracticeExam[];
  essays: readonly Essay[];
}): HistoryItem[] {
  const { contest: c, today } = input;
  const items: HistoryItem[] = [];
  const itemN = (ref: string) => c.item(ref)?.n ?? '?';

  // No mesmo dia, o estudo registrado por último aparece primeiro.
  const studies = [...input.studies].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const st of studies) {
    const topic = st.topicRef ? c.topic(st.topicRef) : undefined;
    const subs = st.subtopicRefs.map(itemN);
    const created = input.reviews.filter((r) => r.sourceStudyLogId === st.id && !r.previousId);
    let rev: string | undefined;
    if (created.length) {
      const due = created[0].dueOn;
      const ns = joinPt(created.map((r) => itemN(r.subtopicRef)));
      rev =
        due > today
          ? `Revisão: ${ns} ${created.length > 1 ? 'entram' : 'entra'} com D${created[0].intervalDays} ${dueLabel(due, today)}`
          : `Revisão: ${ns} ${created.length > 1 ? 'entraram' : 'entrou'} com D${created[0].intervalDays} em ${dayMonth(due)}`;
    }
    items.push({
      key: `estudo-${st.id}`,
      kind: st.extra ? 'extra' : 'estudo',
      date: st.studyDate,
      time: hoursMinutes(st.minutes),
      title: topic
        ? `${frenteShort(c.frente(st.frenteId))} · ${topic.n} ${topic.name}`
        : frenteShort(c.frente(st.frenteId)),
      what: [joinPt(subs), ACTIVITY_LABEL[st.activity]].filter(Boolean).join(' · '),
      q: studyQuestions(input.lots.filter((l) => l.studyLogId === st.id)),
      note: st.notes ?? undefined,
      rev,
      edit: { tipo: 'estudo', id: st.id },
    });
  }

  for (const r of input.doneReviews) {
    const item = c.item(r.subtopicRef);
    const what = [`Revisão D${r.intervalDays}`];
    if (r.mode) what.push(MODE_LABEL[r.mode]);
    if (r.rating) what.push(RATING_LABEL[r.rating]);
    items.push({
      key: `revisao-${r.id}`,
      kind: 'revisao',
      date: r.doneOn!,
      time: hoursMinutes(r.minutes ?? 0),
      title: `${frenteShort(c.frente(r.frenteId))} · ${item ? `${item.n} ${item.text}` : 'subtópico removido'}`,
      what: what.join(' · '),
      q: reviewQuestions(
        input.lots.filter((l) => l.reviewId === r.id),
        r.explained,
      ),
      note: r.notes ?? undefined,
      rev: nextStep(
        r,
        input.reviews.find((x) => x.previousId === r.id),
      ),
    });
  }

  for (const e of input.exams) {
    const t = examTotals(e.blocks);
    items.push({
      key: `simulado-${e.id}`,
      kind: 'simulado',
      date: e.examDate,
      time: e.minutes ? hoursMinutes(e.minutes) : '—',
      title: e.title,
      what: `Líquido ${signed(t.net)} de ${c.objetiva.itens} · ${t.correct} C · ${t.wrong} E · ${t.blank} B`,
      note: e.notes ?? undefined,
      edit: { tipo: 'simulado', id: e.id },
    });
  }

  for (const e of input.essays) {
    const what = [e.score === null ? 'Sem nota' : `Nota ${decimal(e.score)}`];
    if (e.lines) what.push(`${e.lines} linhas`);
    const grader = GRADERS.find((g) => g.id === e.correctedBy);
    if (grader) what.push(`corrigida por ${grader.label === 'Eu' ? 'você' : grader.label}`);
    items.push({
      key: `discursiva-${e.id}`,
      kind: 'discursiva',
      date: e.essayDate,
      time: e.minutes ? hoursMinutes(e.minutes) : '—',
      title: e.theme,
      what: what.join(' · '),
      note: e.body ?? undefined,
      edit: { tipo: 'discursiva', id: e.id },
    });
  }
  return items;
}

const DAY_KIND = { FOLGA: 'Folga', PLANTAO: 'Plantão' } as const;

/** Agrupa por dia, do mais recente para o mais antigo, com o tipo do dia quando houver. */
export function groupByDay(
  items: readonly HistoryItem[],
  days: readonly DayLog[],
  today: string,
): { date: string; title: string; items: HistoryItem[] }[] {
  const dates = [...new Set(items.map((i) => i.date))].sort().reverse();
  return dates.map((date) => {
    const log = days.find((d) => d.day === date);
    const kind = log
      ? ` · ${DAY_KIND[log.kind]}${log.kind === 'FOLGA' ? ` ${log.variant}` : ''}`
      : '';
    return {
      date,
      title: `${dayTitle(date, today)}${kind}`.toUpperCase(),
      items: items.filter((i) => i.date === date),
    };
  });
}
