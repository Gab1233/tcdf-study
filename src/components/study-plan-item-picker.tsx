import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { palette } from '@/constants/design';
import type { StudyPlanItem, SyllabusNode } from '@/domain/models';
import { buildCatalogPresentation, compareStudyNodeOrder, displayCatalogLabel, studyNodeTitle } from '@/domain/catalog-presentation';

type SubjectGroup = { subject: SyllabusNode; entries: { item: StudyPlanItem; node: SyllabusNode }[] };

export function availableStudyPlanItems(items: readonly StudyPlanItem[], nodes: readonly SyllabusNode[], preservedItemId?: string | null): StudyPlanItem[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  return items.filter((item) => {
    const node = nodesById.get(item.syllabusNodeId);
    return Boolean(node && ((item.includedInPlan && node.activeForStudy !== false) || item.id === preservedItemId));
  });
}

export function groupAvailableItemsBySubject(items: readonly StudyPlanItem[], nodes: readonly SyllabusNode[], preservedItemId?: string | null): SubjectGroup[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const groups = new Map<string, SubjectGroup>();

  for (const item of availableStudyPlanItems(items, nodes, preservedItemId)) {
    const itemNode = nodesById.get(item.syllabusNodeId);
    if (!itemNode) continue;
    let subject: SyllabusNode | undefined = itemNode;
    while (subject && subject.kind !== 'SUBJECT') subject = subject.parentId ? nodesById.get(subject.parentId) : undefined;
    if (!subject) continue;
    const group = groups.get(subject.id) ?? { subject, entries: [] };
    group.entries.push({ item, node: itemNode });
    groups.set(subject.id, group);
  }

  return [...groups.values()]
    .sort((left, right) => compareStudyNodeOrder(left.subject, right.subject))
    .map((group) => ({
      ...group,
      entries: group.entries.sort((left, right) => compareStudyNodeOrder(left.node, right.node)),
    }));
}

export function StudyPlanItemPicker({ allowEmpty = false, items, label, nodes, onChange, preservedItemId, value }: {
  allowEmpty?: boolean;
  items: readonly StudyPlanItem[];
  label: string;
  nodes: readonly SyllabusNode[];
  onChange: (itemId: string) => void;
  /** Only the original item of an existing record/block may remain selectable. */
  preservedItemId?: string | null;
  value: string;
}) {
  const groups = useMemo(() => groupAvailableItemsBySubject(items, nodes, preservedItemId), [items, nodes, preservedItemId]);
  const presentation = useMemo(() => buildCatalogPresentation(nodes), [nodes]);
  const selectedGroup = groups.find((group) => group.entries.some(({ item }) => item.id === value));
  const activeGroup = selectedGroup ?? groups[0];
  const fallbackItemId = activeGroup?.entries[0]?.item.id ?? '';

  useEffect(() => {
    if (allowEmpty && !value) return;
    // A refreshed catalogue can arrive after the snapshot; do not erase a
    // stored identity while its node is still unavailable locally.
    if (value && items.some((item) => item.id === value && !presentation.nodesById.has(item.syllabusNodeId))) return;
    if (!selectedGroup && value !== fallbackItemId) onChange(fallbackItemId);
  }, [allowEmpty, fallbackItemId, items, onChange, presentation, selectedGroup, value]);

  if (!activeGroup) return null;
  return <View>
    <Text style={styles.label}>Disciplina</Text>
    <View style={styles.options}>{groups.map((group) => <Choice key={group.subject.id} label={`${displayCatalogLabel(group.subject,presentation)} · ${studyNodeTitle(group.subject)}`} selected={activeGroup.subject.id === group.subject.id} onPress={() => { if (group.subject.id !== activeGroup.subject.id || !value) onChange(group.entries[0].item.id); }} />)}</View>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.options}>{activeGroup.entries.map(({ item, node }) => <Choice key={item.id} label={`${displayCatalogLabel(node,presentation)} · ${contentLabel(node, activeGroup.subject, nodes)}${node.activeForStudy === false || !item.includedInPlan ? ' (vínculo histórico preservado)' : ''}`} selected={value === item.id} onPress={() => onChange(item.id)} />)}</View>
  </View>;
}

function contentLabel(node: SyllabusNode, subject: SyllabusNode, nodes: readonly SyllabusNode[]) {
  if (node.id === subject.id) return 'Disciplina inteira';
  const nodesById = new Map(nodes.map((candidate) => [candidate.id, candidate]));
  const path = [studyNodeTitle(node)];
  let parent = node.parentId ? nodesById.get(node.parentId) : undefined;
  while (parent && parent.id !== subject.id) {
    if (parent.kind !== 'SECTION') path.unshift(studyNodeTitle(parent));
    parent = parent.parentId ? nodesById.get(parent.parentId) : undefined;
  }
  return path.join(' › ');
}

function Choice({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  label: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 12 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { backgroundColor: '#FAFBFC', borderColor: palette.line, borderRadius: 9, borderWidth: 1, justifyContent: 'center', maxWidth: '100%', flexShrink: 1, minHeight: 44, paddingHorizontal: 14, paddingVertical: 10 },
  choiceSelected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  choiceText: { color: palette.ink, fontSize: 13 },
  choiceTextSelected: { color: palette.primary, fontWeight: '700' },
});
