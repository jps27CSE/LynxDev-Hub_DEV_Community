/**
 * @file
 *
 * Failure reporting for the CV builder (production review finding M-1).
 *
 * The module had user-facing failure branches and no operational signal: a
 * parser regression sending every load down `recovered` would look like "users
 * are quiet". This reports *that a branch happened*, never the CV.
 *
 * Why not `track()` from `@vercel/analytics`: custom events are Pro/Enterprise
 * only (verified against Vercel's pricing table, 2026-12-12) — on Hobby the call
 * is inert, which would ship a diagnostic wired to nothing. The endpoint below
 * writes a structured `warn` line through `lib/logger`, which the existing
 * `LOG_DRAIN_URL` path already drains.
 *
 * Contract, all pinned by `tests/cv-telemetry.test.ts`:
 * - The payload is a closed set of event/reason pairs. Nothing free-form can
 *   reach it: not a name, not a filename, not a field value, not the user id.
 *   `isAllowedCvFailure` is the same table the route validates against, so a
 *   client bug cannot write arbitrary strings into the log.
 * - One report per pair per page load. A duplicate is dropped rather than sent,
 *   because a failed write repeats on every 500 ms autosave burst.
 * - Deduplication is in-memory, deliberately: the subsystem under report is
 *   often the one that is broken (quota full, storage blocked), so a diagnostic
 *   must not depend on it. `sessionStorage` would fail in exactly the case this
 *   exists to capture.
 * - Reporting never throws and never blocks. A failure to report is silent; the
 *   editor must not break because its diagnostics did.
 */

import type { CvParseFailure } from "./serialize";

/** Where a report is posted. Exported so the route and the client agree. */
export const CV_TELEMETRY_PATH = "/api/cv/telemetry";

export type CvFailure =
  | { event: "cv.load"; reason: "recovered" | "unsupported" }
  | { event: "cv.save"; reason: "invalid" | "too-large" | "storage-failed" }
  | { event: "cv.import"; reason: CvParseFailure }
  | { event: "cv.render"; reason: "crash" };

export type CvFailureEvent = CvFailure["event"];
export type CvFailureReason = CvFailure["reason"];

/**
 * The runtime mirror of {@link CvFailure}. One definition consumed by both the
 * client (to type the call sites) and the route (to reject anything else), so
 * the two cannot drift apart in opposite directions.
 *
 * `satisfies` checks one direction only, and the other is a test — measured,
 * not assumed. A reason the union does not allow cannot be added here (`tsc`
 * rejects `"bogus"`), but a reason the union *does* allow can be quietly
 * dropped: `satisfies` does not require exhaustiveness. Removing `"corrupt"`
 * compiles. The manifest test in `tests/cv-telemetry.test.ts` is what catches
 * that, by feeding the parser one input per reason and asserting the pair is
 * reportable. Both directions were mutation-checked when this shipped.
 */
export const CV_FAILURE_REASONS = {
  "cv.load": ["recovered", "unsupported"],
  "cv.save": ["invalid", "too-large", "storage-failed"],
  "cv.import": [
    "empty",
    "too-large",
    "corrupt",
    "unsupported-version",
    "invalid",
  ],
  "cv.render": ["crash"],
} as const satisfies Record<CvFailureEvent, readonly CvFailureReason[]>;

/**
 * Whether `event`/`reason` is one of the documented pairs.
 *
 * `Object.hasOwn` before indexing: without it `event: "toString"` (or
 * `"__proto__"`) would read an inherited property and the lookup would answer
 * for a key the table does not contain.
 */
export function isAllowedCvFailure(event: string, reason: string): boolean {
  if (!Object.hasOwn(CV_FAILURE_REASONS, event)) return false;
  const allowed: readonly string[] = CV_FAILURE_REASONS[
    event as CvFailureEvent
  ] as readonly string[];
  return allowed.includes(reason);
}

export type CvFailureSender = (failure: CvFailure) => void;

/**
 * Build a reporter around a sender. A factory rather than a module-level
 * function so the dedupe rule can be tested with a fake sender and without a
 * network — this repo has no DOM and no fetch mock.
 *
 * The key is added *before* the send: a sender that throws must not retry
 * forever on every keystroke.
 */
export function createCvFailureReporter(send: CvFailureSender) {
  const sent = new Set<string>();

  return (failure: CvFailure): boolean => {
    const key = `${failure.event}:${failure.reason}`;
    if (sent.has(key)) return false;
    sent.add(key);
    try {
      send(failure);
    } catch {
      // A diagnostic is never worth breaking the editor over.
    }
    return true;
  };
}

/**
 * `keepalive` because one of the call sites is `flush`, which runs on
 * `pagehide`; a normal fetch is cancelled by the unload it is reporting on.
 * The `.catch` handles an asynchronously rejected request; the try/catch in
 * the reporter handles a synchronously throwing `fetch` (Node rejects a
 * relative URL before returning a promise).
 */
function sendCvFailure(failure: CvFailure): void {
  if (typeof fetch !== "function") return;
  void fetch(CV_TELEMETRY_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(failure),
    keepalive: true,
  }).catch(() => {});
}

/**
 * The app-wide reporter: one report per pair per page load, no PII, never
 * throws. Call sites name a failure the user already saw on screen; if there is
 * no toast or indicator for it, it does not belong here.
 */
export const reportCvFailure = createCvFailureReporter(sendCvFailure);
