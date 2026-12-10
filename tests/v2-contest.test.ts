import { describe, expect, it } from 'vitest';
import { activeContest as c, tabLabel } from '@/contests';

describe('pacote do concurso para as telas', () => {
  it('tem os três blocos com rótulo curto e os números do contest.json', () => {
    expect(c.blocos.map((b) => [b.id, b.curto, b.itens, b.minimoLiquido, b.alvo])).toEqual([
      ['basicos', 'Básicos', 40, 10, 38],
      ['complementares', 'Complementares', 30, 8, 29],
      ['especificos', 'Específicos', 50, 12, 48],
    ]);
    expect(c.objetiva).toMatchObject({ itens: 120, minimoLiquido: 34, alvo: 115 });
  });

  it('abrevia só o rótulo de bloco que não cabe em três botões lado a lado', () => {
    expect(c.blocos.map((b) => b.aba)).toEqual(['Básicos', 'Complem.', 'Específicos']);
    expect(tabLabel('Específicos')).toBe('Específicos');
    expect(tabLabel('Complementares')).toBe('Complem.');
  });

  it('cada frente aponta para tópicos do edital, sem numeração 18.2.x no número exibido', () => {
    for (const f of c.frentes) {
      expect(f.topics.length).toBeGreaterThan(0);
      for (const t of f.topics) {
        expect(t.n).not.toContain('18.2');
        expect(t.items.length).toBeGreaterThan(0);
        for (const i of t.items) {
          expect(i.n).not.toContain('18.2');
          expect(c.item(i.ref)).toBe(i);
        }
        expect(c.frenteOfTopic(t.ref)).toBe(f);
      }
    }
  });

  it('sigla vira "SIGLA — Nome"; o resto usa o nome', () => {
    expect(c.frente('rlm')?.label).toMatch(/^RLM — /);
    expect(c.frente('etica')?.label).toBe(c.frente('etica')?.nome);
  });

  it('frente com a matéria inteira recebe todos os tópicos dela', () => {
    const portugues = c.frente('portugues')!;
    expect(new Set(portugues.topics.map((t) => t.materiaRef)).size).toBe(1);
    expect(portugues.topics.length).toBeGreaterThan(1);
  });

  it('nenhum tópico fica em duas frentes', () => {
    const refs = c.frentes.flatMap((f) => f.topics.map((t) => t.ref));
    expect(new Set(refs).size).toBe(refs.length);
  });

  it('discursiva e revisões vêm do pacote', () => {
    expect(c.discursiva.criterios.map((k) => k.peso)).toEqual([7, 1.5, 1.5]);
    expect(c.discursiva.divisor).toBe(3);
    expect(c.reviewIntervals).toEqual([0, 1, 3, 7, 14, 30]);
    expect(c.faixasAcuracia.at(-1)?.ate).toBe(100);
  });
});
