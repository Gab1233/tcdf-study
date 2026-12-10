// Progresso › Por matéria: frente → tópico → subtópico, com situação, acerto, n e revisão.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { EditalStatus } from '@/data/v2/types';
import { Icon } from '@/ui/icons';
import { Card, Chips, HowToRead, T } from '@/ui/kit';
import {
  createThemedStyles,
  fonts,
  useTheme,
  useThemedStyles,
  type Palette,
  type Scheme,
} from '@/ui/theme';

import type { ProgressData } from './logic';
import { byMateria, LEGEND, type FrenteRow, type SortId, type TopicRow } from './materias';

const SORTS: { id: SortId; label: string }[] = [
  { id: 'ipe', label: 'IPE' },
  { id: 'acc', label: 'Pior acerto' },
];

const statusTonesFor = (
  colors: Palette,
  scheme: Scheme,
): Record<EditalStatus | 'NENHUM', { bg: string; fg: string }> => ({
  NENHUM: { bg: colors.divider, fg: colors.muted },
  INICIADO: scheme === 'dark' ? { bg: '#1C2925', fg: '#8FC3B5' } : { bg: '#E8F1EE', fg: '#3D6E62' },
  CONSOLIDADO: { bg: colors.primarySoft, fg: colors.primary },
  DOMINADO: { bg: colors.primary, fg: colors.onPrimary },
});

function Chevron({ open, size = 18 }: { open: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
      <Icon name="chevron-down" size={size} color={colors.muted} />
    </View>
  );
}

export function PorMateria({ data, today }: { data: ProgressData; today: string }) {
  const s = useThemedStyles(styles);
  const [sort, setSort] = useState<SortId>('ipe');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => setOpen((o) => ({ ...o, [key]: !o[key] }));
  const { rows, marked, total } = byMateria(contest, data, sort, today);

  return (
    <>
      <Card style={{ gap: 8 }}>
        <T v="strong">Como ler cada linha</T>
        {LEGEND.map((l) => (
          <T key={l.term} v="small">
            <Text style={s.term}>{l.term}</Text>: {l.text}
          </T>
        ))}
      </Card>

      <View style={{ gap: 8 }}>
        <T v="strong">
          {marked} de {total} subtópicos marcados
        </T>
        <Chips label="Ordenar frentes" options={SORTS} value={sort} onChange={setSort} />
      </View>

      {rows.map((f) => (
        <FrenteCard key={f.id} f={f} open={Boolean(open[f.id])} openMap={open} onToggle={toggle} />
      ))}

      <HowToRead>
        A situação é marcada por você ao registrar um estudo ou uma revisão. O acerto vem das
        questões inéditas registradas para aquele subtópico desde o início do plano.
      </HowToRead>
    </>
  );
}

function FrenteCard({
  f,
  open,
  openMap,
  onToggle,
}: {
  f: FrenteRow;
  open: boolean;
  openMap: Record<string, boolean>;
  onToggle: (key: string) => void;
}) {
  const s = useThemedStyles(styles);
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <Pressable
        role="button"
        aria-expanded={open}
        aria-label={`${f.name}: ver tópicos`}
        onPress={() => onToggle(f.id)}
        style={s.head}
      >
        <View style={s.ipeBox}>
          <Text style={s.ipe}>{String(f.ipe).replace('.', ',')}</Text>
          <Text style={s.ipeLabel}>IPE</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="strong">{f.name}</T>
          <T v="small">{f.meta}</T>
        </View>
        <View style={s.right}>
          <Text style={s.acc}>{f.acc}</Text>
          <Text style={s.n}>{f.nLabel}</Text>
        </View>
        <Chevron open={open} />
      </Pressable>
      {open ? (
        <View>
          <T v="small" style={s.source}>
            No edital: {f.source}
          </T>
          {f.topics.map((t) => (
            <TopicBlock
              key={t.ref}
              t={t}
              open={Boolean(openMap[t.ref])}
              onToggle={() => onToggle(t.ref)}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function TopicBlock({ t, open, onToggle }: { t: TopicRow; open: boolean; onToggle: () => void }) {
  const { colors, scheme } = useTheme();
  const s = useThemedStyles(styles);
  const statusTones = statusTonesFor(colors, scheme);
  return (
    <View style={[s.topic, open && { backgroundColor: colors.primaryWash }]}>
      <Pressable
        role="button"
        aria-expanded={open}
        aria-label={`${t.n} ${t.name}`}
        onPress={onToggle}
        style={s.topicHead}
      >
        <Text style={s.num}>{t.n}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <T style={s.topicName}>{t.name}</T>
          <T v="small">{t.summary}</T>
        </View>
        <View style={s.right}>
          <Text style={s.accSmall}>{t.acc}</Text>
          {t.nLabel ? <Text style={s.n}>{t.nLabel}</Text> : null}
        </View>
        <Chevron open={open} size={16} />
      </Pressable>
      {open ? (
        <View style={s.subs}>
          {t.subs.map((x) => {
            const tone = statusTones[x.status ?? 'NENHUM'];
            return (
              <View key={x.ref} style={s.sub}>
                <T>
                  <Text style={s.subNum}>{x.n}</Text> {x.text}
                </T>
                <View style={s.subMeta}>
                  <Text style={[s.chip, { backgroundColor: tone.bg, color: tone.fg }]}>
                    {x.statusLabel}
                  </Text>
                  <T v="small">{x.accText}</T>
                  {x.review ? (
                    <T
                      v="small"
                      style={x.review.includes('atrasada') ? { color: colors.orange } : null}
                    >
                      · revisão {x.review}
                    </T>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  term: { fontFamily: fonts.bold, color: colors.ink },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  ipeBox: {
    width: 46,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
  },
  ipe: { fontFamily: fonts.numbers, fontSize: 14, color: colors.primary },
  ipeLabel: { fontFamily: fonts.bold, fontSize: 9, color: colors.primary },
  right: { alignItems: 'flex-end', minWidth: 44 },
  acc: { fontFamily: fonts.numbers, fontSize: 17, color: colors.ink },
  accSmall: { fontFamily: fonts.numbers, fontSize: 14, color: colors.ink },
  n: { fontFamily: fonts.regular, fontSize: 11, color: colors.muted },
  source: { paddingHorizontal: 14, paddingBottom: 8 },
  topic: { borderTopWidth: 1, borderTopColor: colors.divider },
  topicHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  num: { width: 20, fontFamily: fonts.numbers, fontSize: 14, color: colors.primary },
  topicName: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  subs: { gap: 12, paddingLeft: 44, paddingRight: 14, paddingBottom: 12 },
  sub: { gap: 4 },
  subNum: { fontFamily: fonts.numbers, color: colors.primary },
  subMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: {
    fontFamily: fonts.bold,
    fontSize: 11,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 99,
    overflow: 'hidden',
  },
}));
