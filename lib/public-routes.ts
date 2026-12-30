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

/**
 * Whether a request carries a Clerk session cookie.
 *
 * Clerk names the primary cookie `__session` and may suffix it for
 * multi-domain setups (`__session_<suffix>`). Presence alone is only used to
 * decide whether it is worth verifying the session — the middleware still
 * checks it before redirecting, so a stale or forged cookie degrades to the
 * normal public page rather than an auth bypass.
 */
export function hasClerkSessionCookie(cookieNames: Iterable<string>): boolean {
  for (const name of cookieNames) {
    if (name === "__session") return true;
    if (name.startsWith("__session_") && name.length > "__session_".length) {
      return true;
    }
  }
  return false;
}
