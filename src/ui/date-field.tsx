// Campo de dia: atalhos (Hoje, Ontem…) ou data digitada em dd/mm/aaaa.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { dayMonth, parseBrDate } from '@/domain/v2/dates';
import { Icon } from './icons';
import { Button, Chips, Input, Sheet, T } from './kit';
import { colors, fonts, themedStyles } from './theme';

export function DateField({
  label,
  value,
  onChange,
  display,
  presets,
  min,
  max,
  referenceYear,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  display: (iso: string) => string;
  presets: readonly { label: string; value: string }[];
  min?: string;
  max?: string;
  referenceYear: number;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setTyped('');
    setError(null);
  };
  const pick = (iso: string) => {
    onChange(iso);
    close();
  };
  const submit = () => {
    const iso = parseBrDate(typed, referenceYear);
    if (!iso) return setError('Use o formato dd/mm ou dd/mm/aaaa.');
    if (max && iso > max) return setError(`Escolha um dia até ${dayMonth(max)}.`);
    if (min && iso < min) return setError(`Escolha um dia a partir de ${dayMonth(min)}.`);
    pick(iso);
  };

  return (
    <>
      <Pressable
        role="button"
        aria-label={`${label}: ${display(value)}`}
        onPress={() => setOpen(true)}
        style={s.field}
      >
        <Icon name="calendar" size={18} color={colors.muted} />
        <Text style={s.value}>{display(value)}</Text>
      </Pressable>
      <Sheet visible={open} title={label} onClose={close}>
        <View style={s.body}>
          <Chips
            label="Atalhos"
            options={presets.map((p) => ({ id: p.value, label: p.label }))}
            value={value}
            onChange={pick}
          />
          <T v="label">OUTRO DIA</T>
          <Input
            value={typed}
            onChangeText={setTyped}
            placeholder="dd/mm/aaaa"
            keyboardType="numbers-and-punctuation"
            onSubmitEditing={submit}
            aria-label="Outro dia"
          />
          {error ? <T style={s.error}>{error}</T> : null}
          <Button title="Usar este dia" onPress={submit} />
        </View>
      </Sheet>
    </>
  );
}

const s = themedStyles(() => ({
  field: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  value: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  body: { gap: 10, padding: 8 },
  error: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
}));
