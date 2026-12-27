'use client';
// Shared loading, error and not-found screens, so every route answers at once and fails gently.
import Link from 'next/link';
export function LoadingView() {
  return (
    <div className="skel" role="status" aria-live="polite" aria-label="Loading">
      <div className="skel-b skel-head" />
      <div className="grid g4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel-b skel-kpi" />
        ))}
      </div>
      <div className="grid g2">
        {[0, 1].map((i) => (
          <div key={i} className="skel-b skel-card" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
/** @param {{ error?: Error & { digest?: string }, reset: () => void }} props */
export function ErrorView({ error, reset }) {
  return (
    <div className="card state-card" role="alert">
      <h1>Something went wrong on this page</h1>
      <p className="sub">
        Your saved data is safe. This is usually a brief connection hiccup with the database.
      </p>
      <div className="btns" style={{ justifyContent: 'center', marginTop: 14 }}>
        <button className="btn p" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn" href="/">
          Go to the start
        </Link>
      </div>
      {error?.digest && (
        <p className="note" style={{ marginTop: 12 }}>
          Reference: {error.digest}
        </p>
      )}
    </div>
  );
}
export function NotFoundView() {
  return (
    <main className="wrap app" id="main">
      <div className="card state-card">
        <h1>That page isn't here</h1>
        <p className="sub">
          It may have been deleted, or the link is out of date. The demo data is also rebuilt every
          day, so old links to sample records stop working.
        </p>
        <div className="btns" style={{ justifyContent: 'center', marginTop: 14 }}>
          <Link className="btn p" href="/">
            Back to the app
          </Link>
        </div>
      </div>
    </main>
  );
}
