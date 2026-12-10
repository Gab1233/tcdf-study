// Registrar › Revisão (esboço RegistrarRevisoes.dc.html).
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type { QuestionOrigin, ReviewMode, ReviewRating, SpacedReview } from '@/data/v2/types';
import { addDays, dayMonth, dayTitle, dueLabel } from '@/domain/v2/dates';
import { RATING_LABEL, ratingVerdict, reviewSteps, suggestRating } from '@/domain/v2/reviews';
import { DateField } from '@/ui/date-field';
import { Icon } from '@/ui/icons';
import {
  Button,
  Callout,
  CheckRow,
  Counter,
  Field,
  Input,
  Row,
  Segmented,
  T,
  toneOf,
} from '@/ui/kit';
import {
  createThemedStyles,
  fonts,
  ratingColorsOf,
  useTheme,
  useThemedStyles,
  type Palette,
} from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import {
  frenteShort,
  lotText,
  MODE_HINT,
  MODE_LABEL,
  reviewHistory,
  reviewQuestionLine,
  reviewSummary,
} from './logic';
import type { Message } from './study-form';
import { messageOf, useAsync } from './use-store';

const ZERO = { correct: 0, wrong: 0, blank: 0 };
const MODES = (['MEMORIA', 'QUESTOES', 'AUDIO'] as const).map((id) => ({
  id,
  label: MODE_LABEL[id],
}));
const ORIGINS = [
  { id: 'INEDITA', label: 'Inéditas' },
  { id: 'REPETIDA', label: 'Repetidas' },
  { id: 'IA', label: 'IA' },
] as const;
const RATINGS = (['FRACO', 'PARCIAL', 'BOM', 'FORTE'] as const).map((id) => ({
  id,
  label: RATING_LABEL[id],
}));
const verdictTonesFor = (colors: Palette): Record<ReviewRating, { bg: string; fg: string }> => ({
  FORTE: { bg: colors.blueSoft, fg: colors.blueInk },
  BOM: { bg: colors.blueWash, fg: colors.ink },
  PARCIAL: { bg: colors.orangeWash, fg: colors.orangeInk },
  FRACO: { bg: colors.orangeSoft, fg: colors.orangeInk },
});

export function ReviewTab({
  store,
  pending,
  error,
  onSaved,
}: {
  store: Store;
  pending: SpacedReview[] | undefined;
  error: string | null;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const due = (pending ?? []).filter((r) => r.dueOn <= today);
  const refsKey = [...new Set(due.map((r) => r.subtopicRef))].join('|');
  const chains = useAsync(`cadeias:${refsKey}`, () =>
    store.listReviewsForSubtopics(refsKey ? refsKey.split('|') : []),
  );

  if (error && !pending) return <Callout tone="danger">{error}</Callout>;
  if (!pending) return <ActivityIndicator color={colors.primary} style={{ padding: 24 }} />;

  const count = reviewSummary(pending, today);
  const upcoming = pending.find((r) => r.dueOn > today);
  return (
    <>
      {error ? <Callout tone="danger">{error}</Callout> : null}
      <View style={s.summary}>
        <Text style={s.summaryText}>
          <Text style={count.late ? s.late : undefined}>
            {count.late} {count.late === 1 ? 'atrasada' : 'atrasadas'}
          </Text>
          {` · ${count.now} para hoje · ${count.week} nos próximos 7 dias`}
        </Text>
        <Text style={s.steps}>{contest.reviewIntervals.map((d) => `D${d}`).join(' › ')}</Text>
      </View>
      {message ? <Callout tone="primary">{message}</Callout> : null}
      {due.length === 0 ? (
        <Callout tone="neutral" icon="refresh">
          Nenhuma revisão para hoje.
          {upcoming
            ? ` A próxima é ${contest.item(upcoming.subtopicRef)?.n ?? ''} de ${frenteShort(contest.frente(upcoming.frenteId))}, ${dueLabel(upcoming.dueOn, today)}.`
            : ' A fila começa quando você registra um estudo.'}
        </Callout>
      ) : null}
      {due.map((r) => {
        const expanded = openId === r.id;
        const late = r.dueOn < today;
        const item = contest.item(r.subtopicRef);
        return (
          <View key={r.id} style={[s.card, expanded && s.cardOpen]}>
            <Pressable
              role="button"
              aria-label={`D${r.intervalDays} · ${item ? `${item.n} ${item.text}` : 'subtópico'}`}
              aria-expanded={expanded}
              onPress={() => {
                setOpenId(expanded ? null : r.id);
                setMessage(null);
              }}
              style={s.cardHead}
            >
              <Text style={[s.stage, late && s.stageLate]}>D{r.intervalDays}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <T style={s.meta}>
                  {frenteShort(contest.frente(r.frenteId))} · {dueLabel(r.dueOn, today)}
                </T>
                <Text style={s.item}>
                  {item ? `${item.n} ${item.text}` : 'Subtópico que saiu do edital'}
                </Text>
                {chains.data ? <T v="small">{reviewHistory(r, chains.data, today)}</T> : null}
              </View>
            </Pressable>
            {expanded ? (
              <ReviewForm
                store={store}
                review={r}
                today={today}
                onSaved={(text) => {
                  setOpenId(null);
                  setMessage(text);
                  onSaved();
                }}
              />
            ) : null}
          </View>
        );
      })}
      <View style={s.howto}>
        <T style={{ fontFamily: fonts.bold, fontSize: 13 }}>Como a próxima data é escolhida</T>
        <T style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>
          Você dá a nota. <Text style={s.b}>Forte</Text>: avança um intervalo.{' '}
          <Text style={s.b}>Bom</Text>: repete o intervalo com outra pergunta.{' '}
          <Text style={s.b}>Parcial</Text>: volta um intervalo. <Text style={s.b}>Fraco</Text>:
          volta para D{reviewSteps(contest.reviewIntervals)[0]}. A sugestão usa o acerto nas
          questões novas: 85% ou mais e explicou a regra, Forte; 85% sem explicar, ou só questões
          refeitas, Bom; 65 a 84%, Parcial; abaixo de 65%, Fraco. Você pode ajustar a data antes de
          salvar.
        </T>
      </View>
    </>
  );
}

interface Draft {
  origin: QuestionOrigin;
  correct: number;
  wrong: number;
  blank: number;
}

function ReviewForm({
  store,
  review,
  today,
  onSaved,
}: {
  store: Store;
  review: SpacedReview;
  today: string;
  onSaved: (message: string) => void;
}) {
  const { colors, scheme } = useTheme();
  const s = useThemedStyles(styles);
  const ratingColors = ratingColorsOf(scheme);
  const verdictTones = verdictTonesFor(colors);
  const [mode, setMode] = useState<ReviewMode | null>(null);
  const [minutes, setMinutes] = useState('');
  const [origin, setOrigin] = useState<QuestionOrigin>('INEDITA');
  const [counts, setCounts] = useState(ZERO);
  const [lots, setLots] = useState<Draft[]>([]);
  const [explained, setExplained] = useState(false);
  const [chosen, setChosen] = useState<ReviewRating | null>(null);
  const [nextDue, setNextDue] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const isQuestions = mode === 'QUESTOES';
  const current = counts.correct + counts.wrong + counts.blank ? [{ origin, ...counts }] : [];
  const all = isQuestions ? [...lots, ...current] : [];
  const suggestion = suggestRating({ mode: mode ?? 'MEMORIA', lots: all, explained });
  const rating = chosen ?? suggestion.rating;
  const verdict = rating
    ? ratingVerdict(contest.reviewIntervals, review.intervalDays, rating)
    : null;
  const computedDue = verdict?.next ? addDays(today, verdict.next) : null;
  const due = verdict?.next ? (nextDue ?? computedDue) : null;
  const tone = rating ? verdictTones[rating] : toneOf('neutral', scheme);

  async function save() {
    if (!mode) return setMessage({ tone: 'danger', text: 'Escolha como você revisou.' });
    if (!rating) return setMessage({ tone: 'danger', text: 'Escolha como foi a revisão.' });
    const m = minutes ? Number(minutes) : null;
    if (m !== null && (m < 1 || m > 1440)) {
      return setMessage({ tone: 'danger', text: 'Os minutos ficam entre 1 e 1440.' });
    }
    if (notes.trim().length > 10000) {
      return setMessage({ tone: 'danger', text: 'As anotações podem ter até 10.000 caracteres.' });
    }
    setBusy(true);
    setMessage(null);
    try {
      const { next } = await store.completeReview(
        {
          reviewId: review.id,
          doneOn: today,
          minutes: m,
          mode,
          explained,
          rating,
          notes: notes.trim() || null,
          lots: all.map((l) => ({ ...l, subtopicRef: review.subtopicRef, source: null })),
          nextDueOn: nextDue,
        },
        { reviewIntervals: contest.reviewIntervals },
      );
      const n = contest.item(review.subtopicRef)?.n ?? '';
      onSaved(
        next
          ? `Revisão salva. ${n} volta em ${dayMonth(next.dueOn)} (D${next.intervalDays}).`
          : `Revisão salva. ${n} saiu da fila.`,
      );
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
      setBusy(false);
    }
  }

  return (
    <View style={s.form}>
      <Field label="COMO REVISOU">
        <Segmented
          label="Modo da revisão"
          options={MODES}
          value={mode}
          height={38}
          onChange={(id) => {
            setMode(id);
            setChosen(null);
            setNextDue(null);
          }}
        />
        {mode ? <T v="small">{MODE_HINT[mode]}</T> : null}
      </Field>
      <View style={{ gap: 6 }}>
        <Field label="MINUTOS" style={{ width: 96 }}>
          <Input
            value={minutes}
            onChangeText={(t) => setMinutes(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            aria-label="Minutos da revisão"
          />
        </Field>
        <T v="small">Conta como revisão do bloco, não como estudo novo.</T>
      </View>
      {isQuestions ? (
        <Field label="QUESTÕES DESTA REVISÃO">
          <Segmented
            label="Origem das questões"
            options={ORIGINS}
            value={origin}
            height={38}
            onChange={setOrigin}
          />
          <Row style={{ gap: 6 }}>
            <Counter
              compact
              label="Certas"
              value={counts.correct}
              onChange={(n) => setCounts({ ...counts, correct: n })}
            />
            <Counter
              compact
              label="Erradas"
              value={counts.wrong}
              onChange={(n) => setCounts({ ...counts, wrong: n })}
            />
            <Counter
              compact
              label="Brancos"
              value={counts.blank}
              onChange={(n) => setCounts({ ...counts, blank: n })}
            />
          </Row>
          <Button
            kind="dashed"
            icon="plus"
            title="Guardar este lote e lançar outro"
            disabled={current.length === 0}
            onPress={() => {
              setLots([...lots, ...current]);
              setCounts(ZERO);
            }}
          />
          {lots.length ? (
            <View style={s.lots}>
              {lots.map((l, index) => (
                <View key={index} style={[s.lot, index > 0 && s.lotBorder]}>
                  <T style={{ flex: 1, fontSize: 13 }}>{lotText(l)}</T>
                  <Pressable
                    role="button"
                    aria-label="Apagar lote"
                    onPress={() => setLots(lots.filter((_, j) => j !== index))}
                    style={s.lotRemove}
                  >
                    <Icon name="x" size={14} color={colors.faint} width={2.4} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <T v="small">{reviewQuestionLine(all)}</T>
        </Field>
      ) : null}
      <CheckRow
        checked={explained}
        onToggle={() => setExplained(!explained)}
        label="Expliquei a regra sem consultar a fonte"
      />
      <Field label="COMO FOI A REVISÃO">
        <Segmented
          label="Avaliação da revisão"
          options={RATINGS}
          value={rating}
          height={38}
          colorOf={(id) => ratingColors[id]}
          onChange={(next) => {
            setChosen(next);
            setNextDue(null);
          }}
        />
        <T v="small">
          {suggestion.rating
            ? `Sugestão pelo registro: ${RATING_LABEL[suggestion.rating]} (${suggestion.why}). Você decide.`
            : suggestion.why}
        </T>
      </Field>
      <View style={[s.verdict, { backgroundColor: tone.bg }]}>
        <Text style={[s.verdictTitle, { color: tone.fg }]}>
          {verdict ? verdict.title : 'Escolha como foi a revisão'}
        </Text>
        <Text style={[s.verdictText, { color: tone.fg }]}>
          {verdict ? verdict.text : 'A próxima data sai da sua avaliação.'}
        </Text>
      </View>
      {due && computedDue ? (
        <Field label={`PRÓXIMA REVISÃO · D${verdict!.next}`}>
          <DateField
            label="Próxima revisão"
            value={due}
            onChange={setNextDue}
            display={(iso) => `${dayTitle(iso, today)} · ${dueLabel(iso, today)}`}
            presets={[{ label: `Sugerida: ${dayMonth(computedDue)}`, value: computedDue }]}
            min={addDays(today, 1)}
            referenceYear={Number(today.slice(0, 4))}
          />
        </Field>
      ) : null}
      <Field label="ANOTAÇÃO (OPCIONAL)">
        <Input
          multiline
          maxLength={10000}
          value={notes}
          onChangeText={setNotes}
          placeholder="Ex.: errei exceção do prazo; revisar artigo 12."
          aria-label="Anotação da revisão"
        />
      </Field>
      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <Button
        title={busy ? 'Salvando…' : 'Salvar revisão'}
        onPress={save}
        disabled={busy}
        style={{ minHeight: 48 }}
      />
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  summaryText: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  late: { fontFamily: fonts.bold, color: colors.orangeInk },
  steps: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  cardOpen: { borderWidth: 2, borderColor: colors.primary },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
  stage: {
    width: 40,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 13,
    borderRadius: 6,
    paddingVertical: 4,
    overflow: 'hidden',
    backgroundColor: colors.primarySoft,
    color: colors.primary,
  },
  stageLate: { backgroundColor: colors.orangeSoft, color: colors.orangeInk },
  meta: { fontFamily: fonts.bold, fontSize: 12, color: colors.muted },
  item: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.ink },
  form: {
    gap: 14,
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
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
  lotRemove: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verdict: { gap: 2, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  verdictTitle: { fontFamily: fonts.bold, fontSize: 13 },
  verdictText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  howto: { gap: 4, paddingHorizontal: 2 },
  b: { fontFamily: fonts.bold, color: colors.ink },
}));
