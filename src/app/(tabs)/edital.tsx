import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import type { SyllabusNode } from '@/domain/models';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';

export default function NoticeScreen() {
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const { catalog, isLoading, retry, warning } = useOfficialCatalog();
  const { notice, noticeImport, nodes } = catalog;
  const childrenByParent = useMemo(() => {
    const index = new Map<string, SyllabusNode[]>();
    for (const node of nodes) {
      if (!node.parentId) continue;
      const children = index.get(node.parentId) ?? [];
      children.push(node);
      index.set(node.parentId, children);
    }
    return index;
  }, [nodes]);
  const sections = nodes.filter((node) => node.kind === 'SECTION');
  const subjectCount = nodes.filter((node) => node.kind === 'SUBJECT').length;
  const itemCount = nodes.filter((node) => node.kind === 'TOPIC' || node.kind === 'SUBTOPIC').length;

  return (
    <AppScreen
      title="Edital"
      subtitle={`${notice.authority} · ${notice.role} · ${notice.versionLabel}`}
      statusMessage={catalog.source === 'SUPABASE' ? 'Catálogo aprovado carregado do Supabase' : 'Catálogo local validado · sincronização indisponível'}>
      {isLoading && <View style={styles.loading}><ActivityIndicator color={palette.primary} /><Text style={styles.helper}>Consultando catálogo aprovado…</Text></View>}
      {warning && <Card style={styles.warning}><Text style={styles.warningTitle}>Catálogo remoto indisponível</Text><Text style={styles.helper}>{warning}</Text><Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text style={styles.retryText}>Tentar novamente</Text></Pressable></Card>}
      <View style={sharedStyles.grid}>
        <MetricCard label="GRUPOS" value={String(sections.length)} detail="Estrutura oficial" />
        <MetricCard label="DISCIPLINAS" value={String(subjectCount)} detail="Conteúdo programático v2" />
        <MetricCard label="ITENS" value={String(itemCount)} detail="Tópicos e subtópicos" />
      </View>
      <Text style={styles.source}>Fonte: {notice.sourceFileName}</Text>
      {sections.map((section) => (
        <View key={section.id}>
          <SectionTitle>{section.rawSourceText}</SectionTitle>
          {(childrenByParent.get(section.id) ?? []).map((subject) => {
            const isExpanded = expandedSubject === subject.id;
            const subjectChildren = childrenByParent.get(subject.id) ?? [];
            const descendantCount = countDescendants(subject.id, childrenByParent);
            return (
              <Card key={subject.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                  accessibilityLabel={`${subject.canonicalText}, ${descendantCount} itens`}
                  onPress={() => setExpandedSubject(isExpanded ? null : subject.id)}
                  style={({ pressed }) => [styles.subjectButton, pressed && styles.pressed]}>
                  <View style={styles.subjectContent}>
                    <Text style={styles.name}>{subject.canonicalText}</Text>
                    <Text style={styles.helper}>{descendantCount} tópicos e subtópicos · referência oficial</Text>
                  </View>
                  <Text accessibilityElementsHidden style={styles.chevron}>{isExpanded ? '−' : '+'}</Text>
                </Pressable>
                {isExpanded && (
                  <View style={styles.tree}>
                    {subjectChildren.map((node) => (
                      <SyllabusBranch key={node.id} node={node} childrenByParent={childrenByParent} />
                    ))}
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      ))}
      <Text style={styles.audit}>Importação técnica: {noticeImport.executionStatus} · revisão humana: {noticeImport.reviewStatus}</Text>
    </AppScreen>
  );
}

function SyllabusBranch({ node, childrenByParent }: { node: SyllabusNode; childrenByParent: Map<string, SyllabusNode[]> }) {
  const children = childrenByParent.get(node.id) ?? [];
  return (
    <View style={[styles.node, node.depth > 2 && styles.nestedNode]}>
      <Text style={styles.reference}>{node.originalReference}</Text>
      <View style={styles.nodeText}>
        <Text style={styles.officialText}>{node.canonicalText}</Text>
        {children.map((child) => <SyllabusBranch key={child.id} node={child} childrenByParent={childrenByParent} />)}
      </View>
    </View>
  );
}

function countDescendants(parentId: string, childrenByParent: Map<string, SyllabusNode[]>): number {
  return (childrenByParent.get(parentId) ?? []).reduce(
    (total, child) => total + 1 + countDescendants(child.id, childrenByParent),
    0,
  );
}

const styles = StyleSheet.create({
  source: { color: palette.muted, fontSize: 12, marginBottom: 4 },
  subjectButton: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  pressed: { opacity: 0.65 },
  subjectContent: { flex: 1 },
  helper: { color: palette.muted, fontSize: 13, marginTop: 5 },
  name: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  chevron: { color: palette.primary, fontSize: 24, fontWeight: '500' },
  tree: { borderTopColor: palette.line, borderTopWidth: 1, marginTop: 14, paddingTop: 8 },
  node: { flexDirection: 'row', gap: 10, paddingVertical: 7 },
  nestedNode: { paddingVertical: 5 },
  reference: { color: palette.primary, fontSize: 13, fontWeight: '800', minWidth: 31 },
  nodeText: { flex: 1 },
  officialText: { color: palette.ink, fontSize: 14, lineHeight: 21 },
  audit: { color: palette.muted, fontSize: 11, lineHeight: 17, marginTop: 8, textAlign: 'center' },
  loading: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 14 },
  warning: { backgroundColor: palette.accentSoft },
  warningTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 6 },
  retryText: { color: palette.primary, fontSize: 14, fontWeight: '700' },
});
