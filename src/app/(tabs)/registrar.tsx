// Rota da aba Registrar.
// - `?editar=estudo|simulado|discursiva&id=…` abre um registro do Histórico para corrigir.
// - `?minutos=…&cronometro=…` (e `frente`, `topico`, `extra`) chega do cronômetro da aba Hoje.
import { useLocalSearchParams, useRouter } from 'expo-router';

import { activeContest } from '@/contests';
import { editTargetOf, presetOf, type PresetParams } from '@/features/registrar/logic';
import { RegistrarView } from '@/features/registrar/registrar-view';
import { useStore } from '@/features/registrar/use-store';

const CLEAR = {
  editar: undefined,
  id: undefined,
  minutos: undefined,
  frente: undefined,
  topico: undefined,
  extra: undefined,
  cronometro: undefined,
};

export default function RegistrarScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ editar?: string; id?: string } & PresetParams>();
  const { store, error } = useStore();
  const editing = editTargetOf(params.editar, params.id);
  return (
    <RegistrarView
      store={store}
      error={error}
      editing={editing}
      preset={editing ? null : presetOf(params, activeContest)}
      onHistory={() => router.push('/historico')}
      onEditEnd={() => router.setParams(CLEAR)}
    />
  );
}
