import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppScreen, Card, ExpandableSection, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import { buildCatalogPresentation, displayCatalogLabel } from '@/domain/catalog-presentation';
import type { SyllabusNode } from '@/domain/models';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';

export default function NoticeScreen() {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [collapsedSearchResults, setCollapsedSearchResults] = useState<Set<string>>(new Set());
  const [sourceOpen, setSourceOpen] = useState(false);
  const { catalog, isLoading, retry, warning } = useOfficialCatalog();
  const { notice, noticeImport, nodes } = catalog;
  const presentation = useMemo(() => buildCatalogPresentation(nodes), [nodes]);
  const sections = nodes.filter((node) => node.kind === 'SECTION').sort((left, right) => left.orderPath.localeCompare(right.orderPath, undefined, { numeric: true }));
  const subjects = nodes.filter((node) => node.kind === 'SUBJECT');
  const topics = nodes.filter((node) => node.kind === 'TOPIC');
  const subtopics = nodes.filter((node) => node.kind === 'SUBTOPIC');
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const matchingIds = useMemo(() => {
    if (!normalizedQuery) return null;
    return new Set(nodes.filter((node) => node.kind !== 'SECTION' && `${node.canonicalText} ${presentation.subjectById.get(node.id)?.canonicalText ?? ''}`.toLocaleLowerCase('pt-BR').includes(normalizedQuery)).map((node) => node.id));
  }, [nodes, normalizedQuery, presentation.subjectById]);
  function toggle(id: string) {
    const update = (current: Set<string>) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    };
    if (matchingIds) setCollapsedSearchResults(update); else setExpanded(update);
  }
  function updateQuery(value: string) {
    setQuery(value);
    setCollapsedSearchResults(new Set());
  }
  function subjectMatches(subject: SyllabusNode) {
    return !matchingIds || matchingIds.has(subject.id) || hasMatchingDescendant(subject.id, matchingIds, presentation.childrenByParent);
  }


  return <AppScreen title="Edital" subtitle={`${notice.authority} · ${notice.role}`} statusMessage={catalog.source === 'SUPABASE' ? 'Catálogo aprovado carregado do Supabase' : 'Catálogo local validado · sincronização indisponível'}>
    {isLoading && <View style={styles.loading}><ActivityIndicator color={palette.primary}/><Text style={styles.helper}>Consultando catálogo aprovado…</Text></View>}
    {warning && <Card style={styles.warning}><Text style={styles.warningTitle}>Catálogo remoto indisponível</Text><Text style={styles.helper}>{warning}</Text><Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text style={styles.retryText}>Tentar novamente</Text></Pressable></Card>}
    <View style={sharedStyles.grid}><MetricCard label="GRUPOS" value={String(sections.length)} detail="Conhecimentos"/><MetricCard label="DISCIPLINAS" value={String(subjects.length)} detail="Programa A01"/><MetricCard label="TÓPICOS" value={String(topics.length)} detail={subtopics.length ? `e ${subtopics.length} subtópicos` : 'sem subtópicos cadastrados'}/></View>
    <View style={styles.searchBox}><Text style={styles.searchLabel}>Buscar no conteúdo</Text><TextInput accessibilityLabel="Buscar por disciplina ou conteúdo" value={query} onChangeText={updateQuery} placeholder="Ex.: licitações, receita ou Lei nº 14.133" placeholderTextColor={palette.muted} style={styles.search}/>{normalizedQuery && <Text style={styles.resultCount}>{matchingIds?.size ?? 0} resultado(s) · numeração preservada</Text>}</View>
    <Text style={styles.editorialNote}>Numeração organizada pelo aplicativo; conteúdo do edital preservado.</Text>
    {matchingIds?.size === 0 && <Card><Text style={styles.helper}>Nenhum conteúdo encontrado. Tente outra palavra ou limpe a busca.</Text></Card>}
    {sections.filter((section) => (presentation.childrenByParent.get(section.id) ?? []).some(subjectMatches)).map((section)=><View key={section.id}><SectionTitle>{section.canonicalText}</SectionTitle>{(presentation.childrenByParent.get(section.id)??[]).map((subject)=>{
      const children=presentation.childrenByParent.get(subject.id)??[];
      if (!subjectMatches(subject)) return null;
      const open = matchingIds ? !collapsedSearchResults.has(subject.id) : expanded.has(subject.id);
      const visibleChildren=matchingIds?children.filter((node)=>matchingIds.has(node.id)||hasMatchingDescendant(node.id,matchingIds,presentation.childrenByParent)):children;
      return <ExpandableSection key={subject.id} expanded={open} onToggle={()=>toggle(subject.id)} title={`${displayCatalogLabel(subject,presentation)} · ${subject.canonicalText}`} subtitle={`${children.length} tópico${children.length===1?'':'s'} · toque para ${open?'recolher':'expandir'}`}>
        {visibleChildren.map((node)=><SyllabusBranch key={node.id} node={node} presentation={presentation}/>)}</ExpandableSection>;
    })}</View>)}
    <ExpandableSection expanded={sourceOpen} onToggle={()=>setSourceOpen(!sourceOpen)} title="Sobre a fonte" subtitle="Arquivo oficial, importação e revisão">
      <Text style={styles.source}>Arquivo: {notice.sourceFileName}</Text><Text style={styles.source}>Versão: {notice.versionLabel}</Text><Text style={styles.source}>Importação: {noticeImport.executionStatus} · revisão: {noticeImport.reviewStatus}</Text>
    </ExpandableSection>
  </AppScreen>;
}
function SyllabusBranch({node,presentation}:{node:SyllabusNode;presentation:ReturnType<typeof buildCatalogPresentation>}){const children=presentation.childrenByParent.get(node.id)??[];return <View style={[styles.node,node.depth>2&&styles.nestedNode]}><Text style={styles.reference}>{displayCatalogLabel(node,presentation)}</Text><View style={styles.nodeText}><Text style={styles.kind}>{node.kind==='SUBTOPIC'?'SUBTÓPICO':'TÓPICO'}</Text><Text selectable style={styles.officialText}>{node.canonicalText}</Text>{children.map((child)=><SyllabusBranch key={child.id} node={child} presentation={presentation}/>)}</View></View>}
function hasMatchingDescendant(id:string,matches:Set<string>,children:Map<string,SyllabusNode[]>):boolean{return (children.get(id)??[]).some((child)=>matches.has(child.id)||hasMatchingDescendant(child.id,matches,children));}
const styles=StyleSheet.create({loading:{alignItems:'center',flexDirection:'row',gap:10,marginBottom:14},helper:{color:palette.muted,fontSize:13,lineHeight:19,marginTop:4},warning:{backgroundColor:palette.accentSoft},warningTitle:{color:palette.ink,fontSize:15,fontWeight:'700'},retry:{alignSelf:'flex-start',marginTop:12,paddingVertical:6},retryText:{color:palette.primary,fontSize:14,fontWeight:'700'},searchBox:{backgroundColor:palette.surface,borderColor:palette.line,borderRadius:14,borderWidth:1,marginBottom:10,marginTop:8,padding:16},searchLabel:{color:palette.ink,fontSize:13,fontWeight:'700',marginBottom:8},search:{backgroundColor:palette.canvas,borderColor:palette.line,borderRadius:10,borderWidth:1,color:palette.ink,fontSize:15,minHeight:48,paddingHorizontal:14},resultCount:{color:palette.primary,fontSize:12,fontWeight:'700',marginTop:8},editorialNote:{color:palette.muted,fontSize:12,lineHeight:18,marginBottom:12},node:{borderBottomColor:palette.line,borderBottomWidth:1,flexDirection:'row',gap:12,paddingVertical:12},nestedNode:{borderBottomWidth:0,marginLeft:12,paddingBottom:4},reference:{color:palette.primary,fontSize:13,fontWeight:'800',minWidth:42},nodeText:{flex:1,minWidth:0},kind:{color:palette.muted,fontSize:9,fontWeight:'800',letterSpacing:.8,marginBottom:3},officialText:{color:palette.ink,fontSize:14,lineHeight:22},source:{color:palette.muted,fontSize:12,lineHeight:19,marginBottom:4}});
