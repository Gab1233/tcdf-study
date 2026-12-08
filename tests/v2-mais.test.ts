import { describe, expect, it } from 'vitest';

import { activeContest as c } from '@/contests';
import { contestCard, journalList, links, metas, planoAB } from '@/features/mais/logic';

describe('Mais', () => {
  it('cartão do concurso com as datas do edital', () => {
    const card = contestCard(c);
    expect(card.title).toBe('CONFEF · Controlador (412)');
    expect(card.line).toBe('Quadrix · 120 itens Certo/Errado · discursiva');
    expect(card.dates.map((d) => `${d.label} ${d.date}`)).toEqual([
      'INSCRIÇÃO 11/01',
      'PAGAMENTO 12/01',
      'LOCAIS 02/03',
      'PROVA 07/03',
    ]);
    expect(links(c)[0].sub).toBe('12 frentes, minutos por folga e plantões');
  });

  it('Plano A/B: quatro dias do ciclo, com os totais do manual', () => {
    const days = planoAB(c);
    expect(days.map((d) => `${d.title} ${d.total}`)).toEqual([
      'Folga A 12h30',
      'Plantão após A 3h30',
      'Folga B 12h30',
      'Plantão após B 3h30',
    ]);
    expect(days[0].items[0]).toEqual({
      key: 'rlm',
      label: 'Raciocínio Lógico e Matemática',
      detail: 'Básicos',
      minutes: '3h00',
    });
    expect(days[1].items.at(-1)).toMatchObject({ label: 'Erros antigos', detail: 'Casa' });
  });

  it('Metas e faixas: fases, faixas de acerto, metas e trajetória', () => {
    const m = metas(c);
    expect(m.phases[0].title).toBe('Fase I · Aquisição');
    expect(m.phases[0].cells.map((x) => x.value)).toEqual(['1.600', '400', '+800', '75%', '50%']);
    expect(m.phases[2].cells[3].value).toBe('92,5%');
    expect(m.total).toBe(
      'Plano inteiro: 4.000 inéditas, 2.000 repetidas e +2.745 líquidos nas inéditas.',
    );
    expect(m.daily).toBe('Meta do dia: 70 inéditas por folga e 20 por plantão.');
    expect(m.faixas.map((f) => f.range)).toEqual([
      'até 64%',
      '65–84%',
      '85–94%',
      '95–97%',
      '98–100%',
    ]);
    expect(m.alvos.at(-2)?.value).toBe('120 itens · meta +115 · superação +117 a +119');
    expect(m.alvos.at(-1)?.value).toContain('escrita ainda não liberada');
    expect(m.alvos.some((x) => x.value.includes('mínimo'))).toBe(false);
    expect(m.floor).toBe(
      'Mínimos do edital, só como referência: Básicos +10 · Complementares +8 · Específicos +12 · objetiva +34 · discursiva 5.',
    );
    expect(m.trajetoria[0]).toEqual({ date: '17/01', competitivo: '+60', excelencia: '+75' });
    expect(m.fontes).toHaveLength(3);
  });

  it('Diário: mais novo primeiro, prévia da primeira linha', () => {
    const list = journalList([
      {
        entryDate: '2026-12-07',
        body: 'Parei em porcentagem.\nRever regra de três.',
        updatedAt: '',
      },
      { entryDate: '2026-12-09', body: `${'a'.repeat(120)}`, updatedAt: '' },
    ]);
    expect(list[0].date).toBe('2026-12-09');
    expect(list[0].preview).toHaveLength(90);
    expect(list[1].preview).toBe('Parei em porcentagem.');
  });
});
