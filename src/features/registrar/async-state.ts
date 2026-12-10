// Estado de uma carga assíncrona da tela (usado pelo useAsync). Sem React, para os testes lerem.

export interface AsyncState<T> {
  key: string | null;
  data: T | undefined;
  error: string | null;
}

/**
 * Estado depois de uma carga que falhou. Se é a mesma tela recarregando (mesma `key`), o que ela
 * já mostrava fica, junto com o aviso; se a `key` mudou, os dados antigos não valem mais.
 */
export function failedLoad<T>(prev: AsyncState<T>, key: string, error: string): AsyncState<T> {
  return { key, data: prev.key === key ? prev.data : undefined, error };
}
