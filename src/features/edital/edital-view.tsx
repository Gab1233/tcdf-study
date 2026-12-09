// Aba Edital: blocos → matérias → tópicos; toque no tópico para ver os subtópicos. Só leitura.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { activeContest as contest, type Variant } from '@/contests';
import { Icon } from '@/ui/icons';
import { Card, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';

import { editalSubtitle, editalTree, type EditalMateria, type EditalTopicRow } from './logic';

const TREE = editalTree(contest);

export function EditalView() {
  const s = useThemedStyles(styles);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (ref: string) => setOpen((o) => ({ ...o, [ref]: !o[ref] }));

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <T v="h1" role="heading">
          Edital
        </T>
        <T style={s.muted}>{editalSubtitle(contest)} · toque no tópico para ver os subtópicos.</T>
      </View>

      {TREE.map((b) => (
        <View key={b.id} style={{ gap: 8 }}>
          <View style={s.blocoHead}>
            <T v="h2" role="heading">
              {b.title}
            </T>
            <T v="small">{b.items}</T>
          </View>
          {b.materias.map((m) => (
            <MateriaCard key={m.ref} m={m} open={open} onToggle={toggle} />
          ))}
        </View>
      ))}

      <T v="small">
        Fonte: {contest.edital}, conteúdo dos conhecimentos básicos, complementares e do cargo{' '}
        {contest.cargo}. A letra A ou B mostra em que folga o tópico é estudado.
      </T>
    </Screen>
  );
}

function Chevron({ open }: { open: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
      <Icon name="chevron-down" size={18} color={colors.muted} />
    </View>
  );
}

function MateriaCard({
  m,
  open,
  onToggle,
}: {
  m: EditalMateria;
  open: Record<string, boolean>;
  onToggle: (ref: string) => void;
}) {
  const s = useThemedStyles(styles);
  const isOpen = Boolean(open[m.ref]);
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <Pressable
        role="button"
        aria-label={m.name}
        aria-expanded={isOpen}
        onPress={() => onToggle(m.ref)}
        style={s.materiaHead}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <T v="strong">{m.name}</T>
          <T v="small">{m.summary}</T>
        </View>
        <Chevron open={isOpen} />
      </Pressable>
      {isOpen
        ? m.topics.map((t) => (
            <TopicRow
              key={t.ref}
              t={t}
              open={Boolean(open[t.ref])}
              onToggle={() => onToggle(t.ref)}
            />
          ))
        : null}
    </Card>
  );
}

function DayChip({ dia }: { dia: Variant }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const a = dia === 'A';
  return (
    <Text
      style={[
        s.chip,
        a
          ? { backgroundColor: colors.primarySoft, color: colors.primary }
          : { backgroundColor: colors.orangeSoft, color: colors.orangeInk },
      ]}
      aria-label={`Folga ${dia}`}
    >
      {dia}
    </Text>
  );
}

function TopicRow({
  t,
  open,
  onToggle,
}: {
  t: EditalTopicRow;
  open: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <View style={[s.topic, open && { backgroundColor: colors.primaryWash }]}>
      <Pressable
        role="button"
        aria-label={`${t.n} ${t.name}`}
        aria-expanded={open}
        onPress={onToggle}
        style={s.topicHead}
      >
        <Text style={s.num}>{t.n}</Text>
        <View style={{ flex: 1, gap: 4 }}>
          <T style={s.topicName}>{t.name}</T>
          <View style={s.metaRow}>
            {t.dia ? <DayChip dia={t.dia} /> : null}
            <T v="small">{t.detail}</T>
          </View>
        </View>
        <Chevron open={open} />
      </Pressable>
      {open ? (
        <View style={s.items}>
          {t.items.map((i) => (
            <View key={i.ref} style={s.item}>
              <Text style={s.itemNum}>{i.n}</Text>
              <T style={{ flex: 1 }}>{i.text}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  muted: { color: colors.muted },
  blocoHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  materiaHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  topic: { borderTopWidth: 1, borderTopColor: colors.divider },
  topicHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  num: {
    width: 22,
    fontFamily: fonts.numbers,
    fontSize: 15,
    color: colors.primary,
  },
  topicName: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: {
    fontFamily: fonts.bold,
    fontSize: 11,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 99,
    overflow: 'hidden',
  },
  items: { gap: 10, paddingLeft: 50, paddingRight: 16, paddingBottom: 14 },
  item: { flexDirection: 'row', gap: 8 },
  itemNum: { fontFamily: fonts.numbers, fontSize: 13, color: colors.primary, minWidth: 26 },
}));
