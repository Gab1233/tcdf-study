// Aba Hoje da v2 (esboço Main.dc.html): folga ou plantão, feito × previsto, cronômetro,
// estudo extra e o roteiro do dia. A rota fica em src/app/(tabs)/index.tsx.
import { useFocusEffect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type { DayKind } from '@/data/v2/types';
import { hoursMinutes } from '@/domain/v2/dates';
import { clock, elapsedMs, timerMinutes, type TimerTarget } from '@/domain/v2/timer';
import { presetParams, type PresetParams } from '@/features/registrar/logic';
import { messageOf, useAsync, useGoals } from '@/features/registrar/use-store';
import { Icon } from '@/ui/icons';
import { Button, Callout, Card, Chips, Screen, Segmented, Select, T } from '@/ui/kit';
import { SchemeButton } from '@/ui/scheme-button';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import {
  cycleOf,
  dayName,
  dayPlan,
  daySummary,
  doneByItem,
  examCountdown,
  extraTarget,
  itemTime,
  longDate,
  other,
  phaseLine,
  planTarget,
  plannedMinutes,
  type PlanItem,
  variantFor,
} from './logic';
import { useTimer } from './use-timer';

const ONE_AT_A_TIME = 'Um cronômetro por vez: finalize ou descarte o atual antes de iniciar outro.';

export function HojeView({
  store,
  error,
  onRegister,
}: {
  store: Store | null;
  error: string | null;
  /** "Finalizar e registrar": abre Registrar › Estudo com os minutos do cronômetro. */
  onRegister: (params: PresetParams) => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const goals = useGoals();
  const from = contest.datas.inicioPlano < today ? contest.datas.inicioPlano : today;
  const data = useAsync(store ? `hoje:${today}` : null, async () => {
    const s = store!;
    const [days, studies, lots, doneReviews, pending] = await Promise.all([
      s.listDays(from, today),
      s.listStudies(today, today),
      s.listQuestionLots(today, today),
      s.listDoneReviews(today, today),
      s.listPendingReviews(),
    ]);
    return { days, studies, lots, doneReviews, pending };
  });
  const { reload, refreshIfStale } = data;
  useFocusEffect(refreshIfStale);
  const timer = useTimer(store);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!store) {
    return (
      <Screen>
        <Callout tone="danger">{error}</Callout>
      </Screen>
    );
  }

  const days = data.data?.days ?? [];
  const todayLog = days.find((d) => d.day === today) ?? null;
  const before = days.filter((d) => d.day < today);

  async function mark(kind: DayKind, variant = variantFor(kind, before)) {
    if (!store) return;
    setBusy(true);
    setNotice(null);
    try {
      await store.setDay(today, kind, variant);
      reload();
    } catch (e) {
      setNotice(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function start(target: TimerTarget) {
    if (timer.timer) return setNotice(ONE_AT_A_TIME);
    setNotice(null);
    await timer.start(target);
  }

  async function finish() {
    const t = timer.timer;
    if (!t) return;
    const minutes = timerMinutes(t, new Date());
    if (minutes < 1) {
      return setNotice('Menos de 1 minuto no cronômetro: continue ou descarte.');
    }
    const paused = await timer.stop();
    if (!paused) return;
    onRegister(
      presetParams({
        minutes,
        frenteId: paused.frenteId,
        topicRef: paused.topicRef,
        extra: paused.extra,
        timerId: paused.id,
      }),
    );
  }

  const summary = data.data
    ? daySummary({ today, ...data.data })
    : { done: 0, extra: 0, ineditas: 0, dueReviews: 0 };
  const cycle = todayLog ? cycleOf(days, todayLog) : null;
  const phase = phaseLine(contest.fases, today);

  return (
    <Screen>
      <View style={s.top}>
        <T style={[s.topDate, { flex: 1 }]}>{longDate(today)}</T>
        <T style={s.topCount}>{examCountdown(today, contest.datas.prova)}</T>
        <SchemeButton />
      </View>

      <View style={{ gap: 4 }}>
        <View style={s.titleRow}>
          <T v="h1" role="heading">
            {todayLog ? dayName(todayLog) : 'Hoje'}
          </T>
          {cycle ? (
            <Text style={s.cycleChip}>
              Ciclo {cycle.cycle} · dia {cycle.step} de 4
            </Text>
          ) : null}
        </View>
        {phase ? <T style={s.muted}>{phase}</T> : null}
      </View>

      {data.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {data.error ? <Callout tone="danger">{data.error}</Callout> : null}

      {data.data ? (
        <View style={{ gap: 8 }}>
          {!todayLog ? <T v="strong">Hoje é folga ou plantão?</T> : null}
          <Segmented
            label="Tipo do dia"
            value={todayLog?.kind ?? null}
            options={[
              { id: 'FOLGA', label: 'Folga' },
              { id: 'PLANTAO', label: 'Plantão' },
            ]}
            onChange={(kind) => !busy && kind !== todayLog?.kind && mark(kind)}
          />
          <View style={s.hintRow}>
            <T v="small" style={{ flex: 1 }}>
              Marque uma vez por dia. O app alterna A e B a cada folga; o plantão segue a folga
              anterior.
            </T>
            {todayLog ? (
              <Pressable
                role="button"
                aria-label={`Trocar para ${dayName({ ...todayLog, variant: other(todayLog.variant) })}`}
                onPress={() => !busy && mark(todayLog.kind, other(todayLog.variant))}
                style={s.swap}
              >
                <Text style={s.swapText}>É {other(todayLog.variant)}? Trocar</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {todayLog ? (
        <Card style={{ gap: 10 }}>
          <View style={s.doneRow}>
            <T style={s.doneLabel}>Feito hoje</T>
            <Text style={s.doneValue}>
              {hoursMinutes(summary.done)}
              <Text style={s.doneOf}>
                {' '}
                de {hoursMinutes(plannedMinutes(contest, todayLog.kind))}
              </Text>
            </Text>
          </View>
          <Bar
            value={summary.done}
            total={plannedMinutes(contest, todayLog.kind)}
            height={8}
            label="Feito hoje"
          />
          <View style={s.facts}>
            <Text style={s.fact}>
              Questões: <Text style={s.factNum}>{summary.ineditas}</Text> · meta{' '}
              {todayLog.kind === 'FOLGA' ? goals.metaDiaria.folga : goals.metaDiaria.plantao}{' '}
              inéditas
            </Text>
            <Text style={s.fact}>
              Revisões: <Text style={s.factNum}>{summary.dueReviews}</Text>{' '}
              {summary.dueReviews === 1 ? 'vencida' : 'vencidas'}
            </Text>
            {summary.extra ? (
              <Text style={s.fact}>
                Extra: <Text style={s.factNum}>{hoursMinutes(summary.extra)}</Text>
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}

      {timer.timer ? (
        <TimerCard
          key={timer.timer.id}
          state={timer.timer}
          now={timer.now}
          onPause={timer.pause}
          onResume={timer.resume}
          onFinish={finish}
          onDiscard={() => {
            setNotice(null);
            void timer.discard();
          }}
        />
      ) : null}
      {notice ? <Callout tone="orange">{notice}</Callout> : null}
      {timer.error ? <Callout tone="danger">{timer.error}</Callout> : null}

      <ExtraCard locked={Boolean(timer.timer)} onStart={start} />

      {todayLog ? (
        <PlanList
          kind={todayLog.kind}
          variant={todayLog.variant}
          items={dayPlan(contest, todayLog)}
          done={doneByItem(dayPlan(contest, todayLog), data.data?.studies ?? [])}
          locked={Boolean(timer.timer)}
          onStart={(item) => start(planTarget(contest, item))}
        />
      ) : null}
    </Screen>
  );
}

// Peças ------------------------------------------------------------------------------------------

function Bar({
  value,
  total,
  height = 4,
  label,
}: {
  value: number;
  total: number;
  height?: number;
  label: string;
}) {
  const s = useThemedStyles(styles);
  const pct = total > 0 ? Math.min(100, Math.round((100 * value) / total)) : 0;
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      style={[s.bar, { height }]}
    >
      <View style={[s.barFill, { width: `${pct}%` }]} />
    </View>
  );
}

function PlayButton({
  label,
  onPress,
  size = 44,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  size?: number;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <Pressable
      role="button"
      aria-label={`Iniciar ${label}`}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.play,
        { width: size, height: size },
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.35 },
      ]}
    >
      <Icon name="play" size={18} color={colors.primary} />
    </Pressable>
  );
}

function TimerCard({
  state,
  now,
  onPause,
  onResume,
  onFinish,
  onDiscard,
}: {
  state: NonNullable<ReturnType<typeof useTimer>['timer']>;
  now: Date;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
}) {
  const s = useThemedStyles(styles);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);

  const running = Boolean(state.runningSince);
  const topic = state.topicRef ? contest.topic(state.topicRef) : undefined;
  const side = [state.extra ? 'extra' : null, running ? null : 'pausado']
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={s.timer}>
      <View style={{ gap: 2 }}>
        <View style={s.timerHead}>
          <Text style={s.timerTitle} numberOfLines={2}>
            CRONÔMETRO · {state.label.toUpperCase()}
          </Text>
          {side ? <Text style={s.timerSide}>{side}</Text> : null}
        </View>
        {topic ? (
          <Text style={s.timerSide} numberOfLines={1}>
            {topic.n} {topic.name}
          </Text>
        ) : null}
      </View>
      <Text style={s.clock} aria-label={`Tempo: ${clock(elapsedMs(state, now))}`}>
        {clock(elapsedMs(state, now))}
      </Text>
      <View style={s.timerButtons}>
        <Pressable
          role="button"
          aria-label={running ? 'Pausar' : 'Continuar'}
          onPress={running ? onPause : onResume}
          style={s.timerGhost}
        >
          <Icon name={running ? 'pause' : 'play'} size={14} color="#FFFFFF" />
          <Text style={s.timerGhostText}>{running ? 'Pausar' : 'Continuar'}</Text>
        </Pressable>
        <Pressable
          role="button"
          aria-label="Finalizar e registrar"
          onPress={onFinish}
          style={s.timerMain}
        >
          <Text style={s.timerMainText}>Finalizar e registrar</Text>
        </Pressable>
      </View>
      <View style={s.timerFoot}>
        <Text style={s.timerHelp}>
          Ao finalizar, os minutos vão prontos para Registrar. O cronômetro fecha quando o estudo
          for salvo.
        </Text>
        <Pressable
          role="button"
          aria-label={armed ? 'Toque de novo para descartar' : 'Descartar'}
          onPress={() => {
            if (armed) {
              setArmed(false);
              onDiscard();
            } else {
              setArmed(true);
            }
          }}
          style={s.discard}
        >
          <Text style={s.discardText}>{armed ? 'Toque de novo para descartar' : 'Descartar'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ExtraCard({
  locked,
  onStart,
}: {
  locked: boolean;
  onStart: (target: TimerTarget) => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const [open, setOpen] = useState(false);
  const [bloco, setBloco] = useState(contest.blocos[0].id);
  const [frenteId, setFrenteId] = useState<string | null>(null);
  const [topicRef, setTopicRef] = useState<string | null>(null);
  const frentes = contest.frentes.filter((f) => f.bloco === bloco);
  const frente = frentes.find((f) => f.id === frenteId) ?? frentes[0];
  const topic = frente.topics.find((t) => t.ref === topicRef) ?? frente.topics[0];
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <Pressable
        role="button"
        aria-label="Estudo extra"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={s.extraHead}
      >
        <View style={s.extraIcon}>
          <Icon name="plus" size={18} color={colors.orangeInk} width={2.2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="strong">Estudo extra</T>
          <T v="small">Qualquer matéria e tópico, fora do roteiro de hoje</T>
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="chevron-down" size={18} color={colors.muted} />
        </View>
      </Pressable>
      {open ? (
        <View style={s.extraBody}>
          <View style={{ gap: 6 }}>
            <T v="label">CONHECIMENTO</T>
            <Segmented
              label="Conhecimento do estudo extra"
              value={bloco}
              options={contest.blocos.map((b) => ({ id: b.id, label: b.curto }))}
              onChange={(id) => {
                setBloco(id);
                setFrenteId(null);
                setTopicRef(null);
              }}
            />
          </View>
          <View style={{ gap: 6 }}>
            <T v="label">MATÉRIA</T>
            <Chips
              label="Matéria do estudo extra"
              value={frente.id}
              options={frentes.map((f) => ({ id: f.id, label: f.curto }))}
              onChange={(id) => {
                setFrenteId(id);
                setTopicRef(null);
              }}
            />
          </View>
          <View style={{ gap: 6 }}>
            <T v="label">TÓPICO</T>
            <Select
              label="Tópico do estudo extra"
              value={topic.ref}
              options={frente.topics.map((t) => ({ id: t.ref, label: t.name, lead: t.n }))}
              onChange={setTopicRef}
            />
          </View>
          <Button
            title="Iniciar cronômetro"
            icon="play"
            disabled={locked}
            onPress={() => onStart(extraTarget(contest, frente.id, topic.ref))}
          />
          <T v="small">
            {locked
              ? ONE_AT_A_TIME
              : 'Conta como estudo extra: soma no Progresso e no Diagnóstico, sem mexer no plano do dia.'}
          </T>
        </View>
      ) : null}
    </Card>
  );
}

function PlanList({
  kind,
  variant,
  items,
  done,
  locked,
  onStart,
}: {
  kind: DayKind;
  variant: string;
  items: PlanItem[];
  done: Map<string, number>;
  /** Já há um cronômetro: os ▶ ficam desativados. */
  locked: boolean;
  onStart: (item: PlanItem) => void;
}) {
  const s = useThemedStyles(styles);
  const folga = kind === 'FOLGA';
  return (
    <View style={{ gap: 8 }}>
      <View style={s.listHead}>
        <T v="h2" role="heading">
          {folga ? 'Frentes de hoje' : `Recuperar a folga ${variant}`}
        </T>
        <T v="small">
          {folga
            ? 'ordem recomendada, não rígida'
            : `até ${hoursMinutes(contest.ciclo.minutosPlantao)}`}
        </T>
      </View>
      {locked ? <T v="small">{ONE_AT_A_TIME}</T> : null}
      <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        {items.map((item, i) => {
          const d = done.get(item.key) ?? 0;
          return (
            <View key={item.key} style={[s.item, i > 0 && s.itemBorder]}>
              {item.janela ? <Text style={s.janela}>{item.janela}</Text> : null}
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <T style={s.itemName}>{item.label}</T>
                {folga ? (
                  <>
                    <T v="small">
                      {item.detail} · {itemTime(d, item.minutes)}
                    </T>
                    <Bar value={d} total={item.minutes} label={`${item.label}: feito`} />
                  </>
                ) : item.detail ? (
                  <T v="small">{item.detail}</T>
                ) : null}
              </View>
              {!folga ? (
                <Text style={s.minutes}>
                  {d > 0 ? `${d} de ${item.minutes}` : item.minutes} min
                </Text>
              ) : null}
              <PlayButton
                label={item.label}
                size={folga ? 44 : 40}
                disabled={locked}
                onPress={() => onStart(item)}
              />
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  topDate: { fontSize: 13, color: colors.muted },
  topCount: { fontSize: 13, fontFamily: fonts.semibold, color: colors.ink },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 6,
  },
  cycleChip: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: 12,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 99,
    overflow: 'hidden',
  },
  muted: { fontSize: 14, color: colors.muted },
  hintRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  swap: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 },
  swapText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primary },
  doneRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  doneLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  doneValue: { fontFamily: fonts.numbers, fontSize: 22, color: colors.ink },
  doneOf: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  fact: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  factNum: { fontFamily: fonts.bold, color: colors.ink },
  bar: { backgroundColor: colors.track, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 99 },
  play: {
    flexShrink: 0,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timer: { backgroundColor: colors.panel, borderRadius: 16, padding: 16, gap: 12 },
  timerHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  timerTitle: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: '#A9C9C0',
  },
  timerSide: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 12, color: '#C9D1CD' },
  clock: {
    fontFamily: fonts.numbers,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: 1,
    color: '#FFFFFF',
  },
  timerButtons: { flexDirection: 'row', gap: 8 },
  timerGhost: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4A5752',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerGhostText: { fontFamily: fonts.semibold, fontSize: 14, color: '#FFFFFF' },
  timerMain: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerMainText: { fontFamily: fonts.bold, fontSize: 14, color: '#17211E' },
  timerFoot: { gap: 4 },
  timerHelp: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#C9D1CD' },
  discard: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  discardText: { fontFamily: fonts.semibold, fontSize: 13, color: '#F3B49A' },
  extraHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  extraIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraBody: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  listHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  itemName: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  janela: { width: 56, fontFamily: fonts.bold, fontSize: 12, color: colors.muted },
  minutes: { fontFamily: fonts.numbers, fontSize: 14, color: colors.ink },
}));
