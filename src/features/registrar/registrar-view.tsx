// Aba Registrar da v2: Estudo, Revisão, Simulado e Discursiva (esboços Registrar*.dc.html).
// A rota fica em src/app/(tabs)/registrar.tsx.
import { useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Store } from '@/data/v2/store';
import { hoursMinutes } from '@/domain/v2/dates';
import { Button, Callout, Screen, Segmented, T } from '@/ui/kit';
import { useToday } from '@/ui/use-today';
import { EssayForm } from './essay-form';
import { ExamForm } from './exam-form';
import type { EditTarget, StudyPreset } from './logic';
import { ReviewTab } from './review-tab';
import { StudyForm } from './study-form';
import { useAsync } from './use-store';

type Tab = 'estudo' | 'revisao' | 'simulado' | 'discursiva';

export function RegistrarView({
  store,
  error,
  editing,
  preset = null,
  onHistory,
  onEditEnd,
}: {
  store: Store | null;
  error: string | null;
  /** Registro aberto pelo Histórico para corrigir. */
  editing: EditTarget | null;
  /** Estudo vindo do cronômetro da aba Hoje. */
  preset?: StudyPreset | null;
  onHistory: () => void;
  /** Sai da correção ou do estudo do cronômetro (a rota limpa os parâmetros). */
  onEditEnd: () => void;
}) {
  const [tab, setTab] = useState<Tab>('estudo');
  const [notice, setNotice] = useState<string | null>(null);
  const shown: Tab = editing ? editing.tipo : preset ? 'estudo' : tab;

  const pending = useAsync(store ? 'pendentes' : null, () =>
    store ? store.listPendingReviews() : Promise.resolve([]),
  );
  const { reload, refreshIfStale } = pending;
  useFocusEffect(refreshIfStale);

  const today = useToday();
  const due = (pending.data ?? []).filter((r) => r.dueOn <= today).length;

  // Ao abrir ou fechar uma correção, a página volta ao topo, onde ficam o aviso e o formulário.
  const scroll = useRef<ScrollView>(null);
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const editKey = editing
    ? `${editing.tipo}:${editing.id}`
    : preset
      ? `cronometro:${preset.timerId}`
      : null;
  useEffect(() => {
    if (editKey) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [editKey]);

  const leaveEdit = (message: string) => {
    if (editing) setTab(editing.tipo);
    if (preset) setTab('estudo');
    onEditEnd();
    setNotice(message || null);
    toTop();
  };

  return (
    <Screen scrollRef={scroll}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="h1" role="heading">
          Registrar
        </T>
        <Button kind="pill" icon="clock" title="Histórico" onPress={onHistory} />
      </View>
      <Segmented
        label="Tipo de registro"
        value={shown}
        options={[
          { id: 'estudo', label: 'Estudo' },
          { id: 'revisao', label: 'Revisão', badge: due },
          { id: 'simulado', label: 'Simulado' },
          { id: 'discursiva', label: 'Discursiva' },
        ]}
        onChange={(id) => {
          if (editing || preset) onEditEnd();
          setTab(id);
          setNotice(null);
        }}
      />
      {editing ? (
        <Callout tone="blue" icon="clock">
          Corrigindo um registro do Histórico. Salve, cancele ou apague no fim da página.
        </Callout>
      ) : preset ? (
        <Callout tone="blue" icon="clock">
          {`Do cronômetro: ${hoursMinutes(preset.minutes)}${preset.extra ? ' de estudo extra' : ''}. Confira, marque os subtópicos e salve; o cronômetro fecha ao salvar.`}
        </Callout>
      ) : null}
      {notice ? <Callout tone="primary">{notice}</Callout> : null}
      {!store ? (
        <Callout tone="danger">{error}</Callout>
      ) : shown === 'estudo' ? (
        <StudyForm
          store={store}
          editId={editing?.tipo === 'estudo' ? editing.id : undefined}
          preset={preset}
          onDone={leaveEdit}
          onSaved={reload}
        />
      ) : shown === 'revisao' ? (
        <ReviewTab store={store} pending={pending.data} error={pending.error} onSaved={reload} />
      ) : shown === 'simulado' ? (
        <ExamForm
          store={store}
          editId={editing?.tipo === 'simulado' ? editing.id : undefined}
          onDone={leaveEdit}
        />
      ) : (
        <EssayForm
          store={store}
          editId={editing?.tipo === 'discursiva' ? editing.id : undefined}
          onDone={leaveEdit}
        />
      )}
    </Screen>
  );
}
