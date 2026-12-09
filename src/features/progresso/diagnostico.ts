// Regras do Diagnóstico: um resumo do período em texto, para colar na conversa com a IA.
// Sem nome nem e-mail. Testado em tests/v2-progresso.test.ts.
import type { Contest } from '@/contests';
import type { JournalEntry } from '@/data/v2/types';
import { dayMonth, hoursMinutes } from '@/domain/v2/dates';
import { phaseOf } from '@/features/hoje/logic';

import {
  coverage,
  decimalSigned,
  doneIn,
  formatPercent,
  formatSigned,
  headerLine,
  plannedIn,
  priority,
  projection,
  questions,
  reviewSummary,
  thousands,
  type PeriodId,
  type ProgressData,
  type Range,
} from './logic';

export type SectionId =
  | 'exec'
  | 'questoes'
  | 'projecao'
  | 'fracos'
  | 'revisoes'
  | 'ipe'
  | 'simulados'
  | 'notas'
  | 'diario';

export const SECTIONS: { id: SectionId; label: string; title: string }[] = [
  { id: 'exec', label: 'Execução', title: 'EXECUÇÃO' },
  { id: 'questoes', label: 'Questões', title: 'QUESTÕES' },
  { id: 'projecao', label: 'Projeção', title: 'PROJEÇÃO PELAS QUESTÕES' },
  { id: 'fracos', label: 'Subtópicos fracos', title: 'SUBTÓPICOS MAIS FRACOS' },
  { id: 'revisoes', label: 'Revisões', title: 'REVISÕES E SITUAÇÃO' },
  { id: 'ipe', label: 'Tempo × IPE', title: 'TEMPO × PRIORIDADE' },
  { id: 'simulados', label: 'Simulados', title: 'SIMULADOS E DISCURSIVAS' },
  { id: 'notas', label: 'Anotações', title: 'ANOTAÇÕES DOS REGISTROS' },
  { id: 'diario', label: 'Diário', title: 'DIÁRIO' },
];

/** Abaixo disso o acerto de um subtópico é pista, não conclusão. */
const MIN_N_WEAK = 5;

const inRange = (d: string, r: Range) => d >= r.from && d <= r.to;
const short = (s: string, max = 48) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:(]+$/, '')}…`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export interface DiagnosticInput {
  c: Contest;
  data: ProgressData;
  journal: readonly JournalEntry[];
  range: Range;
  period: PeriodId;
  today: string;
  sections: ReadonlySet<SectionId>;
  question: string;
}

const PERIOD_TEXT: Record<PeriodId, string> = {
  '8d': 'semana de 8 dias (dois ciclos)',
  tudo: 'desde o início do plano',
  custom: 'datas escolhidas por você',
};

export function diagnosticSections(i: DiagnosticInput): { title: string; lines: string[] }[] {
  const { c, data, range: r, today } = i;
  const out: { title: string; lines: string[] }[] = [];
  const add = (id: SectionId, lines: string[]) => {
    if (i.sections.has(id) && lines.length) {
      out.push({ title: SECTIONS.find((s) => s.id === id)!.title, lines });
    }
  };
  const label = (frenteId: string) => c.frente(frenteId)?.curto ?? frenteId;

  // Execução
  const planned = plannedIn(c, data.days, r);
  const done = doneIn(data, r);
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '—');
  const kindBuckets = [
    {
      name: 'Folgas A',
      match: (d: { kind: string; variant: string }) => d.kind === 'FOLGA' && d.variant === 'A',
    },
    {
      name: 'Folgas B',
      match: (d: { kind: string; variant: string }) => d.kind === 'FOLGA' && d.variant === 'B',
    },
    { name: 'Plantões', match: (d: { kind: string }) => d.kind === 'PLANTAO' },
  ];
  let doneMarked = 0;
  const kinds = kindBuckets.map((k) => {
    const days = data.days.filter((d) => inRange(d.day, r) && k.match(d));
    const p = days.reduce((n, d) => n + plannedIn(c, [d], { from: d.day, to: d.day }).total, 0);
    const f = days.reduce((n, d) => n + doneIn(data, { from: d.day, to: d.day }).plan, 0);
    doneMarked += f;
    return days.length ? `${k.name} ${hoursMinutes(f)} de ${hoursMinutes(p)}` : null;
  });
  const unmarkedDone = Math.max(0, done.plan - doneMarked);
  if (unmarkedDone > 0) kinds.push(`Sem marcação ${hoursMinutes(unmarkedDone)}`);
  add(
    'exec',
    [
      `Planejado ${hoursMinutes(planned.total)} · feito no plano ${hoursMinutes(done.plan)} (${pct(done.plan, planned.total)}) · extra ${hoursMinutes(done.extra)}`,
      kinds.filter(Boolean).join(' · '),
    ].filter(Boolean),
  );

  // Questões
  const q = questions(c, data, r, i.period);
  const lotsIn = data.lots.filter((l) => inRange(l.logDate, r));
  const ined = lotsIn.filter((l) => l.origin === 'INEDITA');
  const correct = ined.reduce((n, l) => n + l.correct, 0);
  const wrong = ined.reduce((n, l) => n + l.wrong, 0);
  add('questoes', [
    `${thousands(q.answered)} no total: ${thousands(q.ineditas)} inéditas, ${thousands(q.repetidas)} repetidas, ${thousands(q.ia)} de IA` +
      (q.simulado ? `, ${thousands(q.simulado)} de simulado` : ''),
    q.ineditas
      ? `Inéditas: ${correct} certas, ${wrong} erradas, ${q.blank} em branco → acerto ${q.accuracy === null ? '—' : formatPercent(q.accuracy)}, líquido ${formatSigned(q.net)}`
      : 'Nenhuma questão inédita no período',
    ...(q.goals.some((g) => !/^[+−-]?0$/.test(g.goal))
      ? q.goals.map((g) => `${g.label}: ${g.done} de ${g.goal} (${g.share}%)`)
      : ['Sem meta de questões: nenhuma folga ou plantão marcado no período']),
  ]);

  // Projeção
  const p = projection(c, lotsIn);
  const lowest = p.blocos
    .flatMap((b) => b.frentes)
    .filter((f) => f.n > 0)
    .sort((a, b) => (a.itens ? a.net / a.itens : 0) - (b.itens ? b.net / b.itens : 0))
    .slice(0, 3)
    .map((f) => `${f.name} ${decimalSigned(f.net)} de ~${f.itens}`);
  const nextMark = c.trajetoria.marcoCompetitivo.find(([d]) => d >= today);
  const nextExc = c.trajetoria.excelencia.find(([d]) => d >= today);
  add('projecao', [
    p.blocos
      .map((b) => `${b.name} ${decimalSigned(b.net)}/${b.itens} (alvo ${b.alvo})`)
      .join(' · '),
    lowest.length ? `Mais baixas: ${lowest.join(' · ')}` : 'Sem questões inéditas para projetar',
    `Total ${decimalSigned(p.total)} de ${c.objetiva.itens}` +
      (nextMark && nextExc
        ? ` · próximo marco em ${dayMonth(nextMark[0])}: competitivo ${nextMark[1]}, excelência ${nextExc[1]}`
        : ''),
  ]);

  // Subtópicos fracos
  const bySub = new Map<string, { correct: number; wrong: number; frenteId: string }>();
  for (const l of ined) {
    if (!l.subtopicRef) continue;
    const cur = bySub.get(l.subtopicRef) ?? { correct: 0, wrong: 0, frenteId: l.frenteId };
    cur.correct += l.correct;
    cur.wrong += l.wrong;
    bySub.set(l.subtopicRef, cur);
  }
  const weak = [...bySub.entries()]
    .map(([ref, t]) => ({ ref, ...t, n: t.correct + t.wrong }))
    .filter((t) => t.n >= MIN_N_WEAK)
    .map((t) => ({ ...t, acc: (100 * t.correct) / t.n }))
    .sort((a, b) => a.acc - b.acc)
    .slice(0, 5)
    .map((t) => {
      const item = c.item(t.ref);
      return `${label(t.frenteId)} ${item?.n ?? ''} (${short(item?.text ?? t.ref)}): ${Math.round(t.acc)}%, n=${t.n}`;
    });
  add(
    'fracos',
    weak.length ? weak : [`Nenhum subtópico com ${MIN_N_WEAK} ou mais questões inéditas`],
  );

  // Revisões e situação
  const rv = reviewSummary(data, r, today);
  const cov = coverage(c, data.edital);
  const late = data.pending
    .filter((v) => v.dueOn < today)
    .slice(0, 3)
    .map((v) => `${label(v.frenteId)} ${c.item(v.subtopicRef)?.n ?? ''}, D${v.intervalDays}`);
  add('revisoes', [
    `${rv.done} de ${rv.expected} feitas · Forte ${rv.ratings.FORTE} · Bom ${rv.ratings.BOM} · Parcial ${rv.ratings.PARCIAL} · Fraco ${rv.ratings.FRACO}` +
      (rv.late ? ` · ${rv.late} atrasada${rv.late > 1 ? 's' : ''} (${late.join('; ')})` : ''),
    `Subtópicos: ${plural(cov[3].n, 'dominado', 'dominados')}, ${plural(cov[2].n, 'consolidado', 'consolidados')}, ${plural(cov[1].n, 'iniciado', 'iniciados')}, ${plural(cov[0].n, 'não iniciado', 'não iniciados')}`,
  ]);

  // Tempo × IPE
  const prio = priority(c, data, r);
  const low = prio
    .filter((x) => x.planned > 0 && x.share < 75)
    .map(
      (x) =>
        `${x.name} (IPE ${String(x.ipe).replace('.', ',')}) ${hoursMinutes(x.done)} de ${hoursMinutes(x.planned)}`,
    );
  add('ipe', [
    !prio.some((x) => x.planned > 0)
      ? 'Sem tempo planejado: nenhum dia marcado no período'
      : low.length
        ? `Abaixo de 75% do previsto: ${low.join(' · ')}`
        : 'Todas as frentes previstas com 75% ou mais do tempo',
  ]);

  // Simulados e discursivas
  const exams = data.exams.filter((e) => inRange(e.examDate, r));
  const essays = data.essays.filter((e) => inRange(e.essayDate, r));
  add('simulados', [
    ...(exams.length
      ? exams.map((e) => {
          const net = e.blocks.reduce((n, b) => n + b.correct - b.wrong, 0);
          const blocks = e.blocks
            .map(
              (b) =>
                `${c.blocos.find((x) => x.id === b.bloco)?.curto ?? b.bloco} ${formatSigned(b.correct - b.wrong)}`,
            )
            .join(', ');
          return `${dayMonth(e.examDate)} ${e.title}: ${formatSigned(net)} líquidos (${blocks})`;
        })
      : ['Nenhum simulado registrado no período']),
    ...essays.map(
      (e) =>
        `${dayMonth(e.essayDate)} discursiva "${short(e.theme)}": ${e.score === null ? 'sem nota' : String(e.score).replace('.', ',')}`,
    ),
  ]);

  // Anotações
  const notes = [
    ...data.studies
      .filter((s) => inRange(s.studyDate, r) && s.notes?.trim())
      .map((s) => {
        const ns = s.subtopicRefs.map((ref) => c.item(ref)?.n).filter(Boolean);
        const where = ns.length ? ` ${ns.join(', ')}` : '';
        return `${dayMonth(s.studyDate)} ${label(s.frenteId)}${where} (${hoursMinutes(s.minutes)}${s.extra ? ', extra' : ''}): ${oneLine(s.notes!)}`;
      }),
    ...data.doneReviews
      .filter((v) => v.doneOn && inRange(v.doneOn, r) && v.notes?.trim())
      .map(
        (v) =>
          `${dayMonth(v.doneOn!)} revisão ${label(v.frenteId)} ${c.item(v.subtopicRef)?.n ?? ''}: ${oneLine(v.notes!)}`,
      ),
  ];
  add('notas', notes.length ? notes : ['Nenhuma anotação no período']);

  // Diário
  const diary = i.journal
    .filter((j) => inRange(j.entryDate, r) && j.body.trim())
    .map((j) => `${dayMonth(j.entryDate)}: ${oneLine(j.body)}`);
  add('diario', diary.length ? diary : ['Nada escrito no diário no período']);

  return out;
}

export function diagnosticHeader(i: Pick<DiagnosticInput, 'c' | 'range' | 'period' | 'today'>) {
  const p = phaseOf(i.c.fases, i.range.to);
  const day = headerLine(i.c, i.today).split(' · ').at(-1);
  return {
    title: `Diagnóstico · ${i.c.nome}`,
    line: `${dayMonth(i.range.from)} a ${dayMonth(i.range.to)} · ${PERIOD_TEXT[i.period]}${p ? ` · fase ${p.fase.nome.toLowerCase()}` : ''} · ${day} · prova em ${dayMonth(i.c.datas.prova)}`,
  };
}

/** O texto que vai para a área de transferência. */
export function diagnosticText(i: DiagnosticInput): string {
  const h = diagnosticHeader(i);
  const body = diagnosticSections(i)
    .map((s) => [s.title, ...s.lines.map((l) => `- ${l}`)].join('\n'))
    .join('\n\n');
  const q = i.question.trim();
  return [h.title, h.line, '', body, ...(q ? ['', `PERGUNTA: ${q}`] : [])].join('\n');
}
