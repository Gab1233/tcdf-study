// Regras de texto da aba Edital (sem interface), testadas em tests/v2-edital.test.ts.
import type { Contest, EditalItem, Variant } from '@/contests';

export interface EditalTopicRow {
  ref: string;
  n: string;
  name: string;
  /** Folga em que o tópico é estudado. */
  dia: Variant | null;
  /** "RLM · 4 subtópicos". */
  detail: string;
  items: EditalItem[];
}

export interface EditalMateria {
  ref: string;
  name: string;
  /** "6 tópicos · 14 subtópicos". */
  summary: string;
  topics: EditalTopicRow[];
}

export interface EditalBloco {
  id: string;
  title: string;
  /** "40 itens na prova". */
  items: string;
  materias: EditalMateria[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Controlador · 120 itens". */
export function editalSubtitle(c: Contest): string {
  const cargo = c.cargo.replace(/^\d+\s+/, '');
  return `${cargo} · ${c.objetiva.itens} itens`;
}

/** Blocos → matérias → tópicos, na ordem do edital. */
export function editalTree(c: Contest): EditalBloco[] {
  return c.blocos.map((b) => ({
    id: b.id,
    title: b.nome,
    items: `${b.itens} itens na prova`,
    materias: c.materias
      .filter((m) => m.bloco === b.id)
      .map((m) => {
        const subs = m.topics.reduce((sum, t) => sum + t.items.length, 0);
        return {
          ref: m.ref,
          name: m.nome,
          summary: `${plural(m.topics.length, 'tópico', 'tópicos')} · ${plural(subs, 'subtópico', 'subtópicos')}`,
          topics: m.topics.map((t) => {
            const f = c.frenteOfTopic(t.ref);
            const count = plural(t.items.length, 'subtópico', 'subtópicos');
            return {
              ref: t.ref,
              n: t.n,
              name: t.name,
              dia: f?.dia ?? null,
              detail: f ? `${f.curto} · ${count}` : count,
              items: t.items,
            };
          }),
        };
      }),
  }));
}
