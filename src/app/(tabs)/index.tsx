// Rota da aba Hoje. A tela fica em src/features/hoje/.
import { useRouter } from 'expo-router';

import { HojeView } from '@/features/hoje/hoje-view';
import { useStore } from '@/features/registrar/use-store';

export default function HojeScreen() {
  const router = useRouter();
  const { store, error } = useStore();
  return (
    <HojeView
      store={store}
      error={error}
      onRegister={(params) => router.navigate({ pathname: '/registrar', params: { ...params } })}
    />
  );
}
