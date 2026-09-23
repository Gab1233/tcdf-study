import { useCallback, useEffect, useState } from 'react';

import { getApprovedOfficialCatalog, type OfficialCatalog } from '@/data/repositories/catalog-repository';
import { useContest } from '@/providers/contest-provider';

export function useOfficialCatalog() {
  const { catalog: selectedCatalog } = useContest();
  const [catalog, setCatalog] = useState<OfficialCatalog>(selectedCatalog);
  const [isLoading, setIsLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setCatalog(selectedCatalog);
    void getApprovedOfficialCatalog(selectedCatalog.notice.stableKey)
      .then((remoteCatalog) => {
        if (!isMounted) return;
        setCatalog(remoteCatalog);
        setWarning(null);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        setCatalog(selectedCatalog);
        setWarning(error instanceof Error ? error.message : 'Não foi possível consultar o catálogo remoto.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => { isMounted = false; };
  }, [attempt, selectedCatalog]);

  return { catalog, isLoading, retry, warning };
}
