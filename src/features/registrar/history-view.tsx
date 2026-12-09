// Registrar › Histórico (esboço RegistrarHistorico.dc.html). A rota fica em src/app/historico.tsx.
import { useFocusEffect } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import { addDays } from '@/domain/v2/dates';
import { Icon } from '@/ui/icons';
import { Button, Callout, Chips, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles, type Palette } from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import {
  buildHistory,
  groupByDay,
  KIND_LABEL,
  matchesFilter,
  type EditTarget,
  type HistoryFilter,
  type HistoryKind,
} from './logic';
import { useAsync } from './use-store';

const PAGE_DAYS = 30;
const FILTERS = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'estudo', label: 'Estudo' },
  { id: 'revisao', label: 'Revisão' },
  { id: 'simulado', label: 'Simulado' },
  { id: 'discursiva', label: 'Discursiva' },
] as const;

const kindStylesFor = (
  colors: Palette,
): Record<HistoryKind, { edge: string; bg: string; fg: string }> => ({
  estudo: { edge: colors.primary, bg: colors.primarySoft, fg: colors.primary },
  extra: { edge: colors.orangeEdge, bg: colors.orangeSoft, fg: colors.orangeInk },
  revisao: { edge: colors.muted, bg: colors.divider, fg: colors.ink },
  simulado: { edge: colors.blue, bg: colors.blueSoft, fg: colors.blueInk },
  discursiva: { edge: colors.blueInk, bg: colors.blueWash, fg: colors.blueInk },
});

export function HistoryView({
  store,
  error,
  onBack,
  onOpen,
}: {
  store: Store | null;
  error: string | null;
  onBack: () => void;
  /** Abre um estudo, simulado ou discursiva para corrigir. */
  onOpen: (target: EditTarget) => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const kindStyle = kindStylesFor(colors);
  const today = useToday();
  const [days, setDays] = useState(PAGE_DAYS);
  const [filter, setFilter] = useState<HistoryFilter>('tudo');
  const from = addDays(today, -(days - 1));

  const load = async () => {
    if (!store) return null;
    const [studies, lots, doneReviews, exams, essays, dayLogs] = await Promise.all([
      store.listStudies(from, today),
      store.listQuestionLots(from, today),
      store.listDoneReviews(from, today),
      store.listExams(from, today),
      store.listEssays(from, today),
      store.listDays(from, today),
    ]);
    const reviews = await store.listReviewsForSubtopics([
      ...studies.flatMap((st) => st.subtopicRefs),
      ...doneReviews.map((r) => r.subtopicRef),
    ]);
    const items = buildHistory({
      contest,
      today,
      studies,
      lots,
      doneReviews,
      reviews,
      exams,
      essays,
    });
    return { items, dayLogs };
  };
  const history = useAsync(store ? `historico:${from}:${today}` : null, load);
  useFocusEffect(history.refreshIfStale);

  const groups = history.data
    ? groupByDay(
        history.data.items.filter((i) => matchesFilter(i.kind, filter)),
        history.data.dayLogs,
        today,
      )
    : [];

  return (
    <Screen>
      <Pressable role="link" onPress={onBack} style={s.back}>
        <Icon name="chevron-left" size={18} color={colors.primary} width={2.2} />
        <Text style={s.backText}>Registrar</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <T v="h1" role="heading" style={{ fontSize: 32, lineHeight: 38 }}>
          Histórico
        </T>
        <T style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
          Tudo o que você registrou, do mais recente para o mais antigo. Toque num registro para
          corrigir.
        </T>
      </View>
      <Chips label="Tipo de registro" options={FILTERS} value={filter} onChange={setFilter} />

      {!store ? <Callout tone="danger">{error}</Callout> : null}
      {history.error ? <Callout tone="danger">{history.error}</Callout> : null}
      {history.loading ? (
        <ActivityIndicator color={colors.primary} style={{ padding: 24 }} />
      ) : null}
      {history.data && groups.length === 0 ? (
        <Callout tone="neutral">
          {filter === 'tudo'
            ? `Nada registrado nos últimos ${days} dias.`
            : `Nenhum registro deste tipo nos últimos ${days} dias.`}
        </Callout>
      ) : null}

      {groups.map((g) => (
        <View key={g.date} style={{ gap: 8 }}>
          <View style={s.dayHead}>
            <Text style={s.dayTitle} role="heading">
              {g.title}
            </Text>
            <T style={{ fontSize: 12, color: colors.muted }}>
              {g.items.length} {g.items.length === 1 ? 'registro' : 'registros'}
            </T>
          </View>
          {g.items.map((it) => {
            const k = kindStyle[it.kind];
            return (
              <Pressable
                key={it.key}
                role={it.edit ? 'button' : undefined}
                accessibilityHint={it.edit ? 'Abre o registro para corrigir' : undefined}
                disabled={!it.edit}
                onPress={() => it.edit && onOpen(it.edit)}
                style={({ pressed }) => [
                  s.item,
                  { borderLeftColor: k.edge },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={s.itemTop}>
                  <Text style={[s.tag, { backgroundColor: k.bg, color: k.fg }]}>
                    {KIND_LABEL[it.kind]}
                  </Text>
                  <Text style={s.time}>{it.time}</Text>
                </View>
                <View style={{ gap: 2 }}>
                  <T style={s.title} numberOfLines={2}>
                    {it.title}
                  </T>
                  {it.what ? <T style={s.what}>{it.what}</T> : null}
                </View>
                {it.q ? <T style={s.q}>{it.q}</T> : null}
                {it.note ? <T style={s.note}>{it.note}</T> : null}
                {it.rev ? <T style={s.rev}>{it.rev}</T> : null}
              </Pressable>
            );
          })}
        </View>
      ))}

      {history.data ? (
        <Button
          kind="quiet"
          title={`Carregar mais ${PAGE_DAYS} dias`}
          onPress={() => setDays(days + PAGE_DAYS)}
        />
      ) : null}
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    alignSelf: 'flex-start',
  },
  backText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
  dayHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 4,
    paddingHorizontal: 2,
  },
  dayTitle: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.4, color: colors.muted },
  item: {
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 4,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  tag: {
    fontFamily: fonts.bold,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    overflow: 'hidden',
  },
  time: { fontFamily: fonts.display, fontSize: 15, color: colors.ink },
  title: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  what: { fontSize: 13, lineHeight: 18, color: colors.muted },
  q: { fontFamily: fonts.semibold, fontSize: 13 },
  note: {
    fontSize: 13,
    lineHeight: 18,
    backgroundColor: colors.bg,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  rev: { fontFamily: fonts.bold, fontSize: 12, color: colors.primary },
}));
