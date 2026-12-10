import { describe, expect, it } from 'vitest';
import { failedLoad, type AsyncState } from '@/features/registrar/async-state';

describe('carga que falha', () => {
  const shown: AsyncState<number[]> = { key: 'hoje:2026-12-09', data: [1, 2], error: null };

  it('mantém o que a tela já mostrava quando a mesma tela não consegue recarregar', () => {
    expect(failedLoad(shown, 'hoje:2026-12-09', 'Sem conexão')).toEqual({
      key: 'hoje:2026-12-09',
      data: [1, 2],
      error: 'Sem conexão',
    });
  });

  it('não mostra dados de outra carga quando a chave mudou', () => {
    expect(failedLoad(shown, 'hoje:2026-12-10', 'Sem conexão')).toEqual({
      key: 'hoje:2026-12-10',
      data: undefined,
      error: 'Sem conexão',
    });
  });
});
