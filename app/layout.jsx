import '@pillar/core/styles.css';
import './app.css';
import { APP } from '@/lib/app';
export const metadata = { title: APP.name, description: APP.lede };
export const viewport = { themeColor: '#0a0e1c', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head><link rel="icon" href={`data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${APP.icon}</text></svg>`} /></head>
      <body style={{ '--brand': APP.brand, '--brand-2': APP.brand2, '--brand-soft': APP.soft }}>{children}</body>
    </html>
  );
}
