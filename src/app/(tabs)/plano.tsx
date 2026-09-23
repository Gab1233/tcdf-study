import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { AppScreen, Card, ExpandableSection, SectionTitle, sharedStyles } from '@/components/app-screen';
import { PlanReadingPicker, type PlanReadingSelection } from '@/components/plan-reading-picker';
import {
  getStudyPlanSnapshot,
  saveStudyPlanItem,
  type StudyPlanItemValues,
} from '@/data/repositories/study-plan-repository';
import type { DeclaredMasteryLevel, StudyPlanItem, StudyState, SyllabusNode, UUID } from '@/domain/models';
import { palette } from '@/constants/design';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';
import { TCEGO_NOTICE_PREFIX, TCEGO_PLAN_REFERENCES, TCEGO_SUBJECT_STRATEGY } from '@/domain/tcego-plan';
import { buildCatalogPresentation, difficultyLabels, displayCatalogLabel, displayCatalogPath, ratingCategory, volumeLabels } from '@/domain/catalog-presentation';
import { CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY, resolveEffectiveStudyCycle, type TodayStudyCycleFilter } from '@/domain/study-cycle';

const initialValues: StudyPlanItemValues = {
  currentStudyState: 'NOT_STARTED',
  declaredMasteryLevel: null,
  difficulty: null,
  includedInPlan: true,
  studyCycle: null,
  topicPriority: null,
  volume: null,
};

const stateLabels: Record<StudyState, string> = {
  NOT_STARTED: 'Não iniciado',
  ACQUIRING: 'Em aquisição',
  CONSOLIDATING: 'Consolidando',
  MASTERED: 'Dominado',
};

export default function StudyPlanScreen() {
  const { user } = useAuth();
  const { catalog, isLoading: isCatalogLoading, retry: retryCatalog, warning } = useOfficialCatalog();
  const scope = `${user?.id ?? ''}:${catalog.notice.id}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const loadGeneration = useRef(0);
  const savingScope = useRef<string | null>(null);
  const saveGeneration = useRef(0);
  const [storedItems, setItems] = useState<Map<string, StudyPlanItem>>(new Map());
  const [itemsScope, setItemsScope] = useState(scope);
  const items = useMemo(() => itemsScope === scope ? storedItems : new Map<string, StudyPlanItem>(), [itemsScope, scope, storedItems]);
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [readingSelection, setReadingSelection] = useState<PlanReadingSelection | null>(null);
  const [values, setValues] = useState<StudyPlanItemValues>(initialValues);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [cycleFilter, setCycleFilter] = useState<TodayStudyCycleFilter>('ALL');
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const presentation = useMemo(() => buildCatalogPresentation(catalog.nodes), [catalog.nodes]);

  const selectableNodes = useMemo(
    () => catalog.nodes.filter((node) => node.kind !== 'SECTION' && (node.activeForStudy !== false || items.has(node.id))),
    [catalog.nodes, items],
  );
  const subjects = useMemo(
    () => selectableNodes.filter((node) => node.kind === 'SUBJECT'),
    [selectableNodes],
  );
  const matchingNodes = useMemo(() => {
    if (cycleFilter === 'ALL') return selectableNodes;
    const nodesById = new Map(catalog.nodes.map((node) => [node.id, node]));
    const savedItems = [...items.values()];
    return selectableNodes.filter((node) => {
      // Browsing the catalogue must not create plan items just to resolve a cycle.
      // An unsaved node inherits from the nearest saved ancestor, or its subject.
      let ancestor: SyllabusNode | undefined = node;
      while (ancestor) {
        const item = items.get(ancestor.id);
        if (item) return resolveEffectiveStudyCycle(item, savedItems, catalog.nodes).cycle === cycleFilter;
        ancestor = ancestor.parentId ? nodesById.get(ancestor.parentId) : undefined;
      }
      const subject = presentation.subjectById.get(node.id);
      return Boolean(subject && CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY[subject.stableKey] === cycleFilter);
    });
  }, [catalog.nodes, cycleFilter, items, presentation, selectableNodes]);
  const visibleSubjects = useMemo(() => {
    const subjectIds = new Set(matchingNodes.map((node) => presentation.subjectById.get(node.id)?.id));
    return subjects.filter((subject) => subjectIds.has(subject.id));
  }, [matchingNodes, presentation, subjects]);
  const selectedNode = itemsScope === scope ? matchingNodes.find((node) => node.id === selectedNodeId) ?? null : null;
  const selectedReading = readingSelection?.sourceNodeId === selectedNode?.id ? readingSelection : null;
  const activeSubject = visibleSubjects.find((subject) => subject.id === activeSubjectId) ?? visibleSubjects[0] ?? null;
  const visibleNodes = activeSubject
    ? matchingNodes.filter((node) => presentation.subjectById.get(node.id)?.id === activeSubject.id)
    : [];

  const loadPlan = useCallback(async () => {
    const generation = ++loadGeneration.current;
    if (!user) { setIsLoading(false); return; }
    setIsLoading(true);
    setError(null);
    try {
      const snapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      if (currentScope.current !== scope || generation !== loadGeneration.current) return;
      setItems(new Map(snapshot.items.map((item) => [item.syllabusNodeId, item])));
      setItemsScope(scope);
    } catch (loadError) {
      if (currentScope.current !== scope || generation !== loadGeneration.current) return;
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar seu plano.');
    } finally {
      if (currentScope.current === scope && generation === loadGeneration.current) setIsLoading(false);
    }
  }, [catalog.notice, scope, user]);

  useEffect(() => {
    setSelectedNodeId(null);
    setReadingSelection(null);
    setValues(initialValues);
    setConfirmation(null);
    setIsSaving(false);
    savingScope.current = null;
    saveGeneration.current += 1;
  }, [scope]);

  useEffect(() => {
    void loadPlan();
    return () => { loadGeneration.current += 1; };
  }, [loadPlan, reloadKey]);

  useEffect(() => {
    if (selectedNodeId && !selectedNode) {
      setSelectedNodeId(null);
      setReadingSelection(null);
      setConfirmation(null);
    }
  }, [selectedNodeId, selectedNode]);

  function clearSelection() {
    if (isSaving) return;
    setSelectedNodeId(null);
    setReadingSelection(null);
    setConfirmation(null);
    setValues(initialValues);
  }

  function selectNode(node: SyllabusNode, reading?: PlanReadingSelection) {
    if (isSaving || catalog.source !== 'SUPABASE') return;
    setSelectedNodeId(node.id);
    setReadingSelection(reading ?? null);
    setValues(toEditableValues(items.get(node.id)));
    setAdjustmentsOpen(false);
    setError(null);
    setConfirmation(null);
  }

  async function save() {
    if (!user || !selectedNode || savingScope.current === scope || catalog.source !== 'SUPABASE') return;
    const node = selectedNode;
    const generation = ++saveGeneration.current;
    savingScope.current = scope;
    setIsSaving(true);
    setError(null);
    setConfirmation(null);
    try {
      const saved = await saveStudyPlanItem(user.id as UUID, catalog.notice, node, values);
      if (currentScope.current !== scope || generation !== saveGeneration.current) return;
      setItems((current) => new Map(current).set(saved.syllabusNodeId, saved));
      setItemsScope(scope);
      setValues(toEditableValues(saved));
      setConfirmation('Alterações deste conteúdo salvas.');
    } catch (saveError) {
      if (currentScope.current !== scope || generation !== saveGeneration.current) return;
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar.');
    } finally {
      if (currentScope.current === scope && generation === saveGeneration.current) {
        savingScope.current = null;
        setIsSaving(false);
      }
    }
  }

  function editValues(next: StudyPlanItemValues) {
    if (!isSaving && savingScope.current !== scope) setValues(next);
  }

  function renderEditor() {
    if (!selectedNode) return null;
    return <View pointerEvents={isSaving ? 'none' : 'auto'}>
            <Text style={styles.nodeKind}>{selectedReading ? `${selectedReading.label} · REFERÊNCIA NO EDITAL` : selectedNode.kind === 'SUBJECT' ? `${displayCatalogLabel(selectedNode,presentation)} · DISCIPLINA` : 'ITEM CADASTRADO'}</Text>
            <Text accessibilityRole="header" style={styles.editorTitle}>{selectedReading?.title ?? selectedNode.canonicalText}</Text>
            <Text style={styles.path}>{selectedReading?.path ?? displayCatalogPath(selectedNode,presentation)}</Text>
            <Text style={styles.fieldHelp}>{selectedReading ? 'Estado, domínio e ajustes são salvos somente para este item.' : selectedNode.kind === 'SUBJECT' ? 'Estado e domínio gerais não são copiados para os tópicos. Uma sobrescrita de ciclo pode ser herdada por conteúdos sem ciclo próprio.' : 'Configuração anterior preservada. Estado e domínio deste registro não são copiados para os novos itens.'}</Text>
            <Text style={styles.label}>Estado de estudo</Text>
            <View style={styles.options}>{(Object.keys(stateLabels) as StudyState[]).map((state)=><Choice key={state} label={stateLabels[state]} selected={values.currentStudyState===state} onPress={()=>editValues({...values,currentStudyState:state})}/>)}</View>
            <Text style={styles.masteryNote}>“Dominado” é sempre uma escolha explícita; o app não aplica esse estado automaticamente.</Text>
            <MasteryField value={values.declaredMasteryLevel} onChange={(declaredMasteryLevel)=>editValues({...values,declaredMasteryLevel})}/>
            <View style={sharedStyles.row}><View style={styles.switchCopy}><Text style={styles.label}>Incluído no plano</Text><Text style={styles.fieldHelp}>Pode ser alterado sem excluir o conteúdo.</Text></View><Switch disabled={isSaving} accessibilityLabel="Incluído no plano" onValueChange={(includedInPlan)=>editValues({...values,includedInPlan})} value={values.includedInPlan} trackColor={{true:palette.primarySoft}} thumbColor={values.includedInPlan?palette.primary:palette.muted}/></View>
            <ExpandableSection keepMounted expanded={adjustmentsOpen} onToggle={()=>setAdjustmentsOpen(!adjustmentsOpen)} title="Ajustes do conteúdo" subtitle="Dificuldade, volume, prioridade e ciclo">
              <OptionField label="Sobrescrita de ciclo" options={[null,'A','B']} value={values.studyCycle} onChange={(studyCycle)=>editValues({...values,studyCycle})}/>
              <OptionField label="Prioridade" options={[null,'A','B','C']} value={values.topicPriority} onChange={(topicPriority)=>editValues({...values,topicPriority})}/>
              <RatingField help="Esforço para compreender e aplicar. Não representa domínio." label="Dificuldade" labels={difficultyLabels} value={values.difficulty} onChange={(difficulty)=>editValues({...values,difficulty})}/>
              <RatingField help="Extensão do conteúdo e das normas. Não é quantidade de tópicos." label="Volume" labels={volumeLabels} value={values.volume} onChange={(volume)=>editValues({...values,volume})}/>
            </ExpandableSection>
            {confirmation&&<Feedback success text={confirmation}/>}<Pressable accessibilityRole="button" accessibilityState={{busy:isSaving,disabled:isSaving}} disabled={isSaving} onPress={()=>void save()} style={[sharedStyles.button,styles.saveButton,isSaving&&styles.disabled]}>{isSaving?<ActivityIndicator color="#FFFFFF"/>:<Text style={sharedStyles.buttonText}>Salvar alterações</Text>}</Pressable>

    </View>;
  }

  const loading = isCatalogLoading || isLoading;
  return (
    <AppScreen
      title="Meu plano"
      subtitle="Configure cada tópico e subtópico do seu estudo"
      statusMessage="Dados pessoais protegidos pela sua conta">
      <View style={styles.toolbar}>
        <Text style={styles.syncText}>{catalog.source === 'SUPABASE' ? 'Catálogo conectado ao Supabase' : 'Catálogo local de referência'}</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: isSaving }} disabled={isSaving} onPress={() => { setConfirmation(null); retryCatalog(); setReloadKey((key) => key + 1); }} style={styles.refresh}>
          <Text style={styles.refreshText}>Atualizar</Text>
        </Pressable>
      </View>

      {catalog.notice.stableKey === TCEGO_NOTICE_PREFIX && <Card>
        <Text style={styles.label}>Diário geral</Text>
        <Text style={styles.fieldHelp}>Registre onde parou, como pretende continuar e o que planeja para os próximos dias.</Text>
        <Link href="/metas" asChild><Pressable accessibilityRole="link" style={styles.refresh}><Text style={styles.refreshText}>Abrir diário geral →</Text></Pressable></Link>
      </Card>}

      {loading && <Card style={styles.statusCard}><ActivityIndicator color={palette.primary} /><Text style={styles.statusText}>Carregando seu plano…</Text></Card>}
      {!isCatalogLoading && catalog.source === 'SUPABASE' && (catalog.pendingStudyCatalogUpdate === '01200' || catalog.studyUnitsAvailable === false) && <Feedback text="Seu banco ainda usa a versão anterior do catálogo. Aplique a atualização 01200 e depois a 01300 no Supabase; então toque em Atualizar. Elas liberam os novos tópicos e subtópicos, incluindo Legislação Institucional. Seus registros existentes estão preservados." warning />}
      {!isCatalogLoading && catalog.source === 'SUPABASE' && catalog.pendingStudyCatalogUpdate === '01300' && <Feedback text="Falta a atualização 01300 para configurar os novos subtópicos de Legislação Institucional. Os demais itens continuam disponíveis. Após aplicá-la no Supabase, toque em Atualizar." warning />}
      {warning && <Feedback text={`${warning} Para salvar, o catálogo deve estar carregado no projeto Supabase.`} warning />}
      {error && <Feedback text={error} />}

      {!loading && <>
        <SectionTitle>Conteúdo do plano</SectionTitle>
        <View style={styles.options}>{(['A', 'B', 'ALL'] as const).map((cycle) => <Choice key={cycle} label={cycle === 'ALL' ? 'Todos' : `Ciclo ${cycle}`} selected={cycleFilter === cycle} onPress={() => { if (isSaving) return; setCycleFilter(cycle); setConfirmation(null); }}/>)}</View>
        <Text style={styles.fieldHelp}>O filtro usa o ciclo efetivo de cada conteúdo e respeita suas sobrescritas.</Text>
        {!activeSubject && <Card><Text style={styles.fieldHelp}>Nenhum conteúdo neste ciclo. Escolha outro ciclo ou Todos.</Text></Card>}
      </>}
      {!loading && activeSubject && (
        <>
          <SectionTitle>Disciplina</SectionTitle>
          <View style={styles.subjectGrid}>
            {visibleSubjects.map((subject) => (
              <Choice key={subject.id} label={`${displayCatalogLabel(subject,presentation)} · ${subject.canonicalText}`} selected={activeSubject?.id === subject.id} onPress={() => { if (isSaving) return; setActiveSubjectId(subject.id); clearSelection(); }} />
            ))}
          </View>

          <SectionTitle>Tópicos e subtópicos</SectionTitle>
          {activeSubject && <Card>
            <PlanReadingPicker key={activeSubject.id} nodes={catalog.nodes} subject={activeSubject} availableNodes={visibleNodes}
              items={items} selectedNodeId={selectedNode?.id ?? null} disabled={isSaving || catalog.source !== 'SUPABASE'} onSelect={selectNode} onClearSelection={clearSelection} renderEditor={renderEditor} />
          </Card>}

          {catalog.notice.stableKey.startsWith('official-notice:tcego:') && <ExpandableSection expanded={criteriaOpen} onToggle={()=>setCriteriaOpen(!criteriaOpen)} title="Critérios do planejamento" subtitle="Referências pessoais de duração, volume e dificuldade">
              <Text style={styles.label}>{TCEGO_PLAN_REFERENCES.version} · 19/09/2026 a 02/10/2026</Text>
              <Text style={styles.fieldHelp}>Referência do planejamento: separada da configuração pessoal e dos resultados realizados. IPE não é nota oficial, domínio ou prioridade A/B/C.</Text>
              {TCEGO_SUBJECT_STRATEGY.map((entry) => <Text key={entry.stableKey} style={styles.strategyRow}>{entry.shortName} · {entry.group === 'GERAIS' ? 'Gerais' : 'Específicos'} · ciclo {entry.cycle} · {entry.normalMinutes} min · {entry.examQuestions} questões · V {entry.volume} · D {entry.difficulty} · IPE {entry.referenceIpe}</Text>)}
          </ExpandableSection>}
        </>
      )}
    </AppScreen>
  );
}

function toEditableValues(item?: StudyPlanItem): StudyPlanItemValues {
  return item ? {
    currentStudyState: item.currentStudyState,
    declaredMasteryLevel: item.declaredMasteryLevel,
    difficulty: item.difficulty,
    includedInPlan: item.includedInPlan,
    studyCycle: item.studyCycle,
    topicPriority: item.topicPriority,
    volume: item.volume,
  } : initialValues;
}

function MasteryField({ onChange, value }: { onChange: (value: DeclaredMasteryLevel | null) => void; value: DeclaredMasteryLevel | null }) {
  const labels: Record<DeclaredMasteryLevel, string> = { 1: 'Inicial', 2: 'Em desenvolvimento', 3: 'Seguro', 4: 'Dominado' };
  return <View style={styles.field}><Text style={styles.label}>Domínio declarado</Text><View style={styles.options}><Choice label="Não avaliado" selected={value === null} onPress={() => onChange(null)} />{([1, 2, 3, 4] as const).map((level) => <Choice key={level} label={labels[level]} selected={value === level} onPress={() => onChange(level)} />)}</View><Text style={styles.fieldHelp}>Avaliação explícita deste item; não é propagada para descendentes.</Text></View>;
}

function OptionField<T extends 'A' | 'B' | 'C' | null>({ label, onChange, options, value }: { label: string; onChange: (value: T) => void; options: readonly T[]; value: T }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.options}>{options.map((option) => <Choice key={option ?? 'null'} label={option ?? 'Não definido'} selected={value === option} onPress={() => onChange(option)} />)}</View></View>;
}

function RatingField({ help, label, labels, onChange, value }: { help:string; label:string; labels:readonly string[]; onChange:(value:number|null)=>void; value:number|null }) {
  const displayed=ratingCategory(value,labels);
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><Text style={styles.fieldHelp}>{help}</Text><View style={styles.options}><Choice label="Não definido" selected={value===null} onPress={()=>onChange(null)}/>{labels.map((name,index)=><Choice key={name} label={name} selected={value!==null&&displayed===name} onPress={()=>onChange(index+1)}/>)}</View>{value!==null&&!Number.isInteger(value)&&<Text style={styles.preserved}>Valor original {value} preservado até uma nova escolha.</Text>}</View>;
}

function Choice({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text numberOfLines={2} style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>;
}

function Feedback({ success, text, warning }: { success?: boolean; text: string; warning?: boolean }) {
  return <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.feedback, success && styles.feedbackSuccess, warning && styles.feedbackWarning]}><Text style={styles.feedbackText}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  toolbar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  syncText: { color: palette.muted, flex: 1, fontSize: 13 },
  refresh: { paddingHorizontal: 10, paddingVertical: 8 },
  refreshText: { color: palette.primary, fontSize: 14, fontWeight: '700' },
  statusCard: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  statusText: { color: palette.muted, fontSize: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subjectGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  choice: { backgroundColor: palette.surface, borderColor: palette.line, borderRadius: 9, borderWidth: 1, maxWidth: 260, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  choiceSelected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  choiceText: { color: palette.ink, fontSize: 13, fontWeight: '600' },
  choiceTextSelected: { color: palette.primary, fontWeight: '800' },
  nodeKind: { color: palette.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  editorTitle: { color: palette.ink, fontSize: 19, fontWeight: '700', lineHeight: 26, marginBottom: 20 },
  path: { color: palette.muted, fontSize: 12, lineHeight: 18, marginBottom: 18, marginTop: -14 },
  label: { color: palette.ink, fontSize: 13, fontWeight: '800', marginBottom: 8 },
  masteryNote: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 9 },
  field: { marginTop: 20 },
  switchCopy: { flex: 1, marginTop: 20 },
  fieldHelp: { color: palette.muted, fontSize: 12 },
  preserved: { color: palette.primary, fontSize: 11, fontWeight: '700', marginTop: 7 },
  feedback: { backgroundColor: '#FBECEC', borderRadius: 8, marginTop: 18, padding: 12 },
  feedbackSuccess: { backgroundColor: palette.primarySoft },
  feedbackWarning: { backgroundColor: palette.accentSoft },
  feedbackText: { color: palette.ink, fontSize: 13, lineHeight: 19 },
  saveButton: { marginTop: 20, minHeight: 48, justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  strategyRow: { borderTopColor: palette.line, borderTopWidth: 1, color: palette.ink, fontSize: 12, lineHeight: 18, marginTop: 8, paddingTop: 8 },
});
