import { useCallback, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen, Card, ExpandableSection, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { StudyPlanItemPicker } from '@/components/study-plan-item-picker';
import { palette } from '@/constants/design';
import { getOrCreateStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { getTodayQuestionCount } from '@/data/repositories/question-batch-repository';
import { getReviews } from '@/data/repositories/review-repository';
import { createPlannedEssayActivity, essayElapsedSeconds, EssayPlanningSchemaUnavailableError, getActiveEssayTimer, getEssayActualSeconds, getPendingEssayRegistration, getPlannedEssayActivities, operateEssayTimer, startEssayTimer, type PlannedEssayActivity } from '@/data/repositories/essay-planning-repository';
import { cancelPlannedBlock, createPlannedBlock, getDailyPlanning, reschedulePlannedBlock, type DailyPlanningSnapshot, type PlannedBlockRecord } from '@/data/repositories/planning-repository';
import type { StudyPlan, StudyPlanItem, UUID } from '@/domain/models';
import type { StudyActivityKind } from '@/domain/models';
import { countStudyFronts, filterPlanItemsForStudyCycle, isTodayStudyCycleFilter, resolveEffectiveStudyCycle, todayStudyCyclePreferenceKey, type TodayStudyCycleFilter } from '@/domain/study-cycle';
import { durationGridStorageKey, INITIAL_DURATION_GRIDS, restoreDurationGrids, september2026Suggestion, totalGridMinutes, variantForSuggestion, type DurationGrid, type StudyDayVariant } from '@/domain/study-schedule';
import { cancelStudyTimer, estimatedElapsedSeconds, finalizeStudyTimer, getActiveStudyTimer, pauseStudyTimer, resumeStudyTimer, startStudyTimer, type ActiveTimer } from '@/data/repositories/study-timer-repository';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';
import { restoreTcegoDurationDefaults, TCEGO_INITIAL_DURATION_DEFAULTS, TCEGO_SUBJECT_STRATEGY, tcegoDaySuggestion, tcegoDurationDefaultsStorageKey, tcegoEssayBudgetMinutes, type TcegoDurationDefaults } from '@/domain/tcego-plan';
import { createPlannedTransverseBlock } from '@/data/repositories/planning-repository';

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
  const [planningOpen,setPlanningOpen]=useState(false);
  const [gradeOpen,setGradeOpen]=useState(false);
  const [essayOpen,setEssayOpen]=useState(false);
  const [timerFormOpen,setTimerFormOpen]=useState(false);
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
  const [durationVariant, setDurationVariant] = useState<StudyDayVariant>(() => { const suggestion = september2026Suggestion(todayInFortaleza()); return suggestion?.kind === 'REGULAR' ? variantForSuggestion(suggestion) : 'A_WITHOUT_ESSAY'; });
  const [durationGrids, setDurationGrids] = useState<Record<StudyDayVariant, DurationGrid>>(() => cloneDurationGrids());
  const [durationSaved, setDurationSaved] = useState(false);
  const [tcegoDurationDefaults,setTcegoDurationDefaults]=useState<TcegoDurationDefaults>({...TCEGO_INITIAL_DURATION_DEFAULTS});
  const [transversePlanningOperationIds,setTransversePlanningOperationIds]=useState<Record<string,UUID>>({});
  const [transverseBlockMinutes,setTransverseBlockMinutes]=useState<Record<string,string>>({});
  const [confirmedTransverseOverage,setConfirmedTransverseOverage]=useState<Record<string,boolean>>({});
  const [essayActivities, setEssayActivities] = useState<PlannedEssayActivity[]>([]);
  const [essayActualToday, setEssayActualToday] = useState(0);
  const [selectedDateEssays, setSelectedDateEssays] = useState<PlannedEssayActivity[]>([]);
  const [activeEssay, setActiveEssay] = useState<PlannedEssayActivity | null>(null);
  const [pendingEssay, setPendingEssay] = useState<PlannedEssayActivity | null>(null);
  const [essaySchemaWarning, setEssaySchemaWarning] = useState<string | null>(null);
  const [essayBlockMinutes, setEssayBlockMinutes] = useState('');
  const [confirmEssayOverage, setConfirmEssayOverage] = useState(false);
  const [essayPlanOperationId, setEssayPlanOperationId] = useState<UUID>(() => createUuid());
  const [essayStartOperationId, setEssayStartOperationId] = useState<UUID>(() => createUuid());
  const [essayActionOperationId, setEssayActionOperationId] = useState<UUID>(() => createUuid());
  const [selectedDatePlanning, setSelectedDatePlanning] = useState<DailyPlanningSnapshot>({ blocks: [], plannedDurationSeconds: 0, actualDurationSeconds: 0 });
  const [essayKind, setEssayKind] = useState<'DISCURSIVE_QUESTION'|'TECHNICAL_INFORMATION'|'ARGUMENTATIVE_ESSAY'>('DISCURSIVE_QUESTION');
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
  const availableFrontCount = useMemo(() => countStudyFronts(availableItems, catalog.nodes), [availableItems, catalog.nodes]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const planSnapshot = await getOrCreateStudyPlanSnapshot(user.id as UUID, catalog.notice);
      const included = planSnapshot.items.filter((item) => item.includedInPlan);
      setPlan(planSnapshot.plan); setItems(planSnapshot.items);
      if (planSnapshot.plan) {
        const [daily, activeTimer, questionCount, reviews] = await Promise.all([getDailyPlanning(planSnapshot.plan.id, today), getActiveStudyTimer(planSnapshot.plan.id), getTodayQuestionCount(planSnapshot.plan.id, today), getReviews(planSnapshot.plan.id)]);
        setSnapshot(daily); setTimer(activeTimer); setTodayQuestionCount(questionCount);
        setEssayActualToday(await getEssayActualSeconds(planSnapshot.plan.id,today)); try { const [plannedEssays, essayTimer, pending] = await Promise.all([getPlannedEssayActivities(planSnapshot.plan.id, today), getActiveEssayTimer(planSnapshot.plan.id), getPendingEssayRegistration(planSnapshot.plan.id)]); setEssayActivities(plannedEssays); setActiveEssay(essayTimer); setPendingEssay(pending); setEssaySchemaWarning(null); } catch (essayError) { if (essayError instanceof EssayPlanningSchemaUnavailableError) { setEssaySchemaWarning(essayError.message); setEssayActivities([]); setActiveEssay(null); setPendingEssay(null); } else throw essayError; }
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
    if (!user || !plan) return () => { current = false; };
    void AsyncStorage.getItem(todayStudyCyclePreferenceKey(user.id, plan.id))
      .then(async (value) => {
        if (!current) return;
        if (isTodayStudyCycleFilter(value)) return setCycleFilter(value);
        if (!true) {
          const legacy = await AsyncStorage.getItem(todayStudyCyclePreferenceKey(user.id));
          if (current && isTodayStudyCycleFilter(legacy)) {
            await AsyncStorage.setItem(todayStudyCyclePreferenceKey(user.id, plan.id), legacy);
            setCycleFilter(legacy);
          }
        }
      })
      .catch(() => { /* ALL remains the safe local default. */ })
      .finally(() => { if (current) setCyclePreferenceReady(true); });
    return () => { current = false; };
  }, [catalog.notice.stableKey, plan, user]);
  useEffect(() => {
    let current = true;
    setDurationGrids(cloneDurationGrids());
    if (!user || !plan) return () => { current = false; };
    void AsyncStorage.getItem(durationGridStorageKey(user.id, plan.id)).then((stored) => {
      if (current) setDurationGrids(restoreDurationGrids(stored));
    }).catch(() => setError('Não foi possível restaurar as durações padrão.'));
    return () => { current = false; };
  }, [plan, user]);
  useEffect(()=>{let current=true;setTcegoDurationDefaults({...TCEGO_INITIAL_DURATION_DEFAULTS});if(!user||!plan)return()=>{current=false};void AsyncStorage.getItem(tcegoDurationDefaultsStorageKey(user.id,plan.id)).then(stored=>{if(current)setTcegoDurationDefaults(restoreTcegoDurationDefaults(stored))}).catch(()=>{if(current)setError('Não foi possível restaurar os padrões TCE-GO.')});return()=>{current=false}},[plan,user]);
  useEffect(() => {
    if (!availableItems.some((item) => item.id === form.planItemId)) setForm((current) => ({ ...current, planItemId: availableItems[0]?.id ?? '' }));
    if (!availableItems.some((item) => item.id === timerItemId)) setTimerItemId(availableItems[0]?.id ?? '');
  }, [availableItems, form.planItemId, timerItemId]);
  useEffect(() => { let current=true; if (!plan || !validDate(form.date)) return () => { current=false; }; void getDailyPlanning(plan.id, form.date).then((value)=>{if(current)setSelectedDatePlanning(value);}).catch((caught) => {if(current)setError(message(caught));}); void getPlannedEssayActivities(plan.id, form.date).then((value)=>{if(current)setSelectedDateEssays(value);}).catch((caught) => { if(!current)return; if (caught instanceof EssayPlanningSchemaUnavailableError) { setEssaySchemaWarning(caught.message); setSelectedDateEssays([]); } else setError(message(caught)); }); return()=>{current=false;}; }, [form.date, plan]);
  useEffect(() => { const interval = setInterval(() => setVisualNow(Date.now()), 1000); return () => clearInterval(interval); }, []);
  useEffect(() => {
    const appState = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => { if (state === 'active') void load(); });
    const reconcile = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') void load(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') { document.addEventListener('visibilitychange', reconcile); window.addEventListener('focus', reconcile); }
    return () => { appState?.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') { document.removeEventListener('visibilitychange', reconcile); window.removeEventListener('focus', reconcile); } };
  }, [load]);

  const nextBlock = snapshot.blocks.find((block) => block.status === 'PLANNED');
  const nextEssay = essayActivities.find((activity) => activity.status === 'PLANNED');
  const essayPlannedToday = essayActivities.filter((activity) => !['CANCELLED'].includes(activity.status)).reduce((sum, activity) => sum + (activity.plannedDurationSeconds ?? 0), 0);
  const dateSuggestion = september2026Suggestion(form.date);
  const isTcego = true;
  const tcegoSuggestion = isTcego ? tcegoDaySuggestion(form.date,tcegoDurationDefaults) : null;
  const suggestedVariant = dateSuggestion?.kind === 'REGULAR' ? variantForSuggestion(dateSuggestion) : null;
  function selectCycleFilter(nextFilter: TodayStudyCycleFilter) {
    setCycleFilter(nextFilter);
    if (user && plan) void AsyncStorage.setItem(todayStudyCyclePreferenceKey(user.id, plan.id), nextFilter)
      .catch(() => setError('Não foi possível salvar a preferência de ciclo neste dispositivo.'));
  }
  const selectedSubjectKey = subjectStableKeyForItem(form.planItemId, items, catalog.nodes);
  const suggestedMinutes = selectedSubjectKey ? (tcegoSuggestion?.subjectMinutes[selectedSubjectKey] ?? durationGrids[durationVariant][selectedSubjectKey]) : undefined;
  const essayBudgetMinutes = tcegoEssayBudgetMinutes(form.date);
  const essayDistributedMinutes = Math.round(selectedDateEssays.filter((activity) => !['CANCELLED'].includes(activity.status)).reduce((sum, activity) => sum + (activity.plannedDurationSeconds ?? 0), 0) / 60);
  const essayRemainingMinutes = essayBudgetMinutes === null ? null : essayBudgetMinutes - essayDistributedMinutes;
  useEffect(()=>setEssayKind(isTcego?'ARGUMENTATIVE_ESSAY':'DISCURSIVE_QUESTION'),[isTcego]);
  useEffect(() => setConfirmEssayOverage(false), [form.date]);
  const distributedMinutes = selectedSubjectKey ? Math.round(selectedDatePlanning.blocks.filter((block) => !['CANCELLED', 'RESCHEDULED'].includes(block.status) && block.studyPlanItemId && subjectStableKeyForItem(block.studyPlanItemId, items, catalog.nodes) === selectedSubjectKey).reduce((sum, block) => sum + block.plannedDurationSeconds, 0) / 60) : 0;
  async function saveDurationGrids() {
    if (!user || !plan) return;
    try { await AsyncStorage.setItem(durationGridStorageKey(user.id, plan.id), JSON.stringify(durationGrids)); setDurationSaved(true); }
    catch { setError('Não foi possível salvar as durações padrão neste dispositivo.'); }
  }
  async function saveTcegoDurationDefaults(){if(!user||!plan)return;try{await AsyncStorage.setItem(tcegoDurationDefaultsStorageKey(user.id,plan.id),JSON.stringify(tcegoDurationDefaults));setDurationSaved(true)}catch{setError('Não foi possível salvar os padrões TCE-GO neste dispositivo.')}}
  async function planTransverse(category:'TEST'|'CORRECTION'|'CLOSING'|'REPORT',budget:number){if(!plan||saving)return;const key=`${form.date}:${category}`;const distributed=Math.round(selectedDatePlanning.blocks.filter(block=>block.transverseCategory===category&&!['CANCELLED','RESCHEDULED'].includes(block.status)).reduce((sum,block)=>sum+block.plannedDurationSeconds,0)/60);const remaining=Math.max(0,budget-distributed);const minutes=Number.parseInt(transverseBlockMinutes[key]??String(remaining),10);if(!Number.isInteger(minutes)||minutes<=0)return setError('Informe uma duração transversal positiva.');if(minutes>remaining&&!confirmedTransverseOverage[key]){setConfirmedTransverseOverage(current=>({...current,[key]:true}));return setError('A duração excede o saldo transversal. Toque novamente para confirmar o excedente explícito.')}const id=transversePlanningOperationIds[key]??createUuid();setTransversePlanningOperationIds(current=>({...current,[key]:id}));setSaving(true);setError(null);try{await createPlannedTransverseBlock({id,operationId:id,planId:plan.id,date:form.date,durationSeconds:minutes*60,category});setTransversePlanningOperationIds(current=>{const next={...current};delete next[key];return next});setTransverseBlockMinutes(current=>{const next={...current};delete next[key];return next});setConfirmedTransverseOverage(current=>({...current,[key]:false}));setSuccess('Atividade transversal planejada explicitamente.');await load();setSelectedDatePlanning(await getDailyPlanning(plan.id,form.date))}catch(caught){setError(message(caught))}finally{setSaving(false)}}
  async function planEssay() { if (saving) return; if (!validDate(form.date)) return setError('Informe uma data válida no formato AAAA-MM-DD.'); const minutes=parseMinutes(essayBlockMinutes); if (!plan || !minutes) return setError('Informe a duração específica do bloco de Redação.'); if(essayBudgetMinutes !== null && minutes>Math.max(0,essayRemainingMinutes??0) && !confirmEssayOverage) return setConfirmEssayOverage(true); setSaving(true); try { await createPlannedEssayActivity({ id:essayPlanOperationId, operationId:essayPlanOperationId, planId: plan.id, kind: essayKind, date: form.date, seconds: minutes * 60 }); setEssayPlanOperationId(createUuid()); setConfirmEssayOverage(false); await load(); } catch (caught) { setError(message(caught)); } finally { setSaving(false); } }
  async function startUnplannedEssay() { if (!plan) return; setSaving(true); try { await startEssayTimer({ id:essayStartOperationId, operationId:essayStartOperationId, planId: plan.id, kind: essayKind }); setEssayStartOperationId(createUuid()); await load(); } catch (caught) { setError(message(caught)); } finally { setSaving(false); } }
  async function essayOperation(activity: PlannedEssayActivity, operation: 'PAUSE'|'RESUME'|'FINALIZE'|'CANCEL'|'START') { setSaving(true); try { if(operation==='START') await startEssayTimer({id:activity.id,operationId:essayActionOperationId,planId:activity.studyPlanId,kind:activity.practiceKind,plannedDate:activity.plannedDate??undefined,plannedSeconds:activity.plannedDurationSeconds??undefined}); else await operateEssayTimer(activity.id,essayActionOperationId,operation); setEssayActionOperationId(createUuid()); await load(); } catch (caught) { setError(message(caught)); } finally { setSaving(false); } }
  function registerPendingEssay(activity: PlannedEssayActivity) { router.push({ pathname: '/discursivas', params: { date: activity.observedDate??today, kind: activity.practiceKind, seconds: String(activity.observedDurationSeconds??0), activityId:activity.id } }); }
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
    {activeEssay && <Card style={styles.timerCard}><Text style={styles.focusLabel}>CRONÔMETRO DISCURSIVO {activeEssay.status === 'RUNNING' ? 'EM EXECUÇÃO' : 'PAUSADO'}</Text><Text style={styles.timerValue}>{formatClock(essayElapsedSeconds(activeEssay))}</Text><Text style={styles.focusDescription}>{activeEssay.practiceKind==='ARGUMENTATIVE_ESSAY'?'Redação dissertativo-argumentativa':activeEssay.practiceKind === 'DISCURSIVE_QUESTION' ? 'Questão discursiva' : 'Peça técnica — Informação'} · {activeEssay.plannedDate ? 'Bloco planejado' : 'Sem bloco'}</Text><View style={styles.actions}>{activeEssay.status === 'RUNNING' ? <Pressable disabled={saving} onPress={() => void essayOperation(activeEssay,'PAUSE')} style={styles.timerButton}><Text style={styles.timerButtonText}>Pausar</Text></Pressable> : <Pressable disabled={saving} onPress={() => void essayOperation(activeEssay,'RESUME')} style={styles.timerButton}><Text style={styles.timerButtonText}>Retomar</Text></Pressable>}<Pressable disabled={saving} onPress={() => void essayOperation(activeEssay,'FINALIZE')} style={styles.timerButton}><Text style={styles.timerButtonText}>Finalizar</Text></Pressable><Pressable disabled={saving} onPress={() => void essayOperation(activeEssay,'CANCEL')} style={styles.timerButton}><Text style={styles.timerDangerText}>Cancelar</Text></Pressable></View></Card>}
    {pendingEssay && <Card><Text style={styles.itemTitle}>Registro discursivo pendente</Text><Text style={styles.muted}>{formatDuration(pendingEssay.observedDurationSeconds ?? 0)} observados. O cronômetro terminou, mas a prática ainda não foi registrada.</Text><Pressable onPress={() => registerPendingEssay(pendingEssay)} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Continuar registro</Text></Pressable></Card>}
    {!loading && <Card style={styles.focusCard}>
      <Text style={styles.focusLabel}>PRÓXIMO BLOCO</Text>
      <Text style={styles.focusTitle}>{nextBlock ? (nextBlock.transverseCategory?{TEST:'Teste',CORRECTION:'Correção',CLOSING:'Fechamento',REPORT:'Relatório'}[nextBlock.transverseCategory]:nodeFor(nextBlock)?.canonicalText ?? 'Item do plano') : nextEssay ? (nextEssay.practiceKind==='ARGUMENTATIVE_ESSAY'?'Redação dissertativo-argumentativa':nextEssay.practiceKind === 'DISCURSIVE_QUESTION' ? 'Questão discursiva' : 'Peça técnica — Informação') : 'Nenhum bloco pendente hoje'}</Text>
      <Text style={styles.focusDescription}>{nextBlock ? `${formatDuration(nextBlock.plannedDurationSeconds)}${nextBlock.plannedLocalStartTime ? ` · ${nextBlock.plannedLocalStartTime}` : ''}` : nextEssay ? formatDuration(nextEssay.plannedDurationSeconds ?? 0) : 'Crie um bloco abaixo quando quiser planejar seu dia.'}</Text>
    </Card>}
    <SectionTitle>Visão do dia</SectionTitle>
    <View style={sharedStyles.grid}>
      <MetricCard label="TEMPO PLANEJADO" value={loading ? '—' : formatDuration(snapshot.plannedDurationSeconds + essayPlannedToday)} detail="Blocos vigentes de hoje"/>
      <MetricCard label="TEMPO REALIZADO" value={loading ? '—' : formatDuration(snapshot.actualDurationSeconds + essayActualToday)} detail="Alocações diárias de sessões"/>
      <MetricCard label="QUESTÕES" value={loading ? '—' : String(todayQuestionCount)} detail="Baterias comuns ativas de hoje"/>
    </View>
    <Pressable onPress={() => router.push('/questoes')} style={styles.retry}><Text style={styles.linkText}>Registrar bateria de questões</Text></Pressable>
    <SectionTitle>Agenda de hoje</SectionTitle>
    {!loading && snapshot.blocks.length === 0 && essayActivities.length === 0 && <Card><Text style={styles.muted}>Nenhuma atividade planejada para hoje.</Text></Card>}
    {snapshot.blocks.map((block) => <Card key={block.id}>
      <View style={sharedStyles.row}><View style={styles.copy}><Text style={styles.itemTitle}>{block.transverseCategory?{TEST:'Teste',CORRECTION:'Correção',CLOSING:'Fechamento',REPORT:'Relatório'}[block.transverseCategory]:nodeFor(block)?.canonicalText??'Item do plano'}</Text><Text style={styles.muted}>{formatDuration(block.plannedDurationSeconds)}{block.plannedLocalStartTime ? ` · ${block.plannedLocalStartTime}` : ''} · {statusLabels[block.status]}</Text></View></View>
      {['PLANNED', 'PARTIALLY_COMPLETED'].includes(block.status) && timer?.plannedStudyBlockId !== block.id && <View style={styles.actions}>{block.transverseCategory?<><Pressable onPress={()=>router.push({pathname:'/registrar',params:{plannedBlockId:block.id}})} style={styles.secondary}><Text style={styles.linkText}>Registrar realização manual</Text></Pressable><Pressable onPress={() => void cancel(block)} style={styles.secondary}><Text style={styles.dangerText}>Cancelar bloco</Text></Pressable></>:<><Pressable disabled={saving || Boolean(timer) || Boolean(activeEssay)} onPress={() => void startTimer(block.studyPlanItemId!, block.id)} style={styles.secondary}><Text style={styles.linkText}>Iniciar cronômetro</Text></Pressable><Pressable onPress={() => router.push({ pathname: '/registrar', params: { plannedBlockId: block.id } })} style={styles.secondary}><Text style={styles.linkText}>Registrar estudo</Text></Pressable><Pressable onPress={() => { setRescheduling(block); setRescheduleDate(today); setRescheduleTime(block.plannedLocalStartTime ?? ''); }} style={styles.secondary}><Text style={styles.linkText}>Reagendar</Text></Pressable><Pressable onPress={() => void cancel(block)} style={styles.secondary}><Text style={styles.dangerText}>Cancelar bloco</Text></Pressable></>}</View>}
      {timer?.plannedStudyBlockId === block.id && <Text style={styles.timerLinkedNotice}>Cronômetro ativo neste bloco. Finalize ou cancele o timer antes de registrar manualmente, cancelar ou reagendar.</Text>}
      {rescheduling?.id === block.id && <View style={styles.reschedule}><Text style={styles.itemTitle}>Novo planejamento</Text><View style={sharedStyles.grid}><Input label="Nova data" value={rescheduleDate} onChangeText={setRescheduleDate}/><Input label="Novo horário (opcional)" value={rescheduleTime} onChangeText={setRescheduleTime}/></View><View style={styles.actions}><Pressable onPress={() => setRescheduling(null)} style={styles.secondary}><Text style={styles.linkText}>Voltar</Text></Pressable><Pressable disabled={saving} onPress={() => void confirmReschedule()} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Confirmar reagendamento</Text></Pressable></View></View>}
    </Card>)}
    {essayActivities.map((activity) => <Card key={activity.id}><Text style={styles.itemTitle}>{activity.practiceKind === 'ARGUMENTATIVE_ESSAY'?'Redação dissertativo-argumentativa':activity.practiceKind === 'DISCURSIVE_QUESTION' ? 'Questão discursiva' : 'Peça técnica — Informação'}</Text><Text style={styles.muted}>{formatDuration(activity.plannedDurationSeconds ?? 0)} · {activity.status}</Text>{activity.status === 'PLANNED' && <View style={styles.actions}><Pressable disabled={Boolean(timer)||Boolean(activeEssay)} onPress={() => void essayOperation(activity, 'START')} style={styles.secondary}><Text style={styles.linkText}>Iniciar cronômetro</Text></Pressable><Pressable onPress={() => void essayOperation(activity, 'CANCEL')} style={styles.secondary}><Text style={styles.dangerText}>Cancelar</Text></Pressable></View>}</Card>)}
    <View style={styles.quickActions}><Pressable accessibilityRole="button" accessibilityState={{expanded:planningOpen}} aria-expanded={planningOpen} onPress={()=>setPlanningOpen(!planningOpen)} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>{planningOpen?'Recolher planejamento':'Planejar bloco'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{expanded:timerFormOpen}} aria-expanded={timerFormOpen} onPress={()=>setTimerFormOpen(!timerFormOpen)} style={styles.secondary}><Text style={styles.linkText}>{timerFormOpen?'Recolher cronômetro':'Iniciar cronômetro'}</Text></Pressable></View>
    <SectionTitle>Revisões previstas</SectionTitle>
    <Card><Text style={styles.itemTitle}>{loading ? '—' : `${todayReviewCount} para hoje`}</Text><Text style={styles.muted}>{loading ? 'Carregando…' : `${overdueReviewCount} pendente${overdueReviewCount === 1 ? '' : 's'} atrasada${overdueReviewCount === 1 ? '' : 's'}`}</Text><Pressable onPress={() => router.push('/revisoes')} style={styles.retry}><Text style={styles.linkText}>Abrir revisões</Text></Pressable></Card>
    <View style={!(planningOpen || timerFormOpen) && styles.collapsed} pointerEvents={planningOpen || timerFormOpen ? 'auto' : 'none'} accessibilityElementsHidden={!(planningOpen || timerFormOpen)} importantForAccessibility={planningOpen || timerFormOpen ? 'auto' : 'no-hide-descendants'}>
    <SectionTitle>Ciclo do planejamento</SectionTitle>
    <Card>
      <View style={styles.cycleOptions}>{(['A', 'B', 'ALL'] as const).map((cycle) => <Choice key={cycle} label={cycle === 'ALL' ? 'Todos' : `Dia ${cycle}`} selected={cycleFilter === cycle} onPress={() => selectCycleFilter(cycle)}/>)}</View>
      <Text style={styles.availability}>{cyclePreferenceReady ? `${availableFrontCount} frente${availableFrontCount === 1 ? '' : 's'} · ${availableItems.length} conteúdo${availableItems.length === 1 ? '' : 's'} disponíve${availableItems.length === 1 ? 'l' : 'is'}` : 'Carregando preferência…'}</Text>
      {unresolvedCount > 0 && <Text style={styles.cycleWarning}>Há {unresolvedCount} conteúdo{unresolvedCount === 1 ? '' : 's'} incluído{unresolvedCount === 1 ? '' : 's'} sem ciclo definido.</Text>}
    </Card>
    </View>
    <View style={!planningOpen && styles.collapsed} pointerEvents={planningOpen ? 'auto' : 'none'} accessibilityElementsHidden={!planningOpen} importantForAccessibility={planningOpen ? 'auto' : 'no-hide-descendants'}>
    <SectionTitle>Planejar bloco</SectionTitle>
    <Card>
      {!plan || availableItems.length === 0 ? <Text style={styles.muted}>{items.some((item) => item.includedInPlan) ? 'Nenhum conteúdo disponível neste ciclo.' : 'Inclua ao menos um item em Meu plano antes de planejar.'}</Text> : <>
        <StudyPlanItemPicker items={availableItems} label="Conteúdo" nodes={catalog.nodes} value={form.planItemId} onChange={(planItemId) => setForm((current) => ({ ...current, planItemId }))}/>
        <View style={sharedStyles.grid}><Input label="Data (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm({ ...form, date })}/><Input label="Duração em minutos" value={form.durationMinutes} onChangeText={(durationMinutes) => setForm({ ...form, durationMinutes })} keyboardType="number-pad"/><Input label="Horário (HH:MM, opcional)" value={form.localStartTime} onChangeText={(localStartTime) => setForm({ ...form, localStartTime })}/></View>
        {suggestedMinutes !== undefined && <><Pressable onPress={() => setForm({ ...form, durationMinutes: String(Math.max(0,suggestedMinutes-distributedMinutes)) })} style={styles.secondary}><Text style={styles.linkText}>Usar saldo da frente: {Math.max(0,suggestedMinutes-distributedMinutes)} min</Text></Pressable><Text style={styles.muted}>{distributedMinutes} min distribuídos em {formatDate(form.date)} · {suggestedMinutes - distributedMinutes} min restantes no orçamento (ajuste livre)</Text></>}
        <Pressable disabled={saving} onPress={() => void createBlock()} style={[sharedStyles.button, styles.actionButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>Criar bloco</Text>}</Pressable>
      </>}
    </Card>
    </View>
    <ExpandableSection keepMounted expanded={gradeOpen} onToggle={()=>setGradeOpen(!gradeOpen)} title="Sugestão da data" subtitle={tcegoSuggestion?`${formatDate(form.date)} · Dia ${tcegoSuggestion.cycle} · ${tcegoSuggestion.kind==='SPECIAL'?'grade especial':'grade normal'}`:'Fora da fase atual'}>
    <Input label="Data da sugestão (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm((current) => ({ ...current, date }))}/>
    <SectionTitle>{isTcego?'Sugestão da fase':'Durações padrão'}</SectionTitle>
    {isTcego?<Card><Text style={styles.itemTitle}>{tcegoSuggestion?`${formatDate(form.date)} · Dia ${tcegoSuggestion.cycle} · ${tcegoSuggestion.kind==='SPECIAL'?'exceção que substitui a grade':'grade normal'}`:'Data fora da fase de 19/09 a 02/10'}</Text>{tcegoSuggestion?<><Text style={styles.muted}>Referência do planejamento; abrir a data não cria registros. Disciplinas: {Object.values(tcegoSuggestion.subjectMinutes).reduce((a,b)=>a+b,0)} min · transversais: {tcegoSuggestion.transverse.reduce((a,b)=>a+b.minutes,0)} min · total {Object.values(tcegoSuggestion.subjectMinutes).reduce((a,b)=>a+b,0)+tcegoSuggestion.transverse.reduce((a,b)=>a+b.minutes,0)} min.</Text>{tcegoSuggestion.transverse.map(activity=>{const key=`${form.date}:${activity.category}`;const distributed=Math.round(selectedDatePlanning.blocks.filter(block=>block.transverseCategory===activity.category&&!['CANCELLED','RESCHEDULED'].includes(block.status)).reduce((sum,block)=>sum+block.plannedDurationSeconds,0)/60);const remaining=Math.max(0,activity.minutes-distributed);return <View key={activity.category}><Text style={styles.muted}>{activity.label} · orçamento {activity.minutes} min · distribuído {distributed} min · restante {remaining} min</Text><View style={styles.actions}><Input label="Duração em minutos" value={transverseBlockMinutes[key]??String(remaining)} keyboardType="number-pad" onChangeText={value=>{setTransverseBlockMinutes(current=>({...current,[key]:value}));setConfirmedTransverseOverage(current=>({...current,[key]:false}))}}/><Pressable disabled={saving||remaining===0&&!transverseBlockMinutes[key]} onPress={()=>void planTransverse(activity.category,activity.minutes)} style={styles.secondary}><Text style={styles.linkText}>Planejar</Text></Pressable></View></View>})}</>:<Text style={styles.cycleWarning}>03/10 trabalho; 04/10 organização do diagnóstico; 05/10 trabalho/prazo; 06/10 inicia outro planejamento com Redação, sem carga inventada.</Text>}<View style={sharedStyles.divider}/><Text style={styles.itemTitle}>Padrões editáveis da grade normal</Text><Text style={styles.muted}>Preferência desta conta e plano. As referências originais continuam disponíveis e as exceções não sobrescrevem estes valores. Blocos existentes não são alterados.</Text><View style={sharedStyles.grid}>{TCEGO_SUBJECT_STRATEGY.map(entry=><Input key={entry.stableKey} label={`${entry.shortName} (referência ${entry.normalMinutes} min)`} value={String(tcegoDurationDefaults[entry.stableKey]??entry.normalMinutes)} keyboardType="number-pad" onChangeText={value=>{const minutes=Math.max(0,Math.min(1440,Number.parseInt(value||'0',10)||0));setTcegoDurationDefaults(current=>({...current,[entry.stableKey]:minutes}));setDurationSaved(false)}}/>)}</View><Pressable onPress={()=>void saveTcegoDurationDefaults()} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Salvar durações padrão</Text></Pressable>{durationSaved&&<Text style={styles.availability}>Padrões salvos neste dispositivo para este plano.</Text>}</Card>:<><Card><Text style={styles.muted}>Preferência local deste plano. Alterar a grade não modifica blocos existentes.</Text>{suggestedVariant ? <Pressable onPress={() => setDurationVariant(suggestedVariant)} style={styles.secondary}><Text style={styles.linkText}>Aplicar sugestão da data: {variantLabel(suggestedVariant)}</Text></Pressable> : <Text style={styles.cycleWarning}>{dateSuggestion?.kind === 'TRANSITION' ? '30/09 não possui grade regular sugerida.' : 'Fora do calendário provisório; escolha uma grade manualmente se desejar.'}</Text>}<View style={styles.options}>{(Object.keys(INITIAL_DURATION_GRIDS) as StudyDayVariant[]).map((variant) => <Choice key={variant} label={variantLabel(variant)} selected={durationVariant === variant} onPress={() => { setDurationVariant(variant); setDurationSaved(false); }}/>)}</View><Text style={styles.itemTitle}>Total: {totalGridMinutes(durationGrids[durationVariant])} min</Text><View style={sharedStyles.grid}>{Object.entries(durationGrids[durationVariant]).map(([key, minutes]) => <Input key={key} label={key === 'ESSAY' ? 'Discursiva (orçamento compartilhado)' : catalog.nodes.find((node) => node.stableKey === key)?.canonicalText ?? key} value={String(minutes)} keyboardType="number-pad" onChangeText={(value) => { const minutesValue = Math.max(0, Number.parseInt(value || '0', 10) || 0); setDurationGrids((current) => ({ ...current, [durationVariant]: { ...current[durationVariant], [key]: minutesValue } })); setDurationSaved(false); }}/>)}</View><Pressable onPress={() => void saveDurationGrids()} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Salvar durações padrão</Text></Pressable>{durationSaved && <Text style={styles.availability}>Durações salvas neste dispositivo.</Text>}</Card><SectionTitle>Discursiva</SectionTitle><Card><Text style={styles.muted}>{scheduleLabel(form.date)} As duas modalidades compartilham um único orçamento de {essayBudgetMinutes} min.</Text>{essaySchemaWarning && <Text style={styles.cycleWarning}>{essaySchemaWarning}</Text>}<View style={styles.options}><Choice label="Questão discursiva" selected={essayKind === 'DISCURSIVE_QUESTION'} onPress={() => setEssayKind('DISCURSIVE_QUESTION')}/><Choice label="Peça técnica — Informação" selected={essayKind === 'TECHNICAL_INFORMATION'} onPress={() => setEssayKind('TECHNICAL_INFORMATION')}/></View><Input label="Duração em minutos" value={essayBlockMinutes} onChangeText={(value) => { setEssayBlockMinutes(value); setConfirmEssayOverage(false); }} keyboardType="number-pad"/><Text style={styles.muted}>{essayDistributedMinutes} min distribuídos em {formatDate(form.date)} · {essayRemainingMinutes} min restantes.</Text>{confirmEssayOverage && <Text style={styles.cycleWarning}>A duração excede o saldo. Toque novamente em Planejar para confirmar o excedente explícito.</Text>}<View style={styles.actions}><Pressable disabled={saving || Boolean(timer) || Boolean(activeEssay) || Boolean(essaySchemaWarning)} onPress={() => void planEssay()} style={[sharedStyles.button, (saving || Boolean(essaySchemaWarning)) && styles.disabled]}><Text style={sharedStyles.buttonText}>Planejar em {formatDate(form.date)}</Text></Pressable><Pressable disabled={saving || Boolean(timer) || Boolean(activeEssay) || Boolean(essaySchemaWarning)} onPress={() => void startUnplannedEssay()} style={[styles.secondary, (saving || Boolean(essaySchemaWarning)) && styles.disabled]}><Text style={styles.linkText}>Iniciar sem bloco</Text></Pressable></View><Pressable onPress={() => router.push('/discursivas')} style={styles.retry}><Text style={styles.linkText}>Praticar ou consultar histórico</Text></Pressable></Card></>}
    </ExpandableSection>
    {isTcego&&<ExpandableSection keepMounted expanded={essayOpen} onToggle={()=>setEssayOpen(!essayOpen)} title="Redação FCC" subtitle="Prática manual; sem treino automático nesta fase"><Card><Input label="Data da Redação (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm((current) => ({ ...current, date }))}/><Text style={styles.itemTitle}>Redação dissertativo-argumentativa</Text><Text style={styles.muted}>{essayBudgetMinutes===0?'Orçamento sugerido nesta fase: 0 min. Uma prática extraordinária somente será criada pela ação explícita abaixo.':form.date>='2026-10-06'?'Orçamento ainda não definido para o novo planejamento; informe manualmente a duração, sem frequência presumida.':'Orçamento não definido; informe manualmente a duração.'}</Text>{essaySchemaWarning&&<Text style={styles.cycleWarning}>{essaySchemaWarning}</Text>}<Input label="Duração em minutos" value={essayBlockMinutes} onChangeText={value=>{setEssayBlockMinutes(value);setConfirmEssayOverage(false)}} keyboardType="number-pad"/>{confirmEssayOverage&&essayBudgetMinutes===0&&<Text style={styles.cycleWarning}>A fase tem orçamento sugerido zero. Toque novamente para confirmar esta prática extraordinária.</Text>}<View style={styles.actions}><Pressable disabled={saving||Boolean(timer)||Boolean(activeEssay)||Boolean(essaySchemaWarning)} onPress={()=>void planEssay()} style={sharedStyles.button}><Text style={sharedStyles.buttonText}>Planejar Redação em {formatDate(form.date)}</Text></Pressable><Pressable disabled={saving||Boolean(timer)||Boolean(activeEssay)||Boolean(essaySchemaWarning)} onPress={()=>void startUnplannedEssay()} style={styles.secondary}><Text style={styles.linkText}>Iniciar cronômetro sem bloco</Text></Pressable></View><Pressable onPress={()=>router.push('/discursivas')} style={styles.retry}><Text style={styles.linkText}>Registrar ou consultar Redações</Text></Pressable></Card></ExpandableSection>}
    <View style={!timerFormOpen && styles.collapsed} pointerEvents={timerFormOpen ? 'auto' : 'none'} accessibilityElementsHidden={!timerFormOpen} importantForAccessibility={timerFormOpen ? 'auto' : 'no-hide-descendants'}>
    <SectionTitle>Iniciar cronômetro sem bloco</SectionTitle>
    <Card>{availableItems.length === 0 ? <Text style={styles.muted}>Nenhum conteúdo disponível neste ciclo.</Text> : <><StudyPlanItemPicker items={availableItems} label="Conteúdo" nodes={catalog.nodes} value={timerItemId} onChange={setTimerItemId}/><Text style={styles.label}>Atividade</Text><View style={styles.options}>{(Object.keys(activityLabels) as StudyActivityKind[]).map((activity) => <Choice key={activity} label={activityLabels[activity]} selected={timerActivity === activity} onPress={() => setTimerActivity(activity)}/>)}</View><Pressable disabled={saving || Boolean(timer) || Boolean(activeEssay)} onPress={() => void startTimer(timerItemId, null)} style={[sharedStyles.button, styles.actionButton, (saving || Boolean(timer)) && styles.disabled]}><Text style={sharedStyles.buttonText}>Iniciar cronômetro</Text></Pressable></>}</Card>
    </View>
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
function cloneDurationGrids(): Record<StudyDayVariant, DurationGrid> { return Object.fromEntries(Object.entries(INITIAL_DURATION_GRIDS).map(([variant, grid]) => [variant, { ...grid }])) as Record<StudyDayVariant, DurationGrid>; }
function variantLabel(variant: StudyDayVariant) { const [cycle, participation] = variant.split('_'); return `Dia ${cycle} · ${participation === 'WITH' ? 'com' : 'sem'} discursiva`; }
function subjectStableKeyForItem(itemId: string, items: readonly StudyPlanItem[], nodes: readonly { id: string; parentId: string | null; kind: string; stableKey: string }[]) { const item = items.find((candidate) => candidate.id === itemId); const byId = new Map(nodes.map((node) => [node.id, node])); let node = item ? byId.get(item.syllabusNodeId) : undefined; while (node && node.kind !== 'SUBJECT') node = node.parentId ? byId.get(node.parentId) : undefined; return node?.stableKey; }
function scheduleLabel(date:string){const suggestion=september2026Suggestion(date);if(!suggestion)return'Calendário regular não definido para esta data.';if(suggestion.kind==='TRANSITION')return'30/09: diagnóstico/transição de 8h; a grade regular não é sugerida.';return`Sugestão de ${formatDate(date)}: Dia ${suggestion.cycle}${suggestion.hasEssay?' com':' sem'} discursiva.`;}

const styles=StyleSheet.create({ collapsed:{display:'none'},quickActions:{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:16},focusCard:{backgroundColor:'#123D38',borderColor:'#123D38',padding:22},timerCard:{backgroundColor:'#123D38',borderColor:'#123D38',padding:22},timerValue:{color:'#FFFFFF',fontSize:38,fontWeight:'700',marginVertical:12,fontVariant:['tabular-nums']},timerButton:{borderColor:'#6E9A90',borderRadius:9,borderWidth:1,padding:11},timerButtonText:{color:'#FFFFFF',fontSize:13,fontWeight:'700'},timerDangerText:{color:'#FFD0D0',fontSize:13,fontWeight:'700'},timerConfirm:{borderTopColor:'#6E9A90',borderTopWidth:1,marginTop:16,paddingTop:14},timerLinkedNotice:{color:palette.accent,fontSize:13,fontWeight:'700',lineHeight:19,marginTop:14},focusLabel:{color:'#AAD2C8',fontSize:11,fontWeight:'800',letterSpacing:1.2},focusTitle:{color:'#FFFFFF',fontSize:24,fontWeight:'700',marginTop:24,marginBottom:5},focusDescription:{color:'#D5E7E2',fontSize:15,lineHeight:22},loading:{alignItems:'center',flexDirection:'row',gap:10},muted:{color:palette.muted,fontSize:13,lineHeight:20},label:{color:palette.ink,fontSize:13,fontWeight:'700',marginBottom:7,marginTop:12},options:{flexDirection:'row',flexWrap:'wrap',gap:8},cycleOptions:{flexDirection:'row',flexWrap:'wrap',gap:8},availability:{color:palette.primary,fontSize:13,fontWeight:'700',marginTop:12},cycleWarning:{color:palette.muted,fontSize:12,lineHeight:18,marginTop:8},choice:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,maxWidth:350,minHeight:44,justifyContent:'center',paddingHorizontal:14,paddingVertical:10},choiceSelected:{backgroundColor:palette.primarySoft,borderColor:palette.primary},choiceText:{color:palette.ink,fontSize:13},choiceTextSelected:{color:palette.primary,fontWeight:'700'},inputField:{flexBasis:200,flexGrow:1},input:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,color:palette.ink,fontSize:15,padding:11},actionButton:{marginTop:18},disabled:{opacity:.55},feedback:{backgroundColor:'#FDECEC',borderRadius:9,marginBottom:12,padding:12},feedbackSuccess:{backgroundColor:palette.primarySoft},feedbackText:{color:palette.ink,fontSize:13},copy:{flex:1},itemTitle:{color:palette.ink,fontSize:15,fontWeight:'700'},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:14},secondary:{borderColor:palette.line,borderRadius:9,borderWidth:1,paddingHorizontal:12,paddingVertical:10},linkText:{color:palette.primary,fontSize:13,fontWeight:'700'},dangerText:{color:palette.danger,fontSize:13,fontWeight:'700'},reschedule:{backgroundColor:palette.canvas,borderRadius:9,marginTop:14,padding:12},retry:{alignSelf:'center',padding:12} });
