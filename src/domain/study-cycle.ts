import type { ISOInstant, StudyCycle, StudyPlanItem, SyllabusNode, UUID } from './models';

export type TodayStudyCycleFilter = StudyCycle | 'ALL';
export type EffectiveStudyCycleSource = 'ITEM' | 'ANCESTOR' | 'CANONICAL_SUBJECT' | 'NONE';

export type EffectiveStudyCycle = {
  cycle: StudyCycle | null;
  source: EffectiveStudyCycleSource;
};

const NOTICE_PREFIX = 'official-notice:tcdf:analista:v2';

/** The project's user-defined, canonical study-cycle distribution. */
export const CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY: Readonly<Record<string, StudyCycle>> = {
  [`${NOTICE_PREFIX}/section:15.1.1/subject:lingua-portuguesa`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.1/subject:lei-organica-do-distrito-federal`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.1/subject:conhecimentos-do-distrito-federal-e-politica-para-mulheres`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.1/subject:nocoes-de-primeiros-socorros`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.1/subject:raciocinio-logico-e-matematica-financeira`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:lei-organica-do-tcdf-e-regimento-interno`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:direito-constitucional`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:direito-previdenciario`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:nocoes-de-direito-civil`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:nocoes-de-direito-tributario`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.2/subject:analise-de-dados-nocoes-de-estatistica-e-inteligencia-artificial`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.3/subject:direito-administrativo`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.3/subject:administracao-financeira-e-orcamentaria`]: 'A',
  [`${NOTICE_PREFIX}/section:15.1.3/subject:administracao-geral-e-publica`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.3/subject:regime-juridico-dos-servidores-publicos-civis-do-distrito-federal`]: 'B',
  [`${NOTICE_PREFIX}/section:15.1.3/subject:gestao-de-contratos`]: 'B',
};

export function resolveEffectiveStudyCycle(
  item: StudyPlanItem,
  items: readonly StudyPlanItem[],
  nodes: readonly SyllabusNode[],
): EffectiveStudyCycle {
  if (item.studyCycle) return { cycle: item.studyCycle, source: 'ITEM' };

  const itemsByNodeId = new Map(items.map((candidate) => [candidate.syllabusNodeId, candidate]));
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  let node = nodesById.get(item.syllabusNodeId);
  let subject: SyllabusNode | null = node?.kind === 'SUBJECT' ? node : null;

  while (node?.parentId) {
    node = nodesById.get(node.parentId);
    if (!node) break;
    if (node.kind === 'SUBJECT') subject = node;
    const ancestorCycle = itemsByNodeId.get(node.id)?.studyCycle;
    if (ancestorCycle) return { cycle: ancestorCycle, source: 'ANCESTOR' };
  }

  const canonicalCycle = subject && CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY[subject.stableKey];
  return canonicalCycle
    ? { cycle: canonicalCycle, source: 'CANONICAL_SUBJECT' }
    : { cycle: null, source: 'NONE' };
}

export function filterPlanItemsForStudyCycle(
  items: readonly StudyPlanItem[],
  nodes: readonly SyllabusNode[],
  filter: TodayStudyCycleFilter,
) {
  return items.filter((item) => item.includedInPlan && (
    filter === 'ALL' || resolveEffectiveStudyCycle(item, items, nodes).cycle === filter
  ));
}

export function countStudyFronts(items: readonly StudyPlanItem[], nodes: readonly SyllabusNode[]) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const subjectIds = new Set<string>();
  for (const item of items) {
    let node = nodesById.get(item.syllabusNodeId);
    while (node && node.kind !== 'SUBJECT') node = node.parentId ? nodesById.get(node.parentId) : undefined;
    if (node) subjectIds.add(node.id);
  }
  return subjectIds.size;
}

export function todayStudyCyclePreferenceKey(userId: string) {
  return `tcdf-study:${userId}:today-study-cycle`;
}

export function isTodayStudyCycleFilter(value: string | null): value is TodayStudyCycleFilter {
  return value === 'A' || value === 'B' || value === 'ALL';
}

export type CanonicalSubjectBootstrapItem = Omit<StudyPlanItem, 'id'>;

/** Builds only missing persisted SUBJECT items; persistence remains the repository's responsibility. */
export function buildCanonicalSubjectBootstrapItems(
  studyPlanId: UUID,
  officialNoticeId: UUID,
  existingItems: readonly Pick<StudyPlanItem, 'syllabusNodeId'>[],
  nodes: readonly Pick<SyllabusNode, 'id' | 'kind' | 'stableKey'>[],
  recordedAt: ISOInstant,
): CanonicalSubjectBootstrapItem[] {
  const existingNodeIds = new Set(existingItems.map((item) => item.syllabusNodeId));
  const canonicalKeys = new Set(Object.keys(CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY));
  return nodes
    .filter((node) => node.kind === 'SUBJECT' && canonicalKeys.has(node.stableKey) && !existingNodeIds.has(node.id))
    .map((node) => ({
      studyPlanId,
      officialNoticeId,
      syllabusNodeId: node.id,
      difficulty: null,
      volume: null,
      topicPriority: null,
      studyCycle: null,
      currentStudyState: 'NOT_STARTED',
      declaredMasteryLevel: null,
      includedInPlan: true,
      provenance: {
        kind: 'USER_STRATEGY',
        sourceEntityId: null,
        sourceField: 'canonical_subject_plan_bootstrap',
        methodologyVersion: null,
        recordedAt,
      },
    }));
}
