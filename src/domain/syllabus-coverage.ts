import type { DeclaredMasteryLevel, StudyPlanItem, SyllabusNode } from './models';

export type CoverageLevel = 'SUBJECT' | 'TOPIC' | 'SUBTOPIC';
export type LevelCount = Record<CoverageLevel, { started: number; total: number }>;
export type MasteryBucket = 'UNASSESSED' | DeclaredMasteryLevel;

export function calculateSyllabusCoverage(nodes: readonly SyllabusNode[], items: readonly StudyPlanItem[]) {
  const eligible = nodes.filter((node) => node.kind !== 'SECTION' && node.activeForStudy !== false);
  const itemByNode = new Map(items.map((item) => [item.syllabusNodeId, item]));
  const byLevel: LevelCount = {
    SUBJECT: { started: 0, total: 0 }, TOPIC: { started: 0, total: 0 }, SUBTOPIC: { started: 0, total: 0 },
  };
  for (const node of eligible) {
    const level = node.kind as CoverageLevel;
    byLevel[level].total += 1;
    if (itemByNode.get(node.id)?.currentStudyState !== undefined && itemByNode.get(node.id)?.currentStudyState !== 'NOT_STARTED') byLevel[level].started += 1;
  }
  const started = Object.values(byLevel).reduce((sum, value) => sum + value.started, 0);
  return { started, total: eligible.length, percent: eligible.length ? started / eligible.length * 100 : null, byLevel };
}

export function calculateDeclaredMastery(nodes: readonly SyllabusNode[], items: readonly StudyPlanItem[]) {
  const contentNodes = nodes.filter((node) => node.kind !== 'SECTION' && node.activeForStudy !== false);
  const parentIds = new Set(contentNodes.map((node) => node.parentId).filter(Boolean));
  const mostSpecific = contentNodes.filter((node) => !parentIds.has(node.id));
  const itemByNode = new Map(items.map((item) => [item.syllabusNodeId, item]));
  const counts: Record<MasteryBucket, number> = { UNASSESSED: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const node of mostSpecific) counts[itemByNode.get(node.id)?.declaredMasteryLevel ?? 'UNASSESSED'] += 1;
  return { total: mostSpecific.length, counts };
}
