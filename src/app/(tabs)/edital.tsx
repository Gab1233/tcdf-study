import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import {
  tcdfAnalystNoticeV2,
  tcdfAnalystNoticeV2Import,
  tcdfAnalystSyllabusCounts,
  tcdfAnalystSyllabusNodes,
} from '@/data/tcdf-analista-v2';
import type { SyllabusNode } from '@/domain/models';

export default function NoticeScreen() {
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const childrenByParent = useMemo(() => {
    const index = new Map<string, SyllabusNode[]>();
    for (const node of tcdfAnalystSyllabusNodes) {
      if (!node.parentId) continue;
      const children = index.get(node.parentId) ?? [];
      children.push(node);
      index.set(node.parentId, children);
    }
    return index;
  }, []);
  const sections = tcdfAnalystSyllabusNodes.filter((node) => node.kind === 'SECTION');

  return (
    <AppScreen
      title="Edital"
      subtitle={`${tcdfAnalystNoticeV2.authority} · ${tcdfAnalystNoticeV2.role} · ${tcdfAnalystNoticeV2.versionLabel}`}
      statusMessage="Conteúdo oficial v2 · importação íntegra aguardando revisão">
      <View style={sharedStyles.grid}>
        <MetricCard label="GRUPOS" value={String(tcdfAnalystSyllabusCounts.sections)} detail="Estrutura oficial" />
        <MetricCard label="DISCIPLINAS" value={String(tcdfAnalystSyllabusCounts.subjects)} detail="Conteúdo programático v2" />
        <MetricCard label="ITENS" value={String(tcdfAnalystSyllabusCounts.topics + tcdfAnalystSyllabusCounts.subtopics)} detail="Tópicos e subtópicos" />
      </View>
      <Text style={styles.source}>Fonte: {tcdfAnalystNoticeV2.sourceFileName}</Text>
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
      <Text style={styles.audit}>Importação técnica: {tcdfAnalystNoticeV2Import.executionStatus} · revisão humana: {tcdfAnalystNoticeV2Import.reviewStatus}</Text>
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
});
