import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getActiveStudyTimer } from '@/data/repositories/study-timer-repository';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { getActiveEssayTimer } from '@/data/repositories/essay-planning-repository';
import { localCatalogs, type CatalogKey, type OfficialCatalog } from '@/data/repositories/catalog-repository';
import { useAuth } from '@/providers/auth-provider';

type ContestContextValue = {
  catalog: OfficialCatalog;
  catalogKey: CatalogKey;
  error: string | null;
  isRestoring: boolean;
  isSwitching: boolean;
  selectCatalog: (key: CatalogKey) => Promise<boolean>;
};

const ContestContext = createContext<ContestContextValue | null>(null);
export const contestSelectionStorageKey = (userId: string | undefined) => `tcdf-study:${userId ?? 'guest'}:selected-contest`;

export function ContestProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [catalogKey, setCatalogKey] = useState<CatalogKey>('TCDF_ANALYST_V2');
  const [error, setError] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const [isRestoring, setIsRestoring] = useState(true);
  const accountGeneration = useRef(0);
  const switchGeneration = useRef(0);

  useEffect(() => {
    const generation = ++accountGeneration.current;
    setIsRestoring(true);
    setError(null);
    switchGeneration.current += 1;
    void AsyncStorage.getItem(contestSelectionStorageKey(user?.id)).then((stored) => {
      if (generation !== accountGeneration.current) return;
      setCatalogKey(stored === 'TCEGO_A01_2026' ? stored : 'TCDF_ANALYST_V2');
    }).catch((caught) => {
      if (generation !== accountGeneration.current) return;
      setCatalogKey('TCDF_ANALYST_V2');
      setError(caught instanceof Error ? caught.message : 'Não foi possível restaurar o concurso selecionado.');
    }).finally(() => {
      if (generation === accountGeneration.current) setIsRestoring(false);
    });
  }, [user?.id]);

  const selectCatalog = useCallback(async (next: CatalogKey) => {
    if (next === catalogKey) return true;
    setError(null);
    setIsSwitching(true);
    const generation = accountGeneration.current;
    const switchRequest = ++switchGeneration.current;
    try {
      if (user) {
        const current = await getStudyPlanSnapshot(user.id as `${string}-${string}-${string}-${string}-${string}`, localCatalogs[catalogKey].notice);
        if (generation !== accountGeneration.current || switchRequest !== switchGeneration.current) return false;
        if (current.plan && ((await getActiveStudyTimer(current.plan.id)) || (await getActiveEssayTimer(current.plan.id)))) {
          setError('Finalize ou cancele o cronômetro ativo antes de trocar de concurso.');
          return false;
        }
      }
      await AsyncStorage.setItem(contestSelectionStorageKey(user?.id), next);
      if (generation !== accountGeneration.current || switchRequest !== switchGeneration.current) return false;
      setCatalogKey(next);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível trocar de concurso.');
      return false;
    } finally {
      if (generation === accountGeneration.current && switchRequest === switchGeneration.current) setIsSwitching(false);
    }
  }, [catalogKey, user]);

  const value = useMemo(() => ({ catalog: localCatalogs[catalogKey], catalogKey, error, isRestoring, isSwitching, selectCatalog }), [catalogKey, error, isRestoring, isSwitching, selectCatalog]);
  return <ContestContext.Provider value={value}>{children}</ContestContext.Provider>;
}

export function useContest() {
  const context = useContext(ContestContext);
  if (!context) throw new Error('useContest deve ser usado dentro de ContestProvider.');
  return context;
}
