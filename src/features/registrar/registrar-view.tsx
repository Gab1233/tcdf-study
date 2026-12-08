// Aba Registrar da v2: Estudo, Revisão, Simulado e Discursiva (esboços Registrar*.dc.html).
// A rota fica em src/app/(tabs)/registrar.tsx.
import { useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Store } from '@/data/v2/store';
import { todayISO } from '@/domain/v2/dates';
import { Button, Callout, Screen, Segmented, T } from '@/ui/kit';
import { EssayForm } from './essay-form';
import { ExamForm } from './exam-form';
import type { EditTarget } from './logic';
import { ReviewTab } from './review-tab';
import { StudyForm } from './study-form';
import { useAsync } from './use-store';

type Tab = 'estudo' | 'revisao' | 'simulado' | 'discursiva';

export function RegistrarView({
  store,
  error,
  editing,
  onHistory,
  onEditEnd,
}: {
  store: Store | null;
  error: string | null;
  /** Registro aberto pelo Histórico para corrigir. */
  editing: EditTarget | null;
  onHistory: () => void;
  /** Sai da correção (a rota limpa os parâmetros). */
  onEditEnd: () => void;
}) {
  const [tab, setTab] = useState<Tab>('estudo');
  const [notice, setNotice] = useState<string | null>(null);
  const shown: Tab = editing ? editing.tipo : tab;

  const pending = useAsync(store ? 'pendentes' : null, () =>
    store ? store.listPendingReviews() : Promise.resolve([]),
  );
  const { reload } = pending;
  useFocusEffect(reload);

  const today = todayISO();
  const due = (pending.data ?? []).filter((r) => r.dueOn <= today).length;

  // Ao abrir ou fechar uma correção, a página volta ao topo, onde ficam o aviso e o formulário.
  const scroll = useRef<ScrollView>(null);
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const editKey = editing ? `${editing.tipo}:${editing.id}` : null;
  useEffect(() => {
    if (editKey) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [editKey]);

  const leaveEdit = (message: string) => {
    if (editing) setTab(editing.tipo);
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
          if (editing) onEditEnd();
          setTab(id);
          setNotice(null);
        }}
      />
      {editing ? (
        <Callout tone="blue" icon="clock">
          Corrigindo um registro do Histórico. Salve, cancele ou apague no fim da página.
        </Callout>
      ) : null}
      {notice ? <Callout tone="primary">{notice}</Callout> : null}
      {!store ? (
        <Callout tone="danger">{error}</Callout>
      ) : shown === 'estudo' ? (
        <StudyForm
          store={store}
          editId={editing?.tipo === 'estudo' ? editing.id : undefined}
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
