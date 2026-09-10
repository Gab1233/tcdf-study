import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import { cancelTimeGoal, createTimeGoalVersion, getWeeklyGoalSnapshot, type WeeklyGoalSnapshot } from '@/data/repositories/goal-repository';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import type { Goal, StudyPlan, UUID } from '@/domain/models';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';

export default function GoalsScreen() {
  const { user } = useAuth();
  const { catalog, isLoading: catalogLoading, retry: retryCatalog } = useOfficialCatalog();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [snapshot, setSnapshot] = useState<WeeklyGoalSnapshot>({ goals: [], actualDurationSeconds: 0 });
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [operationId, setOperationId] = useState<UUID>(() => createUuid());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelCandidate, setCancelCandidate] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const week = currentWeekInFortaleza();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const planSnapshot = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      setPlan(planSnapshot.plan);
      setSnapshot(planSnapshot.plan ? await getWeeklyGoalSnapshot(planSnapshot.plan.id, week.startsOn, week.endsOn) : { goals: [], actualDurationSeconds: 0 });
    } catch (caught) { setError(message(caught)); } finally { setLoading(false); }
  }, [catalog.notice, user, week.endsOn, week.startsOn]);
  useEffect(() => { void load(); }, [load]);

  const active = snapshot.goals.find((goal) => goal.status === 'ACTIVE') ?? null;
  const target = active?.targetValue ?? null;
  const progress = target && target > 0 ? Math.min(100, Math.round(snapshot.actualDurationSeconds / target * 100)) : null;

  async function save() {
    if (!plan) return setError('Crie seu plano antes de definir uma meta.');
    const parsedHours = hours.trim() === '' ? 0 : Number(hours);
    const parsedMinutes = minutes.trim() === '' ? 0 : Number(minutes);
    const totalMinutes = parsedHours * 60 + parsedMinutes;
    if (!Number.isInteger(parsedHours) || !Number.isInteger(parsedMinutes) || parsedHours < 0 || parsedMinutes < 0 || parsedMinutes > 59 || totalMinutes < 1 || totalMinutes > 10080) return setError('Informe uma meta entre 1 minuto e 168 horas.');
    setSaving(true); setError(null); setSuccess(null);
    try {
      await createTimeGoalVersion({ id: operationId, operationId, planId: plan.id, targetSeconds: totalMinutes * 60, startsOn: week.startsOn, endsOn: week.endsOn });
      setSuccess(active ? 'Nova versão da meta salva; a anterior foi preservada.' : 'Meta semanal salva no Supabase.');
      setHours(''); setMinutes(''); setOperationId(createUuid()); await load();
    } catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }
  async function cancel() {
    if (!cancelCandidate) return;
    setSaving(true); setError(null); setSuccess(null);
    try { await cancelTimeGoal(cancelCandidate); setCancelCandidate(null); setSuccess('Meta cancelada e preservada no histórico.'); await load(); }
    catch (caught) { setError(message(caught)); } finally { setSaving(false); }
  }

  return <AppScreen title="Meta semanal" subtitle={`${formatDate(week.startsOn)} a ${formatDate(week.endsOn)}`} statusMessage="Metas definidas por você · America/Fortaleza">
    {(loading || catalogLoading) && <Card style={styles.loading}><ActivityIndicator color={palette.primary}/><Text style={styles.detail}>Carregando meta e progresso reais…</Text></Card>}
    {error && <Feedback text={error}/>}
    {success && <Feedback success text={success}/>}
    <SectionTitle>Progresso da semana</SectionTitle>
    <View style={sharedStyles.grid}>
      <MetricCard label="META" value={target ? formatDuration(target) : '—'} detail={active ? 'Meta vigente de tempo' : 'Nenhuma meta vigente'}/>
      <MetricCard label="REALIZADO" value={formatDuration(snapshot.actualDurationSeconds)} detail="Soma das alocações diárias"/>
      <MetricCard label="PROGRESSO" value={progress === null ? '—' : `${progress}%`} detail={progress === null ? 'Defina uma meta para calcular' : 'Percentual da meta vigente'}/>
    </View>
    <SectionTitle>{active ? 'Criar nova versão' : 'Definir meta de tempo'}</SectionTitle>
    <Card>
      {!plan ? <Text style={styles.detail}>Configure Meu plano antes de definir sua meta.</Text> : <>
        <Text style={styles.help}>Você informa sua própria meta. Alterar cria uma nova versão e não sobrescreve o histórico.</Text>
        <View style={sharedStyles.grid}><Input label="Horas" value={hours} onChangeText={setHours}/><Input label="Minutos (0–59)" value={minutes} onChangeText={setMinutes}/></View>
        <Pressable disabled={saving} onPress={() => void save()} style={[sharedStyles.button, styles.save, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#fff"/> : <Text style={sharedStyles.buttonText}>{active ? 'Salvar nova versão' : 'Salvar meta'}</Text>}</Pressable>
      </>}
    </Card>
    {active && <Card><View style={sharedStyles.row}><View style={styles.copy}><Text style={styles.name}>Meta vigente: {formatDuration(active.targetValue ?? 0)}</Text><Text style={styles.detail}>Criada em {formatInstant(active.createdAt)}</Text></View><Pressable onPress={() => setCancelCandidate(active)} style={styles.secondary}><Text style={styles.danger}>Cancelar meta</Text></Pressable></View>{cancelCandidate?.id === active.id && <View style={styles.confirm}><Text style={styles.name}>Cancelar sem apagar o histórico?</Text><View style={styles.actions}><Pressable onPress={() => setCancelCandidate(null)} style={styles.secondary}><Text style={styles.link}>Voltar</Text></Pressable><Pressable disabled={saving} onPress={() => void cancel()} style={styles.cancel}><Text style={sharedStyles.buttonText}>Confirmar cancelamento</Text></Pressable></View></View>}</Card>}
    <SectionTitle>Histórico desta semana</SectionTitle>
    {!loading && snapshot.goals.length === 0 && <Card><Text style={styles.detail}>Nenhuma versão de meta registrada para esta semana.</Text></Card>}
    {snapshot.goals.map((goal) => <Card key={goal.id}><View style={sharedStyles.row}><View style={styles.copy}><Text style={styles.name}>{formatDuration(goal.targetValue ?? 0)}</Text><Text style={styles.detail}>{goal.status === 'ACTIVE' ? 'Vigente' : goal.status === 'SUPERSEDED' ? 'Substituída' : 'Cancelada'} · criada em {formatInstant(goal.createdAt)}</Text></View>{goal.supersedesGoalId && <Text style={styles.version}>Nova versão</Text>}</View></Card>)}
    <Pressable onPress={() => { retryCatalog(); void load(); }} style={styles.retry}><Text style={styles.link}>Atualizar dados</Text></Pressable>
  </AppScreen>;
}

function Input({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} keyboardType="number-pad" onChangeText={onChangeText} style={styles.input} value={value}/></View>; }
function Feedback({ success, text }: { success?: boolean; text: string }) { return <View accessibilityRole="alert" style={[styles.feedback, success && styles.feedbackSuccess]}><Text style={styles.feedbackText}>{text}</Text></View>; }
function message(value: unknown) { return value instanceof Error ? value.message : 'Não foi possível concluir a operação.'; }
function currentWeekInFortaleza() { const today = localDateInFortaleza(); const [y,m,d]=today.split('-').map(Number); const date=new Date(Date.UTC(y,m-1,d)); const isoDay=date.getUTCDay()||7; date.setUTCDate(date.getUTCDate()-(isoDay-1)); const startsOn=date.toISOString().slice(0,10); date.setUTCDate(date.getUTCDate()+6); return { startsOn, endsOn:date.toISOString().slice(0,10) }; }
function localDateInFortaleza() { const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const get=(type:Intl.DateTimeFormatPartTypes)=>parts.find((part)=>part.type===type)?.value; return `${get('year')}-${get('month')}-${get('day')}`; }
function formatDate(value:string){const [y,m,d]=value.split('-');return `${d}/${m}/${y}`;}
function formatDuration(seconds:number){const minutes=Math.round(seconds/60);const hours=Math.floor(minutes/60);const rest=minutes%60;return hours?`${hours}h${rest?` ${rest}min`:''}`:`${rest}min`;}
function formatInstant(value:string){return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Fortaleza'}).format(new Date(value));}
function createUuid():UUID{return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,(character)=>{const random=Math.floor(Math.random()*16);return(character==='x'?random:(random&0x3)|0x8).toString(16);}) as UUID;}

const styles=StyleSheet.create({loading:{alignItems:'center',flexDirection:'row',gap:10},name:{color:palette.ink,fontSize:15,fontWeight:'700'},detail:{color:palette.muted,fontSize:13,lineHeight:20,marginTop:4},help:{color:palette.muted,fontSize:13,lineHeight:20},field:{flexBasis:180,flexGrow:1},label:{color:palette.ink,fontSize:13,fontWeight:'700',marginBottom:7,marginTop:14},input:{backgroundColor:'#FAFBFC',borderColor:palette.line,borderRadius:9,borderWidth:1,color:palette.ink,fontSize:15,padding:11},save:{marginTop:18},disabled:{opacity:.55},feedback:{backgroundColor:'#FDECEC',borderRadius:9,marginBottom:12,padding:12},feedbackSuccess:{backgroundColor:palette.primarySoft},feedbackText:{color:palette.ink,fontSize:13},copy:{flex:1},secondary:{borderColor:palette.line,borderRadius:9,borderWidth:1,padding:10},danger:{color:palette.danger,fontSize:13,fontWeight:'700'},confirm:{backgroundColor:palette.canvas,borderRadius:9,marginTop:14,padding:12},actions:{flexDirection:'row',gap:8,marginTop:12},cancel:{backgroundColor:palette.danger,borderRadius:9,padding:11},link:{color:palette.primary,fontSize:13,fontWeight:'700'},version:{color:palette.primary,fontSize:12,fontWeight:'700'},retry:{alignSelf:'center',padding:12}});
