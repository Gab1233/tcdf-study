// Rota da aba Progresso.
import { ProgressoView } from '@/features/progresso/progresso-view';
import { useGoalsVersion, useStore } from '@/features/registrar/use-store';

export default function ProgressoScreen() {
  const { store, error } = useStore();
  // As metas editadas mudam as contas: a tela se refaz com elas.
  const goals = useGoalsVersion();
  return <ProgressoView key={goals} store={store} error={error} />;
}
