/**
 * @file
 *
 * Pins `lib/cv/dates.ts` — month formatting and ordering for CV dates
 * (plan `30-cv-builder.md` §2 D7). The module exists because
 * `new Date("2024-01")` is **UTC midnight**, which formats as `Dec 2023` in a
 * negative-offset timezone. These tests pin the contract, but read the
 * timezone note below before treating a green run as proof.
 *
 * WHAT THIS SUITE CAN PROVE: `formatMonth` and `formatRange` are table lookups
 * and string concatenation with no `Date` involved; `compareMonths` is
 * lexicographic. If someone reintroduces a `Date` or `Intl.DateTimeFormat`,
 * most assertions here still pass in a UTC runner — the visible failures would
 * be partial. The *real* guard is running the same suite under a negative
 * offset, which is why CI/manual verification runs:
 *
 *   TZ=America/Los_Angeles node --import tsx --test tests/cv-dates.test.ts
 *
 * A process cannot change its own `TZ` after Node has started (the timezone is
 * resolved at startup), so a test in this file cannot `process.env.TZ = ...`
 * and have it mean anything. Saying that here is the honest version: the
 * "never shifts month" test below documents intent, it does not by itself
 * simulate Los Angeles.
 *
 * Deliberate behaviours pinned beyond the obvious:
 *   - `current: true` wins over a supplied `end` (the "Present" checkbox is the
 *     source of truth).
 *   - Reversed dates format as given rather than throwing; the review engine
 *     reports them, and the live preview must not crash on a half-typed range.
 *   - Invalid values sort last in `compareMonths`, and two invalid values are
 *     equal to each other.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MONTH_PATTERN,
  compareMonths,
  formatMonth,
  formatRange,
  isValidMonth,
} from "../lib/cv/dates";

describe("MONTH_PATTERN", () => {
  it("matches zero-padded YYYY-MM for every month", () => {
    for (let month = 1; month <= 12; month++) {
      const value = `2024-${String(month).padStart(2, "0")}`;
      assert.ok(MONTH_PATTERN.test(value), value);
    }
  });

  it("does not carry lastIndex state between calls", () => {
    // A `/g` flag would alternate results across calls. This regex must not
    // have one, because it is exported and used directly.
    assert.ok(MONTH_PATTERN.test("2024-01"));
    assert.ok(MONTH_PATTERN.test("2024-01"));
  });
});

describe("isValidMonth", () => {
  it("accepts valid YYYY-MM strings", () => {
    assert.ok(isValidMonth("2024-01"));
    assert.ok(isValidMonth("1999-12"));
    assert.ok(isValidMonth("0000-01")); // four digits is four digits
    assert.ok(isValidMonth("2024-12"));
  });

  it("rejects a month outside 01–12", () => {
    assert.ok(!isValidMonth("2024-13"));
    assert.ok(!isValidMonth("2024-00"));
    assert.ok(!isValidMonth("2024-99"));
  });

  it("rejects a month that is not zero-padded", () => {
    assert.ok(!isValidMonth("2024-1"));
    assert.ok(!isValidMonth("2024-9"));
  });

  it("rejects a year that is not four digits", () => {
    assert.ok(!isValidMonth("24-01"));
    assert.ok(!isValidMonth("202-01"));
    assert.ok(!isValidMonth("20245-01"));
  });

  it("rejects a full day, extra whitespace and other shapes", () => {
    assert.ok(!isValidMonth("2024-01-15"));
    assert.ok(!isValidMonth(" 2024-01"));
    assert.ok(!isValidMonth("2024-01 "));
    assert.ok(!isValidMonth("2024/01"));
  });

  it("rejects non-strings, including empty, null and numbers", () => {
    assert.ok(!isValidMonth(""));
    assert.ok(!isValidMonth(null));
    assert.ok(!isValidMonth(undefined));
    assert.ok(!isValidMonth(202401));
    assert.ok(!isValidMonth(2024));
    assert.ok(!isValidMonth({ month: "2024-01" }));
    assert.ok(!isValidMonth(["2024-01"]));
  });

  it("narrows unknown to string", () => {
    const value: unknown = "2024-01";
    if (isValidMonth(value)) {
      // Type-level assertion: this line only compiles if the guard narrows.
      assert.equal(value.slice(0, 4), "2024");
    } else {
      assert.fail("expected a valid month");
    }
  });
});

describe("formatMonth", () => {
  it("maps all twelve months to their English abbreviation", () => {
    // The whole table, not a sample — a shifted index is the most likely way
    // this breaks, and one sample would miss eleven of twelve errors.
    const expected = [
      "Jan 2024",
      "Feb 2024",
      "Mar 2024",
      "Apr 2024",
      "May 2024",
      "Jun 2024",
      "Jul 2024",
      "Aug 2024",
      "Sep 2024",
      "Oct 2024",
      "Nov 2024",
      "Dec 2024",
    ];
    expected.forEach((label, index) => {
      const month = `2024-${String(index + 1).padStart(2, "0")}`;
      assert.equal(formatMonth(month), label);
    });
  });

  it("keeps the year from the input", () => {
    assert.equal(formatMonth("1999-12"), "Dec 1999");
    assert.equal(formatMonth("2026-07"), "Jul 2026");
  });

  it("returns an empty string for invalid input", () => {
    assert.equal(formatMonth("2024-13"), "");
    assert.equal(formatMonth("2024-1"), "");
    assert.equal(formatMonth("not-a-date"), "");
    assert.equal(formatMonth(""), "");
  });
});

describe("formatRange", () => {
  it("prints Present for a current role, with a spaced em dash", () => {
    assert.equal(formatRange("2024-01", null, true), "Jan 2024 — Present");
  });

  it("lets current win over a supplied end date", () => {
    // The checkbox is the source of truth; a stale end date left behind in
    // storage must not be printed beside "Present".
    assert.equal(formatRange("2024-01", "2025-03", true), "Jan 2024 — Present");
  });

  it("prints a closed range", () => {
    assert.equal(
      formatRange("2024-01", "2025-03", false),
      "Jan 2024 — Mar 2025",
    );
    assert.equal(
      formatRange("1999-12", "2000-01", false),
      "Dec 1999 — Jan 2000",
    );
  });

  it("prints only the start when current is false and there is no end", () => {
    // No dangling separator — an open-ended past role is a data issue for the
    // review engine, not a printing error.
    assert.equal(formatRange("2024-01", null, false), "Jan 2024");
  });

  it("prints only the start when the end is invalid", () => {
    assert.equal(formatRange("2024-01", "2024-13", false), "Jan 2024");
    assert.equal(formatRange("2024-01", "soon", false), "Jan 2024");
  });

  it("returns an empty string when the start is invalid", () => {
    assert.equal(formatRange("", null, true), "");
    assert.equal(formatRange("2024-00", "2024-01", false), "");
    assert.equal(formatRange("garbage", null, false), "");
  });

  it("prints reversed dates as given instead of throwing", () => {
    // The review engine reports "end before start" as an error; formatting is
    // called for the live preview while the user is still typing, so it must
    // render whatever is there rather than crash or silently reorder.
    assert.equal(
      formatRange("2025-03", "2024-01", false),
      "Mar 2025 — Jan 2024",
    );
  });
});

describe("compareMonths", () => {
  it("orders across months and years", () => {
    assert.equal(compareMonths("2024-01", "2024-02"), -1);
    assert.equal(compareMonths("2024-02", "2024-01"), 1);
    assert.equal(compareMonths("1999-12", "2000-01"), -1);
    assert.equal(compareMonths("2000-01", "1999-12"), 1);
  });

  it("orders two-digit months lexicographically, not numerically", () => {
    // `"2024-02" < "2024-10"` holds as strings, which is exactly why the
    // format is zero-padded. This pins the padding requirement.
    assert.equal(compareMonths("2024-02", "2024-10"), -1);
    assert.equal(compareMonths("2024-10", "2024-02"), 1);
  });

  it("returns 0 for equal months", () => {
    assert.equal(compareMonths("2024-01", "2024-01"), 0);
  });

  it("sorts a valid month before an invalid one, whichever side it is on", () => {
    assert.equal(compareMonths("2024-01", "nonsense"), -1);
    assert.equal(compareMonths("nonsense", "2024-01"), 1);
  });

  it("treats two invalid values as equal", () => {
    // Neither has a position in time; ordering them would be inventing one.
    assert.equal(compareMonths("nonsense", "also-nonsense"), 0);
    assert.equal(compareMonths("", "nonsense"), 0);
  });

  it("demonstrates the sort contract with invalid values last", () => {
    const input = ["2024-02", "nonsense", "2023-11", "", "2024-10"];
    const sorted = [...input].sort(compareMonths);
    assert.deepEqual(sorted, ["2023-11", "2024-02", "2024-10", "nonsense", ""]);
    // The two invalid values keep their relative order — `sort` is stable and
    // `compareMonths` reports them equal.
  });
});

describe("never shifts month", () => {
  it("formats January as Jan, not December of the previous year", () => {
    // This is the regression the module exists for. On its own this assertion
    // runs in whatever timezone the process started in, so it cannot prove the
    // absence of the bug — running the suite with `TZ=America/Los_Angeles` is
    // the actual timezone test (see the file header).
    assert.equal(formatMonth("2024-01"), "Jan 2024");
    assert.equal(formatRange("2024-01", null, true), "Jan 2024 — Present");
  });

  it("formats the first and last month of a year without rolling over", () => {
    assert.equal(formatMonth("2024-01"), "Jan 2024");
    assert.equal(formatMonth("2024-12"), "Dec 2024");
  });
});
