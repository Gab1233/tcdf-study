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

export interface Bloco {
  id: string;
  nome: string;
  /** Rótulo curto para botões (ex.: "Básicos"). */
  curto: string;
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
  blocos: Bloco[];
  frentes: Frente[];
  objetiva: { itens: number; minimoLiquido: number; alvo: number };
  discursiva: Discursiva;
  reviewIntervals: number[];
  faixasAcuracia: FaixaAcuracia[];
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

export function buildContest(c: ContestJson, e: EditalJson): Contest {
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
  }));
  const frenteByTopic = new Map(frentes.flatMap((f) => f.topics.map((t) => [t.ref, f] as const)));

  const d = c.pontuacao.discursiva;
  return {
    id: c.id,
    nome: c.nome,
    blocos: c.pontuacao.blocos.map((b) => ({
      id: b.id,
      nome: b.nome,
      curto: shortBloco(b.nome),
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
    frente: (id) => frentes.find((f) => f.id === id),
    topic: (ref) => topicByRef.get(ref),
    item: (ref) => itemByRef.get(ref),
    frenteOfTopic: (ref) => frenteByTopic.get(ref),
  };
}

export const activeContest = buildContest(contestJson, editalJson);
