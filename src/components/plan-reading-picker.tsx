import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { palette } from '@/constants/design';
import { buildCatalogPresentation } from '@/domain/catalog-presentation';
import type { StudyPlanItem, StudyState, SyllabusNode } from '@/domain/models';
import { buildNoticeReadingOutline, filterReadingEntries, normalizeReadingSearch, type ReadingEntry } from '@/domain/notice-reading-outline';

export type PlanReadingSelection = {
  sourceNodeId: string;
  label: string;
  title: string;
  path: string;
  isExcerpt: boolean;
};

type Props = {
  nodes: readonly SyllabusNode[];
  subject: SyllabusNode;
  availableNodes: readonly SyllabusNode[];
  items: ReadonlyMap<string, StudyPlanItem>;
  selectedNodeId: string;
  disabled?: boolean;
  onSelect: (node: SyllabusNode, reading?: PlanReadingSelection) => void;
};

const stateLabels: Record<StudyState, string> = {
  NOT_STARTED: 'Não iniciado', ACQUIRING: 'Em aquisição', CONSOLIDATING: 'Consolidando', MASTERED: 'Dominado',
};

/** Number the whole outline before applying either a cycle or a text filter. */
export function buildPlanReadingPresentation(nodes: readonly SyllabusNode[]) {
  const presentation = buildCatalogPresentation(nodes);
  const outline = buildNoticeReadingOutline(nodes);
  const labels = new Map<string, string>();
  const paths = new Map<string, string>();
  function visit(entries: readonly ReadingEntry[], prefix: string, ancestors: string[]) {
    entries.forEach((entry, index) => {
      const label = `${prefix}.${index + 1}`;
      const path = [...ancestors, entry.displayText ?? entry.text];
      labels.set(entry.key, label);
      paths.set(entry.key, path.join(' › '));
      visit(entry.children, label, path);
    });
  }
  for (const [subjectId, entries] of outline) {
    visit(entries, presentation.labelById.get(subjectId) ?? '', [presentation.nodesById.get(subjectId)?.canonicalText ?? '']);
  }
  return { outline, labels, paths };
}

/** A heading may stay as context, but it never authorizes editing a filtered-out item. */
export function filterPlanReadingEntries(entries: readonly ReadingEntry[], availableIds: ReadonlySet<string>): ReadingEntry[] {
  return entries.flatMap((entry) => {
    const children = filterPlanReadingEntries(entry.children, availableIds);
    return entry.sourceNodeIds.some((id) => availableIds.has(id)) || children.length
      ? [{ ...entry, children }]
      : [];
  });
}

function wholeEntryText(entry: ReadingEntry): string {
  return [entry.text, entry.description ?? '', ...entry.children.map(wholeEntryText)].filter(Boolean).join(' ');
}

export function PlanReadingPicker({ nodes, subject, availableNodes, items, selectedNodeId, disabled = false, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [expandedChoices, setExpandedChoices] = useState<Set<string>>(new Set());
  const reading = useMemo(() => buildPlanReadingPresentation(nodes), [nodes]);
  const availableById = useMemo(() => new Map<string, SyllabusNode>(availableNodes.map((node) => [node.id, node])), [availableNodes]);
  const entries = reading.outline.get(subject.id) ?? [];
  const visibleEntries = filterReadingEntries(filterPlanReadingEntries(entries, new Set(availableById.keys())), query);
  const sourceEntries = new Map<string, ReadingEntry>();
  function remember(source: readonly ReadingEntry[]) {
    for (const entry of source) { sourceEntries.set(entry.key, entry); remember(entry.children); }
  }
  remember(entries);

  function choose(entry: ReadingEntry, node: SyllabusNode) {
    if (disabled) return;
    const fullEntry = sourceEntries.get(entry.key) ?? entry;
    onSelect(node, {
      sourceNodeId: node.id,
      label: reading.labels.get(entry.key) ?? '',
      title: entry.displayText ?? entry.text,
      path: reading.paths.get(entry.key) ?? subject.canonicalText,
      isExcerpt: fullEntry.sourceNodeIds.length !== 1 || normalizeReadingSearch(wholeEntryText(fullEntry)) !== normalizeReadingSearch(node.canonicalText),
    });
  }

  function renderBranch(entry: ReadingEntry, nested = false, parentOwnsAction = false) {
    const sourceNodes = entry.sourceNodeIds.map((id) => availableById.get(id)).filter((node): node is SyllabusNode => Boolean(node));
    const ownsWholeBranch = entry.sourceNodeIds.length === 1 && sourceNodes.length === 1;
    const fullEntry = sourceEntries.get(entry.key) ?? entry;
    const childSources = new Set(fullEntry.children.flatMap((child) => child.sourceNodeIds));
    // Children with distinct source records expose their own actions. Any remaining
    // record belonging to the heading is offered explicitly, never as a bulk edit.
    const actionNodes = parentOwnsAction ? [] : ownsWholeBranch || !fullEntry.children.length
      ? sourceNodes
      : sourceNodes.filter((node) => !childSources.has(node.id));
    const actionNode = actionNodes.length === 1 ? actionNodes[0] : null;
    const isSubset = Boolean(actionNode && (fullEntry.sourceNodeIds.length !== 1 || normalizeReadingSearch(wholeEntryText(fullEntry)) !== normalizeReadingSearch(actionNode.canonicalText)));
    const isGroup = Boolean(entry.children.length || isSubset);
    const choicesOpen = expandedChoices.has(entry.key);
    return <View key={entry.key} style={[styles.branch, nested && styles.nestedBranch]}>
      <View style={styles.heading}>
        <Text style={styles.reference}>{reading.labels.get(entry.key)}</Text>
        <View style={styles.copy}>
          <Text selectable style={[styles.text, Boolean(entry.description || entry.children.length) && styles.title]}>{entry.displayText ?? entry.text}</Text>
          {entry.description && <Text selectable style={styles.description}>{entry.description}</Text>}
        </View>
      </View>
      {entry.children.length > 0 && <View style={styles.children}>{entry.children.map((child) => renderBranch(child, true, parentOwnsAction || ownsWholeBranch))}</View>}
      {actionNode && <View style={styles.actionRow}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedNodeId === actionNode.id, disabled }} aria-pressed={selectedNodeId === actionNode.id}
          accessibilityLabel={`${isGroup ? 'Configurar conjunto' : 'Configurar item'} ${reading.labels.get(entry.key)}`}
          disabled={disabled} onPress={() => choose(entry, actionNode)} style={[styles.action, selectedNodeId === actionNode.id && styles.selected, disabled && styles.disabled]}>
          <Text style={styles.actionText}>{isGroup ? 'Configurar conjunto' : 'Configurar item'}</Text>
        </Pressable>
        <Text style={styles.itemState}>{isGroup ? 'Conjunto' : 'Item'}: {stateLabels[items.get(actionNode.id)?.currentStudyState ?? 'NOT_STARTED']}{items.get(actionNode.id)?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
      </View>}
      {actionNodes.length > 1 && <View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: choicesOpen }} aria-expanded={choicesOpen}
          onPress={() => setExpandedChoices((current) => { const next = new Set(current); if (next.has(entry.key)) next.delete(entry.key); else next.add(entry.key); return next; })} style={styles.action}>
          <Text style={styles.actionText}>{choicesOpen ? 'Recolher itens cadastrados' : `Escolher item cadastrado (${actionNodes.length})`}</Text>
        </Pressable>
        {choicesOpen && <View style={styles.sourceChoices}>
          <Text style={styles.note}>Esta divisão reúne mais de um item. Escolha qual será configurado:</Text>
          {actionNodes.map((node) => <Pressable key={node.id} accessibilityRole="button" accessibilityState={{ selected: selectedNodeId === node.id, disabled }} aria-pressed={selectedNodeId === node.id}
            disabled={disabled} onPress={() => choose(entry, node)} style={[styles.sourceChoice, selectedNodeId === node.id && styles.selected, disabled && styles.disabled]}>
            <Text style={styles.text}>{node.canonicalText}</Text>
            <Text style={styles.itemState}>{stateLabels[items.get(node.id)?.currentStudyState ?? 'NOT_STARTED']}{items.get(node.id)?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
          </Pressable>)}
        </View>}
      </View>}
    </View>;
  }

  return <View>
    <Text style={styles.note}>A mesma divisão e numeração do Edital. Configure o item ou conjunto indicado; os trechos de leitura não recebem estados separados.</Text>
    <TextInput accessibilityLabel={`Buscar conteúdos de ${subject.canonicalText}`} value={query} onChangeText={setQuery}
      placeholder="Buscar nesta disciplina" placeholderTextColor={palette.muted} style={styles.search} />
    {availableById.has(subject.id) && <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedNodeId === subject.id, disabled }} aria-pressed={selectedNodeId === subject.id}
      disabled={disabled} onPress={() => onSelect(subject)} style={[styles.sourceChoice, selectedNodeId === subject.id && styles.selected, disabled && styles.disabled]}>
      <Text style={styles.actionText}>Configurar disciplina inteira</Text>
      <Text style={styles.itemState}>Disciplina: {stateLabels[items.get(subject.id)?.currentStudyState ?? 'NOT_STARTED']}{items.get(subject.id)?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
    </Pressable>}
    {visibleEntries.map((entry) => renderBranch(entry))}
    {visibleEntries.length === 0 && <Text style={styles.note}>Nenhum tópico encontrado nesta disciplina e neste ciclo. Limpe a busca ou escolha outro ciclo.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  note: { color: palette.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  search: { backgroundColor: palette.canvas, borderColor: palette.line, borderWidth: 1, borderRadius: 10, color: palette.ink, fontSize: 14, minHeight: 46, paddingHorizontal: 12, marginBottom: 12 },
  branch: { borderBottomColor: palette.line, borderBottomWidth: 1, paddingVertical: 14 },
  nestedBranch: { borderBottomWidth: 0, paddingVertical: 7 },
  heading: { flexDirection: 'row', gap: 10 },
  reference: { color: palette.primary, fontSize: 12, fontWeight: '800', minWidth: 40, paddingTop: 2 },
  copy: { flex: 1, minWidth: 0 },
  text: { color: palette.ink, fontSize: 14, lineHeight: 21 },
  title: { fontWeight: '700' },
  description: { color: palette.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  children: { borderLeftColor: palette.line, borderLeftWidth: 2, marginLeft: 8, marginTop: 8, paddingLeft: 10 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  action: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', borderColor: palette.line, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 },
  actionText: { color: palette.primary, fontSize: 13, fontWeight: '700' },
  itemState: { color: palette.muted, fontSize: 12, lineHeight: 18, flexShrink: 1 },
  sourceChoices: { gap: 8, marginTop: 10 },
  sourceChoice: { borderColor: palette.line, borderWidth: 1, borderRadius: 9, padding: 12, gap: 4, minHeight: 48 },
  selected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  disabled: { opacity: 0.55 },
});
