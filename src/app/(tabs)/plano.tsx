import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import {
  getStudyPlanSnapshot,
  saveStudyPlanItem,
  type StudyPlanItemValues,
} from '@/data/repositories/study-plan-repository';
import type { DeclaredMasteryLevel, StudyPlanItem, StudyState, SyllabusNode, UUID } from '@/domain/models';
import { palette } from '@/constants/design';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';
import { TCEGO_PLAN_REFERENCES, TCEGO_SUBJECT_STRATEGY } from '@/domain/tcego-plan';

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
  const [items, setItems] = useState<Map<string, StudyPlanItem>>(new Map());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [values, setValues] = useState<StudyPlanItemValues>(initialValues);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const selectableNodes = useMemo(
    () => catalog.nodes.filter((node) => node.kind !== 'SECTION'),
    [catalog.nodes],
  );
  const subjects = useMemo(
    () => selectableNodes.filter((node) => node.kind === 'SUBJECT'),
    [selectableNodes],
  );
  const selectedNode = selectableNodes.find((node) => node.id === selectedNodeId) ?? subjects[0] ?? null;
  const activeSubject = selectedNode
    ? subjects.find((subject) => selectedNode.stableKey.startsWith(`${subject.stableKey}/`) || selectedNode.id === subject.id) ?? null
    : null;
  const visibleNodes = activeSubject
    ? selectableNodes.filter((node) => node.id === activeSubject.id || node.stableKey.startsWith(`${activeSubject.stableKey}/`))
    : [];

  const loadPlan = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setError(null);
    try {
      const snapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      setItems(new Map(snapshot.items.map((item) => [item.syllabusNodeId, item])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar seu plano.');
    } finally {
      setIsLoading(false);
    }
  }, [catalog.notice, user]);

  useEffect(() => { void loadPlan(); }, [loadPlan, reloadKey]);

  useEffect(() => {
    const nextNode = selectedNode ?? subjects[0];
    if (!nextNode) return;
    if (!selectedNodeId) setSelectedNodeId(nextNode.id);
    setValues(toEditableValues(items.get(nextNode.id)));
  }, [items, selectedNode, selectedNodeId, subjects]);

  function selectNode(node: SyllabusNode) {
    setSelectedNodeId(node.id);
    setValues(toEditableValues(items.get(node.id)));
    setError(null);
    setConfirmation(null);
  }

  async function save() {
    if (!user || !selectedNode) return;
    setIsSaving(true);
    setError(null);
    setConfirmation(null);
    try {
      const saved = await saveStudyPlanItem(user.id as UUID, catalog.notice, selectedNode, values);
      setItems((current) => new Map(current).set(saved.syllabusNodeId, saved));
      setValues(toEditableValues(saved));
      setConfirmation(`Alterações de “${selectedNode.canonicalText}” salvas no Supabase.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar.');
    } finally {
      setIsSaving(false);
    }
  }

  const loading = isCatalogLoading || isLoading;
  return (
    <AppScreen
      title="Meu plano"
      subtitle="Organize disciplinas e tópicos sem alterar o edital oficial"
      statusMessage="Dados pessoais protegidos pela sua conta">
      <View style={styles.toolbar}>
        <Text style={styles.syncText}>{catalog.source === 'SUPABASE' ? 'Catálogo conectado ao Supabase' : 'Catálogo local de referência'}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setConfirmation(null); retryCatalog(); setReloadKey((key) => key + 1); }} style={styles.refresh}>
          <Text style={styles.refreshText}>Atualizar</Text>
        </Pressable>
      </View>

      {loading && <Card style={styles.statusCard}><ActivityIndicator color={palette.primary} /><Text style={styles.statusText}>Carregando seu plano…</Text></Card>}
      {warning && <Feedback text={`${warning} Para salvar, o catálogo deve estar carregado no projeto Supabase.`} warning />}
      {error && <Feedback text={error} />}

      {!loading && selectedNode && (
        <>
          {catalog.notice.stableKey.startsWith('official-notice:tcego:') && <>
            <SectionTitle>Referências do planejamento</SectionTitle>
            <Card>
              <Text style={styles.label}>{TCEGO_PLAN_REFERENCES.version} · 19/09/2026 a 02/10/2026</Text>
              <Text style={styles.fieldHelp}>USER_STRATEGY: referências pessoais, separadas da configuração editável e dos resultados realizados. IPE não é nota oficial, domínio ou prioridade A/B/C.</Text>
              {TCEGO_SUBJECT_STRATEGY.map((entry) => <Text key={entry.stableKey} style={styles.strategyRow}>{entry.shortName} · {entry.group === 'GERAIS' ? 'Gerais' : 'Específicos'} · ciclo {entry.cycle} · {entry.normalMinutes} min · {entry.examQuestions} questões · V {entry.volume} · D {entry.difficulty} · IPE {entry.referenceIpe} · inéditas {entry.newQuestionsPeriod1}/{entry.newQuestionsPeriod2}</Text>)}
              <Text style={styles.masteryNote}>Período 1: 420 inéditas de estudo + T1 separado (70) + 60 repetidas. Período 2: 480 inéditas de estudo + T2 separado (70) + 80 repetidas.</Text>
            </Card>
          </>}
          <SectionTitle>Disciplina</SectionTitle>
          <View style={styles.options}>
            {subjects.map((subject) => (
              <Choice key={subject.id} label={subject.canonicalText} selected={activeSubject?.id === subject.id} onPress={() => selectNode(subject)} />
            ))}
          </View>

          <SectionTitle>Disciplina, tópico ou subtópico</SectionTitle>
          <Card>
            {visibleNodes.map((node) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: selectedNode.id === node.id }}
                key={node.id}
                onPress={() => selectNode(node)}
                style={[styles.nodeRow, selectedNode.id === node.id && styles.nodeRowSelected, { paddingLeft: 12 + Math.max(0, node.depth - 1) * 12 }]}>
                <View style={[styles.stateDot, items.has(node.id) && styles.stateDotSaved]} />
                <View style={styles.nodeCopy}>
                  <Text style={styles.nodeKind}>{node.kind === 'SUBJECT' ? 'DISCIPLINA' : node.kind === 'TOPIC' ? 'TÓPICO' : 'SUBTÓPICO'}</Text>
                  <Text style={styles.nodeName}>{node.originalReference ? `${node.originalReference} · ` : ''}{node.canonicalText}</Text>
                </View>
                <Text style={styles.nodeState}>{stateLabels[items.get(node.id)?.currentStudyState ?? 'NOT_STARTED']}</Text>
              </Pressable>
            ))}
          </Card>

          <SectionTitle>Configuração do item</SectionTitle>
          <Card>
            <Text accessibilityRole="header" style={styles.editorTitle}>{selectedNode.canonicalText}</Text>
            <Text style={styles.label}>Estado de estudo</Text>
            <View style={styles.options}>
              {(Object.keys(stateLabels) as StudyState[]).map((state) => (
                <Choice key={state} label={stateLabels[state]} selected={values.currentStudyState === state} onPress={() => setValues({ ...values, currentStudyState: state })} />
              ))}
            </View>
            <Text style={styles.masteryNote}>“Dominado” é sempre uma escolha explícita do usuário; o app não aplica esse estado automaticamente.</Text>

            <OptionField label="Ciclo de estudo" options={[null, 'A', 'B']} value={values.studyCycle} onChange={(studyCycle) => setValues({ ...values, studyCycle })} />
            <OptionField label="Prioridade do tópico" options={[null, 'A', 'B', 'C']} value={values.topicPriority} onChange={(topicPriority) => setValues({ ...values, topicPriority })} />
            <MasteryField value={values.declaredMasteryLevel} onChange={(declaredMasteryLevel) => setValues({ ...values, declaredMasteryLevel })} />
            <NumberField label="Dificuldade" value={values.difficulty} onChange={(difficulty) => setValues({ ...values, difficulty })} />
            <NumberField label="Volume" value={values.volume} onChange={(volume) => setValues({ ...values, volume })} />

            <View style={sharedStyles.row}>
              <View style={styles.switchCopy}><Text style={styles.label}>Incluído no plano</Text><Text style={styles.fieldHelp}>Pode ser alterado sem excluir o item.</Text></View>
              <Switch accessibilityLabel="Incluído no plano" onValueChange={(includedInPlan) => setValues({ ...values, includedInPlan })} value={values.includedInPlan} trackColor={{ true: palette.primarySoft }} thumbColor={values.includedInPlan ? palette.primary : palette.muted} />
            </View>

            {confirmation && <Feedback success text={confirmation} />}
            <Pressable accessibilityRole="button" accessibilityState={{ busy: isSaving, disabled: isSaving }} disabled={isSaving} onPress={() => void save()} style={[sharedStyles.button, styles.saveButton, isSaving && styles.disabled]}>
              {isSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={sharedStyles.buttonText}>Salvar no Supabase</Text>}
            </Pressable>
          </Card>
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

function NumberField({ label, onChange, value }: { label: string; onChange: (value: number | null) => void; value: number | null }) {
  const options = [null, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as const;
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.options}>{options.map((option) => <Choice key={option ?? 'null'} label={option === null ? 'Não definido' : String(option)} selected={value === option} onPress={() => onChange(option)} />)}</View></View>;
}

function Choice({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text numberOfLines={2} style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>;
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
  choice: { backgroundColor: palette.surface, borderColor: palette.line, borderRadius: 9, borderWidth: 1, maxWidth: 260, minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  choiceSelected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  choiceText: { color: palette.ink, fontSize: 13, fontWeight: '600' },
  choiceTextSelected: { color: palette.primary, fontWeight: '800' },
  nodeRow: { alignItems: 'center', borderBottomColor: palette.line, borderBottomWidth: 1, flexDirection: 'row', gap: 10, minHeight: 58, paddingRight: 8, paddingVertical: 9 },
  nodeRowSelected: { backgroundColor: palette.primarySoft },
  stateDot: { backgroundColor: palette.line, borderRadius: 4, height: 8, width: 8 },
  stateDotSaved: { backgroundColor: palette.primary },
  nodeCopy: { flex: 1 },
  nodeKind: { color: palette.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  nodeName: { color: palette.ink, fontSize: 13, lineHeight: 19, marginTop: 2 },
  nodeState: { color: palette.primary, fontSize: 11, fontWeight: '700', maxWidth: 90, textAlign: 'right' },
  editorTitle: { color: palette.ink, fontSize: 19, fontWeight: '700', lineHeight: 26, marginBottom: 20 },
  label: { color: palette.ink, fontSize: 13, fontWeight: '800', marginBottom: 8 },
  masteryNote: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 9 },
  field: { marginTop: 20 },
  switchCopy: { flex: 1, marginTop: 20 },
  fieldHelp: { color: palette.muted, fontSize: 12 },
  feedback: { backgroundColor: '#FBECEC', borderRadius: 8, marginTop: 18, padding: 12 },
  feedbackSuccess: { backgroundColor: palette.primarySoft },
  feedbackWarning: { backgroundColor: palette.accentSoft },
  feedbackText: { color: palette.ink, fontSize: 13, lineHeight: 19 },
  saveButton: { marginTop: 20, minHeight: 48, justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  strategyRow: { borderTopColor: palette.line, borderTopWidth: 1, color: palette.ink, fontSize: 12, lineHeight: 18, marginTop: 8, paddingTop: 8 },
});
