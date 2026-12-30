import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hasClerkSessionCookie, isClerkFreeRoute } from "../lib/public-routes";

/**
 * Security boundary for the Clerk-free public route list.
 *
 * These pages bypass clerkMiddleware entirely. A prefix mistake here would
 * expose a protected route (or silently break auth()), so both directions are
 * pinned: public routes must match, and near-miss/private routes must not.
 */
describe("isClerkFreeRoute", () => {
  it("matches the public routes that should not load Clerk", () => {
    for (const pathname of [
      "/",
      "/whats-new",
      "/robots.txt",
      "/sitemap.xml",
      "/api/health",
      "/blog",
      "/blog/",
      "/blog/sandboxed-code-execution",
      "/blog/feed.xml",
      "/api/cron/cleanup",
    ]) {
      assert.equal(isClerkFreeRoute(pathname), true, pathname);
    }
  });

  it("does not match protected, auth-flow, or near-prefix routes", () => {
    for (const pathname of [
      "/dashboard",
      "/courses",
      "/admin",
      "/profile",
      "/sign-in",
      "/sign-in/sso-callback",
      "/api/auth-state",
      "/api/user",
      "/api/admin/overview",
      "/api/healthz",
      "/api/cron",
      "/blogger",
      "/whats-new/extra",
      "/robots.txt/extra",
    ]) {
      assert.equal(isClerkFreeRoute(pathname), false, pathname);
    }
  });
});

describe("hasClerkSessionCookie", () => {
  it("recognises primary and suffixed session cookie names", () => {
    assert.equal(hasClerkSessionCookie(["__session"]), true);
    assert.equal(
      hasClerkSessionCookie(["__clerk_db_jwt", "__session_lahvicad"]),
      true,
    );
  });

  it("ignores analytics, dev-browser, and near-miss cookie names", () => {
    assert.equal(hasClerkSessionCookie([]), false);
    assert.equal(
      hasClerkSessionCookie(["__client_uat", "__clerk_db_jwt"]),
      false,
    );
    assert.equal(
      hasClerkSessionCookie(["session", "__sessionless", "__session_"]),
      false,
    );
  });
});
