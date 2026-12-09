// Seletor de período do Progresso e do Diagnóstico (o mesmo estado para os dois).
import { Pressable, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import { addDays, dayTitle } from '@/domain/v2/dates';
import { DateField } from '@/ui/date-field';
import { Icon } from '@/ui/icons';
import { Chips, T } from '@/ui/kit';
import { createThemedStyles, useTheme, useThemedStyles } from '@/ui/theme';

import type { PeriodId, Range } from './logic';

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '8d', label: '8 dias' },
  { id: 'tudo', label: 'Tudo' },
  { id: 'custom', label: 'Personalizado' },
];

export function PeriodPicker({
  period,
  onPeriod,
  custom,
  onCustom,
  today,
  note,
  week,
}: {
  period: PeriodId;
  onPeriod: (id: PeriodId) => void;
  custom: Range;
  onCustom: (r: Range) => void;
  today: string;
  note: string | null;
  /** Semana mostrada em 8 dias e a atual; as setas trocam de semana. */
  week: { n: number; current: number; onChange: (n: number) => void } | null;
}) {
  const s = useThemedStyles(styles);
  const start = contest.datas.inicioPlano;
  const year = Number(today.slice(0, 4));
  return (
    <View style={{ gap: 8 }}>
      <Chips label="Período" options={PERIODS} value={period} onChange={onPeriod} />
      {period === 'custom' ? (
        <View style={s.dates}>
          <View style={{ flex: 1 }}>
            <DateField
              label="De"
              value={custom.from}
              onChange={(from) => onCustom({ ...custom, from })}
              display={(iso) => dayTitle(iso, today)}
              presets={[{ label: 'Início do plano', value: start }]}
              max={today}
              referenceYear={year}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DateField
              label="Até"
              value={custom.to}
              onChange={(to) => onCustom({ ...custom, to })}
              display={(iso) => dayTitle(iso, today)}
              presets={[
                { label: 'Hoje', value: today },
                { label: 'Ontem', value: addDays(today, -1) },
              ]}
              max={today}
              referenceYear={year}
            />
          </View>
        </View>
      ) : null}
      {period === '8d' && week ? (
        <View style={s.week}>
          <Arrow dir="prev" disabled={week.n <= 1} onPress={() => week.onChange(week.n - 1)} />
          <T v="small" style={{ flex: 1, textAlign: 'center' }}>
            {note}
          </T>
          <Arrow
            dir="next"
            disabled={week.n >= week.current}
            onPress={() => week.onChange(week.n + 1)}
          />
        </View>
      ) : note ? (
        <T v="small">{note}</T>
      ) : null}
    </View>
  );
}

export function Arrow({
  dir,
  disabled,
  onPress,
  label,
}: {
  dir: 'prev' | 'next';
  disabled: boolean;
  onPress: () => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <Pressable
      role="button"
      aria-label={label ?? (dir === 'prev' ? 'Semana anterior' : 'Semana seguinte')}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={[s.arrow, disabled && { opacity: 0.3 }]}
    >
      <View style={dir === 'next' ? { transform: [{ rotate: '180deg' }] } : null}>
        <Icon name="chevron-left" size={18} color={colors.primary} />
      </View>
    </Pressable>
  );
}

const styles = createThemedStyles((colors) => ({
  dates: { flexDirection: 'row', gap: 10 },
  week: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
}));
