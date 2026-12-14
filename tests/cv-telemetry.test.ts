/**
 * @file
 *
 * Guards `lib/cv/telemetry.ts` — the failure vocabulary the CV builder reports
 * (production review finding M-1).
 *
 * Two things can go wrong quietly here, and they fail in opposite directions:
 *
 * - The report becomes a leak. Every field in this payload is written to a log
 *   that may leave the platform, so the payload is a closed set of pairs and
 *   anything else must be refused. That is what the closed-set tests below pin.
 * - The vocabulary drifts from the code that produces it. If `parseCvPayload`
 *   gains a reason and the table does not, every such failure is silently
 *   dropped by the route's validator — the diagnostic reports nothing, which is
 *   the exact state M-1 exists to end. The parser-coverage test feeds one real
 *   input per reason and asserts the pair is allowed, and it fails when the
 *   parser grows a new one.
 *
 * Not covered here, and stated rather than implied: the route handler itself
 * (auth, rate limit, logging) has no test — this repo has no API-route
 * integration harness (see `.agent/ENGINEERING.md`), and the handler is
 * synchronous glue over the two pieces that are tested.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CV_FAILURE_REASONS,
  createCvFailureReporter,
  isAllowedCvFailure,
  reportCvFailure,
  type CvFailure,
} from "../lib/cv/telemetry";
import { MAX_PAYLOAD_CHARS, parseCvPayload } from "../lib/cv/serialize";

// ---------------------------------------------------------------------------
// The closed set
// ---------------------------------------------------------------------------

test("every documented pair is allowed", () => {
  for (const [event, reasons] of Object.entries(CV_FAILURE_REASONS)) {
    for (const reason of reasons) {
      assert.equal(
        isAllowedCvFailure(event, reason),
        true,
        `${event}/${reason} should be allowed`,
      );
    }
  }
});

test("the event table has exactly the four documented events", () => {
  // A new event must be added here deliberately; the route would otherwise
  // accept it silently the moment the table changed.
  assert.deepEqual(Object.keys(CV_FAILURE_REASONS).sort(), [
    "cv.import",
    "cv.load",
    "cv.render",
    "cv.save",
  ]);
});

test("an unknown event, an unknown reason, and a crossed pair are all refused", () => {
  assert.equal(isAllowedCvFailure("cv.unknown", "corrupt"), false);
  assert.equal(isAllowedCvFailure("cv.load", "corrupt"), false);
  // Both halves are real; the pairing is not. This is the case a flat enum
  // would have accepted.
  assert.equal(isAllowedCvFailure("cv.render", "recovered"), false);
  assert.equal(isAllowedCvFailure("cv.save", "unsupported"), false);
});

test("prototype-chain keys are not treated as events", () => {
  // Object.hasOwn before indexing: without it these read inherited properties.
  assert.equal(isAllowedCvFailure("toString", "toString"), false);
  assert.equal(isAllowedCvFailure("__proto__", "corrupt"), false);
  assert.equal(isAllowedCvFailure("constructor", "name"), false);
});

// ---------------------------------------------------------------------------
// The vocabulary matches the parser that produces it
// ---------------------------------------------------------------------------

/**
 * One input per `CvParseFailure`. If the parser gains a reason, or narrows one
 * away, this table and the telemetry table have to be reconciled — which is the
 * point: a reason the route refuses is a failure nobody will ever see in a log.
 */
function parserFixtures(): { reason: string; raw: string | null }[] {
  const oversized = `{"summary":"${"x".repeat(MAX_PAYLOAD_CHARS)}"}`;
  return [
    { reason: "empty", raw: "" },
    { reason: "too-large", raw: oversized },
    { reason: "corrupt", raw: "{not json" },
    {
      reason: "unsupported-version",
      raw: JSON.stringify({ version: 999, data: {} }),
    },
    { reason: "invalid", raw: JSON.stringify({ contact: {} }) },
  ];
}

test("every reason the parser can produce is allowed for cv.import", () => {
  for (const { reason, raw } of parserFixtures()) {
    const parsed = parseCvPayload(raw);
    assert.equal(parsed.ok, false, `fixture for ${reason} should fail`);
    if (parsed.ok) continue;
    assert.equal(
      parsed.reason,
      reason,
      "fixture no longer produces the reason it claims",
    );
    assert.equal(
      isAllowedCvFailure("cv.import", parsed.reason),
      true,
      `parser reason "${parsed.reason}" is not reportable`,
    );
  }
});

test("the import table lists exactly the parser's reasons", () => {
  // The fixtures above prove each reason is *allowed*; this proves the table is
  // not wider than the parser — an allowed-but-impossible pair is a typo that
  // would accept a hand-crafted request.
  const produced = new Set(parserFixtures().map((fixture) => fixture.reason));
  assert.deepEqual(
    [...CV_FAILURE_REASONS["cv.import"]].sort(),
    [...produced].sort(),
  );
});

// ---------------------------------------------------------------------------
// The reporter
// ---------------------------------------------------------------------------

function collectingReporter() {
  const sent: CvFailure[] = [];
  const report = createCvFailureReporter((failure) => {
    sent.push(failure);
  });
  return { report, sent };
}

test("the first report of a pair is sent and the second is dropped", () => {
  const { report, sent } = collectingReporter();
  const failure: CvFailure = { event: "cv.save", reason: "storage-failed" };

  assert.equal(report(failure), true);
  assert.equal(report(failure), false);
  assert.deepEqual(sent, [failure]);
});

test("a different reason or event is a different report", () => {
  const { report, sent } = collectingReporter();

  report({ event: "cv.save", reason: "storage-failed" });
  report({ event: "cv.save", reason: "too-large" });
  report({ event: "cv.load", reason: "recovered" });

  assert.equal(sent.length, 3);
});

test("each reporter instance keeps its own memory", () => {
  // The dedupe is per page load, not global across instances; a second reporter
  // must still be able to report (this is what keeps the factory honest).
  const first = collectingReporter();
  const second = collectingReporter();

  first.report({ event: "cv.render", reason: "crash" });
  second.report({ event: "cv.render", reason: "crash" });

  assert.equal(first.sent.length, 1);
  assert.equal(second.sent.length, 1);
});

test("a throwing sender never breaks the caller, and is not retried", () => {
  let calls = 0;
  const report = createCvFailureReporter(() => {
    calls += 1;
    throw new Error("transport down");
  });

  assert.doesNotThrow(() => report({ event: "cv.load", reason: "recovered" }));
  // Marked as sent before the send, so a broken transport cannot turn every
  // keystroke into another attempt.
  assert.equal(report({ event: "cv.load", reason: "recovered" }), false);
  assert.equal(calls, 1);
});

test("the app-wide reporter never throws without a server to talk to", () => {
  // In Node a relative-URL `fetch` fails before it returns a promise. The
  // reporting path must absorb that: it runs inside autosave and pagehide.
  assert.doesNotThrow(() =>
    reportCvFailure({ event: "cv.render", reason: "crash" }),
  );
});
