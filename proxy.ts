import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import { hasClerkSessionCookie, isClerkFreeRoute } from "@/lib/public-routes";

/**
 * Routes reachable without a session (but still handled by Clerk middleware
 * for sign-in state and the auth-state endpoint).
 *
 * `/blog(.*)` is public: an engineering blog is content meant to be indexed and
 * shared, so gating it behind auth would defeat the point — and the pages call
 * no `auth()` of their own, so there is no per-user data to protect.
 *
 * `/robots.txt` and `/sitemap.xml` were previously *not* listed here, so
 * `auth.protect()` 307'd crawlers to the sign-in page instead of serving them
 * the file. An unreadable sitemap removes the whole site from the discovery
 * path this blog depends on, so both are public by necessity.
 *
 * `/api/cron(.*)` is public for a different reason: it must be, because the
 * proxy runs before the route handler. Vercel Cron sends no session cookie,
 * so without this entry `auth.protect()` 307'd the job to the sign-in page
 * and the handler's own bearer-token check
 * (`app/api/cron/cleanup/route.ts`) never executed — the nightly rate-limit
 * cleanup was silently not running. Exposing the path here is safe: the
 * handler is fail-closed (500 when CRON_SECRET is unset, 401 when the
 * `Authorization: Bearer` header does not match), so the proxy adds no
 * authorisation the handler does not already enforce for itself.
 *
 * Routes listed in `lib/public-routes.ts` short-circuit before this callback
 * and never invoke Clerk middleware at all. The entries here for those paths
 * are still kept so the route-level authorisation intent is explicit.
 */
const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/",
  "/whats-new",
  "/blog(.*)",
  "/robots.txt",
  "/sitemap.xml",
  "/api/health(.*)",
  "/api/cron(.*)",
  "/api/auth-state",
]);

function logRequest(
  req: NextRequest,
  status: number,
  start: number,
  userId: string | null,
) {
  const ms = performance.now() - start;
  console.info(
    `[http] ${req.method} ${req.nextUrl.pathname} ${status} ${ms.toFixed(0)}ms${userId ? ` user=${userId}` : ""}`,
  );
}

export default async function middleware(
  req: NextRequest,
  event: NextFetchEvent,
) {
  const start = performance.now();
  const { pathname } = req.nextUrl;

  // OAuth-only signup: first Google/GitHub tap creates the account, so the
  // sign-up page is redundant. Any lingering /sign-up links land here.
  if (pathname.startsWith("/sign-up")) {
    const res = NextResponse.redirect(new URL("/sign-in", req.url));
    logRequest(req, res.status, start, null);
    return res;
  }

  // Public pages are rendered without Clerk's browser script and without
  // running clerkMiddleware, so anonymous document requests do not pay for a
  // dev handshake, session verification, or Clerk third-party cookies.
  //
  // Signed-in visitors hitting the homepage are redirected before the page
  // renders, as the old server-side `auth()` redirect did. Only requests that
  // already carry a session cookie enter clerkMiddleware, so anonymous
  // Lighthouse traffic stays on the Clerk-free path. A stale or forged cookie
  // verifies as signed-out and falls through to the normal public homepage.
  const shouldVerifySignedInHome =
    pathname === "/" &&
    hasClerkSessionCookie(req.cookies.getAll().map((cookie) => cookie.name));

  if (isClerkFreeRoute(pathname) && !shouldVerifySignedInHome) {
    const res = NextResponse.next();
    logRequest(req, res.status, start, null);
    return res;
  }

  let userId: string | null = null;

  const res = await clerkMiddleware(async (auth, r) => {
    const authObject = await auth();
    userId = authObject.userId ?? null;

    if (pathname === "/" && userId) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }

    if (isPublicRoute(r)) {
      return;
    }

    await auth.protect();
  })(req, event);

  const status = res?.status ?? 200;
  logRequest(req, status, start, userId);

  return res ?? NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
  ],
};
