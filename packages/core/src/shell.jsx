'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { AutoLabels } from './auto-labels.jsx';
import { useHydrated } from './hydrated.js';

/** @typedef {import('react').ReactNode} Node */
/**
 * When the menu labels add up to more characters than this (the owner link included), the header
 * switches to the menu button at a wider breakpoint (see `.shell.many` in styles/shell.css), so the
 * labels never wrap onto two lines or get cut off. Shorter menus fit down to the 860px breakpoint.
 */
const LONG_MENU_CHARS = 34;

/**
 * The page frame: header with the app's menu, the demo notice, the content and the footer.
 * @param {{ app: import('./meta.js').AppInfo, user?: import('./auth.js').User | null,
 *   nav?: import('./meta.js').NavItem[], logout: () => Promise<void>, resetDemo?: () => Promise<void>,
 *   children?: Node }} props
 */
export function AppShell({ app, user, nav = [], logout, resetDemo, children }) {
  const path = usePathname();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  /** @type {import('./meta.js').NavItem[]} */
  const links = [...nav, ...(user?.access ? [{ href: '/admin', label: 'Owner' }] : [])];
  const menuChars = links.reduce((sum, n) => sum + n.label.length, 0);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <AutoLabels />
      <header className={'shell' + (menuChars > LONG_MENU_CHARS ? ' many' : '')}>
        <div className="shell-in">
          <Link href="/" className="shell-brand" title={`${app.name}: ${app.tagline}`}>
            <span className="app-mark">{app.icon}</span>
            <span className="shell-brand-text">
              {app.name}
              <small>{app.tagline}</small>
            </span>
          </Link>
          <button
            className="shell-burger"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="shell-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? '✕' : '☰'}
          </button>
          <nav id="shell-nav" aria-label="Main" className={'shell-nav' + (open ? ' open' : '')}>
            {links.map((n) => {
              const on =
                n.href === '/'
                  ? path === '/' || (n.match || []).some((m) => path.startsWith(m))
                  : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={on ? 'on' : ''}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {n.label}
                </Link>
              );
            })}
            {user && (
              <form action={logout} className="shell-user">
                <Link
                  href="/account"
                  title={`Your account (${user.email})`}
                  className={path.startsWith('/account') ? 'on' : ''}
                  aria-current={path.startsWith('/account') ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {user.is_demo ? 'Demo account' : user.name}
                </Link>
                <button
                  className="btn sm ghost"
                  disabled={!hydrated}
                  data-wait={!hydrated || undefined}
                >
                  Sign out
                </button>
              </form>
            )}
          </nav>
        </div>
      </header>
      {user?.is_demo && (
        <div className="demo-bar" role="note">
          <div className="demo-in">
            <span>
              You're in the shared demo account. Anyone can see and change this data.{' '}
              <Link href="/login?mode=signup">Create your own account</Link> to keep your work
              private.
            </span>
            {resetDemo && (
              <form action={resetDemo}>
                <button className="btn sm" disabled={!hydrated} data-wait={!hydrated || undefined}>
                  Reset demo data
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      <main className="wrap app" id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <div className="foot-in">
          <span>{app.name} · Designed and Developed by Tajé Pierre André Thomas</span>
          <span>
            {app.disclaimer ||
              'Sample records are fictional. Your own entries are saved to your account.'}
          </span>
        </div>
      </footer>
    </>
  );
}
