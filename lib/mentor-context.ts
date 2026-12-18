/**
 * The ref grammar, prompt sanitiser and context cap shared by the "Ask Lynx"
 * buttons, the mentor page and the mentor route.
 *
 * A ref is a short string that *names* content — `lesson:3:12`,
 * `problem:db:123`, `dsa:arrays-and-strings:prefix-sums` — and never contains
 * any of it. That is the security property the whole feature rests on: the
 * route resolves the ref to text on the server, so a tampered query string can
 * choose *which* content is attached but cannot add a sentence of its own to
 * the system prompt.
 *
 * `parseMentorContextRef` is therefore strict rather than forgiving. It rejects
 * non-canonical ids (`"01"`, `"0x10"`) even though `parsePositiveInt` accepts
 * them, because two refs resolving to one lesson is a cache-key problem and a
 * surprise; it caps each segment rather than the whole string, so a 10 KB
 * query string is rejected by the same grammar as a 10-byte one and the caps
 * stay the tighter constraint as the grammar grows; and it splits on ":" rather
 * than matching a regex over the whole string, so a newline and everything
 * after it fails the segment grammar instead of reaching the prompt.
 *
 * Imported by `MentorChat.tsx` (`"use client"`), so this module must stay off
 * the database. Its only import is `./parse-id`, which is pure — see
 * feature-tracker item I.9 for what happens when a client-imported module
 * reaches `config/db` (`tsc` passes, `next build` fails with `Can't resolve
 * 'net'`).
 */

import { parsePositiveInt } from "./parse-id";

/** Longest prompt a deep link may pre-fill. Longer input is truncated. */
export const MENTOR_PROMPT_MAX_CHARS = 500;

/** Longest context block appended to the system prompt, in characters. */
export const MENTOR_CONTEXT_MAX_CHARS = 4000;

/**
 * Longest ref the mentor route accepts in a POST body.
 *
 * The parser does not need this as a guard: the per-segment caps below bound
 * every constructible ref (the longest is `dsa:` + two 80-char slugs = 165),
 * so a global length check here would be a branch no input could reach. The
 * constant exists for the route's Zod schema, which is where an oversized
 * body is actually stopped.
 */
export const MENTOR_CONTEXT_REF_MAX_CHARS = 200;

/**
 * Nine digits. A course or chapter id is a TiDB `int`, whose maximum is
 * 2,147,483,647, so this bound is above anything the database can hold while
 * still rejecting a value `Number()` has already rounded into looking valid.
 */
const MAX_ID = 999_999_999;

/** Problem keys and DSA slugs are hand-authored; 80 is generous. */
const MAX_SLUG_CHARS = 80;

/** In-house problems are keyed `db:<id>`, so a colon is legal inside a key. */
const PROBLEM_KEY_PATTERN = /^[a-z0-9][a-z0-9:_-]*$/;

/** Slugs are lowercase kebab-case, matching the content directories. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export type MentorContextRef =
  | { kind: "lesson"; courseId: number; chapterId: number }
  | { kind: "problem"; key: string }
  | { kind: "dsa"; moduleSlug: string; lessonSlug: string };

/**
 * Parses an id segment, requiring the canonical decimal form.
 *
 * `parsePositiveInt` is deliberately general (`Number()` accepts `"0x10"`,
 * `"1e3"` and `" 12 "` — pinned in `tests/parse-id.test.ts`). A ref is ours to
 * mint, so the round-trip check rejects every form we never produce.
 */
function parseIdSegment(raw: string): number | null {
  const id = parsePositiveInt(raw);
  if (id === null || id > MAX_ID) return null;
  return String(id) === raw ? id : null;
}

function isSlug(raw: string): boolean {
  return raw.length <= MAX_SLUG_CHARS && SLUG_PATTERN.test(raw);
}

/**
 * Returns the ref a string names, or `null`.
 *
 * `null` is not an error state: a stale link must still open a working chat
 * (plan D5), so callers ignore the ref and carry on.
 */
export function parseMentorContextRef(raw: unknown): MentorContextRef | null {
  if (typeof raw !== "string" || raw.length === 0) return null;

  const parts = raw.split(":");

  switch (parts[0]) {
    case "lesson": {
      if (parts.length !== 3) return null;
      const courseId = parseIdSegment(parts[1]);
      const chapterId = parseIdSegment(parts[2]);
      if (courseId === null || chapterId === null) return null;
      return { kind: "lesson", courseId, chapterId };
    }

    case "problem": {
      // `problem:db:123` splits into three parts and the key is the tail, so
      // everything after the kind is joined back together.
      const key = parts.slice(1).join(":");
      if (!PROBLEM_KEY_PATTERN.test(key)) return null;
      if (key.length > MAX_SLUG_CHARS) return null;
      return { kind: "problem", key };
    }

    case "dsa": {
      if (parts.length !== 3) return null;
      const [, moduleSlug, lessonSlug] = parts;
      if (!isSlug(moduleSlug) || !isSlug(lessonSlug)) return null;
      return { kind: "dsa", moduleSlug, lessonSlug };
    }

    default:
      return null;
  }
}

/** The canonical form, so `parseMentorContextRef(formatMentorContextRef(ref))` round-trips. */
export function formatMentorContextRef(ref: MentorContextRef): string {
  switch (ref.kind) {
    case "lesson":
      return `lesson:${ref.courseId}:${ref.chapterId}`;
    case "problem":
      return `problem:${ref.key}`;
    case "dsa":
      return `dsa:${ref.moduleSlug}:${ref.lessonSlug}`;
  }
}

/**
 * Prepares `?prompt=` for the chat input.
 *
 * Angle brackets are kept: the value lands in an `<input value>`, where React
 * renders it as text, and stripping them would mangle a legitimate prompt like
 * "what does `a < b` mean?". Length is the bound that matters; control
 * characters are the only thing removed.
 */
export function sanitizeMentorPrompt(raw: unknown): string {
  if (typeof raw !== "string") return "";

  const withoutControls = raw.replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
    "",
  );

  return withoutControls
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MENTOR_PROMPT_MAX_CHARS);
}

/**
 * Caps a context block so one chapter cannot spend the member's token budget.
 *
 * The marker is inside the budget, not appended past it: a caller that asked
 * for 4,000 characters gets at most 4,000.
 */
export function truncateMentorContext(
  text: string,
  max: number = MENTOR_CONTEXT_MAX_CHARS,
): string {
  if (max <= 0) return "";

  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;

  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}
