import { describe, expect, it } from 'vitest';

import type { Store } from '@/data/v2/store';
import { refreshTimer, saveTimer, sharedTimer, subscribeTimer } from '@/features/hoje/timer-store';
import { visibleTabs } from '@/ui/tabs';

describe('barra de abas', () => {
  it('mostra as 5 abas na ordem do esboço; telas antigas ficam fora', () => {
    const logged = [
      'index',
      'registrar',
      'progresso',
      'mais',
      'plano',
      'dashboard',
      'edital',
      'conta',
    ];
    expect(visibleTabs(logged).map((t) => t.title)).toEqual([
      'Hoje',
      'Registrar',
      'Edital',
      'Progresso',
      'Mais',
    ]);
  });

  it('sem login, Edital e Conta', () => {
    expect(visibleTabs(['edital', 'conta']).map((t) => t.title)).toEqual(['Edital', 'Conta']);
  });
});

describe('cronômetro compartilhado', () => {
  function fakeStore(initial: unknown) {
    let saved = initial;
    const store = {
      getSetting: async () => saved,
      setSetting: async (_key: string, value: unknown) => {
        saved = value;
      },
    } as unknown as Store;
    return store;
  }

  it('lê, grava e avisa quem está ouvindo (Hoje e a faixa veem o mesmo)', async () => {
    const store = fakeStore({ id: 'a' });
    let calls = 0;
    const off = subscribeTimer(() => calls++);
    await refreshTimer(store, 'u1');
    expect(sharedTimer()).toMatchObject({ owner: 'u1', data: { id: 'a' }, loaded: true });

    const saving = saveTimer(store, 'u1', { id: 'b' });
    // Aparece na hora, antes de o banco responder.
    expect(sharedTimer().data).toEqual({ id: 'b' });
    await saving;
    expect(sharedTimer().data).toEqual({ id: 'b' });

    // Sem conta, a releitura vale para a conta da última leitura.
    await saveTimer(store, 'u1', null);
    await refreshTimer(store);
    expect(sharedTimer()).toMatchObject({ owner: 'u1', data: null });
    expect(calls).toBeGreaterThan(3);
    off();
  });

  it('uma leitura antiga não apaga uma gravação mais nova', async () => {
    let release: (v: unknown) => void = () => {};
    const slow = {
      getSetting: () => new Promise((r) => (release = r)),
      setSetting: async () => {},
    } as unknown as Store;
    const reading = refreshTimer(slow, 'u2');
    const writing = saveTimer(fakeStore({ id: 'novo' }), 'u2', { id: 'novo' });
    release({ id: 'velho' });
    await Promise.all([reading, writing]);
    expect(sharedTimer().data).toEqual({ id: 'novo' });
  });

  it('se gravar falhar, devolve false, relê o banco e mantém a mensagem de erro', async () => {
    let saved: unknown = { id: 'servidor' };
    const failing = {
      getSetting: async () => saved,
      setSetting: async () => {
        throw new Error('sem conexão');
      },
    } as unknown as Store;
    const ok = await saveTimer(failing, 'u3', { id: 'local' });
    expect(ok).toBe(false);
    expect(sharedTimer()).toMatchObject({
      owner: 'u3',
      data: { id: 'servidor' },
      error: 'sem conexão',
    });
  });
});
