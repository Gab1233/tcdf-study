import type { SyllabusNode } from './models';
import { tcegoStudyDisplayByNodeId } from '../data/tcego-study-catalog';

export type CatalogPresentation = {
  childrenByParent: Map<string, SyllabusNode[]>;
  nodesById: Map<string, SyllabusNode>;
  labelById: Map<string, string>;
  subjectById: Map<string, SyllabusNode>;
};

export function buildCatalogPresentation(nodes: readonly SyllabusNode[]): CatalogPresentation {
  const orderedNodes = nodes.filter((node) => node.activeForStudy !== false).sort(compareStudyNodeOrder);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const childrenByParent = new Map<string, SyllabusNode[]>();
  for (const node of orderedNodes) {
    if (!node.parentId) continue;
    const children = childrenByParent.get(node.parentId) ?? [];
    children.push(node);
    childrenByParent.set(node.parentId, children);
  }
  const labelById = new Map<string, string>();
  const subjectById = new Map<string, SyllabusNode>();
  const sections = orderedNodes.filter((node) => node.kind === 'SECTION');
  let subjectNumber = 0;
  for (const section of sections) {
    for (const subject of childrenByParent.get(section.id) ?? []) {
      if (subject.kind !== 'SUBJECT') continue;
      subjectNumber += 1;
      labelById.set(subject.id, subject.originalReference || String(subjectNumber));
      subjectById.set(subject.id, subject);
      numberChildren(subject, String(subjectNumber), childrenByParent, labelById, subjectById);
    }
  }
  // Historical aggregates retain their identity and context, without entering
  // active numbering or being mistaken for one of the independent children.
  for (const node of nodes) {
    if (node.activeForStudy !== false) continue;
    labelById.set(node.id, 'Registro anterior');
    let ancestor: SyllabusNode | undefined = node;
    const seen = new Set<string>();
    while (ancestor && ancestor.kind !== 'SUBJECT' && !seen.has(ancestor.id)) {
      seen.add(ancestor.id);
      ancestor = ancestor.parentId ? nodesById.get(ancestor.parentId) : undefined;
    }
    if (ancestor?.kind === 'SUBJECT') subjectById.set(node.id, ancestor);
  }
  for (const node of orderedNodes) {
    const display = tcegoStudyDisplayByNodeId[node.id];
    if (display) labelById.set(node.id, display.label);
  }
  return { childrenByParent, nodesById, labelById, subjectById };
}

export function compareStudyNodeOrder(left: SyllabusNode, right: SyllabusNode): number {
  const leftPath = tcegoStudyDisplayByNodeId[left.id]?.orderPath ?? left.orderPath;
  const rightPath = tcegoStudyDisplayByNodeId[right.id]?.orderPath ?? right.orderPath;
  return leftPath.localeCompare(rightPath, undefined, { numeric: true }) || left.stableKey.localeCompare(right.stableKey);
}

export function studyNodeTitle(node: SyllabusNode): string {
  return node.activeForStudy === false ? node.canonicalText : tcegoStudyDisplayByNodeId[node.id]?.text ?? node.canonicalText;
}

function numberChildren(parent: SyllabusNode, prefix: string, children: Map<string, SyllabusNode[]>, labels: Map<string, string>, subjects: Map<string, SyllabusNode>) {
  (children.get(parent.id) ?? []).forEach((child, index) => {
    const editorial = `${prefix}.${index + 1}`;
    labels.set(child.id, child.originalReference || editorial);
    subjects.set(child.id, subjects.get(parent.id) ?? parent);
    numberChildren(child, editorial, children, labels, subjects);
  });
}

export function displayCatalogLabel(node: SyllabusNode, presentation: CatalogPresentation) {
  return presentation.labelById.get(node.id) ?? node.originalReference ?? '';
}

export function displayCatalogPath(node: SyllabusNode, presentation: CatalogPresentation) {
  const path = [studyNodeTitle(node)];
  let parent = node.parentId ? presentation.nodesById.get(node.parentId) : undefined;
  while (parent && parent.kind !== 'SECTION') {
    path.unshift(studyNodeTitle(parent));
    parent = parent.parentId ? presentation.nodesById.get(parent.parentId) : undefined;
  }
  return path.join(' › ');
}

export const difficultyLabels = ['Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta'] as const;
export const volumeLabels = ['Muito pequeno', 'Pequeno', 'Médio', 'Grande', 'Muito grande'] as const;
export function ratingCategory(value: number | null, labels: readonly string[]) { return value === null ? 'Não definido' : labels[Math.min(5, Math.max(1, Math.floor(value + .5))) - 1]; }
