// Regras de texto da aba Mais: concurso, Plano A/B, metas e faixas, diário.
// Tudo vem do pacote do concurso (contest.json). Testado em tests/v2-mais.test.ts.
import type { Contest } from '@/contests';
import type { JournalEntry } from '@/data/v2/types';
import { dayMonth, hoursMinutes } from '@/domain/v2/dates';
import { formatPercent, formatSigned, thousands } from '@/features/progresso/logic';
import { dayName, dayPlan } from '@/features/hoje/logic';

export type SectionId = 'plano' | 'metas' | 'diario' | 'conta';

export function links(c: Contest): { id: SectionId; badge: string; title: string; sub: string }[] {
  return [
    {
      id: 'plano',
      badge: 'A/B',
      title: 'Plano A/B',
      sub: `${c.frentes.length} frentes, minutos por folga e plantões`,
    },
    {
      id: 'metas',
      badge: '%',
      title: 'Metas e faixas',
      sub: 'Questões por fase, acerto, metas e trajetória',
    },
    { id: 'diario', badge: 'DIA', title: 'Diário', sub: 'Onde parei, dificuldades, ajustes' },
    { id: 'conta', badge: 'EU', title: 'Conta', sub: 'Login e sincronização' },
  ];
}

export function contestCard(c: Contest) {
  return {
    title: c.nome.replace(' — ', ' · '),
    line: `${c.banca.replace(/^Instituto\s+/, '')} · ${c.objetiva.itens} itens Certo/Errado · discursiva`,
    dates: (
      [
        ['INSCRIÇÃO', c.datas.fimInscricao],
        ['PAGAMENTO', c.datas.pagamento],
        ['LOCAIS', c.datas.locaisDeProva],
        ['PROVA', c.datas.prova],
      ] as const
    ).map(([label, iso]) => ({ label, date: dayMonth(iso) })),
  };
}

// Plano A/B --------------------------------------------------------------------------------------

export interface PlanDayView {
  title: string;
  total: string;
  items: { key: string; label: string; detail: string; minutes: string }[];
}

const CYCLE = [
  { kind: 'FOLGA', variant: 'A' },
  { kind: 'PLANTAO', variant: 'A' },
  { kind: 'FOLGA', variant: 'B' },
  { kind: 'PLANTAO', variant: 'B' },
] as const;

/** Os quatro dias do ciclo, na ordem, com os minutos de cada item do roteiro. */
export function planoAB(c: Contest): PlanDayView[] {
  return CYCLE.map((d) => {
    const items = dayPlan(c, d);
    return {
      title: dayName(d),
      total: hoursMinutes(items.reduce((n, i) => n + i.minutes, 0)),
      items: items.map((i) => ({
        key: i.key,
        label: i.label,
        detail: [i.janela, i.detail].filter(Boolean).join(' · '),
        minutes: hoursMinutes(i.minutes),
      })),
    };
  });
}

// Metas e faixas ---------------------------------------------------------------------------------

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function metas(c: Contest) {
  const t = c.questoesTotais;
  const prev = (i: number) => (i ? c.faixasAcuracia[i - 1].ate + 1 : 0);
  const d = c.discursiva;
  const o = c.objetiva;
  return {
    phases: c.fases.map((f, i) => ({
      title: `Fase ${ROMAN[i] ?? i + 1} · ${f.nome}`,
      dates: `${dayMonth(f.inicio)} a ${dayMonth(f.fim)}`,
      entrega: f.entrega,
      cells: [
        { label: 'Inéditas', value: thousands(f.questoes.ineditas) },
        { label: 'Repetidas', value: thousands(f.questoes.repetidas) },
        { label: 'Líquidos', value: formatSigned(f.questoes.liquidos) },
        { label: 'Acerto', value: formatPercent(f.questoes.acerto) },
        { label: 'Aproveit.', value: formatPercent(f.questoes.aproveitamento) },
      ],
    })),
    total: `Plano inteiro: ${thousands(t.ineditas)} inéditas, ${thousands(t.repetidas)} repetidas e ${formatSigned(t.liquidos)} líquidos nas inéditas.`,
    daily: `Meta do dia: ${c.metaDiaria.folga} inéditas por folga e ${c.metaDiaria.plantao} por plantão.`,
    faixas: c.faixasAcuracia.map((f, i) => ({
      range: i ? `${prev(i)}–${f.ate}%` : `até ${f.ate}%`,
      acao: f.acao,
    })),
    alvos: [
      ...c.blocos.map((b) => ({
        label: b.nome,
        value: `${b.itens} itens · alvo ${formatSigned(b.alvo)}`,
      })),
      {
        label: 'Objetiva',
        value:
          `${o.itens} itens · meta ${formatSigned(o.alvo)}` +
          (o.superacao.length ? ` · superação ${o.superacao.map(formatSigned).join(' a ')}` : ''),
      },
      {
        label: 'Discursiva',
        value:
          `${d.pontos} pontos · segurança ${d.seguranca} · alvo ${d.alvo.join(' a ')}` +
          (d.liberada ? '' : ' · escrita ainda não liberada no plano'),
      },
    ],
    floor: `Mínimos do edital, só como referência: ${c.blocos.map((b) => `${b.curto} ${formatSigned(b.minimoLiquido)}`).join(' · ')} · objetiva ${formatSigned(o.minimoLiquido)} · discursiva ${d.minimo}.`,
    trajetoria: c.trajetoria.marcoCompetitivo.map(([date, comp]) => ({
      date: dayMonth(date),
      competitivo: formatSigned(comp),
      excelencia: formatSigned(c.trajetoria.excelencia.find(([x]) => x === date)?.[1] ?? 0),
    })),
    fontes: [c.fontes.metas, c.fontes.plano, c.fontes.trajetoria].filter(Boolean),
  };
}

// Diário -----------------------------------------------------------------------------------------

/** Entradas do mais novo para o mais antigo, com uma linha de prévia. */
export function journalList(entries: readonly JournalEntry[]) {
  return [...entries]
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
    .map((e) => {
      const line = e.body.trim().split(/\s*\n\s*/)[0] ?? '';
      return {
        date: e.entryDate,
        preview: line.length > 90 ? `${line.slice(0, 89).trimEnd()}…` : line,
      };
    });
}
