'use client';
import { useSyncExternalStore } from 'react';

const noop = () => () => {};

/**
 * False in the server HTML and during hydration, true once React has taken over the page.
 *
 * Form buttons that call a server action stay disabled until then. A press that lands before the
 * page has hydrated is queued by React and replayed as soon as hydration finishes, which can be
 * before Next's router is ready; Next then throws "Router action dispatched before initialization"
 * and shows its "Application error" screen. Waiting the fraction of a second for hydration avoids it.
 * @returns {boolean}
 */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
