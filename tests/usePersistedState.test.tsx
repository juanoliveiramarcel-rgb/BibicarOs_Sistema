import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { SafeWriteResult } from '../src/utils/safeStorage';

// Behaviour tests for the hook that replaced seven copy-pasted persist effects in App.tsx.
const dom = new JSDOM('<!doctype html><html><body></body></html>');
const g = globalThis as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.IS_REACT_ACT_ENVIRONMENT = true;

type Api = { set?: (v: string) => void; value?: string };

describe('usePersistedState', () => {
  let React: typeof import('react');
  let createRoot: typeof import('react-dom/client').createRoot;
  let act: typeof import('react').act;
  let usePersistedState: typeof import('../src/hooks/usePersistedState').usePersistedState;
  const errors: unknown[][] = [];
  const originalError = console.error;

  before(async () => {
    React = await import('react');
    ({ act } = React);
    ({ createRoot } = await import('react-dom/client'));
    ({ usePersistedState } = await import('../src/hooks/usePersistedState'));
    console.error = (...args: unknown[]) => { errors.push(args); };
  });
  after(() => { console.error = originalError; });

  function mount(props: { hydrated: boolean; persist: (v: string) => Promise<SafeWriteResult>; label: string; api: Api }) {
    const container = dom.window.document.createElement('div');
    dom.window.document.body.appendChild(container);
    const root = createRoot(container);
    function Harness(p: typeof props) {
      const [v, setV] = usePersistedState<string>(() => 'init', p.hydrated, p.persist, p.label);
      p.api.set = setV;
      p.api.value = v;
      return null;
    }
    return {
      render: (p: typeof props) => act(() => { root.render(React.createElement(Harness, p)); }),
      unmount: () => act(() => root.unmount()),
    };
  }
  const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

  it('does not write before hydration, then writes the current value once hydrated', async () => {
    const calls: string[] = [];
    const persist = async (v: string) => { calls.push(v); return { success: true }; };
    const api: Api = {};
    const h = mount({ hydrated: false, persist, label: 'teste', api });
    await h.render({ hydrated: false, persist, label: 'teste', api });
    await flush();
    assert.deepEqual(calls, []);
    await h.render({ hydrated: true, persist, label: 'teste', api });
    await flush();
    assert.deepEqual(calls, ['init']);
    await act(async () => { api.set?.('novo'); });
    await flush();
    assert.deepEqual(calls, ['init', 'novo']);
    assert.equal(api.value, 'novo');
    h.unmount();
  });

  it('logs the domain label when a write fails, without changing the state', async () => {
    errors.length = 0;
    const persist = async () => ({ success: false, error: new Error('quota') });
    const api: Api = {};
    const h = mount({ hydrated: true, persist, label: 'estoque', api });
    await h.render({ hydrated: true, persist, label: 'estoque', api });
    await flush();
    assert.equal(api.value, 'init');
    const logged = errors.find((args) => String(args[0]).includes('Falha ao persistir estoque'));
    assert.ok(logged, 'expected a labelled error log');
    h.unmount();
  });
});
