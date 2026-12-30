// Node resolves `next/headers` only with its .js extension when imported from plain ESM, which the
// shared @pillar/core package does. Next.js handles this itself; this hook does the same for tests.
const BARE = new Set(['next/headers', 'next/navigation', 'next/server', 'next/cache']);
/** @type {import('node:module').ResolveHook} */
export async function resolve(specifier, context, nextResolve) {
  return nextResolve(BARE.has(specifier) ? `${specifier}.js` : specifier, context);
}
