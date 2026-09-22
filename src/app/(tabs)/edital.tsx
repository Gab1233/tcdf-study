import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppScreen, Card, ExpandableSection, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import { buildCatalogPresentation, displayCatalogLabel } from '@/domain/catalog-presentation';
import { buildNoticeReadingOutline, filterReadingEntries, normalizeReadingSearch, type ReadingEntry } from '@/domain/notice-reading-outline';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';

export default function NoticeScreen() {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [collapsedSearchResults, setCollapsedSearchResults] = useState<Set<string>>(new Set());
  const [originalTextOpen, setOriginalTextOpen] = useState<Set<string>>(new Set());
  const [sourceOpen, setSourceOpen] = useState(false);
  const { catalog, isLoading, retry, warning } = useOfficialCatalog();
  const { notice, noticeImport, nodes } = catalog;
  const presentation = useMemo(() => buildCatalogPresentation(nodes), [nodes]);
  const outline = useMemo(() => buildNoticeReadingOutline(nodes), [nodes]);
  const sections = nodes.filter((node) => node.kind === 'SECTION').sort((left, right) => left.orderPath.localeCompare(right.orderPath, undefined, { numeric: true }));
  const subjects = nodes.filter((node) => node.kind === 'SUBJECT');
  const normalizedQuery = normalizeReadingSearch(query);
  // Number the complete outline before searching; search must not change references.
  const labels = useMemo(() => {
    const result = new Map<string, string>();
    function number(entries: ReadingEntry[], prefix: string) {
      entries.forEach((entry, index) => {
        const label = `${prefix}.${index + 1}`;
        result.set(entry.key, label);
        number(entry.children, label);
      });
    }
    for (const [subjectId, entries] of outline) number(entries, presentation.labelById.get(subjectId) ?? '');
    return result;
  }, [outline, presentation.labelById]);
  const visibleBySubject = new Map(subjects.map((subject) => {
    const entries = outline.get(subject.id) ?? [];
    const subjectMatches = normalizeReadingSearch(subject.canonicalText).includes(normalizedQuery);
    return [subject.id, subjectMatches ? entries : filterReadingEntries(entries, query)] as const;
  }));
  const visibleSubjects = subjects.filter((subject) => (visibleBySubject.get(subject.id)?.length ?? 0) > 0);
  const topicCount = [...outline.values()].reduce((total, entries) => total + entries.length, 0);
  const subtopicCount = [...outline.values()].reduce((total, entries) => total + countDescendants(entries), 0);

  function toggleSubject(id: string) {
    if (normalizedQuery) setCollapsedSearchResults((current) => toggleSet(current, id));
    else setExpanded((current) => toggleSet(current, id));
  }

  return <AppScreen title="Edital" subtitle={`${notice.authority} · ${notice.role}`} statusMessage={catalog.source === 'SUPABASE' ? 'Catálogo aprovado carregado do Supabase' : 'Catálogo local validado · sincronização indisponível'}>
    {isLoading && <View style={styles.loading}><ActivityIndicator color={palette.primary} /><Text style={styles.helper}>Consultando catálogo aprovado…</Text></View>}
    {warning && <Card style={styles.warning}>
      <Text style={styles.warningTitle}>Catálogo remoto indisponível</Text><Text style={styles.helper}>{warning}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.textButton}><Text style={styles.buttonText}>Tentar novamente</Text></Pressable>
    </Card>}
    <View style={sharedStyles.grid}>
      <MetricCard label="GRUPOS" value={String(sections.length)} detail="Conhecimentos" />
      <MetricCard label="DISCIPLINAS" value={String(subjects.length)} detail="Programa A01" />
      <MetricCard label="TÓPICOS DE LEITURA" value={String(topicCount)} detail={`${subtopicCount} subtópicos de leitura`} />
    </View>
    <View style={styles.searchBox}>
      <Text style={styles.searchLabel}>Buscar no conteúdo</Text>
      <TextInput accessibilityLabel="Buscar por disciplina ou conteúdo" value={query} onChangeText={(value) => { setQuery(value); setCollapsedSearchResults(new Set()); }} placeholder="Ex.: licitações, receita ou MCASP" placeholderTextColor={palette.muted} style={styles.search} />
      {normalizedQuery && <Text style={styles.resultCount}>{visibleSubjects.length} disciplina(s) encontrada(s) · numeração preservada</Text>}
    </View>
    <Text style={styles.editorialNote}>A mesma numeração editorial organiza o Edital e Meu Plano. Cada item pode ser configurado individualmente após a atualização do catálogo.</Text>
    {visibleSubjects.length === 0 && <Card><Text style={styles.helper}>Nenhum conteúdo encontrado. Tente outra palavra ou limpe a busca.</Text></Card>}
    {sections.filter((section) => visibleSubjects.some((subject) => subject.parentId === section.id)).map((section) => <View key={section.id}>
      <SectionTitle>{section.canonicalText}</SectionTitle>
      {(presentation.childrenByParent.get(section.id) ?? []).filter((node) => node.kind === 'SUBJECT').map((subject) => {
        const visibleEntries = visibleBySubject.get(subject.id) ?? [];
        if (!visibleEntries.length) return null;
        const entries = outline.get(subject.id) ?? [];
        const nestedCount = countDescendants(entries);
        const open = normalizedQuery ? !collapsedSearchResults.has(subject.id) : expanded.has(subject.id);
        const originalOpen = originalTextOpen.has(subject.id);
        return <ExpandableSection key={subject.id} expanded={open} onToggle={() => toggleSubject(subject.id)}
          title={`${displayCatalogLabel(subject, presentation)} · ${subject.canonicalText}`}
          subtitle={`${entries.length} tópicos${nestedCount ? ` · ${nestedCount} subtópicos` : ''} de leitura · ${open ? 'recolher' : 'expandir'}`}>
          {visibleEntries.map((entry) => <ReadingBranch key={entry.key} entry={entry} labels={labels} />)}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: originalOpen }} aria-expanded={originalOpen}
            onPress={() => setOriginalTextOpen((current) => toggleSet(current, subject.id))} style={styles.textButton}>
            <Text style={styles.buttonText}>{originalOpen ? 'Recolher texto original' : 'Ver texto original completo'}</Text>
          </Pressable>
          {originalOpen && <Text selectable style={styles.originalText}>{subject.rawSourceText}</Text>}
        </ExpandableSection>;
      })}
    </View>)}
    <ExpandableSection expanded={sourceOpen} onToggle={() => setSourceOpen(!sourceOpen)} title="Sobre a fonte" subtitle="Texto original e organização da leitura">
      <Text style={styles.source}>Arquivo: {notice.sourceFileName}</Text><Text style={styles.source}>Versão: {notice.versionLabel}</Text>
      <Text style={styles.source}>Importação: {noticeImport.executionStatus} · revisão: {noticeImport.reviewStatus}</Text>
      <Text style={styles.source}>A divisão e a numeração são editoriais, não numeração oficial da FCC. Os trechos foram organizados pelo sentido e pela pontuação, preservando o texto integral. O acompanhamento individual usa essa mesma divisão. Registros anteriores agrupados são preservados no histórico, sem distribuir estado, domínio, tempo ou questões entre os novos itens.</Text>
    </ExpandableSection>
  </AppScreen>;
}

function ReadingBranch({ entry, labels, nested = false }: { entry: ReadingEntry; labels: Map<string, string>; nested?: boolean }) {
  const hasDetails = Boolean(entry.description || entry.children.length);
  return <View style={[styles.node, nested && styles.nestedNode]}>
    <View style={styles.nodeRow}>
      <Text style={[styles.reference, nested && styles.nestedReference]}>{labels.get(entry.key)}</Text>
      <View style={styles.nodeText}>
        <Text selectable style={[styles.officialText, hasDetails && styles.topicTitle]}>{entry.displayText ?? entry.text}</Text>
        {entry.description ? <Text selectable style={styles.description}>{entry.description}</Text> : null}
      </View>
    </View>
    {entry.children.length > 0 && <View style={styles.children}>{entry.children.map((child) => <ReadingBranch key={child.key} entry={child} labels={labels} nested />)}</View>}
  </View>;
}

function countDescendants(entries: ReadingEntry[]): number {
  return entries.reduce((total, entry) => total + entry.children.length + countDescendants(entry.children), 0);
}
function toggleSet(current: Set<string>, id: string) {
  const next = new Set(current);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
}
const styles = StyleSheet.create({
  loading: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 14 },
  helper: { color: palette.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  warning: { backgroundColor: palette.accentSoft }, warningTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  textButton: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, marginTop: 8, paddingVertical: 10 },
  buttonText: { color: palette.primary, fontSize: 13, fontWeight: '700' },
  searchBox: { backgroundColor: palette.surface, borderColor: palette.line, borderRadius: 14, borderWidth: 1, marginBottom: 10, marginTop: 8, padding: 16 },
  searchLabel: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  search: { backgroundColor: palette.canvas, borderColor: palette.line, borderRadius: 10, borderWidth: 1, color: palette.ink, fontSize: 15, minHeight: 48, paddingHorizontal: 14 },
  resultCount: { color: palette.primary, fontSize: 12, fontWeight: '700', marginTop: 8 },
  editorialNote: { color: palette.muted, fontSize: 12, lineHeight: 18, marginBottom: 12 },
  node: { borderBottomColor: palette.line, borderBottomWidth: 1, paddingVertical: 14 }, nodeRow: { flexDirection: 'row', gap: 12 },
  nestedNode: { borderBottomWidth: 0, paddingVertical: 6 },
  reference: { color: palette.primary, fontSize: 13, fontWeight: '800', minWidth: 38, paddingTop: 2 },
  nestedReference: { minWidth: 54, fontSize: 12 }, nodeText: { flex: 1, minWidth: 0 },
  officialText: { color: palette.ink, fontSize: 14, lineHeight: 22 }, topicTitle: { fontWeight: '700' },
  description: { color: palette.muted, fontSize: 14, lineHeight: 22, marginTop: 4 },
  children: { borderLeftColor: palette.line, borderLeftWidth: 2, marginLeft: 8, marginTop: 8, paddingLeft: 12 },
  originalText: { backgroundColor: palette.canvas, borderRadius: 10, color: palette.muted, fontSize: 13, lineHeight: 21, padding: 14 },
  source: { color: palette.muted, fontSize: 12, lineHeight: 19, marginBottom: 6 },
});
