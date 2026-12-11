/**
 * @file
 *
 * Guards `lib/cv/backup.ts` — the rule that decides when to suggest a JSON
 * backup (production review finding R-1).
 *
 * The failure modes of this rule are quiet in opposite directions. A rule that
 * nags too eagerly is dismissed on sight and stops working; a rule that never
 * fires is indistinguishable from no feature at all, and the loss it was meant
 * to prevent only shows up as "the app forgot my CV". Both are boolean outputs,
 * so both are pinned here, including the exact 24-hour boundary.
 *
 * `nowMs` is injected, so there are no timers and no clock mocking. The fixtures
 * are ISO strings because that is what `serializeCv` / the export marker store.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BACKUP_NUDGE_AFTER_MS,
  shouldSuggestBackup,
  type BackupNudgeInput,
} from "../lib/cv/backup";

/** A fixed "now" so the age arithmetic is readable rather than relative. */
const NOW_MS = Date.parse("2026-12-11T12:00:00.000Z");

function isoAt(ms: number): string {
  return new Date(ms).toISOString();
}

function input(overrides: Partial<BackupNudgeInput> = {}): BackupNudgeInput {
  return {
    hasContent: true,
    updatedAt: isoAt(NOW_MS - BACKUP_NUDGE_AFTER_MS),
    exportedAt: null,
    nowMs: NOW_MS,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Content and timestamps that are absent
// ---------------------------------------------------------------------------

test("an untouched CV never suggests a backup, however stale its timestamp", () => {
  assert.equal(
    shouldSuggestBackup(
      input({ hasContent: false, updatedAt: isoAt(NOW_MS - 365 * 86_400_000) }),
    ),
    false,
  );
});

test("a missing updatedAt suggests nothing (an unknown edit time is not evidence)", () => {
  assert.equal(shouldSuggestBackup(input({ updatedAt: null })), false);
});

// ---------------------------------------------------------------------------
// The 24-hour gate
// ---------------------------------------------------------------------------

test("a CV exactly at the 24-hour boundary is eligible for the nudge", () => {
  // The rule is "younger than the gate", so exactly 24h is not younger.
  assert.equal(
    shouldSuggestBackup(
      input({ updatedAt: isoAt(NOW_MS - BACKUP_NUDGE_AFTER_MS) }),
    ),
    true,
  );
});

test("a CV one millisecond younger than the gate does not nudge", () => {
  assert.equal(
    shouldSuggestBackup(
      input({ updatedAt: isoAt(NOW_MS - BACKUP_NUDGE_AFTER_MS + 1) }),
    ),
    false,
  );
});

test("a CV edited seconds ago does not nudge", () => {
  assert.equal(
    shouldSuggestBackup(input({ updatedAt: isoAt(NOW_MS - 30_000) })),
    false,
  );
});

test("an old CV with no export ever nags", () => {
  assert.equal(
    shouldSuggestBackup(input({ updatedAt: isoAt(NOW_MS - 3 * 86_400_000) })),
    true,
  );
});

// ---------------------------------------------------------------------------
// The export marker
// ---------------------------------------------------------------------------

test("an export after the last edit silences the nudge", () => {
  const updated = NOW_MS - 3 * 86_400_000;
  assert.equal(
    shouldSuggestBackup(
      input({
        updatedAt: isoAt(updated),
        exportedAt: isoAt(updated + 60_000),
      }),
    ),
    false,
  );
});

test("an export at exactly the edit time counts as a backup", () => {
  // `exportedAt >= updatedAt` is deliberate: the export writes the same
  // document the save did, so equality is a real backup, not a near miss.
  const updated = NOW_MS - 3 * 86_400_000;
  assert.equal(
    shouldSuggestBackup(
      input({ updatedAt: isoAt(updated), exportedAt: isoAt(updated) }),
    ),
    false,
  );
});

test("editing after the last export brings the nudge back", () => {
  const updated = NOW_MS - 3 * 86_400_000;
  assert.equal(
    shouldSuggestBackup(
      input({
        updatedAt: isoAt(updated),
        exportedAt: isoAt(updated - 60_000),
      }),
    ),
    true,
  );
});

// ---------------------------------------------------------------------------
// Unparseable values
// ---------------------------------------------------------------------------

test("an unparseable updatedAt is unknown, not ancient", () => {
  assert.equal(shouldSuggestBackup(input({ updatedAt: "not a date" })), false);
});

test("an unparseable export marker is unknown, not 'never exported'", () => {
  assert.equal(
    shouldSuggestBackup({
      hasContent: true,
      updatedAt: isoAt(NOW_MS - 3 * 86_400_000),
      exportedAt: "yesterday-ish",
      nowMs: NOW_MS,
    }),
    false,
  );
});

test("a non-finite clock does not fall through to a permanent nag", () => {
  // NaN comparisons are all false, so without the explicit guard this input
  // would reach the final `true`.
  assert.equal(shouldSuggestBackup(input({ nowMs: Number.NaN })), false);
});

test("a timestamp in the future (clock skew) does not nudge", () => {
  assert.equal(
    shouldSuggestBackup(input({ updatedAt: isoAt(NOW_MS + 86_400_000) })),
    false,
  );
});
