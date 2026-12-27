import '@pillar/core/styles.css';
import './app.css';
import { APP } from '@/lib/app';
import { siteMeta, FONT_HREF } from '@pillar/core/meta';
export const metadata = siteMeta(APP);
export const viewport = { themeColor: '#0a0e1c', width: 'device-width', initialScale: 1 };
/** @param {import('@pillar/core/meta').LayoutProps} props */
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONT_HREF} />
        <link
          rel="icon"
          href={`data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${APP.icon}</text></svg>`}
        />
      </head>
      <body style={{ '--brand': APP.brand, '--brand-2': APP.brand2, '--brand-soft': APP.soft }}>
        {children}
      </body>
    </html>
  );
}
