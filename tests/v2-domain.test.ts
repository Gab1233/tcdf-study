import { describe, expect, it } from 'vitest';
import { accuracy, band, bandRange, gross, net, percent, signed, sum } from '@/domain/v2/questions';
import {
  dayMonth,
  dayTitle,
  daysBetween,
  dueLabel,
  hoursMinutes,
  parseBrDate,
  todayISO,
} from '@/domain/v2/dates';
import { blockProblem, decimal, essayScore, examTotals } from '@/domain/v2/exams';
import { ratingVerdict, suggestRating } from '@/domain/v2/reviews';

const FAIXAS = [
  { ate: 64, acao: 'a' },
  { ate: 84, acao: 'b' },
  { ate: 94, acao: 'c' },
  { ate: 97, acao: 'd' },
  { ate: 100, acao: 'e' },
];
const PLAN = [0, 1, 3, 7, 14, 30];

describe('questões (Quadrix)', () => {
  const lots = [
    { origin: 'INEDITA' as const, correct: 15, wrong: 2, blank: 1 },
    { origin: 'INEDITA' as const, correct: 9, wrong: 3, blank: 1 },
  ];

  it('acerto ignora brancos; bruto conta todos; líquido = C − E', () => {
    const t = sum(lots);
    expect(t).toEqual({ correct: 24, wrong: 5, blank: 2, total: 31 });
    expect(percent(accuracy(t))).toBe('83%');
    expect(percent(gross(t))).toBe('77%');
    expect(signed(net(t))).toBe('+19');
    expect(signed(-3)).toBe('-3');
  });

  it('sem respostas não há porcentagem', () => {
    expect(accuracy({ correct: 0, wrong: 0, blank: 4 })).toBeNull();
    expect(percent(null)).toBe('—');
  });

  it('faixas de acerto do pacote', () => {
    expect(band(64.4, FAIXAS)?.acao).toBe('a');
    expect(band(84.6, FAIXAS)?.acao).toBe('c');
    expect(band(null, FAIXAS)).toBeNull();
    expect(bandRange(FAIXAS, 0)).toBe('Abaixo de 65%');
    expect(bandRange(FAIXAS, 1)).toBe('65–84%');
    expect(bandRange(FAIXAS, 4)).toBe('98–100%');
  });
});

describe('datas', () => {
  it('converte e compara datas civis', () => {
    expect(todayISO(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(dayMonth('2027-03-07')).toBe('07/03');
  });

  it('lê dd/mm e dd/mm/aaaa e recusa datas que não existem', () => {
    expect(parseBrDate('7/12', 2026)).toBe('2026-12-07');
    expect(parseBrDate('07/03/27', 2026)).toBe('2027-03-07');
    expect(parseBrDate('31/02/2027', 2026)).toBeNull();
    expect(parseBrDate('ontem', 2026)).toBeNull();
  });

  it('títulos e prazos', () => {
    expect(dayTitle('2026-12-08', '2026-12-08')).toBe('Hoje');
    expect(dayTitle('2026-12-07', '2026-12-08')).toBe('Ontem');
    expect(dayTitle('2026-12-06', '2026-12-08')).toBe('dom 06/12');
    expect(dueLabel('2026-12-06', '2026-12-08')).toBe('atrasada 2 dias');
    expect(dueLabel('2026-12-07', '2026-12-08')).toBe('atrasada 1 dia');
    expect(dueLabel('2026-12-09', '2026-12-08')).toBe('amanhã');
    expect(dueLabel('2026-12-11', '2026-12-08')).toBe('em 3 dias');
    expect(hoursMinutes(178)).toBe('2h58');
  });
});

describe('simulado e discursiva', () => {
  it('soma os blocos e acusa respostas além dos itens', () => {
    const blocks = [
      { bloco: 'basicos', correct: 30, wrong: 6, blank: 4 },
      { bloco: 'complementares', correct: 20, wrong: 5, blank: 5 },
    ];
    expect(examTotals(blocks)).toEqual({
      correct: 50,
      wrong: 11,
      blank: 9,
      answered: 70,
      net: 39,
    });
    expect(blockProblem(blocks[0], 40)).toBeNull();
    expect(blockProblem({ bloco: 'x', correct: 30, wrong: 6, blank: 5 }, 40)).toBe(
      '41 respostas para 40 itens',
    );
  });

  it('nota da discursiva pela fórmula da Quadrix', () => {
    const criteria = [
      { id: 'cac', peso: 7 },
      { id: 'ot', peso: 1.5 },
      { id: 'dlp', peso: 1.5 },
    ];
    expect(essayScore({ cac: 3, ot: 3, dlp: 3 }, criteria, 3)).toBe(10);
    expect(decimal(essayScore({ cac: 2.5, ot: 2, dlp: 2 }, criteria, 3)!)).toBe('7,83');
    expect(essayScore({ cac: 2, ot: null, dlp: 2 }, criteria, 3)).toBeNull();
  });
});

describe('avaliação da revisão', () => {
  const q = (origin: 'INEDITA' | 'REPETIDA', correct: number, wrong: number) => ({
    origin,
    correct,
    wrong,
  });

  it('sem questões não sugere', () => {
    expect(suggestRating({ mode: 'MEMORIA', lots: [], explained: true }).rating).toBeNull();
    expect(suggestRating({ mode: 'QUESTOES', lots: [], explained: true }).rating).toBeNull();
  });

  it('85%+ nas novas: Forte só se explicou', () => {
    const lots = [q('INEDITA', 9, 1)];
    expect(suggestRating({ mode: 'QUESTOES', lots, explained: true }).rating).toBe('FORTE');
    expect(suggestRating({ mode: 'QUESTOES', lots, explained: false }).rating).toBe('BOM');
  });

  it('faixas abaixo de 85% e questões só refeitas', () => {
    expect(
      suggestRating({ mode: 'QUESTOES', lots: [q('INEDITA', 7, 3)], explained: true }).rating,
    ).toBe('PARCIAL');
    expect(
      suggestRating({ mode: 'QUESTOES', lots: [q('INEDITA', 6, 4)], explained: true }).rating,
    ).toBe('FRACO');
    expect(
      suggestRating({ mode: 'QUESTOES', lots: [q('REPETIDA', 10, 0)], explained: true }).rating,
    ).toBe('BOM');
  });

  it('veredito diz para onde a fila vai', () => {
    expect(ratingVerdict(PLAN, 7, 'FORTE')).toMatchObject({ title: 'Avança para D14', next: 14 });
    expect(ratingVerdict(PLAN, 30, 'FORTE')).toMatchObject({ title: 'Fila concluída', next: null });
    expect(ratingVerdict(PLAN, 7, 'BOM').title).toBe('Repete D7 com outra pergunta');
    expect(ratingVerdict(PLAN, 7, 'PARCIAL').title).toBe('Volta para D3');
    expect(ratingVerdict(PLAN, 14, 'FRACO').title).toBe('Volta para D1');
  });
});
