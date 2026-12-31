'use client';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { useHydrated } from './hydrated.js';

/**
 * @param {{ app: import('./meta.js').AppInfo,
 *   actions: Pick<import('./auth.js').AuthActions, 'login' | 'signup' | 'demo'>,
 *   initialMode?: 'login' | 'signup', features?: string[],
 *   notice?: { tone: 'ok' | 'warn', text: string } | null }} props
 */
export default function LoginPage({ app, actions, initialMode = 'login', features = [], notice }) {
  const [mode, setMode] = useState(initialMode);
  // Buttons wait for hydration: see useHydrated for the crash an early press caused.
  const hydrated = useHydrated();
  const [lState, login, lPending] = useActionState(
    actions.login,
    /** @type {import('./auth.js').AuthState} */ (null),
  );
  const [sState, signup, sPending] = useActionState(
    actions.signup,
    /** @type {import('./auth.js').AuthState} */ (null),
  );
  return (
    <div className="auth">
      <div className="auth-side">
        <div className="shell-brand" style={{ color: '#fff' }}>
          <span className="app-mark">{app.icon}</span>
          <span>
            {app.name}
            <small>{app.tagline}</small>
          </span>
        </div>
        <span className="auth-badge">
          <i />
          Live concept app · fictional sample data
        </span>
        <h1>{app.headline}</h1>
        <p className="lede">{app.lede}</p>
        <ul className="auth-feats">
          {features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
      <main className="auth-main" id="main">
        <div className="card auth-card">
          {notice && (
            <p
              className={'auth-notice ' + notice.tone}
              role={notice.tone === 'warn' ? 'alert' : 'status'}
            >
              {notice.text}
            </p>
          )}
          <div className="seg" style={{ width: '100%', marginBottom: 16 }}>
            <button
              type="button"
              aria-pressed={mode === 'login'}
              className={mode === 'login' ? 'on' : ''}
              style={{ flex: 1 }}
              onClick={() => setMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signup'}
              className={mode === 'signup' ? 'on' : ''}
              style={{ flex: 1 }}
              onClick={() => setMode('signup')}
            >
              Create account
            </button>
          </div>
          {mode === 'login' ? (
            <form action={login}>
              <label className="f" htmlFor="li-email">
                Email
              </label>
              <input id="li-email" type="email" name="email" required autoComplete="email" />
              <label className="f" htmlFor="li-pw">
                Password
              </label>
              <input
                id="li-pw"
                type="password"
                name="password"
                required
                autoComplete="current-password"
              />
              {lState?.error && (
                <p className="err" role="alert">
                  {lState.error}
                </p>
              )}
              <button
                className="btn p"
                style={{ width: '100%', marginTop: 16 }}
                disabled={lPending || !hydrated}
                data-wait={!hydrated || undefined}
              >
                {lPending ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form action={signup}>
              <label className="f" htmlFor="su-name">
                Your name
              </label>
              <input id="su-name" type="text" name="name" autoComplete="name" />
              <label className="f" htmlFor="su-email">
                Email
              </label>
              <input id="su-email" type="email" name="email" required autoComplete="email" />
              <label className="f" htmlFor="su-pw">
                Password <span className="note">(at least 8 characters)</span>
              </label>
              <input
                id="su-pw"
                type="password"
                name="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
              <label className="f" style={{ fontWeight: 500 }}>
                <input type="checkbox" name="sample" value="on" defaultChecked /> Start with sample
                data I can edit or delete
              </label>
              {sState?.error && (
                <p className="err" role="alert">
                  {sState.error}
                </p>
              )}
              <button
                className="btn p"
                style={{ width: '100%', marginTop: 16 }}
                disabled={sPending || !hydrated}
                data-wait={!hydrated || undefined}
              >
                {sPending ? 'Creating…' : 'Create account'}
              </button>
            </form>
          )}
          <div className="or">
            <span>or</span>
          </div>
          <form action={actions.demo}>
            <DemoButton hydrated={hydrated} />
          </form>
          <p className="note" style={{ textAlign: 'center', marginTop: 12 }}>
            The demo is shared and filled with fictional sample data.
          </p>
        </div>
      </main>
    </div>
  );
}

/** The demo button: waits for hydration, then shows that the demo is opening. @param {{ hydrated: boolean }} props */
function DemoButton({ hydrated }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="btn demo-btn"
      style={{ width: '100%', padding: '12px 15px' }}
      disabled={!hydrated || pending}
      data-wait={!hydrated || undefined}
    >
      {pending ? 'Opening the demo…' : 'Explore the demo account →'}
    </button>
  );
}
