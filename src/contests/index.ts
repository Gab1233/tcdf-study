// Pacote do concurso ativo (src/contests/<id>/), já organizado para as telas.
// Trocar de concurso = trocar os dois imports abaixo.
import contestJson from './confef-412-2026/contest.json';
import editalJson from './confef-412-2026/edital.json';

export interface EditalItem {
  ref: string;
  /** Número como no edital, sem o prefixo da matéria (ex.: "1.2"). */
  n: string;
  text: string;
  topicRef: string;
}

export interface EditalTopic {
  ref: string;
  n: string;
  name: string;
  materiaRef: string;
  items: EditalItem[];
}

/** Matéria do edital, no bloco das frentes que a estudam. */
export interface Materia {
  ref: string;
  nome: string;
  bloco: string;
  topics: EditalTopic[];
}

export interface Bloco {
  id: string;
  nome: string;
  /** Rótulo curto para botões (ex.: "Básicos"). */
  curto: string;
  /** Rótulo para botões lado a lado, que cabe na tela do celular (ex.: "Complem."). */
  aba: string;
  itens: number;
  minimoLiquido: number;
  alvo: number;
}

export interface Frente {
  id: string;
  nome: string;
  curto: string;
  bloco: string;
  /** Como aparece no seletor de matéria (ex.: "RLM — Raciocínio Lógico e Matemática"). */
  label: string;
  topics: EditalTopic[];
  /** Folga em que a frente é estudada. */
  dia: Variant;
  minutosFolga: number;
  /** Minutos extras na folga do outro dia (a "ponte"), quando houver. */
  minutosPonte: number;
  /** Matriz de prioridade do plano: itens estimados na prova (não é distribuição oficial) e IPE. */
  ipe: { itens: number; volume: number; dificuldade: number; valor: number };
}

export type Variant = 'A' | 'B';

/** Um item do roteiro do plantão (janela do dia, frentes, minutos). */
export interface PlantaoItem {
  janela: string;
  minutos: number;
  frentes: string[];
  tarefa: string;
}

export interface Fase {
  inicio: string;
  fim: string;
  nome: string;
  entrega: string;
  questoes: {
    ineditas: number;
    repetidas: number;
    liquidos: number;
    acerto: number;
    aproveitamento: number;
  };
}

export interface FaixaAcuracia {
  ate: number;
  acao: string;
}

export interface CriterioDiscursiva {
  id: string;
  sigla: string;
  nome: string;
  peso: number;
}

export interface Discursiva {
  pontos: number;
  minimo: number;
  seguranca: number;
  alvo: number[];
  liberada: boolean;
  linhas: number[];
  escala: number[];
  divisor: number;
  criterios: CriterioDiscursiva[];
}

export interface Contest {
  id: string;
  nome: string;
  /** Ex.: "412 Controlador". */
  cargo: string;
  /** Ex.: "Edital nº 1, de 1º de dezembro de 2026". */
  edital: string;
  /** Ex.: "Instituto Quadrix". */
  banca: string;
  /** De onde vem cada número do pacote (plano, metas, orçamento, trajetória). */
  fontes: Record<string, string>;
  blocos: Bloco[];
  frentes: Frente[];
  materias: Materia[];
  objetiva: { itens: number; minimoLiquido: number; alvo: number; superacao: number[] };
  discursiva: Discursiva;
  reviewIntervals: number[];
  faixasAcuracia: FaixaAcuracia[];
  datas: {
    inicioPlano: string;
    fimInscricao: string;
    pagamento: string;
    locaisDeProva: string;
    prova: string;
  };
  ciclo: {
    descricao: string;
    minutosFolga: number;
    minutosPlantao: number;
    plantoes: Record<Variant, PlantaoItem[]>;
  };
  fases: Fase[];
  /** Meta de questões inéditas por dia (PDF de metas). */
  metaDiaria: { folga: number; plantao: number };
  questoesTotais: { ineditas: number; repetidas: number; liquidos: number };
  /** Envelope de horas do plano inteiro, em minutos. */
  orcamento: {
    blocos: Record<string, number>;
    foraDosBlocos: { nome: string; minutos: number }[];
    total: number;
  };
  /** Pontos líquidos de referência por data (marco competitivo e excelência). */
  trajetoria: { marcoCompetitivo: [string, number][]; excelencia: [string, number][] };
  frente(id: string): Frente | undefined;
  topic(ref: string): EditalTopic | undefined;
  item(ref: string): EditalItem | undefined;
  frenteOfTopic(ref: string): Frente | undefined;
}

type ContestJson = typeof contestJson;
type EditalJson = typeof editalJson;

const numberOf = (ref: string) => ref.split('/')[1] ?? ref;
const isAcronym = (s: string) => /^[A-ZÀ-Ý]{2,5}$/.test(s);
const shortBloco = (nome: string) => {
  const rest = nome.replace(/^Conhecimentos\s+/i, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
};

/** Até 11 letras cabem em três botões lado a lado num celular de 360 pontos; o resto abrevia. */
export const tabLabel = (curto: string) => (curto.length > 11 ? `${curto.slice(0, 7)}.` : curto);

function buildContest(c: ContestJson, e: EditalJson): Contest {
  const topics: EditalTopic[] = e.materias.flatMap((m) =>
    m.topicos.map((t) => ({
      ref: t.ref,
      n: numberOf(t.ref),
      name: t.nome,
      materiaRef: m.ref,
      items: t.itens.map((i) => ({
        ref: i.ref,
        n: numberOf(i.ref),
        text: i.texto,
        topicRef: t.ref,
      })),
    })),
  );
  const topicByRef = new Map(topics.map((t) => [t.ref, t]));
  const itemByRef = new Map(topics.flatMap((t) => t.items.map((i) => [i.ref, i] as const)));

  const frentes: Frente[] = c.frentes.map((f) => ({
    id: f.id,
    nome: f.nome,
    curto: f.curto,
    bloco: f.bloco,
    label: isAcronym(f.curto) ? `${f.curto} — ${f.nome}` : f.nome,
    topics: f.edital.flatMap((ref) =>
      ref.includes('/') ? [topicByRef.get(ref)!] : topics.filter((t) => t.materiaRef === ref),
    ),
    dia: f.dia as Variant,
    minutosFolga: f.minutosFolga,
    minutosPonte: ('minutosPonteB' in f ? f.minutosPonteB : 0) ?? 0,
    ipe: f.ipe,
  }));
  const frenteByTopic = new Map(frentes.flatMap((f) => f.topics.map((t) => [t.ref, f] as const)));
  const materias: Materia[] = e.materias.map((m) => {
    const own = topics.filter((t) => t.materiaRef === m.ref);
    return {
      ref: m.ref,
      nome: m.nome,
      bloco: frenteByTopic.get(own[0]?.ref ?? '')?.bloco ?? '',
      topics: own,
    };
  });

  const d = c.pontuacao.discursiva;
  return {
    id: c.id,
    nome: c.nome,
    cargo: c.cargo,
    edital: c.edital,
    banca: c.banca,
    fontes: c.fontes,
    materias,
    blocos: c.pontuacao.blocos.map((b) => ({
      id: b.id,
      nome: b.nome,
      curto: shortBloco(b.nome),
      aba: tabLabel(shortBloco(b.nome)),
      itens: b.itens,
      minimoLiquido: b.minimoLiquido,
      alvo: b.alvo,
    })),
    frentes,
    objetiva: c.pontuacao.objetiva,
    discursiva: {
      pontos: d.pontos,
      minimo: d.minimo,
      seguranca: d.seguranca,
      alvo: d.alvo,
      liberada: d.liberada,
      linhas: d.linhas,
      escala: d.escala,
      divisor: d.divisor,
      criterios: d.criterios,
    },
    reviewIntervals: c.revisoes.intervalosDias,
    faixasAcuracia: c.questoes.faixasAcuracia,
    datas: {
      inicioPlano: c.datas.inicioPlano,
      fimInscricao: c.datas.fimInscricao,
      pagamento: c.datas.pagamento,
      locaisDeProva: c.datas.locaisDeProva,
      prova: c.datas.prova,
    },
    ciclo: {
      descricao: c.ciclo.descricao,
      minutosFolga: c.ciclo.minutosFolga,
      minutosPlantao: c.ciclo.minutosPlantao,
      plantoes: c.ciclo.plantoes,
    },
    fases: c.fases,
    metaDiaria: c.questoes.metaDiaria,
    questoesTotais: c.questoes.totais,
    orcamento: {
      blocos: c.orcamento.blocos,
      foraDosBlocos: c.orcamento.foraDosBlocos,
      total: c.orcamento.total,
    },
    trajetoria: {
      marcoCompetitivo: c.trajetoria.marcoCompetitivo as [string, number][],
      excelencia: c.trajetoria.excelencia as [string, number][],
    },
    frente: (id) => frentes.find((f) => f.id === id),
    topic: (ref) => topicByRef.get(ref),
    item: (ref) => itemByRef.get(ref),
    frenteOfTopic: (ref) => frenteByTopic.get(ref),
  };
}

export const activeContest = buildContest(contestJson, editalJson);
