// Mais › Diário: um texto livre por dia (onde parei, dificuldades, ajustes).
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import { addDays, dayTitle, todayISO } from '@/domain/v2/dates';
import { useAsync } from '@/features/registrar/use-store';
import { DateField } from '@/ui/date-field';
import { Button, Callout, Card, CardHeader, Input, Screen, T } from '@/ui/kit';
import { colors, themedStyles } from '@/ui/theme';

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
  const today = todayISO();
  const start = contest.datas.inicioPlano;
  const list = useAsync(store ? `diario:${today}` : null, () => store!.listJournal(start, today));
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const entries = list.data ?? [];
  const saved = entries.find((e) => e.entryDate === date)?.body ?? '';
  const body = draft ?? saved;
  const changed = draft !== null && draft !== saved;

  const pick = (iso: string) => {
    setDate(iso);
    setDraft(null);
    setNote(null);
  };
  const save = async () => {
    if (!store) return;
    setBusy(true);
    setFailure(null);
    try {
      await store.saveJournal(date, body);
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
          min={start}
          max={today}
          referenceYear={Number(today.slice(0, 4))}
        />
        <Input
          multiline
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

const s = themedStyles(() => ({
  entry: {
    gap: 2,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
}));
