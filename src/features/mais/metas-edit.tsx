// Mais › Metas e faixas › Editar metas: questões por fase e meta do dia (inéditas).
import { useState } from 'react';
import { Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import { GOALS_KEY, PLAN_GOALS, sameGoals, setGoals, type Goals } from '@/contests/goals';
import type { Store } from '@/data/v2/store';
import { messageOf } from '@/features/registrar/use-store';
import { Button, Callout, Card, Input, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useThemedStyles } from '@/ui/theme';

import { BackLink } from './back-link';
import { GOAL_FIELDS, goalsDraft, parseGoalsDraft } from './logic';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function GoalsEditor({
  store,
  goals,
  onDone,
}: {
  store: Store | null;
  goals: Goals;
  onDone: () => void;
}) {
  const s = useThemedStyles(styles);
  const [draft, setDraft] = useState(() => goalsDraft(goals));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edited = !sameGoals(goals, PLAN_GOALS);
  const set = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  /** null volta aos números do plano (apaga o ajuste salvo). */
  const save = async (next: Goals | null) => {
    if (!store) return;
    setBusy(true);
    setError(null);
    try {
      await store.setSetting(GOALS_KEY, next);
      setGoals(next ?? PLAN_GOALS);
      onDone();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const submit = () => {
    const r = parseGoalsDraft(draft, contest.fases.length);
    if (r.error !== null) return setError(r.error);
    void save(sameGoals(r.goals, PLAN_GOALS) ? null : r.goals);
  };

  const field = (key: string, label: string, a11y: string) => (
    <View key={key} style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Input
        value={draft[key] ?? ''}
        onChangeText={(v) => set(key, v)}
        keyboardType="decimal-pad"
        selectTextOnFocus
        aria-label={a11y}
        style={s.input}
      />
    </View>
  );

  return (
    <Screen>
      <BackLink onBack={onDone} label="Metas e faixas" />
      <View style={{ gap: 4 }}>
        <T v="h1">Editar metas</T>
        <T v="small">
          Os números iniciais vêm do PDF de metas por fase. O que você mudar vale no Progresso, no
          Diagnóstico e na aba Hoje, no celular e na Web.
        </T>
      </View>

      {contest.fases.map((f, i) => (
        <Card key={f.inicio} style={{ gap: 8 }}>
          <T v="strong">
            Fase {ROMAN[i] ?? i + 1} · {f.nome}
          </T>
          <View style={s.fields}>
            {GOAL_FIELDS.map(({ key, label }) =>
              field(`f${i}.${key}`, label, `${label}, fase ${ROMAN[i] ?? i + 1}`),
            )}
          </View>
        </Card>
      ))}

      <Card style={{ gap: 8 }}>
        <T v="strong">Meta do dia (inéditas)</T>
        <View style={s.fields}>
          {field('folga', 'Por folga', 'Inéditas por folga')}
          {field('plantao', 'Por plantão', 'Inéditas por plantão')}
        </View>
      </Card>

      {error ? (
        <Callout tone="danger" icon="x">
          {error}
        </Callout>
      ) : null}
      <Button
        title={busy ? 'Salvando…' : 'Salvar metas'}
        disabled={busy || !store}
        onPress={submit}
      />
      {edited ? (
        <Button
          kind="quiet"
          title="Voltar aos números do plano"
          disabled={busy || !store}
          onPress={() => void save(null)}
        />
      ) : null}
      <Button kind="quiet" title="Cancelar" disabled={busy} onPress={onDone} />
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flexGrow: 1, flexBasis: 90, gap: 4 },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
  input: { paddingVertical: 8, paddingHorizontal: 10, fontSize: 15, textAlign: 'center' },
}));
