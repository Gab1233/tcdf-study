// Rota do Histórico (botão no topo do Registrar).
import { useRouter } from 'expo-router';

import { HistoryView } from '@/features/registrar/history-view';
import { useStore } from '@/features/registrar/use-store';

export default function HistoricoScreen() {
  const router = useRouter();
  const { store, error } = useStore();
  return (
    <HistoryView
      store={store}
      error={error}
      onBack={() => (router.canGoBack() ? router.back() : router.navigate('/registrar'))}
      onOpen={(target) =>
        router.navigate({
          pathname: '/registrar',
          params: { editar: target.tipo, id: target.id },
        })
      }
    />
  );
}
