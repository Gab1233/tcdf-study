// Rota da aba Registrar. `?editar=estudo|simulado|discursiva&id=…` abre um registro para corrigir.
import { useLocalSearchParams, useRouter } from 'expo-router';

import { editTargetOf } from '@/features/registrar/logic';
import { RegistrarView } from '@/features/registrar/registrar-view';
import { useStore } from '@/features/registrar/use-store';

export default function RegistrarScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ editar?: string; id?: string }>();
  const { store, error } = useStore();
  return (
    <RegistrarView
      store={store}
      error={error}
      editing={editTargetOf(params.editar, params.id)}
      onHistory={() => router.push('/historico')}
      onEditEnd={() => router.setParams({ editar: undefined, id: undefined })}
    />
  );
}
