import type { SyllabusNode } from './models';

/** Editorial source division. Study configuration resolves its key to a persisted catalogue node. */
export type ReadingEntry = {
  key: string;
  text: string;
  displayText?: string;
  description?: string;
  children: ReadingEntry[];
  sourceNodeIds: string[];
};

type ReadingSpec = { start: string; displayText?: string; descriptionAfterTitle?: boolean; children?: ReadingSpec[] };
type SourceRange = { start: number; end: number; id: string };
const starts = (...values: string[]): ReadingSpec[] => values.map((start) => ({ start }));
const prefix = 'official-notice:tcego:a01:edital-01-2026/section:especificos-a01/subject:';

// Deliberately curated boundaries for these seven subjects, not a punctuation parser.
// Every title, description and child remains an unchanged span of the source.
const curated: Record<string, ReadingSpec[]> = {
  'official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional': [
    {
      start: 'Constituição da República Federativa do Brasil de 1988:',
      children: starts(
        'Administração Pública;',
        'fiscalização contábil, financeira, orçamentária, operacional e patrimonial;',
        'controle interno e controle externo.',
      ),
    },
    { start: 'Constituição do Estado de Goiás:', descriptionAfterTitle: true },
    ...starts(
      'Lei Orgânica do Tribunal de Contas do Estado de Goiás',
      'Regimento Interno do Tribunal de Contas do Estado de Goiás',
      'Plano de Cargos, Carreiras e Remuneração dos Servidores do Tribunal de Contas do Estado de Goiás',
      'Regime Jurídico dos Servidores Públicos Civis do Estado de Goiás',
      'Código de Ética dos Servidores do Tribunal de Contas do Estado de Goiás.',
    ),
    {
      start: 'Políticas institucionais do Tribunal de Contas do Estado de Goiás e resoluções normativas relacionadas à organização, ao funcionamento e à gestão institucional do Tribunal',
      displayText: 'Políticas institucionais do Tribunal de Contas do Estado de Goiás e resoluções normativas relacionadas à organização, ao funcionamento e à gestão institucional do Tribunal',
      children: [
        { start: '(Resolução Administrativa nº 14/2025,', displayText: 'Resolução Administrativa nº 14/2025, que define a estrutura organizacional com as respectivas competências.' },
        ...starts(
          'Resolução Administrativa nº 17/2024,',
          'Resolução Normativa nº 5/2024',
          'Resolução Administrativa nº 24/2024,',
          'Resolução Administrativa nº 5/2024,',
          'Resolução Administrativa nº 19/2024,',
          'Resolução Administrativa nº 15/2024,',
        ),
      ],
    },
  ],
  [`${prefix}nocoes-de-administracao-publica`]: [
    { start: 'Características básicas das organizações formais modernas:', descriptionAfterTitle: true },
    { start: 'Processo organizacional:', descriptionAfterTitle: true },
    { start: 'Princípios Básicos da Administração Pública.' },
    {
      start: 'Gestão da Qualidade:',
      children: starts(
        'excelência nos serviços públicos;',
        'simplificação, racionalização e avaliação dos serviços prestados aos usuários de serviços públicos',
        'ferramentas de análise para gestão e planejamento estratégico, tático e operacional;',
        'Balanced scorecard;', 'gestão de projetos;', 'gestão de processos;',
        'metodologias de avaliação de desempenho;', 'governança e governabilidade;',
        'transparência e acesso à informação;', 'indicadores de gestão;',
        'gestão por competências;', 'processo decisório;', 'gestão de conflitos;', 'Administração gerencial.',
      ),
    },
    { start: 'Gestão pública eficiente, eficaz e efetiva.' },
    { start: 'Convergências e diferenças entre a gestão pública e a gestão privada.' },
  ],
  [`${prefix}contabilidade-aplicada-ao-setor-publico`]: [
    {
      start: 'Normas Brasileiras de Contabilidade Aplicadas ao Setor Público – NBC TSP:',
      children: [
        { start: 'NBC TSP Estrutura Conceitual;', displayText: 'NBC TSP Estrutura Conceitual' },
        { start: 'NBC TSP 01 a 04,', displayText: 'NBC TSP 01 a 04' },
        { start: '06 a 13,', displayText: 'NBC TSP 06 a 13' },
        { start: '15,', displayText: 'NBC TSP 15' },
        { start: '23,', displayText: 'NBC TSP 23' },
        { start: '25 e', displayText: 'NBC TSP 25' },
        { start: '34.', displayText: 'NBC TSP 34' },
      ],
    },
    {
      start: 'Manual de Contabilidade Aplicada ao Setor Público – MCASP, 11ª edição:',
      children: starts(
        'Parte I – Procedimentos Contábeis Orçamentários;',
        'Parte II – Procedimentos Contábeis Patrimoniais;',
        'Parte IV – Plano de Contas Aplicado ao Setor Público;',
        'Parte V – Demonstrações Contábeis Aplicadas ao Setor Público.',
      ),
    },
    ...starts('Plano de Contas Aplicado ao Setor Público.', 'Lei nº 4.320/1964 e alterações.', 'Prestação de Contas ao Tribunal de Contas.'),
  ],
  [`${prefix}administracao-geral`]: starts(
    'Teorias da Administração e evolução das escolas administrativas;', 'metáforas organizacionais;',
    'funções do administrador;', 'tipos de organização e estrutura organizacional;',
    'Processo decisório e tipos de decisão.', 'Organização Racional do Trabalho;', 'Eficiência e Eficácia;',
    'Divisão do trabalho e especialização;', 'Ambientes organizacionais;', 'Organizações formais e informais;',
    'Centralização e Descentralização;', 'Departamentalização;', 'Visão sistêmica;', 'Noções básicas de Gerenciamento de Projetos.',
  ),
  [`${prefix}administracao-estrategica`]: [
    {
      start: 'Planejamento Estratégico:',
      children: starts('definição de missão, visão e valores;', 'diagnóstico do ambiente externo e interno;', 'formulação, implementação e controle da estratégia;'),
    },
    {
      start: 'Ferramentas de diagnóstico:',
      children: starts('análise SWOT,', 'cinco forças competitivas,', 'Visão-Baseada em Recursos (RBV);'),
    },
    ...starts('Business Model Canvas;', 'Escolas do Planejamento Estratégico;', 'Balanced Scorecard (BSC).', 'Cadeia de Valor.'),
  ],
  [`${prefix}comportamento-organizacional`]: starts(
    'Fundamentos de Comportamento Organizacional e Individual;', 'valores, atitudes e satisfação no trabalho,',
    'Personalidade, emoções e motivação,', 'equipes de trabalho;', 'Liderança;', 'Conflito e Negociação;',
    'Desenvolvimento Organizacional;', 'Comunicação Organizacional;', 'Clima e Cultura Organizacional.',
  ),
  [`${prefix}gestao-de-pessoas`]: [
    ...starts('Departamento pessoal e rotinas administrativas;', 'Recrutamento, seleção e integração;',
      'Treinamento, Capacitação e Desenvolvimento;', 'Gestão e Avaliação de Desempenho;', 'Remuneração e Benefícios;'),
    {
      start: 'Gestão Estratégica de Recursos Humanos:',
      children: starts('planejamento;', 'retenção de talentos;', 'plano de carreira;'),
    },
    ...starts('Gestão do Conhecimento;', 'Gestão por Competências;', 'Clima e Cultura Organizacional;',
      'Qualidade de Vida no Trabalho;', 'Diversidade, inclusão e acessibilidade;', 'Aprendizagem Organizacional;',
      'Gestão da Informação;', 'Trabalho em equipe;', 'teletrabalho e trabalho híbrido.',
      'Legislação aplicável ao servidor público estadual (Lei Estadual nº 20.756/2020).'),
  ],
};

const normalizeSpaces = (value: string) => value.replace(/\s+/g, ' ').trim();

export function normalizeReadingSearch(value: string): string {
  return normalizeSpaces(value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'));
}

/** A matching heading keeps its complete branch; a matching child keeps its ancestors. */
export function filterReadingEntries(entries: readonly ReadingEntry[], query: string): ReadingEntry[] {
  const search = normalizeReadingSearch(query);
  if (!search) return [...entries];
  return entries.flatMap((entry) => {
    if (normalizeReadingSearch(`${entry.text} ${entry.displayText ?? ''} ${entry.description ?? ''}`).includes(search)) return [entry];
    const children = filterReadingEntries(entry.children, search);
    return children.length ? [{ ...entry, children }] : [];
  });
}

export function buildNoticeReadingOutline(nodes: readonly SyllabusNode[]): Map<string, ReadingEntry[]> {
  // Keep the original spans as the reading source. The additive study units have
  // their own identities, but must not be appended to the source text a second time.
  const ordered = nodes.filter((node) => !node.stableKey.includes('/reading-unit:')).sort((a, b) => a.orderPath.localeCompare(b.orderPath, undefined, { numeric: true }) || a.stableKey.localeCompare(b.stableKey));
  const childrenByParent = new Map<string, SyllabusNode[]>();
  for (const node of ordered) {
    if (!node.parentId) continue;
    const siblings = childrenByParent.get(node.parentId) ?? [];
    siblings.push(node);
    childrenByParent.set(node.parentId, siblings);
  }
  const originalEntry = (node: SyllabusNode): ReadingEntry => ({
    key: `reading:node:${node.id}`, text: node.canonicalText, sourceNodeIds: [node.id],
    children: (childrenByParent.get(node.id) ?? []).map(originalEntry),
  });
  const result = new Map<string, ReadingEntry[]>();
  for (const subject of ordered.filter((node) => node.kind === 'SUBJECT')) {
    const sourceNodes = childrenByParent.get(subject.id) ?? [];
    const fallback = sourceNodes.map(originalEntry);
    const specs = curated[subject.stableKey];
    if (!specs || sourceNodes.some((node) => childrenByParent.has(node.id))) {
      result.set(subject.id, fallback);
      continue;
    }
    // A revised/incomplete remote source must never lose text to an outdated outline.
    const ranges = locateSourceNodes(subject.rawSourceText, sourceNodes);
    const entries = ranges && buildEntries(subject.rawSourceText, specs, ranges, `reading:${subject.stableKey}`, 0, subject.rawSourceText.length);
    result.set(subject.id, entries && normalizeSpaces(readingText(entries)) === normalizeSpaces(subject.rawSourceText) ? entries : fallback);
  }
  return result;
}

function locateSourceNodes(source: string, nodes: readonly SyllabusNode[]): SourceRange[] | null {
  const ranges: SourceRange[] = [];
  let cursor = 0;
  for (const node of nodes) {
    const start = source.indexOf(node.rawSourceText, cursor);
    if (start < 0 || source.slice(cursor, start).trim()) return null;
    const end = start + node.rawSourceText.length;
    ranges.push({ start, end, id: node.id });
    cursor = end;
  }
  return source.slice(cursor).trim() ? null : ranges;
}

function buildEntries(source: string, specs: readonly ReadingSpec[], ranges: readonly SourceRange[], prefixKey: string, start: number, end: number): ReadingEntry[] | null {
  const positions: number[] = [];
  let cursor = start;
  for (const spec of specs) {
    const position = source.indexOf(spec.start, cursor);
    if (position < 0 || position + spec.start.length > end) return null;
    positions.push(position);
    cursor = position + spec.start.length;
  }
  const entries: ReadingEntry[] = [];
  for (let index = 0; index < specs.length; index += 1) {
    const spec = specs[index];
    const entryStart = positions[index];
    const entryEnd = positions[index + 1] ?? end;
    const key = `${prefixKey}:${index + 1}`;
    let text = source.slice(entryStart, entryEnd).trim();
    let description: string | undefined;
    let children: ReadingEntry[] = [];
    if (spec.children?.length) {
      const childStart = source.indexOf(spec.children[0].start, entryStart + spec.start.length);
      if (childStart < 0 || childStart >= entryEnd) return null;
      const childEntries = buildEntries(source, spec.children, ranges, key, childStart, entryEnd);
      if (!childEntries) return null;
      text = source.slice(entryStart, childStart).trim();
      children = childEntries;
    } else if (spec.descriptionAfterTitle) {
      text = source.slice(entryStart, entryStart + spec.start.length).trim();
      description = source.slice(entryStart + spec.start.length, entryEnd).trim();
    }
    entries.push({ key, text, ...(spec.displayText ? { displayText: spec.displayText } : {}), ...(description ? { description } : {}), children,
      sourceNodeIds: ranges.filter((range) => range.start < entryEnd && range.end > entryStart).map((range) => range.id),
    });
  }
  return entries;
}

function readingText(entries: readonly ReadingEntry[]): string {
  return entries.map((entry) => [entry.text, entry.description ?? '', readingText(entry.children)].filter(Boolean).join(' ')).join(' ');
}
