/**
 * Routes that bypass `clerkMiddleware` entirely.
 *
 * These pages are public, need no Clerk state on the server, and do not mount
 * ClerkProvider. Running Clerk middleware on them in a development instance
 * redirects document requests through the dev handshake and loads
 * clerk.browser.js (which also sets third-party cookies), which is both
 * unnecessary and harmful to Lighthouse/Core Web Vitals.
 *
 * Keep this list narrow: `/api/auth-state` and `/sign-in` are public (they do
 * not call `auth.protect()`) but still need Clerk middleware, so they are
 * deliberately absent here. `/sign-up` is redirected before this check.
 */
const CLERK_FREE_EXACT = new Set([
  "/",
  "/whats-new",
  "/robots.txt",
  "/sitemap.xml",
  "/api/health",
]);

const CLERK_FREE_PREFIXES = ["/blog", "/api/cron/"];

export function isClerkFreeRoute(pathname: string): boolean {
  if (CLERK_FREE_EXACT.has(pathname)) return true;

  return CLERK_FREE_PREFIXES.some((prefix) =>
    prefix.endsWith("/")
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
