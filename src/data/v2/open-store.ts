import { supabase } from '@/lib/supabase';
import { createStore, StoreError, type Store } from './store';

/** Registros da v2 do usuário conectado, para um concurso (ex.: 'confef-412-2026'). */
export function openStore(userId: string, contestId: string, onMutate?: () => void): Store {
  if (!supabase) throw new StoreError('Supabase não está configurado neste ambiente.');
  return createStore(supabase, { userId, contestId, onMutate });
}
