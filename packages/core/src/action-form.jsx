'use client';
// A small form that runs a server action and shows what happened next to its button, for the
// account and admin pages. Fields go in as children.
import { useActionState } from 'react';

/** @typedef {import('./auth.js').AuthState} AuthState */
/**
 * @param {{ action: (prev: AuthState, fd: FormData) => Promise<AuthState>, submit: string,
 *   tone?: '' | 'p' | 'danger', confirm?: string, label?: string,
 *   children?: import('react').ReactNode }} props
 */
export function ActionForm({ action, submit, tone = '', confirm, label, children }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form
      action={run}
      className="act-form"
      aria-label={label}
      onSubmit={
        confirm
          ? (e) => {
              if (!window.confirm(confirm)) e.preventDefault();
            }
          : undefined
      }
    >
      {children}
      <button className={'btn sm ' + tone} disabled={pending} aria-busy={pending}>
        {pending ? 'Working…' : submit}
      </button>
      <span className="act-msg" role="status" aria-live="polite">
        {state?.error && <span className="err">{state.error}</span>}
        {state?.ok && <span className="ok-msg">{state.ok}</span>}
      </span>
    </form>
  );
}
