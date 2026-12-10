// Aba Progresso: Visão geral (período, fases, cartões, trajetória, projeção, ritmo, tempo,
// orçamento, questões, revisões, cobertura e prioridade), Por matéria e, pelo botão redondo do
// topo, o Diagnóstico. As regras ficam em ./logic, ./materias e ./diagnostico.
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type { JournalEntry } from '@/data/v2/types';
import { addDays, dayMonth, daysBetween, hoursMinutes } from '@/domain/v2/dates';
import { RATING_LABEL, type ReviewRating } from '@/domain/v2/reviews';
import { useAsync, useReloadOnFocus } from '@/features/registrar/use-store';
import { Icon } from '@/ui/icons';
import { Callout, Card, CardHeader, HowToRead, Screen, Segmented, T } from '@/ui/kit';
import { createThemedStyles, fonts, ratingColorsOf, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';

import {
  blocoColor,
  Donut,
  markColorsFor,
  Meter,
  PaceBars,
  StackBar,
  Trajectory,
  TrajectoryLegend,
} from './charts';
import {
  budget,
  coverage,
  decimalSigned,
  emptyPeriodText,
  examPoints,
  formatPercent,
  formatSigned,
  headerLine,
  metrics,
  pace,
  periodNote,
  periodRange,
  phaseCells,
  phaseRefs,
  priority,
  projection,
  questions,
  reviewSummary,
  thousands,
  timeBySubject,
  totalTargets,
  weekOf,
  weeklyTrajectory,
  type PeriodId,
  type ProgressData,
  type Range,
} from './logic';
import { DiagnosticoView } from './diagnostico-view';
import { PorMateria } from './materias-view';
import { Arrow, PeriodPicker } from './period-picker';

const RATINGS: ReviewRating[] = ['FRACO', 'PARCIAL', 'BOM', 'FORTE'];
const BANCA = contest.banca.replace(/^Instituto\s+/, '');
const QUERY_FROM = '2000-01-01';

export function ProgressoView({ store, error }: { store: Store | null; error: string | null }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const start = contest.datas.inicioPlano;
  const data = useAsync(
    store ? `progresso:${today}` : null,
    async (): Promise<ProgressData & { journal: JournalEntry[] }> => {
      const st = store!;
      const [days, studies, lots, doneReviews, pending, exams, essays, edital, journal] =
        await Promise.all([
          st.listDays(QUERY_FROM, today),
          st.listStudies(QUERY_FROM, today),
          st.listQuestionLots(QUERY_FROM, today),
          st.listDoneReviews(QUERY_FROM, today),
          st.listPendingReviews(),
          st.listExams(QUERY_FROM, today),
          st.listEssays(QUERY_FROM, today),
          st.listEditalProgress(),
          st.listJournal(QUERY_FROM, today),
        ]);
      return { days, studies, lots, doneReviews, pending, exams, essays, edital, journal };
    },
  );
  useReloadOnFocus(data.reload);

  const [view, setView] = useState<'geral' | 'materias'>('geral');
  const [diag, setDiag] = useState(false);
  const [period, setPeriod] = useState<PeriodId>('8d');
  const [custom, setCustom] = useState<Range>(() => ({
    from: start > addDays(today, -7) ? start : addDays(today, -7),
    to: today,
  }));
  /** Semana anterior escolhida nas setas; null = semana atual. */
  const [week, setWeek] = useState<number | null>(null);
  const phases = phaseCells(contest, today);

  if (!store) {
    return (
      <Screen>
        <Callout tone="danger">{error}</Callout>
      </Screen>
    );
  }

  const range = periodRange(contest, period, today, custom, week);
  const d = data.data;
  const open = phases.find((p) => p.current) ?? null;
  const currentWeek = weekOf(contest, today);
  const daysLeft = daysBetween(today, contest.datas.prova);
  const countdownText =
    daysLeft > 1
      ? `${daysLeft} dias até a prova`
      : daysLeft === 1
        ? '1 dia até a prova'
        : daysLeft === 0
          ? 'Prova hoje'
          : 'Prova realizada';

  const picker = (
    <PeriodPicker
      period={period}
      onPeriod={setPeriod}
      custom={custom}
      onCustom={setCustom}
      today={today}
      note={range && d ? periodNote(contest, period, range, d.days, today) : null}
      week={
        range
          ? {
              n: weekOf(contest, range.from),
              current: currentWeek,
              onChange: (n) => setWeek(n >= currentWeek ? null : n),
            }
          : null
      }
    />
  );

  if (diag) {
    return (
      <DiagnosticoView
        data={d ?? null}
        loading={data.loading}
        error={data.error}
        range={range}
        period={period}
        today={today}
        picker={picker}
        onBack={() => setDiag(false)}
      />
    );
  }

  return (
    <Screen>
      <View style={s.titleRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="h1" role="heading">
            Progresso
          </T>
          <T style={s.muted}>
            {view === 'materias'
              ? 'Cada frente, com seus tópicos e subtópicos'
              : headerLine(contest, today)}
          </T>
        </View>
        <Pressable
          role="button"
          aria-label="Diagnóstico para a IA"
          onPress={() => setDiag(true)}
          style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}
        >
          <Icon name="doc" size={20} color={colors.primary} />
        </Pressable>
      </View>

      <Segmented
        label="Visão do progresso"
        value={view}
        options={[
          { id: 'geral', label: 'Visão geral' },
          { id: 'materias', label: 'Por matéria' },
        ]}
        onChange={setView}
      />

      {data.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {data.error ? <Callout tone="danger">{data.error}</Callout> : null}

      {view === 'materias' ? (
        d ? (
          <PorMateria data={d} today={today} />
        ) : null
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <View style={s.rowBetween}>
              <T v="strong">{countdownText}</T>
              <T v="small">
                {dayMonth(start)} → {dayMonth(contest.datas.prova)}
              </T>
            </View>
            <View style={s.phaseRow} aria-label="Fases do plano">
              {phases.map((p) => (
                <View
                  key={p.id}
                  style={[s.phase, { flex: p.days }, p.current && { backgroundColor: colors.ink }]}
                >
                  <Text style={[s.phaseText, { color: p.current ? colors.onInk : colors.muted }]}>
                    {p.id}
                  </Text>
                </View>
              ))}
            </View>
            {open ? (
              <View style={{ gap: 4 }}>
                <T v="strong">{open.title}</T>
                <T v="small">{open.entrega}</T>
                <T v="small">{open.metas}</T>
              </View>
            ) : null}
          </Card>

          {picker}

          {d && !range ? <Callout tone="neutral">{emptyPeriodText(period)}</Callout> : null}
          {d && range ? <PeriodCards data={d} range={range} period={period} today={today} /> : null}

          {d ? (
            <Card>
              <CardHeader
                title="Trajetória aspiracional"
                note={`pontos líquidos em ${contest.objetiva.itens} itens`}
              />
              <Trajectory
                c={contest}
                today={today}
                mine={weeklyTrajectory(contest, d.lots, today)}
                exams={examPoints(d.exams)}
              />
              <TrajectoryLegend c={contest} />
              <HowToRead>
                Pontos líquidos numa prova de {contest.objetiva.itens} itens. Sua linha ganha um
                ponto por semana, pelas questões inéditas registradas; simulados entram como
                quadrados. Referência interna do plano: não estima nota de corte.
              </HowToRead>
            </Card>
          ) : null}

          {d ? <CoverageCard data={d} /> : null}
        </>
      )}
    </Screen>
  );
}

function PeriodCards({
  data,
  range,
  period,
  today,
}: {
  data: ProgressData;
  range: Range;
  period: PeriodId;
  today: string;
}) {
  const s = useThemedStyles(styles);
  const lots = data.lots.filter((l) => l.logDate >= range.from && l.logDate <= range.to);
  return (
    <>
      <View style={s.grid}>
        {metrics(contest, data, range, today).map((m) => (
          <View key={m.label} style={s.tile}>
            <Text style={s.tileLabel}>{m.label}</Text>
            <Text style={s.tileValue}>{m.value}</Text>
            <Text style={s.tileDetail}>{m.detail}</Text>
          </View>
        ))}
      </View>
      <ProjectionCard lots={lots} today={today} />
      <Card>
        <CardHeader
          title="Ritmo diário"
          note="horas feitas × previstas por dia; em períodos longos, os 8 últimos dias"
        />
        <PaceBars
          days={pace(contest, data, range).map((p) => ({ ...p, label: hoursMinutes(p.done) }))}
        />
        <T v="small">
          A, B: folgas · P: plantão · —: dia sem marcar. Laranja: abaixo de 75% do previsto.
        </T>
      </Card>
      <TimeCard data={data} range={range} />
      <BudgetCard data={data} range={range} period={period} />
      <QuestionsCard data={data} range={range} period={period} />
      <ReviewsCard data={data} range={range} today={today} />
      <PriorityCard data={data} range={range} />
    </>
  );
}

function ProjectionCard({ lots, today }: { lots: ProgressData['lots']; today: string }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const mark = markColorsFor(colors);
  const p = projection(contest, lots);
  const [openBloco, setOpenBloco] = useState<string | null>(null);
  // null = automático (o próximo marco); as setas escolhem outro.
  const [pick, setPick] = useState<number | null>(null);
  const targets = totalTargets(contest, today, pick ?? undefined);
  const go = (k: number) => setPick(k === targets.auto ? null : k);
  const all = p.blocos.flatMap((b) => b.frentes);
  const withQuestions = all.filter((f) => f.n > 0).length;
  return (
    <Card>
      <View style={s.rowBetween}>
        <T v="h2" role="heading">
          Nota líquida projetada
        </T>
        <Text style={s.big}>
          {decimalSigned(p.total)} <Text style={s.bigOf}>/ {contest.objetiva.itens}</Text>
        </Text>
      </View>
      <View style={{ gap: 2 }}>
        <View style={s.inline}>
          <Arrow
            dir="prev"
            label="Marco anterior"
            disabled={targets.index === 0}
            onPress={() => go(targets.index - 1)}
          />
          <T v="small" style={{ flex: 1, textAlign: 'center' }}>
            {targets.mark}
          </T>
          <Arrow
            dir="next"
            label="Marco seguinte"
            disabled={targets.index === targets.count - 1}
            onPress={() => go(targets.index + 1)}
          />
        </View>
        {pick !== null ? (
          <Pressable role="button" onPress={() => setPick(null)} style={{ alignSelf: 'center' }}>
            <T v="small" style={{ color: colors.primary, fontFamily: fonts.medium }}>
              Voltar ao automático
            </T>
          </Pressable>
        ) : null}
        {withQuestions < all.length ? (
          <T v="small" style={{ color: colors.orange }}>
            {withQuestions} de {all.length} frentes com questões no período; as outras contam 0 até
            terem questões.
          </T>
        ) : null}
      </View>
      {p.blocos.map((b) => {
        const on = openBloco === b.id;
        const bm = targets.blocos.find((x) => x.id === b.id);
        return (
          <View key={b.id} style={{ gap: 8 }}>
            <Pressable
              role="button"
              aria-expanded={on}
              aria-label={`${b.name}: ver a nota por matéria`}
              onPress={() => setOpenBloco(on ? null : b.id)}
              style={{ gap: 6 }}
            >
              <View style={s.rowBetween}>
                <T v="strong">{b.name}</T>
                <View style={s.inline}>
                  <T v="small">
                    {decimalSigned(b.net)} / {b.itens}
                  </T>
                  <View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}>
                    <Icon name="chevron-down" size={16} color={colors.muted} />
                  </View>
                </View>
              </View>
              <Meter
                value={b.net}
                total={b.itens}
                height={10}
                label={`${b.name}: projeção`}
                marks={[
                  { at: b.min, color: colors.box, kind: 'dot' },
                  ...(bm
                    ? [
                        { at: bm.competitivo, color: mark.competitivo },
                        { at: bm.excelencia, color: mark.excelencia },
                      ]
                    : []),
                  { at: b.alvo, color: mark.alvo },
                ]}
              />
              {bm ? (
                <View style={s.markKey}>
                  {(
                    [
                      ['competitivo', bm.competitivo, mark.competitivo],
                      ['excelência', bm.excelencia, mark.excelencia],
                      ['alvo', b.alvo, mark.alvo],
                    ] as const
                  ).map(([name, v, color]) => (
                    <View key={name} style={s.inline}>
                      <View style={[s.markTick, { backgroundColor: color }]} />
                      <Text style={s.markKeyText}>
                        {name} {name === 'alvo' ? v : v.toFixed(1).replace('.', ',')}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Pressable>
            {on
              ? b.frentes.map((f) => (
                  <View key={f.frenteId} style={s.subRow}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={s.rowBetween}>
                        <T>{f.name}</T>
                        {f.n ? (
                          <Text style={s.num}>{decimalSigned(f.net)}</Text>
                        ) : (
                          <T v="small">sem questões</T>
                        )}
                      </View>
                      <Meter
                        value={f.net}
                        total={f.itens}
                        height={6}
                        label={`${f.name}: projeção`}
                      />
                      <T v="small">
                        ~{f.itens} itens · n={f.n}
                      </T>
                    </View>
                  </View>
                ))
              : null}
          </View>
        );
      })}
      <HowToRead>
        Projeção: seu líquido por questão nas inéditas do período × itens que cada frente deve ter
        na prova (estimativa do plano, não distribuição oficial). Frente sem questões conta zero.
        Toque num bloco para ver as frentes. Linhas: marco competitivo, excelência e alvo do bloco.
        O guia dá os marcos só para a nota total; por bloco, o marco é dividido pelo peso do alvo de
        cada um ({contest.blocos.map((b) => b.alvo).join(', ')} de {contest.objetiva.alvo}). Ponto
        claro: mínimo do edital.
      </HowToRead>
      <T v="small" style={{ color: colors.faint }}>
        {targets.floor}
      </T>
    </Card>
  );
}

function TimeCard({ data, range }: { data: ProgressData; range: Range }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const t = timeBySubject(contest, data, range);
  const [sel, setSel] = useState<string | null>(null);
  const chosen = t.slices.find((x) => x.frenteId === sel) ?? null;
  return (
    <Card>
      <CardHeader title="Tempo por matéria" note={`${hoursMinutes(t.total)} no período`} />
      <T v="small">
        Folgas, plantões, revisões e estudo extra. A cor é o bloco; toque numa matéria.
      </T>
      {t.total ? (
        <>
          <View style={s.center}>
            <Donut
              selected={sel}
              slices={t.slices.map((x) => ({
                key: x.frenteId,
                value: x.minutes,
                color: blocoColor(contest, x.bloco),
              }))}
            >
              <Text style={s.donutTop}>{chosen ? chosen.name : 'TOTAL'}</Text>
              <Text style={s.donutMid}>{hoursMinutes(chosen ? chosen.minutes : t.total)}</Text>
              <Text style={s.donutBot}>
                {chosen
                  ? `${Math.round((100 * chosen.minutes) / t.total)}% do tempo`
                  : `${t.slices.length} matérias`}
              </Text>
            </Donut>
          </View>
          {t.blocos.map((b) => (
            <View key={b.id} style={s.inline}>
              <View style={[s.dot, { backgroundColor: blocoColor(contest, b.id) }]} />
              <T v="small" style={{ flex: 1, color: colors.ink }}>
                {b.name}: {hoursMinutes(b.minutes)} · {b.share}% · plano {b.planShare}%
              </T>
            </View>
          ))}
          <View style={s.chipsWrap}>
            {t.slices.map((x) => {
              const on = sel === x.frenteId;
              return (
                <Pressable
                  key={x.frenteId}
                  role="button"
                  aria-pressed={on}
                  onPress={() => setSel(on ? null : x.frenteId)}
                  style={[s.sliceChip, on && { backgroundColor: colors.divider }]}
                >
                  <View style={[s.dot, { backgroundColor: blocoColor(contest, x.bloco) }]} />
                  <Text style={s.sliceText}>
                    {x.name} {hoursMinutes(x.minutes)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <T v="small">Nenhum minuto registrado no período.</T>
      )}
    </Card>
  );
}

function BudgetCard({
  data,
  range,
  period,
}: {
  data: ProgressData;
  range: Range;
  period: PeriodId;
}) {
  const { colors } = useTheme();
  const b = budget(contest, data, range, period);
  return (
    <Card>
      <CardHeader
        title="Orçamento de horas"
        note={`${hoursMinutes(b.done)} de ${hoursMinutes(b.total)} ${period === 'tudo' ? 'nas disciplinas' : 'previstas'}`}
      />
      {b.rows.map((r) => (
        <View key={r.id} style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <T>{r.name}</T>
            <T v="small">
              {hoursMinutes(r.done)} de {hoursMinutes(r.total)} · {r.share}%
            </T>
          </View>
          <Meter
            value={r.done}
            total={r.total}
            label={`${r.name}: horas`}
            color={
              period !== 'tudo' && r.total > 0 && r.share < 75 ? colors.orange : colors.primary
            }
          />
        </View>
      ))}
      <T v="small">{b.note}</T>
    </Card>
  );
}

function QuestionsCard({
  data,
  range,
  period,
}: {
  data: ProgressData;
  range: Range;
  period: PeriodId;
}) {
  const s = useThemedStyles(styles);
  const q = questions(contest, data, range, period);
  const ref = phaseRefs(contest, range);
  return (
    <Card>
      <CardHeader title="Questões" note={`${thousands(q.answered)} respondidas`} />
      <T v="small">
        {thousands(q.ineditas)} inéditas · {thousands(q.repetidas)} repetidas · {thousands(q.ia)} de
        IA{q.simulado ? ` · ${thousands(q.simulado)} de simulado` : ''}
      </T>
      <View style={{ gap: 8 }}>
        <View style={s.rowBetween}>
          <T v="label">{q.goalTitle}</T>
          <T v="small">editável em Mais</T>
        </View>
        {q.goals.map((g) => (
          <View key={g.label} style={{ gap: 6 }}>
            <View style={s.rowBetween}>
              <T>{g.label}</T>
              <T v="small">
                {g.done} de {g.goal} · {g.share}%
              </T>
            </View>
            <Meter value={g.share} total={100} label={`${g.label}: meta`} />
          </View>
        ))}
        <T v="small">{q.note}</T>
      </View>
      <View style={s.trio}>
        <View style={s.trioCell}>
          <T v="label">ACERTO</T>
          <Text style={s.num}>{q.accuracy === null ? '—' : formatPercent(q.accuracy)}</Text>
          <T v="small">ref. {ref.acerto}</T>
        </View>
        <View style={s.trioCell}>
          <T v="label">LÍQUIDO</T>
          <Text style={s.num}>{formatSigned(q.net)}</Text>
          <T v="small">
            aprov. {q.aproveitamento === null ? '—' : formatPercent(q.aproveitamento)} · ref.{' '}
            {ref.aproveitamento}
          </T>
        </View>
        <View style={s.trioCell}>
          <T v="label">BRANCOS</T>
          <Text style={s.num}>{thousands(q.blank)}</Text>
          <T v="small">{q.blankShare}% das inéditas</T>
        </View>
      </View>
      <HowToRead>
        Acerto = acertos ÷ (acertos + erros) nas inéditas; aproveitamento líquido = (acertos −
        erros) ÷ inéditas. Em {BANCA}, 75% de acertos não é 75% de aproveitamento. Repetidas e IA
        ficam à parte.
      </HowToRead>
    </Card>
  );
}

function ReviewsCard({ data, range, today }: { data: ProgressData; range: Range; today: string }) {
  const { colors, scheme } = useTheme();
  const s = useThemedStyles(styles);
  const ratingColors = ratingColorsOf(scheme);
  const r = reviewSummary(data, range, today);
  const rated = RATINGS.reduce((n, k) => n + r.ratings[k], 0);
  const weak = r.weak
    .slice(0, 3)
    .map((ref) => {
      const item = contest.item(ref);
      const f = contest.frenteOfTopic(item?.topicRef ?? '');
      return item ? `${f?.curto ?? ''} ${item.n} ${item.text}`.trim() : ref;
    })
    .join('; ');
  return (
    <Card>
      <CardHeader title="Revisões" note={`${r.done} feitas de ${r.expected} previstas`} />
      {rated ? (
        <StackBar
          parts={RATINGS.map((k) => ({ key: k, n: r.ratings[k], color: ratingColors[k].bg }))}
        />
      ) : null}
      <View style={s.chipsWrap}>
        {RATINGS.map((k) => (
          <View key={k} style={s.inline}>
            <View style={[s.dot, { backgroundColor: ratingColors[k].bg }]} />
            <T v="small" style={{ color: colors.ink }}>
              {RATING_LABEL[k]} {r.ratings[k]}
            </T>
          </View>
        ))}
      </View>
      <View style={s.trio}>
        <View style={s.trioCell}>
          <T v="label">QUESTÕES</T>
          <Text style={s.num}>{r.modes.QUESTOES}</Text>
        </View>
        <View style={s.trioCell}>
          <T v="label">DE MEMÓRIA</T>
          <Text style={s.num}>{r.modes.MEMORIA}</Text>
        </View>
        <View style={s.trioCell}>
          <T v="label">ÁUDIO</T>
          <Text style={s.num}>{r.modes.AUDIO}</Text>
        </View>
      </View>
      <T v="small">
        {weak ? `Fraco: ${weak}. ` : ''}
        {r.late
          ? `${r.late} ${r.late === 1 ? 'revisão atrasada' : 'revisões atrasadas'} hoje. `
          : ''}
        A avaliação é a que você deu ao registrar cada revisão.
      </T>
    </Card>
  );
}

function CoverageCard({ data }: { data: ProgressData }) {
  const { colors, scheme } = useTheme();
  const s = useThemedStyles(styles);
  const coverageColors =
    scheme === 'dark'
      ? ['#2A3330', '#2F5A50', '#3F8B79', '#5CC0A6']
      : ['#E2E5E0', '#B9D6CD', '#4F9A88', '#0F6B5C'];
  const rows = coverage(contest, data.edital);
  const total = rows.reduce((n, x) => n + x.n, 0);
  return (
    <Card>
      <CardHeader title="Cobertura do edital" note={`${total} subtópicos · sua marcação`} />
      <StackBar parts={rows.map((x, i) => ({ key: x.id, n: x.n, color: coverageColors[i] }))} />
      <View style={s.chipsWrap}>
        {rows.map((x, i) => (
          <View key={x.id} style={s.inline}>
            <View style={[s.dot, { backgroundColor: coverageColors[i] }]} />
            <T v="small" style={{ color: colors.ink }}>
              {x.n} {x.label}
            </T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function PriorityCard({ data, range }: { data: ProgressData; range: Range }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const rows = priority(contest, data, range);
  return (
    <Card>
      <CardHeader title="Prioridade (IPE) × tempo" />
      <T v="small">
        Barra: horas feitas sobre as previstas no período. Laranja: abaixo de 75% do previsto.
      </T>
      {rows.map((r) => (
        <View key={r.frenteId} style={s.ipeRow}>
          <Text style={s.ipe}>{String(r.ipe).replace('.', ',')}</Text>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={s.rowBetween}>
              <T>{r.name}</T>
              <T v="small">
                {hoursMinutes(r.done)} / {hoursMinutes(r.planned)}
              </T>
            </View>
            <Meter
              value={r.done}
              total={Math.max(r.planned, r.done, 1)}
              height={6}
              label={`${r.name}: horas`}
              color={r.planned > 0 && r.share < 75 ? colors.orange : colors.primary}
            />
          </View>
        </View>
      ))}
      <HowToRead>IPE = 50% incidência + 25% volume + 25% dificuldade (matriz do plano).</HowToRead>
    </Card>
  );
}

const styles = createThemedStyles((colors) => ({
  muted: { color: colors.muted },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  markKey: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  markTick: { width: 2, height: 10, borderRadius: 1 },
  markKeyText: { fontFamily: fonts.regular, fontSize: 11, color: colors.muted },
  center: { alignItems: 'center' },
  phaseRow: { flexDirection: 'row', gap: 3, height: 28 },
  phase: {
    minWidth: 0,
    borderRadius: 6,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseText: { fontFamily: fonts.bold, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 12,
    gap: 2,
  },
  tileLabel: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
  tileValue: { fontFamily: fonts.numbers, fontSize: 24, color: colors.ink },
  tileDetail: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  big: { fontFamily: fonts.numbers, fontSize: 24, color: colors.ink },
  bigOf: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  num: { fontFamily: fonts.numbers, fontSize: 18, color: colors.ink },
  subRow: { paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.divider },
  dot: { width: 10, height: 10, borderRadius: 3 },
  donutTop: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
  donutMid: { fontFamily: fonts.numbers, fontSize: 22, color: colors.ink },
  donutBot: { fontFamily: fonts.regular, fontSize: 11, color: colors.muted },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6 },
  sliceChip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  sliceText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink },
  trio: { flexDirection: 'row', gap: 8 },
  trioCell: {
    flex: 1,
    gap: 2,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.bg,
  },
  ipeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ipe: { width: 34, fontFamily: fonts.numbers, fontSize: 14, color: colors.primary },
}));
