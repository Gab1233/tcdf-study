// Rota da aba Mais.
import { MaisView } from '@/features/mais/mais-view';
import { useStore } from '@/features/registrar/use-store';

export default function MaisScreen() {
  const { store, error } = useStore();
  return <MaisView store={store} error={error} />;
}
