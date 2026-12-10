// Registrar › Estudo (esboço Registrar.dc.html).
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type {
  Activity,
  EditalStatus,
  QuestionLot,
  QuestionOrigin,
  StudyInput,
  StudyLog,
} from '@/data/v2/types';
import { addDays, dayMonth, dayTitle } from '@/domain/v2/dates';
import { accuracy, band, bandRange, gross, net, percent, signed, sum } from '@/domain/v2/questions';
import { parseTimer, TIMER_KEY } from '@/domain/v2/timer';
import { refreshTimer } from '@/features/hoje/timer-store';
import { useAuth } from '@/providers/auth-provider';
import { DateField } from '@/ui/date-field';
import { Icon } from '@/ui/icons';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  Chips,
  Counter,
  DeleteButton,
  Field,
  Input,
  Row,
  Segmented,
  Select,
  Stat,
  T,
  Tick,
} from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import {
  ACTIVITY_LABEL,
  joinPt,
  lotText,
  queueLabel,
  STATUS_LABEL,
  studyCallout,
  type StudyPreset,
} from './logic';
import { messageOf, useAsync, useReloadOnFocus } from './use-store';

const VARIOS = 'VARIOS';
const ZERO = { correct: 0, wrong: 0, blank: 0 };
const ORIGINS = [
  { id: 'INEDITA', label: 'Inéditas' },
  { id: 'REPETIDA', label: 'Repetidas' },
  { id: 'IA', label: 'IA' },
] as const;
const ACTIVITIES = (['TEORIA', 'QUESTOES', 'REVISAO_LIVRE', 'MISTO'] as const).map((id) => ({
  id,
  label: ACTIVITY_LABEL[id],
}));
const STATUSES = (['INICIADO', 'CONSOLIDADO', 'DOMINADO'] as const).map((id) => ({
  id,
  label: STATUS_LABEL[id],
}));
const BANCA = contest.banca.replace(/^Instituto\s+/, '');

interface Draft {
  subtopicRef: string | null;
  origin: QuestionOrigin;
  correct: number;
  wrong: number;
  blank: number;
}

export type Message = { tone: 'primary' | 'danger'; text: string };

interface Props {
  store: Store;
  /** Estudo a corrigir (vindo do Histórico). */
  editId?: string;
  /** Estudo vindo do cronômetro da aba Hoje (minutos, matéria, extra). */
  preset?: StudyPreset | null;
  /** Saiu da correção (salvou, apagou ou cancelou), com a mensagem para mostrar. */
  onDone?: (message: string) => void;
  /** Algo foi gravado: a tela atualiza a contagem de revisões. */
  onSaved?: () => void;
}

export function StudyForm({ store, editId, preset = null, onDone, onSaved }: Props) {
  const { colors } = useTheme();
  const loaded = useAsync(`estudo:${editId ?? ''}`, () =>
    editId ? store.getStudy(editId) : Promise.resolve(null),
  );
  if (editId) {
    if (loaded.loading) return <ActivityIndicator color={colors.primary} style={{ padding: 24 }} />;
    if (loaded.error) return <Callout tone="danger">{loaded.error}</Callout>;
    if (!loaded.data) return <Callout tone="danger">Este estudo não existe mais.</Callout>;
  }
  return (
    <StudyBody
      key={editId ?? (preset ? `cronometro:${preset.timerId}:${preset.minutes}` : 'novo')}
      store={store}
      initial={loaded.data ?? null}
      preset={editId ? null : preset}
      onDone={onDone}
      onSaved={onSaved}
    />
  );
}

function StudyBody({
  store,
  initial,
  preset,
  onDone,
  onSaved,
}: Omit<Props, 'editId'> & { initial: { study: StudyLog; lots: QuestionLot[] } | null }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const s = useThemedStyles(styles);
  const today = useToday();
  const first = initial?.study ?? null;
  const startFrente = first?.frenteId ?? preset?.frenteId ?? null;
  const [bloco, setBloco] = useState(
    (startFrente && contest.frente(startFrente)?.bloco) || contest.blocos[0].id,
  );
  const [frenteId, setFrenteId] = useState<string | null>(startFrente);
  const [topicRef, setTopicRef] = useState<string | null>(
    first?.topicRef ?? preset?.topicRef ?? null,
  );
  const [picked, setPicked] = useState<string[]>(first?.subtopicRefs ?? []);
  const [statuses, setStatuses] = useState<Record<string, EditalStatus | null>>({});
  const [date, setDate] = useState(first?.studyDate ?? today);
  const [minutes, setMinutes] = useState(
    first ? String(first.minutes) : preset ? String(preset.minutes) : '',
  );
  const [activity, setActivity] = useState<Activity | null>(first?.activity ?? null);
  const [origin, setOrigin] = useState<QuestionOrigin>('INEDITA');
  const [qsub, setQsub] = useState<string | null>(null);
  const [counts, setCounts] = useState(ZERO);
  const [lots, setLots] = useState<Draft[]>(
    (initial?.lots ?? []).map(({ subtopicRef, origin: o, correct, wrong, blank }) => ({
      subtopicRef,
      origin: o,
      correct,
      wrong,
      blank,
    })),
  );
  const [source, setSource] = useState(initial?.lots.find((l) => l.source)?.source ?? '');
  const [notes, setNotes] = useState(first?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const frentes = contest.frentes.filter((f) => f.bloco === bloco);
  const frente = frentes.find((f) => f.id === frenteId) ?? frentes[0];
  const topic = frente.topics.find((t) => t.ref === topicRef) ?? frente.topics[0];
  const items = topic.items;
  const pickedItems = items.filter((i) => picked.includes(i.ref));

  const refsKey = items.map((i) => i.ref).join('|');
  const queue = useAsync(`fila:${refsKey}`, () =>
    store.listReviewsForSubtopics(refsKey.split('|')),
  );
  const progress = useAsync('progresso', () => store.listEditalProgress());
  useReloadOnFocus(queue.reload);
  useReloadOnFocus(progress.reload);

  const progressOf = new Map((progress.data ?? []).map((p) => [p.subtopicRef, p.status]));
  const statusOf = (ref: string) =>
    ref in statuses ? statuses[ref] : (progressOf.get(ref) ?? null);
  const queueOf = (ref: string) =>
    queueLabel((queue.data ?? []).filter((r) => r.subtopicRef === ref));

  const clearPicks = () => {
    setPicked([]);
    setStatuses({});
    setQsub(null);
    setLots([]);
    setCounts(ZERO);
  };

  // Questões
  const qOptions = [
    ...pickedItems.map((i) => ({ id: i.ref, label: i.n })),
    ...(pickedItems.length > 1 ? [{ id: VARIOS, label: 'Vários' }] : []),
  ];
  const qChoice = qOptions.some((o) => o.id === qsub) ? qsub : (qOptions[0]?.id ?? null);
  const countsTotal = counts.correct + counts.wrong + counts.blank;
  const currentLot: Draft[] =
    countsTotal && qChoice
      ? [{ subtopicRef: qChoice === VARIOS ? null : qChoice, origin, ...counts }]
      : [];
  const all = [...lots, ...currentLot];
  const totals = sum(all);
  const acc = accuracy(totals);
  const faixa = band(acc, contest.faixasAcuracia);
  const faixaIndex = faixa ? contest.faixasAcuracia.indexOf(faixa) : -1;
  const subLabel = (ref: string | null) =>
    ref === null ? 'Vários' : (contest.item(ref)?.n ?? '?');

  const callout = studyCallout({
    activity,
    picked: pickedItems.map((i) => ({ n: i.n, queued: !queueOf(i.ref).fresh })),
    intervals: contest.reviewIntervals,
    studyDate: date,
    today,
  });

  async function save() {
    const m = Number(minutes);
    if (!Number.isInteger(m) || m < 1 || m > 1440) {
      return setMessage({ tone: 'danger', text: 'Digite os minutos estudados (de 1 a 1440).' });
    }
    if (!activity) return setMessage({ tone: 'danger', text: 'Escolha a atividade.' });
    if (pickedItems.length === 0) {
      return setMessage({ tone: 'danger', text: 'Marque ao menos um subtópico que você cobriu.' });
    }
    const src = source.trim() || null;
    if (src && src.length > 200) {
      return setMessage({
        tone: 'danger',
        text: 'A fonte das questões pode ter até 200 caracteres.',
      });
    }
    if (notes.trim().length > 10000) {
      return setMessage({ tone: 'danger', text: 'As anotações podem ter até 10.000 caracteres.' });
    }
    const statusSet: Record<string, EditalStatus> = {};
    const cleared: string[] = [];
    for (const i of pickedItems) {
      if (!(i.ref in statuses)) continue;
      const value = statuses[i.ref];
      if (value) statusSet[i.ref] = value;
      else if (progressOf.get(i.ref)) cleared.push(i.ref);
    }
    const input: StudyInput = {
      studyDate: date,
      frenteId: frente.id,
      topicRef: topic.ref,
      subtopicRefs: pickedItems.map((i) => i.ref),
      minutes: m,
      activity,
      extra: first?.extra ?? preset?.extra ?? false,
      notes: notes.trim() || null,
    };
    const options = {
      reviewIntervals: contest.reviewIntervals,
      lots: all.map((l) => ({ ...l, source: src })),
      statuses: statusSet,
      clearedStatuses: cleared,
    };
    setBusy(true);
    setMessage(null);
    try {
      const result = first
        ? await store.editStudy(first.id, input, options)
        : await store.registerStudy(input, options);
      const created = result.reviews;
      const text =
        (first ? 'Correção salva.' : 'Registro salvo.') +
        (created.length
          ? ` ${joinPt(created.map((r) => subLabel(r.subtopicRef)))} ${created.length > 1 ? 'entram' : 'entra'} na fila com D${created[0].intervalDays} em ${dayMonth(created[0].dueOn)}.`
          : '');
      onSaved?.();
      if (preset) {
        // Estudo do cronômetro salvo: o cronômetro fecha (se ainda for o mesmo).
        try {
          const current = parseTimer(await store.getSetting<unknown>(TIMER_KEY));
          if (current?.id === preset.timerId) await store.setSetting(TIMER_KEY, null);
          await refreshTimer(store, user?.id ?? null);
        } catch {
          // O estudo já foi salvo; o cronômetro pode ser descartado em Hoje.
        }
        return onDone?.(text);
      }
      if (first) return onDone?.(text);
      clearPicks();
      setMinutes('');
      setNotes('');
      setSource('');
      setActivity(null);
      setMessage({ tone: 'primary', text });
      queue.reload();
      progress.reload();
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!first) return;
    setBusy(true);
    try {
      await store.deleteStudy(first.id);
      onSaved?.();
      onDone?.('Estudo apagado.');
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <Field label="CONHECIMENTO">
          <Segmented
            label="Tipo de conhecimento"
            options={contest.blocos.map((b) => ({ id: b.id, label: b.aba }))}
            value={bloco}
            onChange={(id) => {
              if (id === bloco) return;
              setBloco(id);
              setFrenteId(null);
              setTopicRef(null);
              clearPicks();
            }}
          />
        </Field>
        <Field label="MATÉRIA">
          <Select
            label="Matéria"
            value={frente.id}
            options={frentes.map((f) => ({ id: f.id, label: f.label }))}
            onChange={(id) => {
              if (id === frente.id) return;
              setFrenteId(id);
              setTopicRef(null);
              clearPicks();
            }}
          />
        </Field>
        <Field label="TÓPICO">
          <Select
            label="Tópico"
            value={topic.ref}
            options={frente.topics.map((t) => ({ id: t.ref, lead: t.n, label: t.name }))}
            onChange={(ref) => {
              if (ref === topic.ref) return;
              setTopicRef(ref);
              clearPicks();
            }}
          />
        </Field>

        <Field
          label="SUBTÓPICOS QUE VOCÊ COBRIU"
          hint="Marque todos. A situação de cada um é opcional."
        >
          <View style={{ gap: 6 }}>
            {items.map((i) => {
              const on = picked.includes(i.ref);
              const q = queueOf(i.ref);
              return (
                <View key={i.ref} style={[s.sub, on && s.subOn]}>
                  <Pressable
                    role="checkbox"
                    aria-label={`${i.n} ${i.text}`}
                    aria-checked={on}
                    onPress={() => {
                      if (on) {
                        setPicked(picked.filter((r) => r !== i.ref));
                        setLots((prev) => prev.filter((l) => l.subtopicRef !== i.ref));
                      } else {
                        setPicked([...picked, i.ref]);
                      }
                    }}
                    style={s.subRow}
                  >
                    <Tick on={on} />
                    <Text style={s.subText}>
                      <Text style={s.subN}>{i.n}</Text> {i.text}
                    </Text>
                    {queue.data ? (
                      <Text style={[s.queue, q.fresh && s.queueFresh]}>{q.text}</Text>
                    ) : null}
                  </Pressable>
                  {on ? (
                    <View style={{ marginLeft: 32 }}>
                      <Segmented
                        label={`Situação de ${i.n}`}
                        options={STATUSES}
                        value={statusOf(i.ref)}
                        height={34}
                        onChange={(id) =>
                          setStatuses({
                            ...statuses,
                            [i.ref]: statusOf(i.ref) === id ? null : id,
                          })
                        }
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Field>

        <View style={{ gap: 6 }}>
          <Row>
            <Field label="DIA DO ESTUDO" style={{ flex: 1 }}>
              <DateField
                label="Dia do estudo"
                value={date}
                onChange={setDate}
                display={(iso) => dayTitle(iso, today)}
                presets={[
                  { label: 'Hoje', value: today },
                  { label: 'Ontem', value: addDays(today, -1) },
                ]}
                max={today}
                referenceYear={Number(today.slice(0, 4))}
              />
            </Field>
            <Field label="MINUTOS" style={{ width: 96 }}>
              <Input
                value={minutes}
                onChangeText={(t) => setMinutes(t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                aria-label="Minutos"
              />
            </Field>
          </Row>
          <T v="small">
            Os minutos vêm do cronômetro de Hoje. Esqueceu de cronometrar ou de registrar na hora?
            Digite os minutos e escolha o dia em que estudou.
          </T>
        </View>
        <Field label="ATIVIDADE">
          <Segmented
            label="Atividade"
            options={ACTIVITIES}
            value={activity}
            onChange={setActivity}
            columns={2}
          />
        </Field>
      </Card>

      <Card>
        <CardHeader title="Questões" note={`Certo/Errado · ${BANCA}`} />
        <Segmented
          label="Origem das questões"
          options={ORIGINS}
          value={origin}
          onChange={setOrigin}
        />
        <Field label="DE QUAL SUBTÓPICO">
          {qOptions.length ? (
            <Chips
              label="Subtópico das questões"
              options={qOptions}
              value={qChoice}
              onChange={setQsub}
            />
          ) : (
            <T v="small" style={{ color: colors.orangeInk }}>
              Marque ao menos um subtópico acima para lançar questões.
            </T>
          )}
        </Field>
        <Row style={{ gap: 8 }}>
          <Counter
            label="Certas"
            value={counts.correct}
            disabled={pickedItems.length === 0}
            onChange={(n) => setCounts({ ...counts, correct: n })}
          />
          <Counter
            label="Erradas"
            value={counts.wrong}
            disabled={pickedItems.length === 0}
            onChange={(n) => setCounts({ ...counts, wrong: n })}
          />
          <Counter
            label="Brancos"
            value={counts.blank}
            disabled={pickedItems.length === 0}
            onChange={(n) => setCounts({ ...counts, blank: n })}
          />
        </Row>
        <Button
          kind="dashed"
          icon="plus"
          title="Guardar este lote e lançar outro"
          disabled={currentLot.length === 0}
          onPress={() => {
            setLots([...lots, ...currentLot]);
            setCounts(ZERO);
          }}
        />
        {lots.length ? (
          <View style={s.lots}>
            {lots.map((l, index) => (
              <View key={index} style={[s.lot, index > 0 && s.lotBorder]}>
                <Text style={s.lotSub}>{subLabel(l.subtopicRef)}</Text>
                <T style={{ flex: 1, fontSize: 13 }}>{lotText(l)}</T>
                <Pressable
                  role="button"
                  aria-label={`Apagar lote ${subLabel(l.subtopicRef)}`}
                  onPress={() => setLots(lots.filter((_, j) => j !== index))}
                  style={s.lotRemove}
                >
                  <Icon name="x" size={14} color={colors.faint} width={2.4} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <View style={s.totals}>
          <T style={s.totalsTitle}>
            TOTAL DESTE REGISTRO · {totals.total} questões em {all.length}{' '}
            {all.length === 1 ? 'lote' : 'lotes'}
          </T>
          <Row style={{ gap: 8 }}>
            <Stat label="ACERTO" value={percent(acc)} note="C ÷ (C + E)" />
            <Stat label="BRUTO" value={percent(gross(totals))} note="C ÷ total" />
            <Stat label="LÍQUIDO" value={signed(net(totals))} note="C − E" />
          </Row>
        </View>
        <T style={{ fontSize: 13, lineHeight: 18 }}>
          <Text style={{ fontFamily: fonts.bold }}>
            {faixa ? `${bandRange(contest.faixasAcuracia, faixaIndex)}:` : 'Sem questões:'}
          </Text>{' '}
          {faixa
            ? faixa.acao.charAt(0).toLowerCase() + faixa.acao.slice(1)
            : 'registre só o tempo.'}
        </T>
        <Field label="CADERNO OU FONTE">
          <Input
            maxLength={200}
            value={source}
            onChangeText={setSource}
            placeholder={`Ex.: ${BANCA} · caderno de RLM básica`}
            aria-label="Caderno ou fonte"
            style={{ fontFamily: fonts.regular, fontSize: 15 }}
          />
        </Field>
      </Card>

      <Card style={{ gap: 8 }}>
        <View style={{ gap: 2 }}>
          <T v="h2">O que você fez</T>
          <T v="small">
            Opcional. Material, onde parou, o que travou. Fica no Histórico e vai para o
            Diagnóstico.
          </T>
        </View>
        <Input
          multiline
          maxLength={10000}
          value={notes}
          onChangeText={setNotes}
          aria-label="O que você fez"
          placeholder="Ex.: teoria pelo PDF, aula 4; 30 questões; travei em…"
        />
      </Card>

      <Callout tone={callout.tone} icon="refresh" lead={callout.lead}>
        {callout.text}
      </Callout>

      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <Button
        title={busy ? 'Salvando…' : first ? 'Salvar correção' : 'Salvar registro'}
        onPress={save}
        disabled={busy}
      />
      {first ? (
        <>
          <Button kind="quiet" title="Cancelar correção" onPress={() => onDone?.('')} />
          <DeleteButton title="Apagar este estudo" disabled={busy} onConfirm={remove} />
        </>
      ) : preset ? (
        <Button
          kind="quiet"
          title="Agora não (o cronômetro fica pausado em Hoje)"
          onPress={() => onDone?.('')}
        />
      ) : null}
    </>
  );
}

const styles = createThemedStyles((colors) => ({
  sub: {
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  subOn: { borderColor: colors.primaryLine, backgroundColor: colors.primaryWash },
  subRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  subText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.ink,
  },
  subN: { fontFamily: fonts.display, color: colors.primary },
  queue: {
    fontFamily: fonts.bold,
    fontSize: 11,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: colors.divider,
    color: colors.muted,
  },
  queueFresh: { backgroundColor: colors.orangeSoft, color: colors.orangeInk },
  lots: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' },
  lot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
  },
  lotBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  lotSub: { width: 52, fontFamily: fonts.display, fontSize: 14, color: colors.primary },
  lotRemove: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totals: { gap: 6, backgroundColor: colors.bg, borderRadius: 12, padding: 10 },
  totalsTitle: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
}));
