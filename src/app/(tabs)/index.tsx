import { useCallback, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { palette } from '@/constants/design';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { cancelPlannedBlock, createPlannedBlock, getDailyPlanning, reschedulePlannedBlock, type DailyPlanningSnapshot, type PlannedBlockRecord } from '@/data/repositories/planning-repository';
import type { StudyPlan, StudyPlanItem, SyllabusNode, UUID } from '@/domain/models';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';

const statusLabels: Record<PlannedBlockRecord['status'], string> = { PLANNED: 'Planejado', PARTIALLY_COMPLETED: 'Parcialmente realizado', COMPLETED: 'Concluído', CANCELLED: 'Cancelado', RESCHEDULED: 'Reagendado' };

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
  const today = todayInFortaleza();
  const nodes = useMemo(() => new Map(catalog.nodes.map((node) => [node.id, node])), [catalog.nodes]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const planSnapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      const included = planSnapshot.items.filter((item) => item.includedInPlan);
      setPlan(planSnapshot.plan); setItems(included);
      setSnapshot(planSnapshot.plan ? await getDailyPlanning(planSnapshot.plan.id, today) : { blocks: [], plannedDurationSeconds: 0, actualDurationSeconds: 0 });
      setForm((current) => ({ ...current, planItemId: current.planItemId || included[0]?.id || '' }));
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o dia.'); }
    finally { setLoading(false); }
  }, [catalog.notice, today, user]);
  useEffect(() => { void load(); }, [load]);

  const nextBlock = snapshot.blocks.find((block) => block.status === 'PLANNED');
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

  return <AppScreen title="Hoje" subtitle={`Seu plano para ${formatDate(today)}`} action={<SettingsLink />} statusMessage="Planejamento definido por você · America/Fortaleza">
    {(loading || catalogLoading) && <Card style={styles.loading}><ActivityIndicator color={palette.primary}/><Text style={styles.muted}>Carregando planejamento real…</Text></Card>}
    {error && <Feedback text={error}/>}
    {success && <Feedback success text={success}/>}
    {!loading && <Card style={styles.focusCard}>
      <Text style={styles.focusLabel}>PRÓXIMO BLOCO</Text>
      <Text style={styles.focusTitle}>{nextBlock ? nodeFor(nextBlock)?.canonicalText ?? 'Item do plano' : 'Nenhum bloco pendente hoje'}</Text>
      <Text style={styles.focusDescription}>{nextBlock ? `${formatDuration(nextBlock.plannedDurationSeconds)}${nextBlock.plannedLocalStartTime ? ` · ${nextBlock.plannedLocalStartTime}` : ''}` : 'Crie um bloco abaixo quando quiser planejar seu dia.'}</Text>
    </Card>}
    <SectionTitle>Visão do dia</SectionTitle>
    <View style={sharedStyles.grid}>
      <MetricCard label="TEMPO PLANEJADO" value={loading ? '—' : formatDuration(snapshot.plannedDurationSeconds)} detail="Blocos vigentes de hoje"/>
      <MetricCard label="TEMPO REALIZADO" value={loading ? '—' : formatDuration(snapshot.actualDurationSeconds)} detail="Alocações diárias de sessões"/>
      <MetricCard label="QUESTÕES" value="—" detail="Módulo de questões ainda não implementado"/>
    </View>
    <SectionTitle>Planejar bloco</SectionTitle>
    <Card>
      {!plan || items.length === 0 ? <Text style={styles.muted}>Inclua ao menos um item em Meu plano antes de planejar.</Text> : <>
        <Text style={styles.label}>Item do plano</Text>
        <View style={styles.options}>{items.map((item) => <Choice key={item.id} label={nodes.get(item.syllabusNodeId)?.canonicalText ?? 'Item do plano'} selected={form.planItemId === item.id} onPress={() => setForm({ ...form, planItemId: item.id })}/>)}</View>
        <View style={sharedStyles.grid}><Input label="Data (AAAA-MM-DD)" value={form.date} onChangeText={(date) => setForm({ ...form, date })}/><Input label="Duração (minutos)" value={form.durationMinutes} onChangeText={(durationMinutes) => setForm({ ...form, durationMinutes })} keyboardType="number-pad"/><Input label="Horário (HH:MM, opcional)" value={form.localStartTime} onChangeText={(localStartTime) => setForm({ ...form, localStartTime })}/></View>
        <Pressable disabled={saving} onPress={() => void createBlock()} style={[sharedStyles.button, styles.actionButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>Criar bloco</Text>}</Pressable>
      </>}
    </Card>
    <SectionTitle>Agenda de hoje</SectionTitle>
    {!loading && snapshot.blocks.length === 0 && <Card><Text style={styles.muted}>Nenhuma atividade planejada para hoje.</Text></Card>}
    {snapshot.blocks.map((block) => <Card key={block.id}>
      <View style={sharedStyles.row}><View style={styles.copy}><Text style={styles.itemTitle}>{nodeFor(block)?.canonicalText ?? 'Item do plano'}</Text><Text style={styles.muted}>{formatDuration(block.plannedDurationSeconds)}{block.plannedLocalStartTime ? ` · ${block.plannedLocalStartTime}` : ''} · {statusLabels[block.status]}</Text></View></View>
      {['PLANNED', 'PARTIALLY_COMPLETED'].includes(block.status) && <View style={styles.actions}><Pressable onPress={() => router.push({ pathname: '/registrar', params: { plannedBlockId: block.id } })} style={styles.secondary}><Text style={styles.linkText}>Registrar estudo</Text></Pressable><Pressable onPress={() => { setRescheduling(block); setRescheduleDate(today); setRescheduleTime(block.plannedLocalStartTime ?? ''); }} style={styles.secondary}><Text style={styles.linkText}>Reagendar</Text></Pressable><Pressable onPress={() => void cancel(block)} style={styles.secondary}><Text style={styles.dangerText}>Cancelar bloco</Text></Pressable></View>}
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
function createUuid():UUID{return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,(character)=>{const random=Math.floor(Math.random()*16);return(character==='x'?random:(random&0x3)|0x8).toString(16);}) as UUID;}

const styles=StyleSheet.create({ focusCard:{backgroundColor:'#123D38',borderColor:'#123D38',padding:22},focusLabel:{color:'#AAD2C8',fontSize:11,fontWeight:'800',letterSpacing:1.2},focusTitle:{color:'#FFFFFF',fontSize:24,fontWeight:'700',marginTop:24,marginBottom:5},focusDescription:{color:'#D5E7E2',fontSize:15,lineHeight:22},loading:{alignItems:'center',flexDirection:'row',gap:10},muted:{color:palette.muted,fontSize:13,lineHeight:20},label:{color:palette.ink,fontSize:13,fontWeight:'700',marginBottom:7,marginTop:12},options:{flexDirection:'row',flexWrap:'wrap',gap:8},choice:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,maxWidth:350,padding:10},choiceSelected:{backgroundColor:palette.primarySoft,borderColor:palette.primary},choiceText:{color:palette.ink,fontSize:13},choiceTextSelected:{color:palette.primary,fontWeight:'700'},inputField:{flexBasis:200,flexGrow:1},input:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,color:palette.ink,fontSize:15,padding:11},actionButton:{marginTop:18},disabled:{opacity:.55},feedback:{backgroundColor:'#FDECEC',borderRadius:9,marginBottom:12,padding:12},feedbackSuccess:{backgroundColor:palette.primarySoft},feedbackText:{color:palette.ink,fontSize:13},copy:{flex:1},itemTitle:{color:palette.ink,fontSize:15,fontWeight:'700'},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:14},secondary:{borderColor:palette.line,borderRadius:9,borderWidth:1,paddingHorizontal:12,paddingVertical:10},linkText:{color:palette.primary,fontSize:13,fontWeight:'700'},dangerText:{color:palette.danger,fontSize:13,fontWeight:'700'},reschedule:{backgroundColor:palette.canvas,borderRadius:9,marginTop:14,padding:12},retry:{alignSelf:'center',padding:12} });
