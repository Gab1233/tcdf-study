// Data civil atual, atualizada ao voltar para o aplicativo ou para a tela (virada da meia-noite).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayISO } from '@/domain/v2/dates';

export function useToday(): string {
  const [today, setToday] = useState(() => todayISO());

  const refresh = useCallback(() => {
    const next = todayISO();
    setToday((prev) => (prev === next ? prev : next));
  }, []);

  useFocusEffect(refresh);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return today;
}
