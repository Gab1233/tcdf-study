// Regras de Progresso › Por matéria: frente → tópico → subtópico, com situação, acerto e n.
// O acerto usa as questões inéditas desde o início do plano. Testado em tests/v2-progresso.test.ts.
import type { Contest } from '@/contests';
import type { EditalProgress, EditalStatus, QuestionLot, SpacedReview } from '@/data/v2/types';
import { STATUS_LABEL } from '@/features/registrar/logic';

export type SortId = 'ipe' | 'acc';

export const LEGEND = [
  {
    term: 'Acerto',
    text: 'certas ÷ (certas + erradas) nas questões inéditas daquele subtópico. Brancos não entram.',
  },
  {
    term: 'n',
    text: 'quantas questões você respondeu (certas + erradas). Abaixo de 10, trate o número como pista, não conclusão.',
  },
  { term: 'Situação', text: 'a sua marcação ao registrar: Iniciado, Consolidado ou Dominado.' },
  {
    term: 'IPE',
    text: 'prioridade da frente no plano, de 0 a 100: incidência, volume e dificuldade.',
  },
];

interface Tally {
  correct: number;
  wrong: number;
}

const acc = (t: Tally) =>
  t.correct + t.wrong ? Math.round((100 * t.correct) / (t.correct + t.wrong)) : null;
const tally = (lots: readonly QuestionLot[]): Tally => ({
  correct: lots.reduce((n, l) => n + l.correct, 0),
  wrong: lots.reduce((n, l) => n + l.wrong, 0),
});

export interface SubRow {
  ref: string;
  n: string;
  text: string;
  status: EditalStatus | null;
  statusLabel: string;
  /** "Acerto 84% · n=19" ou "sem questões". */
  accText: string;
  /** Próxima revisão: "D7", "D1 atrasada", "D3 hoje". */
  review: string;
}

export interface TopicRow {
  ref: string;
  n: string;
  name: string;
  summary: string;
  acc: string;
  nLabel: string;
  subs: SubRow[];
}

export interface FrenteRow {
  id: string;
  name: string;
  ipe: number;
  meta: string;
  acc: string;
  nLabel: string;
  accValue: number | null;
  source: string;
  topics: TopicRow[];
}

function reviewLabel(r: SpacedReview | undefined, today: string): string {
  if (!r) return '';
  const d = `D${r.intervalDays}`;
  if (r.dueOn < today) return `${d} atrasada`;
  if (r.dueOn === today) return `${d} hoje`;
  return d;
}

export function byMateria(
  c: Contest,
  input: {
    lots: readonly QuestionLot[];
    edital: readonly EditalProgress[];
    pending: readonly SpacedReview[];
  },
  sort: SortId,
  today: string,
): { rows: FrenteRow[]; marked: number; total: number } {
  const ined = input.lots.filter((l) => l.origin === 'INEDITA');
  const status = new Map(input.edital.map((e) => [e.subtopicRef, e.status]));
  const next = new Map<string, SpacedReview>();
  for (const r of input.pending) {
    const cur = next.get(r.subtopicRef);
    if (!cur || r.dueOn < cur.dueOn) next.set(r.subtopicRef, r);
  }
  let marked = 0;
  let total = 0;
  const rows = c.frentes.map((f) => {
    const mine = ined.filter((l) => l.frenteId === f.id);
    const ft = tally(mine);
    let fMarked = 0;
    let fTotal = 0;
    const topics = f.topics.map((t) => {
      const refs = new Set(t.items.map((i) => i.ref));
      const tt = tally(mine.filter((l) => l.subtopicRef && refs.has(l.subtopicRef)));
      const subs = t.items.map((i) => {
        const st = tally(mine.filter((l) => l.subtopicRef === i.ref));
        const a = acc(st);
        const s = status.get(i.ref) ?? null;
        return {
          ref: i.ref,
          n: i.n,
          text: i.text,
          status: s,
          statusLabel: s ? STATUS_LABEL[s] : 'Não iniciado',
          accText: a === null ? 'sem questões' : `Acerto ${a}% · n=${st.correct + st.wrong}`,
          review: reviewLabel(next.get(i.ref), today),
        };
      });
      const tm = subs.filter((x) => x.status).length;
      fMarked += tm;
      fTotal += subs.length;
      const ta = acc(tt);
      return {
        ref: t.ref,
        n: t.n,
        name: t.name,
        summary:
          `${subs.length} ${subs.length === 1 ? 'subtópico' : 'subtópicos'}` +
          (tm ? ` · ${tm} ${tm === 1 ? 'marcado' : 'marcados'}` : ''),
        acc: ta === null ? '—' : `${ta}%`,
        nLabel: tt.correct + tt.wrong ? `n=${tt.correct + tt.wrong}` : '',
        subs,
      };
    });
    marked += fMarked;
    total += fTotal;
    const fa = acc(ft);
    const bloco = c.blocos.find((b) => b.id === f.bloco)?.curto ?? '';
    const materias = [
      ...new Set(f.topics.map((t) => c.materias.find((m) => m.ref === t.materiaRef)?.nome ?? '')),
    ];
    return {
      id: f.id,
      name: f.nome,
      ipe: f.ipe.valor,
      meta: `${bloco} · Folga ${f.dia} · ${fMarked} de ${fTotal} marcados`,
      acc: fa === null ? '—' : `${fa}%`,
      nLabel: ft.correct + ft.wrong ? `n=${ft.correct + ft.wrong}` : 'sem questões',
      accValue: fa,
      source: materias.filter(Boolean).join(', '),
      topics,
    };
  });
  rows.sort((a, b) =>
    sort === 'ipe' ? b.ipe - a.ipe : (a.accValue ?? 101) - (b.accValue ?? 101) || b.ipe - a.ipe,
  );
  return { rows, marked, total };
}
