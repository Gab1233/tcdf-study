import { describe, expect, it } from 'vitest';

import { activeContest as c } from '@/contests';
import { editalSubtitle, editalTree } from '@/features/edital/logic';

describe('aba Edital', () => {
  const tree = editalTree(c);

  it('mostra cargo e itens da prova', () => {
    expect(editalSubtitle(c)).toBe('Controlador · 120 itens');
  });

  it('agrupa as matérias nos blocos certos, sem perder nenhuma', () => {
    expect(tree.map((b) => b.items)).toEqual([
      '40 itens na prova',
      '30 itens na prova',
      '50 itens na prova',
    ]);
    expect(tree.map((b) => b.materias.map((m) => m.name))).toEqual([
      ['Língua Portuguesa', 'Raciocínio Lógico e Matemática', 'Noções de Informática'],
      ['Legislação e Ética na Administração Pública'],
      ['Controlador'],
    ]);
    const topics = tree.flatMap((b) => b.materias.flatMap((m) => m.topics));
    expect(topics).toHaveLength(c.materias.reduce((n, m) => n + m.topics.length, 0));
    expect(topics.reduce((n, t) => n + t.items.length, 0)).toBe(75);
  });

  it('cada tópico tem a folga e a frente que o estuda', () => {
    const rlm = tree[0].materias[1];
    expect(rlm.summary).toBe('5 tópicos · 13 subtópicos');
    expect(rlm.topics[0]).toMatchObject({ n: '1', dia: 'A', detail: 'RLM · 4 subtópicos' });
    const topics = tree.flatMap((b) => b.materias.flatMap((m) => m.topics));
    expect(topics.every((t) => t.dia === 'A' || t.dia === 'B')).toBe(true);
    expect(topics.find((t) => t.items.length === 1)?.detail).toMatch(/1 subtópico$/);
  });
});
