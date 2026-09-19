import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import {
  deleteStudySession,
  listRecentStudySessions,
  saveManualStudySession,
  saveTransverseStudySession,
  type StudySessionRecord,
} from '@/data/repositories/study-session-repository';
import { getPlannedBlock } from '@/data/repositories/planning-repository';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { palette } from '@/constants/design';
import type { StudyActivityKind, StudyPlan, StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import { beginBlockRegistration, commonSessionIdentity, registrationContextForBlock, unlinkedTransverseContext } from '@/domain/transverse-registration';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';

const activityLabels: Record<StudyActivityKind, string> = {
  THEORY: 'Teoria', QUESTIONS: 'Questões', REVIEW: 'Revisão', MIXED: 'Mista',
};

type Form = {
  activityKind: StudyActivityKind;
  actualMinutes: string;
  date: string;
  note: string;
  plannedMinutes: string;
  studyPlanItemId: string;
};

function emptyForm(): Form {
  return { activityKind: 'THEORY', actualMinutes: '', date: todayInFortaleza(), note: '', plannedMinutes: '', studyPlanItemId: '' };
}

export default function RegisterScreen() {
  const { plannedBlockId } = useLocalSearchParams<{ plannedBlockId?: string }>();
  const { user } = useAuth();
  const { catalog, isLoading: catalogLoading, retry: retryCatalog, warning } = useOfficialCatalog();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [items, setItems] = useState<StudyPlanItem[]>([]);
  const [sessions, setSessions] = useState<StudySessionRecord[]>([]);
  const [form, setForm] = useState<Form>(emptyForm);
  const [operationId, setOperationId] = useState<UUID>(() => createUuid());
  const [editing, setEditing] = useState<StudySessionRecord | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [deleteCandidate, setDeleteCandidate] = useState<StudySessionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [linkedBlockId, setLinkedBlockId] = useState<UUID | null>(null);
  const [linkedTransverseBlockId, setLinkedTransverseBlockId] = useState<UUID | null>(null);
  const [transverseRemainingSeconds, setTransverseRemainingSeconds] = useState<number | null>(null);
  const [loadedLinkId, setLoadedLinkId] = useState<string | null>(null);
  const [transverse, setTransverse] = useState<{date:string;minutes:string;category:'TEST'|'CORRECTION'|'CLOSING'|'REPORT';note:string}>({ date: todayInFortaleza(), minutes: '', category: 'TEST', note: '' });
  const [transverseOperationId,setTransverseOperationId]=useState<UUID>(()=>createUuid());
  const isTcego = true;

  const nodesById = useMemo(() => new Map(catalog.nodes.map((node) => [node.id, node])), [catalog.nodes]);
  const planNodes = useMemo(() => items.map((item) => nodesById.get(item.syllabusNodeId)).filter((node): node is SyllabusNode => Boolean(node)), [items, nodesById]);
  const subjects = useMemo(() => catalog.nodes.filter((node) => node.kind === 'SUBJECT' && planNodes.some((candidate) => subjectOf(candidate, nodesById)?.id === node.id)), [catalog.nodes, nodesById, planNodes]);
  const visibleItems = items.filter((item) => {
    const node = nodesById.get(item.syllabusNodeId);
    return node && subjectOf(node, nodesById)?.id === selectedSubjectId;
  });

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const snapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      setPlan(snapshot.plan); setItems(snapshot.items.filter((item) => item.includedInPlan));
      setSessions(snapshot.plan ? await listRecentStudySessions(snapshot.plan.id) : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar seus registros.');
    } finally { setLoading(false); }
  }, [catalog.notice, user]);

  useEffect(() => { void load(); }, [load, reload]);
  useEffect(() => {
    if (!selectedSubjectId && subjects[0]) setSelectedSubjectId(subjects[0].id);
  }, [selectedSubjectId, subjects]);
  useEffect(() => {
    if (!linkedTransverseBlockId && !form.studyPlanItemId && visibleItems[0]) setForm((current) => ({ ...current, studyPlanItemId: visibleItems[0].id }));
  }, [form.studyPlanItemId, linkedTransverseBlockId, visibleItems]);
  useEffect(() => {
    if (!plannedBlockId || (plannedBlockId === loadedLinkId && (linkedBlockId||linkedTransverseBlockId)) || loading) return;
    void getPlannedBlock(plannedBlockId as UUID).then((block) => {
      const context=registrationContextForBlock(block);
      const nextOperationId=createUuid();
      const identity=beginBlockRegistration({editing,operationId,linkedBlockId,linkedTransverseBlockId,transverseOperationId},context,nextOperationId);
      setEditing(null);setOperationId(identity.operationId as UUID);setLinkedBlockId(identity.linkedBlockId as UUID|null);setLinkedTransverseBlockId(identity.linkedTransverseBlockId as UUID|null);setTransverseOperationId(identity.transverseOperationId as UUID);
      if(context.kind==='TRANSVERSE'){setTransverseRemainingSeconds(context.transverse.remainingSeconds);setTransverse({date:context.transverse.date,category:context.transverse.category,minutes:context.transverse.minutes,note:context.transverse.note});setForm(emptyForm());}
      else {setTransverseRemainingSeconds(null);setTransverse(current=>({...current,minutes:'',note:''}));setForm({...emptyForm(),date:context.common.date,plannedMinutes:context.common.plannedMinutes,studyPlanItemId:context.common.studyPlanItemId});}
      setLoadedLinkId(plannedBlockId);
      const item = items.find((candidate) => candidate.id === block.studyPlanItemId);
      const node = item ? nodesById.get(item.syllabusNodeId) : null;
      if (node) setSelectedSubjectId(subjectOf(node, nodesById)?.id ?? '');
    }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Não foi possível abrir o bloco planejado.'));
  }, [editing, items, linkedBlockId, linkedTransverseBlockId, loadedLinkId, loading, nodesById, operationId, plannedBlockId, transverseOperationId]);

  function chooseSubject(id: string) {
    const first = items.find((item) => {
      const node = nodesById.get(item.syllabusNodeId);
      return node && subjectOf(node, nodesById)?.id === id;
    });
    setSelectedSubjectId(id); setForm((current) => ({ ...current, studyPlanItemId: first?.id ?? '' }));
    setConfirmation(null);
  }

  async function save() {
    const actualMinutes = parseMinutes(form.actualMinutes);
    const plannedMinutes = form.plannedMinutes.trim() ? parseMinutes(form.plannedMinutes) : null;
    if (!plan || !form.studyPlanItemId) return setError('Selecione um item incluído no seu plano.');
    if (!validDate(form.date)) return setError('Informe uma data válida no formato AAAA-MM-DD.');
    if (!actualMinutes) return setError('A duração realizada deve ser um número inteiro entre 1 e 1.440 minutos.');
    if (form.plannedMinutes.trim() && !plannedMinutes) return setError('A duração planejada deve ser um número inteiro entre 1 e 1.440 minutos.');
    if (form.note.length > 2000) return setError('A observação deve ter no máximo 2.000 caracteres.');
    setSaving(true); setError(null); setConfirmation(null);
    try {
      const identity=commonSessionIdentity({editing,operationId,linkedBlockId});
      await saveManualStudySession({
        activityKind: form.activityKind, actualDurationSeconds: actualMinutes * 60,
        expectedUpdatedAt: identity.expectedUpdatedAt, note: form.note, operationId,
        plannedDurationSeconds: plannedMinutes ? plannedMinutes * 60 : null,
        plannedStudyBlockId: identity.plannedStudyBlockId as UUID|null,
        sessionId: identity.sessionId as UUID, studyDate: form.date,
        studyPlanId: plan.id, studyPlanItemId: form.studyPlanItemId as UUID,
      });
      setConfirmation(editing ? 'Correção salva no Supabase.' : 'Sessão salva no Supabase.');
      resetForm(); await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar. Tente novamente.');
    } finally { setSaving(false); }
  }

  function edit(session: StudySessionRecord) {
    const item = items.find((candidate) => candidate.id === session.studyPlanItemId);
    const node = item ? nodesById.get(item.syllabusNodeId) : null;
    if (!item || !node) return setError('O item desta sessão não está mais disponível no plano atual.');
    setEditing(session); setOperationId(session.id);
    setSelectedSubjectId(subjectOf(node, nodesById)?.id ?? '');
    setForm({ activityKind: session.activityKind, actualMinutes: String(Math.round((session.actualDurationSeconds ?? 0) / 60)), date: session.studyDate, note: session.note ?? '', plannedMinutes: session.plannedDurationSeconds ? String(Math.round(session.plannedDurationSeconds / 60)) : '', studyPlanItemId: item.id });
    setError(null); setConfirmation(null);
  }

  function resetForm() { setEditing(null); setLinkedBlockId(null); setOperationId(createUuid()); setForm(emptyForm()); setDeleteCandidate(null); }

  async function confirmDelete() {
    if (!deleteCandidate) return;
    setDeleting(true); setError(null); setConfirmation(null);
    try {
      await deleteStudySession(deleteCandidate.id);
      if (editing?.id === deleteCandidate.id) resetForm(); else setDeleteCandidate(null);
      setConfirmation('Sessão excluída do Supabase.'); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Não foi possível excluir.'); }
    finally { setDeleting(false); }
  }

  async function saveTransverse() {
    if(saving)return;
    const minutes=parseMinutes(transverse.minutes);if(!plan)return setError('Configure o plano TCE-GO antes de registrar.');if(!validDate(transverse.date)||!minutes)return setError('Informe data válida e duração entre 1 e 1.440 minutos.');
    setSaving(true);setError(null);try{await saveTransverseStudySession({sessionId:transverseOperationId,operationId:transverseOperationId,studyPlanId:plan.id,studyDate:transverse.date,actualDurationSeconds:minutes*60,category:transverse.category,note:transverse.note,plannedStudyBlockId:linkedTransverseBlockId});setTransverseOperationId(createUuid());setTransverse(current=>({...current,minutes:'',note:''}));if(linkedTransverseBlockId){const refreshed=await getPlannedBlock(linkedTransverseBlockId);setTransverseRemainingSeconds(Math.max(0,refreshed.plannedDurationSeconds-refreshed.actualDurationSeconds));}setConfirmation('Atividade transversal realizada foi salva sem disciplina artificial.');await load()}catch(caught){setError(caught instanceof Error?caught.message:'Não foi possível salvar.')}finally{setSaving(false)}
  }

  function unlinkTransverse(){const context=unlinkedTransverseContext(todayInFortaleza());setLinkedTransverseBlockId(context.blockId);setTransverseRemainingSeconds(context.remainingSeconds);setLoadedLinkId(null);setTransverseOperationId(createUuid());setTransverse({date:context.date,minutes:context.minutes,category:context.category,note:context.note});router.replace('/registrar');}

  return <AppScreen title="Registrar" subtitle="Registre uma sessão de estudo" statusMessage="Sessões pessoais protegidas pela sua conta">
    {isTcego&&<Card><Text style={styles.recentTitle}>Atividade transversal realizada</Text><Text style={styles.muted}>Registro manual canônico de teste, correção, fechamento ou relatório. Não cria disciplina e não duplica a duração informativa do simulado.</Text>{linkedTransverseBlockId&&<View style={styles.editBanner}><Text style={styles.editText}>Vinculado ao bloco · saldo de referência {Math.round((transverseRemainingSeconds??0)/60)} min. Informe somente o tempo efetivamente realizado.</Text><Pressable onPress={unlinkTransverse}><Text style={styles.linkText}>Iniciar registro avulso</Text></Pressable></View>}<View style={styles.options}>{(['TEST','CORRECTION','CLOSING','REPORT'] as const).map(category=><Choice key={category} label={{TEST:'Teste',CORRECTION:'Correção',CLOSING:'Fechamento',REPORT:'Relatório'}[category]} selected={transverse.category===category} onPress={()=>setTransverse({...transverse,category})}/>)}</View><View style={sharedStyles.grid}><Input label="Data (AAAA-MM-DD)" value={transverse.date} onChangeText={date=>setTransverse({...transverse,date})}/><Input label="Tempo realizado (minutos)" keyboardType="number-pad" value={transverse.minutes} onChangeText={minutes=>setTransverse({...transverse,minutes})}/></View><FieldLabel text="Observação (opcional)"/><TextInput accessibilityLabel="Observação transversal" maxLength={2000} value={transverse.note} onChangeText={note=>setTransverse({...transverse,note})} style={styles.input}/><Pressable disabled={saving} onPress={()=>void saveTransverse()} style={[sharedStyles.button,saving&&styles.disabled]}><Text style={sharedStyles.buttonText}>Salvar atividade transversal</Text></Pressable></Card>}
    <Card><View style={sharedStyles.row}><View style={styles.sessionCopy}><Text style={styles.recentTitle}>Fez um simulado?</Text><Text style={styles.muted}>Registre Gerais e Específicos sem misturar a duração informativa ao tempo realizado.</Text></View><Pressable onPress={() => router.push('/simulados')} style={styles.secondary}><Text style={styles.linkText}>Registrar simulado</Text></Pressable></View></Card>
    <Card><View style={sharedStyles.row}><View style={styles.sessionCopy}><Text style={styles.recentTitle}>Treinou uma discursiva?</Text><Text style={styles.muted}>Registre uma Redação dissertativo-argumentativa, com correção real opcional.</Text></View><Pressable onPress={() => router.push('/discursivas')} style={styles.secondary}><Text style={styles.linkText}>Registrar Redação</Text></Pressable></View></Card>
    <Card><View style={sharedStyles.row}><View style={styles.sessionCopy}><Text style={styles.recentTitle}>Hora de revisar?</Text><Text style={styles.muted}>Crie, conclua, reagende ou cancele revisões sem misturá-las às sessões.</Text></View><Pressable onPress={() => router.push('/revisoes')} style={styles.secondary}><Text style={styles.linkText}>Registrar revisão</Text></Pressable></View></Card>
    <Card><View style={sharedStyles.row}><View style={styles.sessionCopy}><Text style={styles.recentTitle}>Resolveu questões?</Text><Text style={styles.muted}>Registre rapidamente uma bateria agregada, com resultado e classificação dos erros.</Text></View><Pressable onPress={() => router.push('/questoes')} style={styles.secondary}><Text style={styles.linkText}>Registrar bateria</Text></Pressable></View></Card>
    <View style={styles.toolbar}><Text style={styles.syncText}>{catalog.source === 'SUPABASE' ? 'Catálogo conectado ao Supabase' : 'Catálogo local de referência'}</Text><Pressable onPress={() => { retryCatalog(); setReload((value) => value + 1); }} style={styles.link}><Text style={styles.linkText}>Atualizar</Text></Pressable></View>
    {(loading || catalogLoading) && <Card style={styles.loading}><ActivityIndicator color={palette.primary}/><Text style={styles.muted}>Carregando plano e sessões…</Text></Card>}
    {warning && <Feedback warning text={warning}/>}
    {error && <Feedback text={error}/>}
    {confirmation && <Feedback success text={confirmation}/>}
    {!loading && !plan && <Card><Text style={styles.recentTitle}>Plano ainda não configurado</Text><Text style={styles.muted}>Inclua ao menos uma disciplina ou tópico em Meu plano antes de registrar uma sessão.</Text></Card>}
    {!loading && plan && items.length === 0 && <Card><Text style={styles.recentTitle}>Nenhum item incluído</Text><Text style={styles.muted}>Marque um item como incluído em Meu plano para registrar estudo.</Text></Card>}
    {!loading && plan && items.length > 0 && <Card>
      {linkedBlockId && !editing && <View style={styles.editBanner}><Text style={styles.editText}>Registrando a partir de um bloco planejado existente</Text></View>}
      {editing && <View style={styles.editBanner}><Text style={styles.editText}>Editando sessão de {formatDate(editing.studyDate)}</Text><Pressable onPress={resetForm}><Text style={styles.linkText}>Cancelar</Text></Pressable></View>}
      <FieldLabel text="Disciplina"/><View style={styles.options}>{subjects.map((subject) => <Choice key={subject.id} label={subject.canonicalText} selected={subject.id === selectedSubjectId} onPress={() => chooseSubject(subject.id)}/>)}</View>
      <FieldLabel text="Tópico ou subtópico (quando aplicável)"/><View style={styles.nodeList}>{visibleItems.map((item) => { const node = nodesById.get(item.syllabusNodeId)!; return <Choice key={item.id} label={`${node.kind === 'SUBJECT' ? 'Disciplina' : node.kind === 'TOPIC' ? 'Tópico' : 'Subtópico'} · ${node.canonicalText}`} selected={item.id === form.studyPlanItemId} onPress={() => setForm({ ...form, studyPlanItemId: item.id })}/>; })}</View>
      <FieldLabel text="Tipo de atividade"/><View style={styles.options}>{(Object.keys(activityLabels) as StudyActivityKind[]).map((kind) => <Choice key={kind} label={activityLabels[kind]} selected={form.activityKind === kind} onPress={() => setForm({ ...form, activityKind: kind })}/>)}</View>
      <View style={sharedStyles.grid}><Input label="Data (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm({ ...form, date })}/><Input label="Tempo realizado (minutos)" keyboardType="number-pad" value={form.actualMinutes} onChangeText={(actualMinutes) => setForm({ ...form, actualMinutes })}/><Input editable={!linkedBlockId} label="Tempo planejado (minutos, opcional)" keyboardType="number-pad" value={form.plannedMinutes} onChangeText={(plannedMinutes) => setForm({ ...form, plannedMinutes })}/></View>
      <FieldLabel text="Observação (opcional)"/><TextInput accessibilityLabel="Observação" multiline maxLength={2000} onChangeText={(note) => setForm({ ...form, note })} placeholder="Anotações sobre a sessão" style={[styles.input, styles.notes]} value={form.note}/>
      <Pressable accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={() => void save()} style={[sharedStyles.button, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>{editing ? 'Salvar correção' : 'Salvar no Supabase'}</Text>}</Pressable>
    </Card>}
    <SectionTitle>Registros recentes</SectionTitle>
    {!loading && sessions.length === 0 && <Card><Text style={styles.recentTitle}>Sem registros</Text><Text style={styles.muted}>As sessões realizadas aparecerão aqui.</Text></Card>}
    {sessions.map((session) => { const item = items.find((candidate) => candidate.id === session.studyPlanItemId); const node = item ? nodesById.get(item.syllabusNodeId) : null; const transverseLabel=session.transverseCategory?{TEST:'Teste',CORRECTION:'Correção',CLOSING:'Fechamento',REPORT:'Relatório'}[session.transverseCategory]:null;return <Card key={session.id}>
      <View style={sharedStyles.row}><View style={styles.sessionCopy}><Text style={styles.recentTitle}>{transverseLabel??node?.canonicalText??'Item do plano'}</Text><Text style={styles.muted}>{session.isTimed ? 'Cronometrada' : 'Manual'} · {formatDate(session.studyDate)} · {transverseLabel?'Atividade transversal':activityLabels[session.activityKind]} · {formatDuration(session.actualDurationSeconds ?? 0)} realizada{session.plannedDurationSeconds ? ` · ${formatDuration(session.plannedDurationSeconds)} planejada` : ''}</Text>{session.note && <Text style={styles.note}>{session.note}</Text>}</View><View style={styles.actions}>{!session.isTimed&&!session.transverseCategory && <Pressable onPress={() => edit(session)} style={styles.link}><Text style={styles.linkText}>Editar</Text></Pressable>}<Pressable onPress={() => setDeleteCandidate(session)} style={styles.link}><Text style={styles.deleteText}>Excluir</Text></Pressable></View></View>
      {deleteCandidate?.id === session.id && <View accessibilityRole="alert" style={styles.deleteConfirm}><Text style={styles.deleteQuestion}>Excluir definitivamente esta sessão?</Text><View style={styles.options}><Pressable disabled={deleting} onPress={() => setDeleteCandidate(null)} style={styles.secondary}><Text style={styles.linkText}>Cancelar</Text></Pressable><Pressable disabled={deleting} onPress={() => void confirmDelete()} style={styles.danger}>{deleting ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>Confirmar exclusão</Text>}</Pressable></View></View>}
    </Card>; })}
  </AppScreen>;
}

function Input({ label, ...props }: { editable?: boolean; label: string; value: string; onChangeText: (value: string) => void; keyboardType?: 'number-pad' }) { return <View style={styles.inputField}><FieldLabel text={label}/><TextInput accessibilityLabel={label} style={styles.input} {...props}/></View>; }
function FieldLabel({ text }: { text: string }) { return <Text style={styles.label}>{text}</Text>; }
function Choice({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>; }
function Feedback({ success, text, warning }: { success?: boolean; text: string; warning?: boolean }) { return <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.feedback, success && styles.feedbackSuccess, warning && styles.feedbackWarning]}><Text style={styles.feedbackText}>{text}</Text></View>; }
function subjectOf(node: SyllabusNode, nodes: Map<string, SyllabusNode>) { let current: SyllabusNode | undefined = node; while (current && current.kind !== 'SUBJECT') current = current.parentId ? nodes.get(current.parentId) : undefined; return current; }
function parseMinutes(value: string) { const number = Number(value); return Number.isInteger(number) && number >= 1 && number <= 1440 ? number : null; }
function validDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const [year, month, day] = value.split('-').map(Number); const date = new Date(Date.UTC(year, month - 1, day)); return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day; }
function todayInFortaleza() { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value; return `${get('year')}-${get('month')}-${get('day')}`; }
function formatDate(value: string) { const [year, month, day] = value.split('-'); return `${day}/${month}/${year}`; }
function formatDuration(seconds: number) { const minutes = Math.round(seconds / 60); const hours = Math.floor(minutes / 60); const rest = minutes % 60; return hours ? `${hours}h${rest ? ` ${rest}min` : ''}` : `${rest}min`; }
function createUuid(): UUID { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => { const random = Math.floor(Math.random() * 16); return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16); }) as UUID; }

const styles = StyleSheet.create({
  toolbar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }, syncText: { color: palette.muted, flex: 1, fontSize: 13 }, loading: { alignItems: 'center', flexDirection: 'row', gap: 10 }, muted: { color: palette.muted, fontSize: 13, lineHeight: 19, marginTop: 4 }, recentTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' }, label: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 14 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, nodeList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { backgroundColor: '#FAFBFC', borderColor: palette.line, borderRadius: 9, borderWidth: 1, maxWidth: 400, minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 }, choiceSelected: { backgroundColor: palette.primarySoft, borderColor: palette.primary }, choiceText: { color: palette.ink, fontSize: 13 }, choiceTextSelected: { color: palette.primary, fontWeight: '700' }, inputField: { flexBasis: 220, flexGrow: 1 }, input: { backgroundColor: '#FAFBFC', borderColor: palette.line, borderRadius: 9, borderWidth: 1, color: palette.ink, fontSize: 15, paddingHorizontal: 13, paddingVertical: 11 }, notes: { height: 86, marginBottom: 18, textAlignVertical: 'top' }, disabled: { opacity: .55 }, feedback: { backgroundColor: '#FDECEC', borderRadius: 9, marginBottom: 12, padding: 12 }, feedbackSuccess: { backgroundColor: palette.primarySoft }, feedbackWarning: { backgroundColor: palette.accentSoft }, feedbackText: { color: palette.ink, fontSize: 13, lineHeight: 19 }, editBanner: { alignItems: 'center', backgroundColor: palette.primarySoft, borderRadius: 9, flexDirection: 'row', justifyContent: 'space-between', padding: 12 }, editText: { color: palette.primary, fontSize: 13, fontWeight: '700' }, link: { padding: 8 }, linkText: { color: palette.primary, fontSize: 13, fontWeight: '700' }, deleteText: { color: palette.danger, fontSize: 13, fontWeight: '700' }, sessionCopy: { flex: 1 }, actions: { alignItems: 'flex-end' }, note: { color: palette.ink, fontSize: 13, lineHeight: 19, marginTop: 8 }, deleteConfirm: { backgroundColor: '#FDECEC', borderRadius: 9, marginTop: 14, padding: 12 }, deleteQuestion: { color: palette.ink, fontSize: 14, fontWeight: '700', marginBottom: 10 }, secondary: { borderColor: palette.line, borderRadius: 9, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 }, danger: { alignItems: 'center', backgroundColor: palette.danger, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10 },
});
