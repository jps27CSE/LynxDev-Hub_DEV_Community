/**
 * @file
 *
 * Month formatting and ordering for CV dates (plan `30-cv-builder.md` §2 D7).
 *
 * A CV date is stored as a `YYYY-MM` string, never a `Date`. The reason is
 * concrete and silent: `new Date("2024-01")` is parsed as **UTC midnight**, so
 * in a negative-offset timezone such as `America/Los_Angeles` it renders as
 * `Dec 2023`. That is a one-month error on a document whose entire job is to be
 * accurate, and nothing in the type system or the build notices it.
 *
 * So nothing here constructs a `Date`:
 *
 *   - formatting is a month-name table lookup on the two-digit month, and
 *   - ordering is plain string comparison, which is correct for zero-padded
 *     `YYYY-MM` (`"2024-01" < "2024-02" < "2024-10"`).
 *
 * `Intl.DateTimeFormat` is deliberately **not** used either. It would hand the
 * month name back to the runtime's locale and timezone data for a value that is
 * already unambiguous; the output would depend on where the code runs, which is
 * exactly the defect this module exists to avoid. A fixed English table (the
 * CV itself is English-only in v1) keeps the output identical everywhere.
 *
 * This module is pure and dependency-free on purpose: it must be importable
 * from Client Components without dragging a runtime in, and testable without a
 * database (see `tests/cv-dates.test.ts`).
 */

/** Matches exactly `YYYY-MM` with a zero-padded, valid month (`01`–`12`). */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * True only for a zero-padded `YYYY-MM` string with month `01`–`12`.
 *
 * Narrows `unknown` to `string`, so a caller can use it as the validation gate
 * before formatting untrusted input.
 */
export function isValidMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH_PATTERN.test(value);
}

/**
 * Formats `"2024-01"` as `"Jan 2024"`; returns `""` for any invalid input.
 *
 * Never constructs a `Date`, so the result is identical in every timezone.
 */
export function formatMonth(month: string): string {
  if (!isValidMonth(month)) return "";

  // `month` is validated, so the slice is always two digits in 01–12.
  const monthIndex = Number(month.slice(5, 7)) - 1;
  return `${MONTH_NAMES[monthIndex]} ${month.slice(0, 4)}`;
}

/**
 * Formats a date range as `"Jan 2024 — Present"` or `"Jan 2024 — Mar 2025"`.
 *
 * - `current: true` wins over a supplied `end` and prints `Present`.
 * - A missing or invalid `end` with `current: false` prints just the start,
 *   never a dangling separator.
 * - An invalid `start` yields `""`.
 * - Reversed dates are printed as given. The review engine reports them
 *   (`lib/cv/review.ts`); formatting must not throw in the live preview.
 */
export function formatRange(
  start: string,
  end: string | null,
  current: boolean,
): string {
  if (!isValidMonth(start)) return "";

  const startLabel = formatMonth(start);
  if (current) return `${startLabel} — Present`;
  if (isValidMonth(end)) return `${startLabel} — ${formatMonth(end)}`;

  return startLabel;
}

/**
 * Orders two `YYYY-MM` strings lexicographically: `-1`, `0` or `1`.
 *
 * Zero-padded years and months make string comparison chronological. Invalid
 * values sort **last** so a malformed entry cannot jump to the top of a list;
 * two invalid values compare equal, since neither has a position in time.
 */
export function compareMonths(a: string, b: string): number {
  const aValid = isValidMonth(a);
  const bValid = isValidMonth(b);

  if (aValid && bValid) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }

  if (aValid) return -1;
  if (bValid) return 1;
  return 0;
}
