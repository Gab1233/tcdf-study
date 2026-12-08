// As abas da v2, na ordem do esboço. Sem login, só Edital e Conta existem.
import type { IconName } from './icons';

export interface TabItem {
  name: string;
  title: string;
  icon: IconName;
}

export const TABS: readonly TabItem[] = [
  { name: 'index', title: 'Hoje', icon: 'calendar' },
  { name: 'registrar', title: 'Registrar', icon: 'plus-circle' },
  { name: 'edital', title: 'Edital', icon: 'list' },
  { name: 'progresso', title: 'Progresso', icon: 'bars' },
  { name: 'mais', title: 'Mais', icon: 'dots' },
  { name: 'conta', title: 'Conta', icon: 'user' },
];

/** Abas que aparecem, dadas as rotas que existem agora. Conta só sem a aba Mais (que já a tem). */
export function visibleTabs(routes: readonly string[]): TabItem[] {
  const has = new Set(routes);
  return TABS.filter((t) => has.has(t.name) && (t.name !== 'conta' || !has.has('mais')));
}
