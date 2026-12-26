// Shared page metadata: titles, description and share cards for links posted on LinkedIn, WhatsApp or the portfolio.
export function siteMeta(APP) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const description = APP.lede;
  return {
    metadataBase: host ? new URL(`https://${host}`) : undefined,
    title: { default: APP.name, template: `%s · ${APP.name}` },
    description,
    applicationName: APP.name,
    authors: [{ name: 'Tajé Thomas' }],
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
