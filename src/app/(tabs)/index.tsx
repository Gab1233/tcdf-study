import { useCallback, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { palette } from '@/constants/design';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { getTodayQuestionCount } from '@/data/repositories/question-batch-repository';
import { getReviews } from '@/data/repositories/review-repository';
import { cancelPlannedBlock, createPlannedBlock, getDailyPlanning, reschedulePlannedBlock, type DailyPlanningSnapshot, type PlannedBlockRecord } from '@/data/repositories/planning-repository';
import type { StudyPlan, StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import type { StudyActivityKind } from '@/domain/models';
import { filterPlanItemsForStudyCycle, isTodayStudyCycleFilter, resolveEffectiveStudyCycle, todayStudyCyclePreferenceKey, type TodayStudyCycleFilter } from '@/domain/study-cycle';
import { cancelStudyTimer, estimatedElapsedSeconds, finalizeStudyTimer, getActiveStudyTimer, pauseStudyTimer, resumeStudyTimer, startStudyTimer, type ActiveTimer } from '@/data/repositories/study-timer-repository';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';

const statusLabels: Record<PlannedBlockRecord['status'], string> = { PLANNED: 'Planejado', PARTIALLY_COMPLETED: 'Parcialmente realizado', COMPLETED: 'Concluído', CANCELLED: 'Cancelado', RESCHEDULED: 'Reagendado' };
const activityLabels: Record<StudyActivityKind, string> = { THEORY: 'Teoria', QUESTIONS: 'Questões', REVIEW: 'Revisão', MIXED: 'Mista' };

type BlockForm = { date: string; durationMinutes: string; localStartTime: string; planItemId: string };
const newForm = (): BlockForm => ({ date: todayInFortaleza(), durationMinutes: '', localStartTime: '', planItemId: '' });

export default function TodayScreen() {
  const { user } = useAuth();
  const { catalog, isLoading: catalogLoading, retry: retryCatalog } = useOfficialCatalog();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [items, setItems] = useState<StudyPlanItem[]>([]);
  const [snapshot, setSnapshot] = useState<DailyPlanningSnapshot>({ blocks: [], plannedDurationSeconds: 0, actualDurationSeconds: 0 });
  const [form, setForm] = useState<BlockForm>(newForm);
  const [operationId, setOperationId] = useState<UUID>(() => createUuid());
  const [rescheduling, setRescheduling] = useState<PlannedBlockRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayInFortaleza());
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleOperationId, setRescheduleOperationId] = useState<UUID>(() => createUuid());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [todayQuestionCount, setTodayQuestionCount] = useState(0);
  const [todayReviewCount, setTodayReviewCount] = useState(0);
  const [overdueReviewCount, setOverdueReviewCount] = useState(0);
  const [timerActivity, setTimerActivity] = useState<StudyActivityKind>('THEORY');
  const [timerItemId, setTimerItemId] = useState('');
  const [timerStartId, setTimerStartId] = useState<UUID>(() => createUuid());
  const [timerActionId, setTimerActionId] = useState<UUID>(() => createUuid());
  const [timerSessionId, setTimerSessionId] = useState<UUID>(() => createUuid());
  const [confirmTimerCancel, setConfirmTimerCancel] = useState(false);
  const [cycleFilter, setCycleFilter] = useState<TodayStudyCycleFilter>('ALL');
  const [cyclePreferenceReady, setCyclePreferenceReady] = useState(false);
  const [, setVisualNow] = useState(Date.now());
  const today = todayInFortaleza();
  const nodes = useMemo(() => new Map(catalog.nodes.map((node) => [node.id, node])), [catalog.nodes]);
  const availableItems = useMemo(
    () => filterPlanItemsForStudyCycle(items, catalog.nodes, cycleFilter),
    [catalog.nodes, cycleFilter, items],
  );
  const unresolvedCount = useMemo(
    () => items.filter((item) => item.includedInPlan && !resolveEffectiveStudyCycle(item, items, catalog.nodes).cycle).length,
    [catalog.nodes, items],
  );

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const planSnapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      const included = planSnapshot.items.filter((item) => item.includedInPlan);
      setPlan(planSnapshot.plan); setItems(planSnapshot.items);
      if (planSnapshot.plan) {
        const [daily, activeTimer, questionCount, reviews] = await Promise.all([getDailyPlanning(planSnapshot.plan.id, today), getActiveStudyTimer(planSnapshot.plan.id), getTodayQuestionCount(planSnapshot.plan.id, today), getReviews(planSnapshot.plan.id)]);
        setSnapshot(daily); setTimer(activeTimer); setTodayQuestionCount(questionCount);
        setTodayReviewCount(reviews.filter((review) => review.status === 'SCHEDULED' && review.scheduledDate === today).length);
        setOverdueReviewCount(reviews.filter((review) => review.status === 'SCHEDULED' && review.scheduledDate < today).length);
      } else { setSnapshot({ blocks: [], plannedDurationSeconds: 0, actualDurationSeconds: 0 }); setTimer(null); setTodayQuestionCount(0); setTodayReviewCount(0); setOverdueReviewCount(0); }
      setForm((current) => ({ ...current, planItemId: current.planItemId || included[0]?.id || '' }));
      setTimerItemId((current) => current || included[0]?.id || '');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o dia.'); }
    finally { setLoading(false); }
  }, [catalog.notice, today, user]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let current = true;
    setCycleFilter('ALL');
    setCyclePreferenceReady(false);
    if (!user) return () => { current = false; };
    void AsyncStorage.getItem(todayStudyCyclePreferenceKey(user.id))
      .then((value) => { if (current && isTodayStudyCycleFilter(value)) setCycleFilter(value); })
      .catch(() => { /* ALL remains the safe local default. */ })
      .finally(() => { if (current) setCyclePreferenceReady(true); });
    return () => { current = false; };
  }, [user]);
  useEffect(() => {
    if (!availableItems.some((item) => item.id === form.planItemId)) setForm((current) => ({ ...current, planItemId: availableItems[0]?.id ?? '' }));
    if (!availableItems.some((item) => item.id === timerItemId)) setTimerItemId(availableItems[0]?.id ?? '');
  }, [availableItems, form.planItemId, timerItemId]);
  useEffect(() => { const interval = setInterval(() => setVisualNow(Date.now()), 1000); return () => clearInterval(interval); }, []);
  useEffect(() => {
    const appState = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => { if (state === 'active') void load(); });
    const reconcile = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') void load(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') { document.addEventListener('visibilitychange', reconcile); window.addEventListener('focus', reconcile); }
    return () => { appState?.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') { document.removeEventListener('visibilitychange', reconcile); window.removeEventListener('focus', reconcile); } };
  }, [load]);

  const nextBlock = snapshot.blocks.find((block) => block.status === 'PLANNED');
  function selectCycleFilter(nextFilter: TodayStudyCycleFilter) {
    setCycleFilter(nextFilter);
    if (user) void AsyncStorage.setItem(todayStudyCyclePreferenceKey(user.id), nextFilter)
      .catch(() => setError('Não foi possível salvar a preferência de ciclo neste dispositivo.'));
  }
  async function createBlock() {
    const minutes = parseMinutes(form.durationMinutes);
    if (!plan || !form.planItemId) return setError('Selecione um item incluído no plano.');
    if (!validDate(form.date)) return setError('Informe uma data válida no formato AAAA-MM-DD.');
    if (!minutes) return setError('A duração deve ser de 1 a 1.440 minutos.');
    if (!validTime(form.localStartTime)) return setError('Informe o horário no formato HH:MM ou deixe vazio.');
    setSaving(true); setError(null); setSuccess(null);
    try {
      await createPlannedBlock({ id: operationId, operationId, planId: plan.id, planItemId: form.planItemId as UUID, date: form.date, durationSeconds: minutes * 60, localStartTime: form.localStartTime || null });
      setSuccess(form.date === today ? 'Bloco adicionado à agenda de hoje.' : `Bloco planejado para ${formatDate(form.date)}.`);
      setOperationId(createUuid()); setForm(newForm()); await load();
    } catch (caught) { setError(message(caught)); }
    finally { setSaving(false); }
  }
  async function cancel(block: PlannedBlockRecord) {
    setSaving(true); setError(null); setSuccess(null);
    try { await cancelPlannedBlock(block); setSuccess('Bloco cancelado e preservado no histórico.'); await load(); }
    catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }
  async function confirmReschedule() {
    if (!rescheduling || !validDate(rescheduleDate) || !validTime(rescheduleTime)) return setError('Informe data válida e horário HH:MM opcional.');
    setSaving(true); setError(null); setSuccess(null);
    try {
      await reschedulePlannedBlock(rescheduling, { id: rescheduleOperationId, operationId: rescheduleOperationId, date: rescheduleDate, localStartTime: rescheduleTime || null });
      setSuccess(`Bloco reagendado explicitamente para ${formatDate(rescheduleDate)}.`); setRescheduling(null); setRescheduleOperationId(createUuid()); await load();
    } catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }
  function nodeFor(block: PlannedBlockRecord) { const item = items.find((candidate) => candidate.id === block.studyPlanItemId); return item ? nodes.get(item.syllabusNodeId) : null; }
  function timerNode(active: ActiveTimer) { const item = items.find((candidate) => candidate.id === active.studyPlanItemId); return item ? nodes.get(item.syllabusNodeId) : null; }
  async function timerOperation(operation: 'pause' | 'resume' | 'finalize' | 'cancel') {
    if (!timer) return; setSaving(true); setError(null); setSuccess(null);
    try {
      if (operation === 'pause') await pauseStudyTimer(timer.id, timerActionId);
      if (operation === 'resume') await resumeStudyTimer(timer.id, timerActionId);
      if (operation === 'finalize') await finalizeStudyTimer(timer.id, timerActionId, timerSessionId);
      if (operation === 'cancel') await cancelStudyTimer(timer.id, timerActionId);
      setTimerActionId(createUuid()); setTimerSessionId(createUuid()); setConfirmTimerCancel(false);
      setSuccess(operation === 'finalize' ? 'Sessão cronometrada salva no Supabase.' : operation === 'cancel' ? 'Cronômetro cancelado sem criar sessão.' : operation === 'pause' ? 'Cronômetro pausado no Supabase.' : 'Cronômetro retomado no Supabase.'); await load();
    } catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }
  async function startTimer(planItemId: string, blockId: UUID | null) {
    if (!plan || !planItemId) return setError('Selecione um item incluído no plano.');
    setSaving(true); setError(null); setSuccess(null);
    try { await startStudyTimer({ timerId: timerStartId, operationId: timerStartId, planId: plan.id, planItemId: planItemId as UUID, plannedBlockId: blockId, activityKind: timerActivity }); setTimerStartId(createUuid()); setSuccess('Cronômetro iniciado e confirmado pelo Supabase.'); await load(); }
    catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }

  return <AppScreen title="Hoje" subtitle={`Seu plano para ${formatDate(today)}`} action={<SettingsLink />} statusMessage="Planejamento definido por você · America/Fortaleza">
    {(loading || catalogLoading) && <Card style={styles.loading}><ActivityIndicator color={palette.primary}/><Text style={styles.muted}>Carregando planejamento real…</Text></Card>}
    {error && <Feedback text={error}/>}
    {success && <Feedback success text={success}/>}
    {timer && <Card style={styles.timerCard}>
      <Text style={styles.focusLabel}>CRONÔMETRO {timer.status === 'RUNNING' ? 'EM EXECUÇÃO' : 'PAUSADO'}</Text>
      <Text style={styles.timerValue}>{formatClock(estimatedElapsedSeconds(timer))}</Text>
      <Text style={styles.focusDescription}>{timerNode(timer)?.canonicalText ?? 'Item do plano'} · {timer.plannedStudyBlockId ? 'Bloco planejado' : 'Sem bloco'} · {activityLabels[timer.activityKind]}</Text>
      <View style={styles.actions}>{timer.status === 'RUNNING' ? <Pressable disabled={saving} onPress={() => void timerOperation('pause')} style={styles.timerButton}><Text style={styles.timerButtonText}>Pausar</Text></Pressable> : <Pressable disabled={saving} onPress={() => void timerOperation('resume')} style={styles.timerButton}><Text style={styles.timerButtonText}>Retomar</Text></Pressable>}<Pressable disabled={saving} onPress={() => void timerOperation('finalize')} style={styles.timerButton}><Text style={styles.timerButtonText}>Finalizar</Text></Pressable><Pressable disabled={saving} onPress={() => setConfirmTimerCancel(true)} style={styles.timerButton}><Text style={styles.timerDangerText}>Cancelar</Text></Pressable></View>
      {confirmTimerCancel && <View style={styles.timerConfirm}><Text style={styles.focusDescription}>Descartar este cronômetro sem criar sessão?</Text><View style={styles.actions}><Pressable onPress={() => setConfirmTimerCancel(false)} style={styles.timerButton}><Text style={styles.timerButtonText}>Voltar</Text></Pressable><Pressable disabled={saving} onPress={() => void timerOperation('cancel')} style={styles.timerButton}><Text style={styles.timerDangerText}>Confirmar descarte</Text></Pressable></View></View>}
    </Card>}
    {!loading && <Card style={styles.focusCard}>
      <Text style={styles.focusLabel}>PRÓXIMO BLOCO</Text>
      <Text style={styles.focusTitle}>{nextBlock ? nodeFor(nextBlock)?.canonicalText ?? 'Item do plano' : 'Nenhum bloco pendente hoje'}</Text>
      <Text style={styles.focusDescription}>{nextBlock ? `${formatDuration(nextBlock.plannedDurationSeconds)}${nextBlock.plannedLocalStartTime ? ` · ${nextBlock.plannedLocalStartTime}` : ''}` : 'Crie um bloco abaixo quando quiser planejar seu dia.'}</Text>
    </Card>}
    <SectionTitle>Visão do dia</SectionTitle>
    <View style={sharedStyles.grid}>
      <MetricCard label="TEMPO PLANEJADO" value={loading ? '—' : formatDuration(snapshot.plannedDurationSeconds)} detail="Blocos vigentes de hoje"/>
      <MetricCard label="TEMPO REALIZADO" value={loading ? '—' : formatDuration(snapshot.actualDurationSeconds)} detail="Alocações diárias de sessões"/>
      <MetricCard label="QUESTÕES" value={loading ? '—' : String(todayQuestionCount)} detail="Baterias comuns ativas de hoje"/>
    </View>
    <Pressable onPress={() => router.push('/questoes')} style={styles.retry}><Text style={styles.linkText}>Registrar bateria de questões</Text></Pressable>
    <SectionTitle>Revisões previstas</SectionTitle>
    <Card><Text style={styles.itemTitle}>{loading ? '—' : `${todayReviewCount} para hoje`}</Text><Text style={styles.muted}>{loading ? 'Carregando…' : `${overdueReviewCount} pendente${overdueReviewCount === 1 ? '' : 's'} atrasada${overdueReviewCount === 1 ? '' : 's'}`}</Text><Pressable onPress={() => router.push('/revisoes')} style={styles.retry}><Text style={styles.linkText}>Abrir revisões</Text></Pressable></Card>
    <SectionTitle>Ciclo do planejamento</SectionTitle>
    <Card>
      <View style={styles.cycleOptions}>{(['A', 'B', 'ALL'] as const).map((cycle) => <Choice key={cycle} label={cycle === 'ALL' ? 'Todos' : `Dia ${cycle}`} selected={cycleFilter === cycle} onPress={() => selectCycleFilter(cycle)}/>)}</View>
      <Text style={styles.availability}>{cyclePreferenceReady ? `${availableItems.length} conteúdo${availableItems.length === 1 ? '' : 's'} disponíve${availableItems.length === 1 ? 'l' : 'is'}` : 'Carregando preferência…'}</Text>
      {unresolvedCount > 0 && <Text style={styles.cycleWarning}>Há {unresolvedCount} conteúdo{unresolvedCount === 1 ? '' : 's'} incluído{unresolvedCount === 1 ? '' : 's'} sem ciclo definido.</Text>}
    </Card>
    <SectionTitle>Planejar bloco</SectionTitle>
    <Card>
      {!plan || availableItems.length === 0 ? <Text style={styles.muted}>{items.some((item) => item.includedInPlan) ? 'Nenhum conteúdo disponível neste ciclo.' : 'Inclua ao menos um item em Meu plano antes de planejar.'}</Text> : <>
        <Text style={styles.label}>Item do plano</Text>
        <View style={styles.options}>{availableItems.map((item) => <Choice key={item.id} label={hierarchicalLabel(nodes.get(item.syllabusNodeId), nodes)} selected={form.planItemId === item.id} onPress={() => setForm({ ...form, planItemId: item.id })}/>)}</View>
        <View style={sharedStyles.grid}><Input label="Data (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm({ ...form, date })}/><Input label="Duração (minutos)" value={form.durationMinutes} onChangeText={(durationMinutes) => setForm({ ...form, durationMinutes })} keyboardType="number-pad"/><Input label="Horário (HH:MM, opcional)" value={form.localStartTime} onChangeText={(localStartTime) => setForm({ ...form, localStartTime })}/></View>
        <Pressable disabled={saving} onPress={() => void createBlock()} style={[sharedStyles.button, styles.actionButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>Criar bloco</Text>}</Pressable>
      </>}
    </Card>
    <SectionTitle>Iniciar cronômetro sem bloco</SectionTitle>
    <Card>{availableItems.length === 0 ? <Text style={styles.muted}>Nenhum conteúdo disponível neste ciclo.</Text> : <><Text style={styles.label}>Item do plano</Text><View style={styles.options}>{availableItems.map((item) => <Choice key={item.id} label={hierarchicalLabel(nodes.get(item.syllabusNodeId), nodes)} selected={timerItemId === item.id} onPress={() => setTimerItemId(item.id)}/>)}</View><Text style={styles.label}>Atividade</Text><View style={styles.options}>{(Object.keys(activityLabels) as StudyActivityKind[]).map((activity) => <Choice key={activity} label={activityLabels[activity]} selected={timerActivity === activity} onPress={() => setTimerActivity(activity)}/>)}</View><Pressable disabled={saving || Boolean(timer)} onPress={() => void startTimer(timerItemId, null)} style={[sharedStyles.button, styles.actionButton, (saving || Boolean(timer)) && styles.disabled]}><Text style={sharedStyles.buttonText}>Iniciar cronômetro</Text></Pressable></>}</Card>
    <SectionTitle>Agenda de hoje</SectionTitle>
    {!loading && snapshot.blocks.length === 0 && <Card><Text style={styles.muted}>Nenhuma atividade planejada para hoje.</Text></Card>}
    {snapshot.blocks.map((block) => <Card key={block.id}>
      <View style={sharedStyles.row}><View style={styles.copy}><Text style={styles.itemTitle}>{nodeFor(block)?.canonicalText ?? 'Item do plano'}</Text><Text style={styles.muted}>{formatDuration(block.plannedDurationSeconds)}{block.plannedLocalStartTime ? ` · ${block.plannedLocalStartTime}` : ''} · {statusLabels[block.status]}</Text></View></View>
      {['PLANNED', 'PARTIALLY_COMPLETED'].includes(block.status) && timer?.plannedStudyBlockId !== block.id && <View style={styles.actions}><Pressable disabled={Boolean(timer)} onPress={() => void startTimer(block.studyPlanItemId, block.id)} style={styles.secondary}><Text style={styles.linkText}>Iniciar cronômetro</Text></Pressable><Pressable onPress={() => router.push({ pathname: '/registrar', params: { plannedBlockId: block.id } })} style={styles.secondary}><Text style={styles.linkText}>Registrar estudo</Text></Pressable><Pressable onPress={() => { setRescheduling(block); setRescheduleDate(today); setRescheduleTime(block.plannedLocalStartTime ?? ''); }} style={styles.secondary}><Text style={styles.linkText}>Reagendar</Text></Pressable><Pressable onPress={() => void cancel(block)} style={styles.secondary}><Text style={styles.dangerText}>Cancelar bloco</Text></Pressable></View>}
      {timer?.plannedStudyBlockId === block.id && <Text style={styles.timerLinkedNotice}>Cronômetro ativo neste bloco. Finalize ou cancele o timer antes de registrar manualmente, cancelar ou reagendar.</Text>}
      {rescheduling?.id === block.id && <View style={styles.reschedule}><Text style={styles.itemTitle}>Novo planejamento</Text><View style={sharedStyles.grid}><Input label="Nova data" value={rescheduleDate} onChangeText={setRescheduleDate}/><Input label="Novo horário (opcional)" value={rescheduleTime} onChangeText={setRescheduleTime}/></View><View style={styles.actions}><Pressable onPress={() => setRescheduling(null)} style={styles.secondary}><Text style={styles.linkText}>Voltar</Text></Pressable><Pressable disabled={saving} onPress={() => void confirmReschedule()} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Confirmar reagendamento</Text></Pressable></View></View>}
    </Card>)}
    <Pressable onPress={() => { retryCatalog(); void load(); }} style={styles.retry}><Text style={styles.linkText}>Atualizar dados</Text></Pressable>
  </AppScreen>;
}

function Input({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; keyboardType?: 'number-pad' }) { return <View style={styles.inputField}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} style={styles.input} {...props}/></View>; }
function Choice({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text></Pressable>; }
function Feedback({ success, text }: { success?: boolean; text: string }) { return <View accessibilityRole="alert" style={[styles.feedback, success && styles.feedbackSuccess]}><Text style={styles.feedbackText}>{text}</Text></View>; }
function message(value: unknown) { return value instanceof Error ? value.message : 'Não foi possível concluir a operação.'; }
function parseMinutes(value: string) { const number = Number(value); return Number.isInteger(number) && number >= 1 && number <= 1440 ? number : null; }
function validDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const [y,m,d]=value.split('-').map(Number); const date=new Date(Date.UTC(y,m-1,d)); return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d; }
function validTime(value: string) { return value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value); }
function todayInFortaleza() { const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const get=(type:Intl.DateTimeFormatPartTypes)=>parts.find((part)=>part.type===type)?.value; return `${get('year')}-${get('month')}-${get('day')}`; }
function formatDate(value:string){const [y,m,d]=value.split('-');return `${d}/${m}/${y}`;}
function formatDuration(seconds:number){const minutes=Math.round(seconds/60);const hours=Math.floor(minutes/60);const rest=minutes%60;return hours?`${hours}h${rest?` ${rest}min`:''}`:`${rest}min`;}
function formatClock(seconds:number){const hours=Math.floor(seconds/3600);const minutes=Math.floor(seconds%3600/60);const rest=seconds%60;return [hours,minutes,rest].map((value)=>String(value).padStart(2,'0')).join(':');}
function createUuid():UUID{return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,(character)=>{const random=Math.floor(Math.random()*16);return(character==='x'?random:(random&0x3)|0x8).toString(16);}) as UUID;}
function hierarchicalLabel(node: SyllabusNode | undefined, nodes: ReadonlyMap<string, SyllabusNode>) { if (!node) return 'Item do plano'; let parent = node.parentId ? nodes.get(node.parentId) : undefined; while (parent && parent.kind === 'SECTION') parent = parent.parentId ? nodes.get(parent.parentId) : undefined; return parent && parent.kind !== 'SECTION' ? `${parent.canonicalText} › ${node.canonicalText}` : node.canonicalText; }

const styles=StyleSheet.create({ focusCard:{backgroundColor:'#123D38',borderColor:'#123D38',padding:22},timerCard:{backgroundColor:'#123D38',borderColor:'#123D38',padding:22},timerValue:{color:'#FFFFFF',fontSize:38,fontWeight:'700',marginVertical:12,fontVariant:['tabular-nums']},timerButton:{borderColor:'#6E9A90',borderRadius:9,borderWidth:1,padding:11},timerButtonText:{color:'#FFFFFF',fontSize:13,fontWeight:'700'},timerDangerText:{color:'#FFD0D0',fontSize:13,fontWeight:'700'},timerConfirm:{borderTopColor:'#6E9A90',borderTopWidth:1,marginTop:16,paddingTop:14},timerLinkedNotice:{color:palette.accent,fontSize:13,fontWeight:'700',lineHeight:19,marginTop:14},focusLabel:{color:'#AAD2C8',fontSize:11,fontWeight:'800',letterSpacing:1.2},focusTitle:{color:'#FFFFFF',fontSize:24,fontWeight:'700',marginTop:24,marginBottom:5},focusDescription:{color:'#D5E7E2',fontSize:15,lineHeight:22},loading:{alignItems:'center',flexDirection:'row',gap:10},muted:{color:palette.muted,fontSize:13,lineHeight:20},label:{color:palette.ink,fontSize:13,fontWeight:'700',marginBottom:7,marginTop:12},options:{flexDirection:'row',flexWrap:'wrap',gap:8},cycleOptions:{flexDirection:'row',flexWrap:'wrap',gap:8},availability:{color:palette.primary,fontSize:13,fontWeight:'700',marginTop:12},cycleWarning:{color:palette.muted,fontSize:12,lineHeight:18,marginTop:8},choice:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,maxWidth:350,minHeight:44,justifyContent:'center',paddingHorizontal:14,paddingVertical:10},choiceSelected:{backgroundColor:palette.primarySoft,borderColor:palette.primary},choiceText:{color:palette.ink,fontSize:13},choiceTextSelected:{color:palette.primary,fontWeight:'700'},inputField:{flexBasis:200,flexGrow:1},input:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,color:palette.ink,fontSize:15,padding:11},actionButton:{marginTop:18},disabled:{opacity:.55},feedback:{backgroundColor:'#FDECEC',borderRadius:9,marginBottom:12,padding:12},feedbackSuccess:{backgroundColor:palette.primarySoft},feedbackText:{color:palette.ink,fontSize:13},copy:{flex:1},itemTitle:{color:palette.ink,fontSize:15,fontWeight:'700'},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:14},secondary:{borderColor:palette.line,borderRadius:9,borderWidth:1,paddingHorizontal:12,paddingVertical:10},linkText:{color:palette.primary,fontSize:13,fontWeight:'700'},dangerText:{color:palette.danger,fontSize:13,fontWeight:'700'},reschedule:{backgroundColor:palette.canvas,borderRadius:9,marginTop:14,padding:12},retry:{alignSelf:'center',padding:12} });
