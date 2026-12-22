'use client';
import { useActionState, useState } from 'react';

export default function LoginPage({ app, actions, initialMode = 'login', features = [] }) {
  const [mode, setMode] = useState(initialMode);
  const [lState, login, lPending] = useActionState(actions.login, null);
  const [sState, signup, sPending] = useActionState(actions.signup, null);
  return (
    <div className="auth">
      <div className="auth-side">
        <div className="shell-brand" style={{ color: '#fff' }}><span className="app-mark">{app.icon}</span><span>{app.name}<small>{app.tagline}</small></span></div>
        <span className="auth-badge"><i />Live concept app · fictional sample data</span>
        <h1>{app.headline}</h1>
        <p className="lede">{app.lede}</p>
        <ul className="auth-feats">{features.map((f) => <li key={f}>{f}</li>)}</ul>
      </div>
      <div className="auth-main">
        <div className="card auth-card">
          <div className="seg" style={{ width: '100%', marginBottom: 16 }}>
            <button className={mode === 'login' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setMode('login')}>Sign in</button>
            <button className={mode === 'signup' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setMode('signup')}>Create account</button>
          </div>
          {mode === 'login' ? (
            <form action={login}>
              <label className="f">Email</label><input type="email" name="email" required autoComplete="email" />
              <label className="f">Password</label><input type="password" name="password" required autoComplete="current-password" />
              {lState?.error && <p className="err">{lState.error}</p>}
              <button className="btn p" style={{ width: '100%', marginTop: 16 }} disabled={lPending}>{lPending ? 'Signing in…' : 'Sign in'}</button>
            </form>
          ) : (
            <form action={signup}>
              <label className="f">Your name</label><input type="text" name="name" autoComplete="name" />
              <label className="f">Email</label><input type="email" name="email" required autoComplete="email" />
              <label className="f">Password</label><input type="password" name="password" required minLength={8} autoComplete="new-password" />
              <label className="f" style={{ fontWeight: 500 }}><input type="checkbox" name="sample" value="on" defaultChecked /> Start with sample data I can edit or delete</label>
              {sState?.error && <p className="err">{sState.error}</p>}
              <button className="btn p" style={{ width: '100%', marginTop: 16 }} disabled={sPending}>{sPending ? 'Creating…' : 'Create account'}</button>
            </form>
          )}
          <div className="or"><span>or</span></div>
          <form action={actions.demo}><button className="btn demo-btn" style={{ width: '100%', padding: '12px 15px' }}>Explore the demo account →</button></form>
          <p className="note" style={{ textAlign: 'center', marginTop: 12 }}>The demo is shared and filled with fictional sample data.</p>
        </div>
      </div>
    </div>
  );
}
