import { useCallback, useEffect, useState } from 'react';

import {
  getApprovedOfficialCatalog,
  localOfficialCatalog,
  type OfficialCatalog,
} from '@/data/repositories/catalog-repository';

export function useOfficialCatalog() {
  const [catalog, setCatalog] = useState<OfficialCatalog>(localOfficialCatalog);
  const [isLoading, setIsLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    void getApprovedOfficialCatalog()
      .then((remoteCatalog) => {
        if (!isMounted) return;
        setCatalog(remoteCatalog);
        setWarning(null);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        setCatalog(localOfficialCatalog);
        setWarning(error instanceof Error ? error.message : 'Não foi possível consultar o catálogo remoto.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => { isMounted = false; };
  }, [attempt]);

  return { catalog, isLoading, retry, warning };
}
