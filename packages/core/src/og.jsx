import { ImageResponse } from 'next/og';
// A branded 1200x630 share card, drawn at request time from the app's own name, colours and headline.
export const ogSize = { width: 1200, height: 630 };
/** @param {import('./meta.js').AppInfo} APP */
export function ogImage(APP) {
  const initials = APP.name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        color: '#fff',
        background: `radial-gradient(circle at 85% 10%, ${APP.brand} 0%, transparent 55%), linear-gradient(160deg, #0b1020, #0a0e1c)`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
        <div
          style={{
            width: 84,
            height: 84,
            borderRadius: 22,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 38,
            fontWeight: 800,
            background: `linear-gradient(135deg, ${APP.brand}, ${APP.brand2})`,
          }}
        >
          {initials}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 40, fontWeight: 700 }}>{APP.name}</div>
          <div style={{ fontSize: 26, color: 'rgba(255,255,255,.7)' }}>{APP.tagline}</div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: 58,
          fontWeight: 800,
          lineHeight: 1.12,
          letterSpacing: -1.5,
          maxWidth: 1000,
        }}
      >
        {APP.headline}
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 24,
          fontSize: 22,
          whiteSpace: 'nowrap',
          color: 'rgba(255,255,255,.75)',
        }}
      >
        <div style={{ display: 'flex' }}>Live concept app · fictional sample data</div>
        <div style={{ display: 'flex' }}>Designed and Developed by Tajé Pierre André Thomas</div>
      </div>
    </div>,
    ogSize,
  );
}
