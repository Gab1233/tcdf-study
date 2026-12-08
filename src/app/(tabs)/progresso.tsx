// Rota da aba Progresso.
import { ProgressoView } from '@/features/progresso/progresso-view';
import { useStore } from '@/features/registrar/use-store';

export default function ProgressoScreen() {
  const { store, error } = useStore();
  return <ProgressoView store={store} error={error} />;
}
