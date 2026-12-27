'use client';
// Autosave for editing screens, and the small status label that goes with it.
import { useEffect, useRef, useState } from 'react';
import { withKeepalive } from './fmt.js';

// Debounced autosave: call save(value) 700 ms after the last change. Saves run one after another,
// and a change that is still waiting is sent at once when the page is hidden or closed, or when the
// screen unmounts (moving to another page), so a quick exit never loses it.
// opts.delay sets the wait; set opts.quick.current = true just before a change to save it with no wait
// (for clicks, radios and selects).
/** @typedef {'saved' | 'saving' | 'error'} SaveStatus */
/**
 * @template T
 * @param {T} value
 * @param {(v: T) => unknown} save
 * @param {unknown[]} [deps] which record is being edited
 * @param {{ delay?: number, quick?: { current: boolean } }} [opts]
 * @returns {SaveStatus}
 */
export function useAutosave(value, save, deps = [], opts = {}) {
  /** @typedef {{ v: T, save: (v: T) => unknown, depsKey: string }} Job */
  const [state, setState] = useState(/** @type {SaveStatus} */ ('saved'));
  const first = useRef(true),
    pending = useRef(/** @type {Job | null} */ (null)),
    timer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined)),
    chain = useRef(/** @type {Promise<unknown>} */ (Promise.resolve())),
    alive = useRef(true),
    seq = useRef(0);
  const depsKey = JSON.stringify(deps);
  /** @param {Job | null} job @param {boolean} [keep] */
  const run = (job, keep) => {
    if (!job) return;
    if (pending.current === job) pending.current = null;
    if (!pending.current) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
    const my = ++seq.current;
    // Unload saves go out at once with keepalive so the browser finishes them after the page is gone.
    const p = keep
      ? Promise.resolve(withKeepalive(() => job.save(job.v)))
      : chain.current.then(() => job.save(job.v));
    chain.current = p.catch(() => {});
    p.then(
      () => {
        if (alive.current && my === seq.current && !pending.current) setState('saved');
      },
      () => {
        if (alive.current) setState('error');
      },
    );
  };
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Switching to another record: send the old record's waiting change before scheduling the new one.
    if (pending.current && pending.current.depsKey !== depsKey) run(pending.current);
    setState('saving');
    const job = { v: value, save, depsKey };
    pending.current = job;
    const quick = opts.quick?.current;
    if (opts.quick) opts.quick.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => run(pending.current), quick ? 0 : (opts.delay ?? 700));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), ...deps]);
  useEffect(() => {
    alive.current = true;
    const flush = () => {
      if (pending.current) run(pending.current, true);
    };
    const vis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', vis);
      flush();
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
/** @param {{ state: SaveStatus }} props */
export const SaveState = ({ state }) => (
  <span role="status" aria-live="polite" className={'save-state ' + state}>
    {state === 'saving'
      ? 'Saving…'
      : state === 'error'
        ? 'Not saved, check your connection'
        : '✓ Saved'}
  </span>
);
