import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { palette } from '@/constants/design';
import { tcegoStudyReadingNodeIds } from '@/data/tcego-study-catalog';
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
  selectedNodeId: string | null;
  disabled?: boolean;
  onSelect: (node: SyllabusNode, reading?: PlanReadingSelection) => void;
  onClearSelection?: () => void;
  renderEditor?: () => ReactNode;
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

/** Keep ancestors as navigation, without making a filtered-out item editable. */
export function filterPlanReadingEntries(entries: readonly ReadingEntry[], availableIds: ReadonlySet<string>, existingIds?: ReadonlySet<string>): ReadingEntry[] {
  return entries.flatMap((entry) => {
    const children = filterPlanReadingEntries(entry.children, availableIds, existingIds);
    const mappedId = tcegoStudyReadingNodeIds[entry.key];
    const matches = mappedId && (availableIds.has(mappedId) || existingIds?.has(mappedId))
      ? availableIds.has(mappedId)
      : entry.sourceNodeIds.some((id) => availableIds.has(id));
    return (entry.children.length ? children.length > 0 : matches) ? [{ ...entry, children }] : [];
  });
}

function wholeEntryText(entry: ReadingEntry): string {
  return [entry.text, entry.description ?? '', ...entry.children.map(wholeEntryText)].filter(Boolean).join(' ');
}

export function PlanReadingPicker({ nodes, subject, availableNodes, items, selectedNodeId, disabled = false, onSelect, onClearSelection, renderEditor }: Props) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [collapsedSearchKeys, setCollapsedSearchKeys] = useState<Set<string>>(new Set());
  const [legacyOpen, setLegacyOpen] = useState(false);
  const reading = useMemo(() => buildPlanReadingPresentation(nodes), [nodes]);
  const nodesById = useMemo(() => new Map<string, SyllabusNode>(nodes.map((node) => [node.id, node])), [nodes]);
  const availableById = useMemo(() => new Map<string, SyllabusNode>(availableNodes.map((node) => [node.id, node])), [availableNodes]);
  const entries = reading.outline.get(subject.id) ?? [];
  const visibleEntries = filterReadingEntries(filterPlanReadingEntries(entries, new Set(availableById.keys()), new Set(nodesById.keys())), query);
  const sourceEntries = new Map<string, ReadingEntry>();
  const primaryIds = new Set<string>();
  function remember(source: readonly ReadingEntry[]) {
    for (const entry of source) {
      sourceEntries.set(entry.key, entry);
      const node = individualNode(entry);
      if (node) primaryIds.add(node.id);
      remember(entry.children);
    }
  }
  function individualNode(entry: ReadingEntry): SyllabusNode | undefined {
    if (entry.children.length) return undefined;
    const mappedId = tcegoStudyReadingNodeIds[entry.key];
    // A mapped item is usable only when that exact real node is in the loaded catalogue.
    if (mappedId) return nodesById.get(mappedId);
    if (entry.sourceNodeIds.length !== 1) return undefined;
    const source = nodesById.get(entry.sourceNodeIds[0]);
    return source && source.activeForStudy !== false
      && normalizeReadingSearch(wholeEntryText(entry)) === normalizeReadingSearch(source.canonicalText) ? source : undefined;
  }
  remember(entries);
  const legacyNodes = availableNodes.filter((node) => node.kind !== 'SUBJECT' && items.has(node.id) && !primaryIds.has(node.id));

  function choose(entry: ReadingEntry, node: SyllabusNode) {
    if (disabled) return;
    if (selectedNodeId === node.id && onClearSelection) { onClearSelection(); return; }
    onSelect(node, {
      sourceNodeId: node.id,
      label: reading.labels.get(entry.key) ?? '',
      title: entry.displayText ?? entry.text,
      path: reading.paths.get(entry.key) ?? subject.canonicalText,
      isExcerpt: false,
    });
  }

  function toggle(key: string, open: boolean) {
    setExpanded((current) => { const next = new Set(current); if (open) next.delete(key); else next.add(key); return next; });
    setCollapsedSearchKeys((current) => { const next = new Set(current); if (open) next.add(key); else next.delete(key); return next; });
  }

  function renderBranch(entry: ReadingEntry, nested = false) {
    const fullEntry = sourceEntries.get(entry.key) ?? entry;
    const hasChildren = fullEntry.children.length > 0;
    const open = expanded.has(entry.key) || (Boolean(query.trim()) && !collapsedSearchKeys.has(entry.key));
    const node = individualNode(fullEntry);
    const available = Boolean(node && availableById.has(node.id));
    const selected = Boolean(node && selectedNodeId === node.id);
    const saved = node ? items.get(node.id) : undefined;
    const label = reading.labels.get(entry.key) ?? '';
    return <View key={entry.key} style={[styles.branch, nested && styles.nestedBranch]}>
      {hasChildren ? <>
        <Pressable accessibilityRole="button" accessibilityLabel={`${open ? 'Recolher' : 'Expandir'} ${label} ${entry.displayText ?? entry.text}`}
          accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => toggle(entry.key, open)} style={styles.groupHeading}>
          <Text accessibilityElementsHidden importantForAccessibility="no" aria-hidden style={styles.disclosure}>{open ? '▾' : '▸'}</Text>
          <Text style={[styles.reference, styles.inlineReference]}>{label}</Text>
          <View style={styles.copy}>
            <Text selectable style={[styles.text, styles.title]}>{entry.displayText ?? entry.text}</Text>
            {entry.description && <Text style={styles.description}>{entry.description}</Text>}
            <Text style={styles.itemState}>{entry.children.length === fullEntry.children.length ? `${entry.children.length} ${entry.children.length === 1 ? 'subtópico' : 'subtópicos'}` : `${entry.children.length} de ${fullEntry.children.length} subtópicos`} · configurações individuais</Text>
          </View>
        </Pressable>
        {open && <View style={styles.children}>{entry.children.map((child) => renderBranch(child, true))}</View>}
      </> : <>
        {nested ? <Pressable {...(Platform.OS === 'web' ? {
          // React Native Web handles Enter, but its press responder does not
          // activate role=checkbox on Space. Handle only Space here, once.
          onKeyDown: (event: { key: string; repeat: boolean; preventDefault: () => void; stopPropagation: () => void }) => {
            if (event.key !== ' ' && event.key !== 'Spacebar') return;
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat && !disabled && available && node) choose(entry, node);
          },
        } : {})} accessibilityRole="checkbox" accessibilityLabel={`Selecionar para configurar ${label} ${entry.displayText ?? entry.text}`}
          accessibilityHint="Seleciona somente este conteúdo. Não altera o estado de estudo."
          accessibilityState={{ checked: selected, disabled: disabled || !available }} aria-checked={selected}
          disabled={disabled || !available} onPress={() => { if (node) choose(entry, node); }}
          style={[styles.itemRow, selected && styles.selected, (disabled || !available) && styles.disabled]}>
          <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
            <Text accessibilityElementsHidden importantForAccessibility="no" aria-hidden style={styles.checkmark}>{selected ? '✓' : ''}</Text>
          </View>
          <View style={styles.copy}>
            <Text style={styles.reference}>{label}</Text>
            <Text style={styles.text}>{entry.displayText ?? entry.text}</Text>
            {entry.description && <Text style={styles.description}>{entry.description}</Text>}
            {available ? <Text style={styles.itemState}>{stateLabels[saved?.currentStudyState ?? 'NOT_STARTED']}{saved?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
              : <Text style={styles.itemState}>Configuração individual disponível após atualizar o catálogo.</Text>}
            {selected && <Text style={styles.selectedLabel}>Selecionado para configurar</Text>}
          </View>
        </Pressable> : <>
          <View style={styles.heading}>
            <Text style={[styles.reference, styles.inlineReference]}>{label}</Text>
            <View style={styles.copy}>
              <Text selectable style={[styles.text, Boolean(entry.description) && styles.title]}>{entry.displayText ?? entry.text}</Text>
              {entry.description && <Text selectable style={styles.description}>{entry.description}</Text>}
            </View>
          </View>
          <View style={styles.actionRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Configurar item ${label}`}
              accessibilityState={{ selected, disabled: disabled || !available }} aria-pressed={selected}
              disabled={disabled || !available} onPress={() => { if (node) choose(entry, node); }}
              style={[styles.action, selected && styles.selected, (disabled || !available) && styles.disabled]}>
              <Text style={styles.actionText}>Configurar item</Text>
            </Pressable>
            {available ? <Text style={styles.actionState}>Item: {stateLabels[saved?.currentStudyState ?? 'NOT_STARTED']}{saved?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
              : <Text style={styles.actionState}>Configuração individual disponível após atualizar o catálogo.</Text>}
          </View>
        </>}
        {selected && renderEditor && <View style={styles.inlineEditor}>{renderEditor()}</View>}
      </>}
    </View>;
  }

  return <View>
    <Text style={styles.note}>Use Configurar item nos tópicos e a caixa de seleção nos subtópicos. A marca de seleção não significa que o estudo foi concluído.</Text>
    <TextInput accessibilityLabel={`Buscar conteúdos de ${subject.canonicalText}`} value={query} onChangeText={(text) => { setQuery(text); setCollapsedSearchKeys(new Set()); }}
      placeholder="Buscar nesta disciplina" placeholderTextColor={palette.muted} style={styles.search} />
    {availableById.has(subject.id) && <View style={styles.subjectSection}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedNodeId === subject.id, disabled }} aria-pressed={selectedNodeId === subject.id}
        disabled={disabled} onPress={() => { if (selectedNodeId === subject.id && onClearSelection) onClearSelection(); else onSelect(subject); }} style={[styles.sourceChoice, selectedNodeId === subject.id && styles.selected, disabled && styles.disabled]}>
        <Text style={styles.actionText}>Configurar disciplina inteira</Text>
        <Text style={styles.itemState}>Disciplina: {stateLabels[items.get(subject.id)?.currentStudyState ?? 'NOT_STARTED']}{items.get(subject.id)?.includedInPlan === false ? ' · fora do plano' : ''}</Text>
      </Pressable>
      {selectedNodeId === subject.id && renderEditor && <View style={styles.inlineEditor}>{renderEditor()}</View>}
    </View>}
    {visibleEntries.map((entry) => renderBranch(entry))}
    {visibleEntries.length === 0 && <Text style={styles.note}>Nenhum tópico encontrado nesta disciplina e neste ciclo. Limpe a busca ou escolha outro ciclo.</Text>}
    {legacyNodes.length > 0 && <View style={styles.secondarySection}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: legacyOpen }} aria-expanded={legacyOpen} onPress={() => setLegacyOpen(!legacyOpen)} style={styles.secondaryButton}>
        <Text style={styles.actionText}>{legacyOpen ? '▾' : '▸'} Configurações anteriores ({legacyNodes.length})</Text>
      </Pressable>
      {legacyOpen && <View>
        <Text style={styles.note}>Registros de conteúdos agrupados antes desta divisão. Seus dados foram preservados e não foram distribuídos entre os novos itens.</Text>
        {legacyNodes.map((node) => <View key={node.id}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedNodeId === node.id, disabled }} aria-pressed={selectedNodeId === node.id}
            disabled={disabled} onPress={() => onSelect(node)} style={[styles.legacyChoice, selectedNodeId === node.id && styles.selected]}>
            <Text style={styles.text}>{node.canonicalText}</Text>
            <Text style={styles.itemState}>{stateLabels[items.get(node.id)?.currentStudyState ?? 'NOT_STARTED']} · registro anterior</Text>
          </Pressable>
          {selectedNodeId === node.id && renderEditor && <View style={styles.inlineEditor}>{renderEditor()}</View>}
        </View>)}
      </View>}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  note: { color: palette.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 },
  search: { backgroundColor: palette.canvas, borderColor: palette.line, borderWidth: 1, borderRadius: 10, color: palette.ink, fontSize: 14, minHeight: 46, paddingHorizontal: 12, marginBottom: 12 },
  branch: { borderBottomColor: palette.line, borderBottomWidth: 1, paddingVertical: 7 },
  nestedBranch: { borderBottomWidth: 0, paddingVertical: 5 },
  groupHeading: { flexDirection: 'row', gap: 10, paddingVertical: 10, minHeight: 48 },
  disclosure: { color: palette.primary, fontSize: 22, width: 26, textAlign: 'center' },
  reference: { color: palette.primary, fontSize: 12, fontWeight: '800', marginBottom: 3 },
  inlineReference: { minWidth: 40, paddingTop: 2 },
  heading: { flexDirection: 'row', gap: 10, paddingVertical: 7 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  action: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', borderColor: palette.line, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 },
  actionState: { color: palette.muted, fontSize: 12, lineHeight: 18, flexShrink: 1 },
  subjectSection: { marginBottom: 10 },
  sourceChoice: { borderColor: palette.line, borderWidth: 1, borderRadius: 9, padding: 12, gap: 4, minHeight: 48 },
  copy: { flex: 1, minWidth: 0 },
  text: { color: palette.ink, fontSize: 14, lineHeight: 21 },
  title: { fontWeight: '700' },
  description: { color: palette.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  children: { borderLeftColor: palette.line, borderLeftWidth: 2, marginLeft: 12, marginTop: 4, paddingLeft: 10 },
  itemRow: { flexDirection: 'row', gap: 12, minHeight: 52, padding: 12, borderWidth: 1, borderColor: 'transparent', borderRadius: 10 },
  checkbox: { width: 24, height: 24, borderRadius: 5, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: palette.surface },
  checkboxSelected: { borderColor: palette.primary, backgroundColor: palette.primary },
  checkmark: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', lineHeight: 22 },
  actionText: { color: palette.primary, fontSize: 13, fontWeight: '700' },
  itemState: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  selectedLabel: { color: palette.primary, fontSize: 12, fontWeight: '700', marginTop: 6 },
  selected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  inlineEditor: { borderColor: palette.primary, borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 10, marginBottom: 8, backgroundColor: palette.surface },
  secondarySection: { marginTop: 18, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 14 },
  secondaryButton: { minHeight: 46, justifyContent: 'center', gap: 6 },
  legacyChoice: { borderWidth: 1, borderColor: palette.line, borderRadius: 9, padding: 12, marginVertical: 6 },
  disabled: { opacity: 0.55 },
});
