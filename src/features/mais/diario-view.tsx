// Mais › Diário: um texto livre por dia (onde parei, dificuldades, ajustes).
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { Store } from '@/data/v2/store';
import type { JournalEntry } from '@/data/v2/types';
import { addDays, dayTitle } from '@/domain/v2/dates';
import { useAsync } from '@/features/registrar/use-store';
import { DateField } from '@/ui/date-field';
import { Button, Callout, Card, CardHeader, Input, Screen, T } from '@/ui/kit';
import { createThemedStyles, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';

import { BackLink } from './back-link';
import { journalList } from './logic';

export function DiarioView({
  store,
  error,
  onBack,
}: {
  store: Store | null;
  error: string | null;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const list = useAsync(store ? `diario:${today}` : null, () =>
    store!.listJournal('2000-01-01', today),
  );
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState<string | null>(null);
  const [override, setOverride] = useState<{
    date: string;
    body: string;
    entries: readonly JournalEntry[] | undefined;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const entries = list.data ?? [];
  const baseSaved =
    override && override.entries === list.data && override.date === date
      ? override.body
      : (entries.find((e) => e.entryDate === date)?.body ?? '');
  const body = draft ?? baseSaved;
  const changed = draft !== null && draft !== baseSaved;

  const pick = (iso: string) => {
    setDate(iso);
    setDraft(null);
    setOverride(null);
    setNote(null);
  };
  const save = async () => {
    if (!store) return;
    setBusy(true);
    setFailure(null);
    try {
      await store.saveJournal(date, body);
      setOverride({ date, body: body.trim() ? body : '', entries: list.data });
      setDraft(null);
      setNote(body.trim() ? 'Salvo.' : 'Apagado.');
      list.reload();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Não foi possível salvar o diário.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackLink onBack={onBack} />
      <View style={{ gap: 4 }}>
        <T v="h1">Diário</T>
        <T v="small">Onde parei, dificuldades e ajustes. Um texto por dia; entra no Diagnóstico.</T>
      </View>
      {error || list.error || failure ? (
        <Callout tone="danger" icon="x">
          {error ?? list.error ?? failure}
        </Callout>
      ) : null}

      <Card style={{ gap: 10 }}>
        <DateField
          label="Dia"
          value={date}
          onChange={pick}
          display={(iso) => dayTitle(iso, today)}
          presets={[
            { label: 'Hoje', value: today },
            { label: 'Ontem', value: addDays(today, -1) },
          ]}
          max={today}
          referenceYear={Number(today.slice(0, 4))}
        />
        <Input
          multiline
          maxLength={50000}
          value={body}
          onChangeText={(v) => {
            setDraft(v);
            setNote(null);
          }}
          placeholder="Ex.: parei em porcentagem; travei em regra de três composta."
          aria-label="Texto do diário"
          style={{ minHeight: 140 }}
        />
        <Button
          title={busy ? 'Salvando…' : 'Salvar'}
          disabled={!store || busy || !changed}
          onPress={() => void save()}
        />
        {note ? (
          <T v="small" style={{ color: colors.primary }}>
            {note}
          </T>
        ) : null}
      </Card>

      <Card style={{ gap: 0 }}>
        <CardHeader title="ESCRITOS" />
        {list.loading ? <ActivityIndicator color={colors.primary} /> : null}
        {!list.loading && entries.length === 0 ? <T v="small">Nada escrito ainda.</T> : null}
        {journalList(entries).map((e) => (
          <Pressable
            key={e.date}
            role="button"
            aria-label={`Abrir ${dayTitle(e.date, today)}`}
            onPress={() => pick(e.date)}
            style={[s.entry, e.date === date && { backgroundColor: colors.primaryWash }]}
          >
            <T v="strong">{dayTitle(e.date, today)}</T>
            <T v="small">{e.preview}</T>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  entry: {
    gap: 2,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
}));
