import { createContext, type PropsWithChildren, useContext } from 'react';

import { localTcegoCatalog, type OfficialCatalog } from '@/data/repositories/catalog-repository';

type ContestContextValue = {
  catalog: OfficialCatalog;
  catalogKey: 'TCEGO_A01_2026';
};

const fixedContest: ContestContextValue = { catalog: localTcegoCatalog, catalogKey: 'TCEGO_A01_2026' };
const ContestContext = createContext<ContestContextValue>(fixedContest);

/** The installed application now has one product profile: TCE-GO A01. */
export function ContestProvider({ children }: PropsWithChildren) {
  return <ContestContext.Provider value={fixedContest}>{children}</ContestContext.Provider>;
}

export function useContest() { return useContext(ContestContext); }
