// Seletor de período do Progresso e do Diagnóstico (o mesmo estado para os dois).
import { StyleSheet, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import { addDays, dayTitle } from '@/domain/v2/dates';
import { DateField } from '@/ui/date-field';
import { Chips, T } from '@/ui/kit';

import type { PeriodId, Range } from './logic';

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '8d', label: '8 dias' },
  { id: 'fase', label: 'Fase' },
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
}: {
  period: PeriodId;
  onPeriod: (id: PeriodId) => void;
  custom: Range;
  onCustom: (r: Range) => void;
  today: string;
  note: string | null;
}) {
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
              min={start}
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
              min={start}
              max={today}
              referenceYear={year}
            />
          </View>
        </View>
      ) : null}
      {note ? <T v="small">{note}</T> : null}
    </View>
  );
}

const s = StyleSheet.create({ dates: { flexDirection: 'row', gap: 10 } });
