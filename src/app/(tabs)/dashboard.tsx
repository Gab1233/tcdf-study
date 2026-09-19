import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import { DASHBOARD_TIME_ZONE, getDashboardSnapshot, type DashboardSnapshot, type DateRange, type QuestionMetrics } from '@/data/repositories/analytics-repository';
import type { UUID } from '@/domain/models';
import { isValidCivilDate } from '@/domain/dashboard-metrics';
import { useAuth } from '@/providers/auth-provider';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';

type Period = 'TODAY' | '7D' | '30D' | 'CUSTOM';
const colors = ['#176B5B', '#C78B2D', '#3D7EA6', '#8A5A9E', '#D16855', '#5B8C5A', '#667085', '#B7791F'];

export default function DashboardScreen() {
  const { user } = useAuth();
  const { catalog } = useOfficialCatalog();
  const [period, setPeriod] = useState<Period>('7D');
  const [custom, setCustom] = useState<DateRange>(() => rangeFor('7D'));
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const range = period === 'CUSTOM' ? custom : rangeFor(period);
  const invalidRange = !validDate(range.start) || !validDate(range.end) || range.start > range.end;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    if (!user || invalidRange) {
      setSnapshot(null); setError(null); setIsLoading(false);
      return;
    }
    setIsLoading(true); setError(null); setSnapshot(null);
    try {
      const selected = await getStudyPlanSnapshot(user.id as UUID, catalog.notice);
      const next = selected.plan ? await getDashboardSnapshot(user.id as UUID, range, { id: selected.plan.id, official_notice_id: selected.plan.officialNoticeId, notice_stable_key: catalog.notice.stableKey }) : null;
      if (requestId.current === id) setSnapshot(next);
    } catch (reason) {
      if (requestId.current === id) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o Dashboard.');
    } finally { if (requestId.current === id) setIsLoading(false); }
  }, [catalog.notice, invalidRange, range.start, range.end, user]);

  useEffect(() => { void load(); return () => { requestId.current++; }; }, [load]);

  return <AppScreen title="Dashboard" subtitle="Execução do plano e evidência objetiva acumulada" statusMessage={`Datas civis em ${DASHBOARD_TIME_ZONE}`}>
    <View style={styles.toolbar}>
      <View style={styles.filters}>{(['TODAY', '7D', '30D', 'CUSTOM'] as Period[]).map((value) => <Pressable accessibilityRole="button" accessibilityState={{ selected: period === value }} key={value} onPress={() => setPeriod(value)} style={[styles.filter, period === value && styles.filterActive]}><Text style={[styles.filterText, period === value && styles.filterTextActive]}>{periodLabel(value)}</Text></Pressable>)}</View>
      <Pressable accessibilityRole="button" disabled={isLoading || invalidRange} onPress={() => void load()} style={[sharedStyles.button, (isLoading || invalidRange) && styles.disabled]}><Text style={sharedStyles.buttonText}>Atualizar dados</Text></Pressable>
    </View>
    {period === 'CUSTOM' && <Card style={styles.dateCard}><DateField label="Data inicial" value={custom.start} onChange={(start) => setCustom({ ...custom, start })} /><DateField label="Data final" value={custom.end} onChange={(end) => setCustom({ ...custom, end })} />{invalidRange && <Text style={styles.error}>Informe datas válidas com início anterior ou igual ao fim.</Text>}</Card>}
    <Text style={styles.periodCopy}>{formatDate(range.start)} a {formatDate(range.end)} · datas inclusivas</Text>
    {isLoading && <Card style={styles.loading}><ActivityIndicator color={palette.primary} /><Text style={styles.muted}>Carregando todos os indicadores…</Text></Card>}
    {error && <Card><Text style={styles.error}>{error}</Text><Text style={styles.muted}>O snapshot anterior foi invalidado. Use “Atualizar dados” para tentar novamente.</Text></Card>}
    {!isLoading && !error && !snapshot && <Empty title="Nenhum plano atual" text="Configure ao menos um item em Meu plano para começar a visualizar fatos persistidos." />}
    {snapshot && <DashboardContent data={snapshot} />}
  </AppScreen>;
}

function DashboardContent({ data }: { data: DashboardSnapshot }) {
  return <>
    <View style={sharedStyles.grid}>
      <MetricCard label="TEMPO PLANEJADO" value={duration(data.plannedSeconds)} detail="Blocos vigentes no período" />
      <MetricCard label="TEMPO REALIZADO" value={duration(data.actualSeconds)} detail="Alocações civis persistidas" />
      <MetricCard label="QUESTÕES" value={String(data.questions.total)} detail={`${data.questions.correct} acertos · ${data.questions.wrong} erros`} />
      <MetricCard label="REVISÕES REALIZADAS" value={String(data.reviews.completed)} detail={`${data.reviews.scheduled} previstas no período`} />
      <MetricCard label="SIMULADOS" value={String(data.mockExams.count)} detail={data.mockExams.lastDate ? `Último: ${formatDate(data.mockExams.lastDate)}` : 'Nenhum no período'} />
      <MetricCard label="DISCURSIVAS" value={String(data.essays.count)} detail={`${data.essays.corrected} corrigidas`} />
    </View>

    <SectionTitle>Planejado × realizado</SectionTitle>
    <Card><MetricRows rows={[['Planejado', duration(data.plannedSeconds)], ['Realizado', duration(data.actualSeconds)], ['Diferença', signedDuration(data.differenceSeconds)], ['Percentual realizado', percent(data.planExecutionPercent)]]} /></Card>

    <SectionTitle>Tempo estudado — distribuição por disciplina</SectionTitle>
    {data.actualSeconds === 0 ? <Empty title="Sem tempo realizado" text="Nenhum segmento é desenhado sem alocações persistidas no período." /> : <Donut data={data} />}

    <SectionTitle>Ritmo</SectionTitle>
    <Rhythm data={data} />

    <SectionTitle>Questões</SectionTitle>
    <Card><QuestionRows metrics={data.questions} /><View style={sharedStyles.divider} /><Text style={styles.cardTitle}>Inéditas × repetidas (volume)</Text><MetricRows rows={[[`Inéditas (${data.questions.firstSeen})`, percent(data.questions.firstSeenPercent)], [`Repetidas (${data.questions.repeated})`, percent(data.questions.repeatedPercent)]]} /><Text style={styles.note}>Desempenho separado por exposição não disponível com os dados registrados.</Text></Card>

    <SectionTitle>Questões por disciplina</SectionTitle>
    {data.questionsBySubject.length === 0 ? <Empty title="Sem questões" text="Não há baterias ACTIVE + PRACTICE no período." /> : <View style={styles.stack}>{data.questionsBySubject.map((subject) => <Card key={subject.id}><Text style={styles.cardTitle}>{subject.name}</Text><Text style={styles.sample}>{subject.metrics.total} questões{subject.historical ? ' · conteúdo histórico / fora do plano' : ''}</Text><QuestionRows metrics={subject.metrics} /></Card>)}</View>}

    <SectionTitle>Cobertura do edital</SectionTitle>
    <Card><Text style={styles.bigValue}>{data.coverage.started} / {data.coverage.total}</Text><Text style={styles.cardTitle}>Itens iniciados · {percent(data.coverage.percent)}</Text><MetricRows rows={([['Disciplinas', data.coverage.byLevel.SUBJECT], ['Tópicos', data.coverage.byLevel.TOPIC], ['Subtópicos', data.coverage.byLevel.SUBTOPIC]] as const).map(([label, value]) => [label, `${value.started}/${value.total}`])}/><Text style={styles.note}>Todo o edital oficial entra no denominador, inclusive itens sem registro ou fora do plano. Mede início, não conhecimento dominado.</Text></Card>

    <SectionTitle>Domínio declarado</SectionTitle>
    <Card>{data.masteryAvailable ? <><Text style={styles.cardTitle}>{data.mastery.total} conteúdos mais específicos</Text><MetricRows rows={([['Não avaliado', 'UNASSESSED'], ['Inicial', 1], ['Em desenvolvimento', 2], ['Seguro', 3], ['Dominado', 4]] as const).map(([label, key]) => [label, `${data.mastery.counts[key]} · ${percent(data.mastery.total ? data.mastery.counts[key] / data.mastery.total * 100 : null)}`])}/><Text style={styles.note}>Avaliação explícita em Meu Plano. Pais não substituem descendentes e conteúdos sem avaliação permanecem não avaliados.</Text></> : <Text style={styles.note}>Indisponível até a migration 00800 ser aplicada. As demais métricas continuam funcionando.</Text>}</Card>

    <SectionTitle>Meta × resultado</SectionTitle>
    {data.goals.length === 0 ? <Empty title="Sem meta aplicável" text="Não há meta semanal persistida de tempo que intersecte o período." /> : <View style={styles.stack}>{data.goals.map((goal) => <Card key={`${goal.startsOn}:${goal.endsOn}`}><Text style={styles.cardTitle}>Meta semanal — {formatDate(goal.startsOn)} a {formatDate(goal.endsOn)}</Text><MetricRows rows={[['Meta integral', duration(goal.targetSeconds)], ['Realizado na semana', duration(goal.actualSeconds)], ['Diferença', signedDuration(goal.differenceSeconds)], ['Atingimento', percent(goal.percent)]]} /></Card>)}</View>}

    <SectionTitle>Revisões</SectionTitle>
    <Card><MetricRows rows={[['Previstas no período', String(data.reviews.scheduled)], ['Realizadas no período', String(data.reviews.completed)], ['Pendentes/atrasadas agora', String(data.reviews.overdueNow)], ['Fraco', String(data.reviews.results.POOR)], ['Parcial', String(data.reviews.results.PARTIAL)], ['Bom', String(data.reviews.results.GOOD)], ['Forte', String(data.reviews.results.STRONG)]]} /></Card>

    <SectionTitle>Simulados</SectionTitle>
    <Card><MetricRows rows={[['Quantidade', String(data.mockExams.count)], ['Último simulado', data.mockExams.lastDate ? formatDate(data.mockExams.lastDate) : '—']]} />{data.mockExams.count > 0 && <><View style={sharedStyles.divider} /><QuestionRows metrics={data.mockExams.metrics} /><Text style={styles.note}>Resultados dos simulados por data — percentuais de treino, não notas padronizadas FCC. Escopos e modalidades diferentes não são evolução diretamente comparável.</Text><MetricRows rows={data.mockExams.results.map(entry=>[`${formatDate(entry.date)} · ${entry.title||'Sem título'} · ${entry.mode} · ${entry.scopeCode==='DIRECTED_UNTIL_2026_09_24'?'dirigido até 24/09':entry.scopeCode==='WIDE_WITH_GAPS'?'amostra ampla com lacunas':entry.scopeCode==='CUSTOM'?'outro escopo':'escopo não informado'}`,`${entry.correct}/${entry.total} · ${entry.percent==null?'—':`${entry.percent.toFixed(1).replace('.0','')}%`}`])}/></>}</Card>

    <SectionTitle>Discursivas</SectionTitle>
    <Card><MetricRows rows={[['Práticas', String(data.essays.count)], ['Corrigidas', String(data.essays.corrected)], ['Última prática', data.essays.lastDate ? formatDate(data.essays.lastDate) : '—'], ['Nota percentual mais recente', percent(data.essays.lastScorePercent)], ['Média das práticas corrigidas', percent(data.essays.averagePercent)]]} /></Card>
  </>;
}

function Donut({ data }: { data: DashboardSnapshot }) {
  const { width } = useWindowDimensions(); const size = Math.min(230, width - 80); const radius = 82; const circumference = 2 * Math.PI * radius; let offset = 0;
  return <Card style={[styles.donutCard, width >= 720 && styles.donutWide]}><View style={{ width: size, height: size }}><Svg width={size} height={size} viewBox="0 0 220 220"><G rotation="-90" origin="110, 110">{data.subjectTimes.map((subject, index) => { const length = circumference * subject.percent / 100; const dashOffset = -offset; offset += length; return <Circle key={subject.id} cx="110" cy="110" r={radius} fill="none" stroke={colors[index % colors.length]} strokeWidth="30" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} />; })}</G></Svg><View pointerEvents="none" style={styles.donutCenter}><Text style={styles.donutTotal}>{duration(data.actualSeconds)}</Text><Text style={styles.donutCaption}>realizado</Text></View></View><View style={styles.legend}>{data.subjectTimes.map((subject, index) => <View key={subject.id} style={styles.legendRow}><View style={[styles.dot, { backgroundColor: colors[index % colors.length] }]} /><View style={styles.legendCopy}><Text style={styles.legendName}>{subject.name}</Text><Text style={styles.muted}>{duration(subject.seconds)} · {percent(subject.percent)}</Text></View></View>)}</View></Card>;
}
function Rhythm({ data }: { data: DashboardSnapshot }) { const max = Math.max(1, ...data.rhythm.map((day) => day.actualSeconds)); return <Card><ScrollView horizontal showsHorizontalScrollIndicator><View style={styles.bars}>{data.rhythm.map((day) => <View key={day.date} style={styles.barColumn}><Text style={styles.barValue}>{durationShort(day.actualSeconds)}</Text><View style={styles.barTrack}><View style={[styles.barFill, { height: day.actualSeconds === 0 ? 0 : Math.max(4, day.actualSeconds / max * 90) }]} /></View><Text style={styles.barDate}>{day.date.slice(5).replace('-', '/')}</Text><Text style={styles.barQuestions}>{day.questions} q.</Text></View>)}</View></ScrollView><Text style={styles.note}>Tempo realizado e volume de questões por dia. Dias sem registros permanecem em zero.</Text></Card>; }
function QuestionRows({ metrics }: { metrics: QuestionMetrics }) { const fcc=metrics.scoringPolicyCode==='FCC_CORRECT_COUNT';return <MetricRows rows={[['Tamanho da amostra / total', `${metrics.total} questões`], ['Acertos', String(metrics.correct)], ['Erros', String(metrics.wrong)], ['Brancos', String(metrics.blank)], [fcc?'Pontuação de treino FCC':'Líquido Cebraspe', String(metrics.net)], ['Percentual total', percent(metrics.grossPercent)], [fcc?'Acurácia entre respondidas':'Percentual líquido', percent(fcc?(metrics.correct+metrics.wrong?metrics.correct/(metrics.correct+metrics.wrong)*100:null):metrics.netPercent)]]} />; }
function MetricRows({ rows }: { rows: [string, string][] }) { return <View>{rows.map(([label, value]) => <View key={label} style={styles.metricRow}><Text style={styles.muted}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>)}</View>; }
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <View style={styles.dateField}><Text style={styles.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} inputMode="numeric" maxLength={10} onChangeText={onChange} placeholder="AAAA-MM-DD" style={styles.input} value={value} /></View>; }
function Empty({ title, text }: { title: string; text: string }) { return <Card><Text style={styles.cardTitle}>{title}</Text><Text style={styles.muted}>{text}</Text></Card>; }

function rangeFor(period: Exclude<Period, 'CUSTOM'>): DateRange { const today = new Intl.DateTimeFormat('en-CA', { timeZone: DASHBOARD_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); const days = period === 'TODAY' ? 0 : period === '7D' ? 6 : 29; const start = new Date(`${today}T12:00:00Z`); start.setUTCDate(start.getUTCDate() - days); return { start: start.toISOString().slice(0, 10), end: today }; }
function validDate(value: string) { return isValidCivilDate(value); }
function periodLabel(value: Period) { return value === 'TODAY' ? 'HOJE' : value === '7D' ? '7 DIAS' : value === '30D' ? '30 DIAS' : 'PERSONALIZADO'; }
function formatDate(value: string) { if (!validDate(value)) return '—'; const [year, month, day] = value.split('-'); return `${day}/${month}/${year}`; }
function duration(seconds: number) { const rounded = Math.round(seconds); const hours = Math.floor(rounded / 3600); const minutes = Math.floor((rounded % 3600) / 60); if (!hours) return `${minutes}min`; if (!minutes) return `${hours}h`; return `${hours}h ${minutes}min`; }
function durationShort(seconds: number) { if (!seconds) return '0'; const hours = seconds / 3600; return hours >= 1 ? `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h` : `${Math.round(seconds / 60)}m`; }
function signedDuration(seconds: number) { return `${seconds > 0 ? '+' : seconds < 0 ? '−' : ''}${duration(Math.abs(seconds))}`; }
function percent(value: number | null) { return value == null || !Number.isFinite(value) ? '—' : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`; }

const styles = StyleSheet.create({
  toolbar: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', marginBottom: 10 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, filter: { borderColor: palette.line, borderRadius: 9, borderWidth: 1, minHeight: 42, justifyContent: 'center', paddingHorizontal: 12 }, filterActive: { backgroundColor: palette.primary, borderColor: palette.primary }, filterText: { color: palette.muted, fontSize: 12, fontWeight: '700' }, filterTextActive: { color: '#FFFFFF' }, disabled: { opacity: 0.5 }, periodCopy: { color: palette.muted, fontSize: 13, marginBottom: 18 }, dateCard: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 10 }, dateField: { flexBasis: 190, flexGrow: 1 }, fieldLabel: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 6 }, input: { borderColor: palette.line, borderRadius: 9, borderWidth: 1, color: palette.ink, minHeight: 44, paddingHorizontal: 12 }, loading: { alignItems: 'center', flexDirection: 'row', gap: 10 }, error: { color: palette.danger, fontSize: 14, fontWeight: '600', marginBottom: 6 }, muted: { color: palette.muted, fontSize: 14, lineHeight: 21 }, stack: { gap: 10 }, metricRow: { alignItems: 'center', borderBottomColor: palette.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, justifyContent: 'space-between', minHeight: 39 }, metricValue: { color: palette.ink, fontSize: 14, fontWeight: '700', textAlign: 'right' }, cardTitle: { color: palette.ink, fontSize: 16, fontWeight: '700', marginBottom: 5 }, bigValue: { color: palette.primary, fontSize: 30, fontWeight: '800', marginBottom: 4 }, sample: { color: palette.primary, fontSize: 13, fontWeight: '700', marginBottom: 8 }, note: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 12 }, donutCard: { alignItems: 'center', gap: 20 }, donutWide: { flexDirection: 'row', justifyContent: 'space-around' }, donutCenter: { alignItems: 'center', bottom: 0, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 }, donutTotal: { color: palette.ink, fontSize: 22, fontWeight: '800' }, donutCaption: { color: palette.muted, fontSize: 12 }, legend: { flex: 1, gap: 10, minWidth: 220 }, legendRow: { alignItems: 'center', flexDirection: 'row', gap: 9 }, dot: { borderRadius: 6, height: 11, width: 11 }, legendCopy: { flex: 1 }, legendName: { color: palette.ink, fontSize: 14, fontWeight: '700' }, bars: { alignItems: 'flex-end', flexDirection: 'row', gap: 8, minHeight: 145, paddingTop: 24 }, barColumn: { alignItems: 'center', width: 48 }, barValue: { color: palette.muted, fontSize: 10, height: 18 }, barTrack: { backgroundColor: palette.primarySoft, height: 90, justifyContent: 'flex-end', width: 24 }, barFill: { backgroundColor: palette.primary, width: 24 }, barDate: { color: palette.ink, fontSize: 10, marginTop: 5 }, barQuestions: { color: palette.accent, fontSize: 10, fontWeight: '700', marginTop: 2 },
});
