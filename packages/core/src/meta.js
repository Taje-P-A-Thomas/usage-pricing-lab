// Shared page metadata: titles, description and share cards for links posted on LinkedIn, WhatsApp or the portfolio.
/**
 * What every app says about itself (lib/app.js).
 * @typedef {object} AppInfo
 * @property {string} id
 * @property {string} name
 * @property {string} icon
 * @property {string} tagline
 * @property {string} headline
 * @property {string} lede
 * @property {string[]} features
 * @property {string} brand
 * @property {string} brand2
 * @property {string} soft
 * @property {string} [disclaimer]
 * @property {NavItem[]} nav
 */
/** @typedef {{ href: string, label: string, match?: string[] }} NavItem */
/**
 * What Next.js passes a page: the route's [params] and the query string, both as promises.
 * @typedef {{ params: Promise<Record<string, string>>,
 *   searchParams: Promise<Record<string, string | string[] | undefined>> }} PageProps
 */
/** @typedef {{ children: import('react').ReactNode }} LayoutProps */

/** @param {AppInfo} APP @returns {import('next').Metadata} */
export function siteMeta(APP) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const description = APP.lede;
  return {
    metadataBase: host ? new URL(`https://${host}`) : undefined,
    title: { default: APP.name, template: `%s · ${APP.name}` },
    description,
    applicationName: APP.name,
    authors: [{ name: 'Tajé Pierre André Thomas' }],
    openGraph: {
      type: 'website',
      siteName: APP.name,
      title: `${APP.name}: ${APP.tagline}`,
      description,
    },
    twitter: { card: 'summary_large_image', title: APP.name, description },
    robots: { index: true, follow: true },
  };
}
export const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap';
