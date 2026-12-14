/**
 * @file
 *
 * Untrusted-input gate for CV data (plan `30-cv-builder.md` §2 D1a, D9).
 *
 * Two sources feed this module: browser `localStorage` and a user-imported
 * `.json` file. Neither is trusted — the stored value can be hand-edited,
 * corrupted, written by an older/newer build, or replaced with a hostile
 * payload. Nothing else in the app should `JSON.parse` CV data; it crosses
 * this gate and comes out as either a typed {@link CvData} or a documented
 * failure.
 *
 * Guarantees (all pinned by `tests/cv-serialize.test.ts`):
 * - `parseCvPayload` never throws, for any input (including `null`, malformed
 *   JSON, wrong shapes, and multi-megabyte strings).
 * - A string larger than {@link MAX_PAYLOAD_CHARS} is rejected before the string
 *   is scanned at all: the `length` check runs before `trim()` and before
 *   `JSON.parse`, so an oversized payload costs one length comparison and
 *   nothing that copies or walks the string. That ordering matters for the
 *   import path, which can hand this function an entire file in one call.
 * - A `version` greater than {@link CV_STORAGE_VERSION} is refused rather than
 *   best-effort parsed. A newer version may have moved or reinterpreted fields;
 *   silently mangling a CV is worse than refusing it.
 * - Unknown keys are stripped (Zod's default object behaviour) so hostile or
 *   stale fields never reach the renderer or storage.
 * - Invalid input is reported with a field path and an expectation, never the
 *   offending value — a CV is PII and these messages can surface in logs/UI. At
 *   most three problems are listed, then "(+N more)": an import error is read by
 *   a person choosing a file, not parsed by a script.
 * - For experience/projects, `current: true` forces `end: null`. The "Present"
 *   checkbox is the source of truth; a stale end must not print beside it.
 * - `updatedAt` never rejects a payload: a malformed timestamp is normalised to
 *   `null` rather than failing the parse, because deleting a CV over a field no
 *   screen shows is a worse outcome than an unknown edit time.
 * - No string is trimmed or truncated. Over-long input is rejected rather than
 *   silently shortened, because a truncated bullet is data loss the user cannot
 *   see.
 *
 * This module is pure (no DOM, no localStorage, no DB) so the gate is testable
 * under `node:test` without a browser.
 */

import { z } from "zod";

import { CV_LIMITS, type CvData } from "../../config/cv/types";
import { isValidMonth } from "./dates";

/** Current on-disk envelope version. Bump only with a migration path. */
export const CV_STORAGE_VERSION = 1;

/**
 * Hard cap on the raw payload size, checked before `JSON.parse`. A dense
 * one- or two-page CV is a few KB as JSON, but `CV_LIMITS` permits a CV whose
 * serialized form measures ~655 KB (30 + 30 entries × 20 × 500-char bullets,
 * production review P-4). The cap must therefore sit above the schema, or the
 * UI lets a user type into a hole it then refuses to save.
 *
 * 1 MB covers the schema maximum with headroom and stays comfortably inside a
 * ~5 MB origin quota even with the quarantine copy. The cap is not a CPU
 * guard: measured parse cost is ~0.34 ms at 183 KB, so ~1.2 ms at 650 KB
 * (linear), and the check runs before `trim()`/`JSON.parse` regardless. It is
 * a "refuse absurd input" guard for pasted/dragged multi-megabyte files.
 *
 * Pinned by the schema-maximum round-trip test in `tests/cv-storage.test.ts`,
 * so lowering it below what `CV_LIMITS` allows fails loudly.
 */
export const MAX_PAYLOAD_CHARS = 1024 * 1024;

export type CvPayload = {
  version: number;
  updatedAt: string;
  data: CvData;
};

export type CvParseFailure =
  | "empty"
  | "too-large"
  | "corrupt"
  | "unsupported-version"
  | "invalid";

export type CvParseResult =
  | { ok: true; data: CvData; migrated: boolean; updatedAt: string | null }
  | { ok: false; reason: CvParseFailure; message: string };

const emptyContact = (): CvData["contact"] => ({
  fullName: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  website: "",
  linkedin: "",
  github: "",
});

/** A blank CV that is valid by construction. Used as the editor's initial state. */
export function createEmptyCv(): CvData {
  return {
    contact: emptyContact(),
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    extras: [],
  };
}

/** Wraps a CV in the versioned on-disk envelope. */
export function createPayload(data: CvData, updatedAt?: string): CvPayload {
  return {
    version: CV_STORAGE_VERSION,
    updatedAt: updatedAt ?? new Date().toISOString(),
    data,
  };
}

/** Serialises a CV to the versioned JSON string written to storage/export. */
export function serializeCv(data: CvData, updatedAt?: string): string {
  return JSON.stringify(createPayload(data, updatedAt));
}

// ---------------------------------------------------------------------------
// Schema (the single source of truth for validation)
// ---------------------------------------------------------------------------

const shortText = (max: number) => z.string().max(max);
/**
 * `YYYY-MM`, or `""` meaning "not chosen yet".
 *
 * The empty case is deliberate, not leniency. The editor creates an experience
 * row with a blank start, the review engine reports it as
 * `experience.missing-start`, and the renderer already prints nothing for it
 * (`formatRange` returns `""`). Treating it as corruption — which the first
 * version of this schema did — had two measured costs: a single blank date
 * froze autosave for the *whole* CV, and `exportCvJson` produced a file that
 * `importCvJson` then rejected. A draft is a legitimate stored state; review is
 * where it is called incomplete.
 */
const monthString = z.string().superRefine((value, ctx) => {
  if (value !== "" && !isValidMonth(value)) {
    ctx.addIssue({
      code: "custom",
      message: "must be a YYYY-MM month (e.g. 2024-03)",
    });
  }
});
const optionalMonth = z
  .string()
  .refine(isValidMonth, { message: "must be a YYYY-MM month (e.g. 2024-03)" })
  .nullable();

const contactSchema = z.object({
  fullName: shortText(CV_LIMITS.fullName),
  headline: shortText(CV_LIMITS.headline),
  email: shortText(CV_LIMITS.email),
  phone: shortText(CV_LIMITS.line),
  location: shortText(CV_LIMITS.line),
  website: shortText(CV_LIMITS.url),
  linkedin: shortText(CV_LIMITS.url),
  github: shortText(CV_LIMITS.url),
});

const skillGroupSchema = z.object({
  group: shortText(CV_LIMITS.groupLabel),
  items: z
    .array(shortText(CV_LIMITS.skillItem))
    .max(CV_LIMITS.maxSkillsPerGroup),
});

const experienceSchema = z
  .object({
    company: shortText(CV_LIMITS.line),
    role: shortText(CV_LIMITS.line),
    location: shortText(CV_LIMITS.line),
    start: monthString,
    end: optionalMonth,
    current: z.boolean(),
    bullets: z.array(shortText(CV_LIMITS.bullet)).max(CV_LIMITS.maxBullets),
  })
  .transform((entry) => (entry.current ? { ...entry, end: null } : entry));

const projectSchema = z
  .object({
    name: shortText(CV_LIMITS.line),
    link: shortText(CV_LIMITS.url),
    tech: z
      .array(shortText(CV_LIMITS.skillItem))
      .max(CV_LIMITS.maxSkillsPerGroup),
    start: optionalMonth,
    end: optionalMonth,
    current: z.boolean(),
    bullets: z.array(shortText(CV_LIMITS.bullet)).max(CV_LIMITS.maxBullets),
  })
  .transform((entry) => (entry.current ? { ...entry, end: null } : entry));

const educationSchema = z.object({
  institution: shortText(CV_LIMITS.line),
  degree: shortText(CV_LIMITS.line),
  location: shortText(CV_LIMITS.line),
  start: optionalMonth,
  end: optionalMonth,
  details: shortText(CV_LIMITS.details),
});

const extraGroupSchema = z.object({
  label: shortText(CV_LIMITS.groupLabel),
  items: z.array(shortText(CV_LIMITS.line)).max(CV_LIMITS.maxExtraItems),
});

const cvDataSchema: z.ZodType<CvData> = z.object({
  contact: contactSchema,
  summary: shortText(CV_LIMITS.summary),
  skills: z.array(skillGroupSchema).max(CV_LIMITS.maxSkillGroups),
  experience: z.array(experienceSchema).max(CV_LIMITS.maxEntries),
  projects: z.array(projectSchema).max(CV_LIMITS.maxEntries),
  education: z.array(educationSchema).max(CV_LIMITS.maxEntries),
  extras: z.array(extraGroupSchema).max(CV_LIMITS.maxExtraGroups),
});

const envelopeSchema = z.object({
  version: z.number().int(),
  // Shape-typed only, never format-checked here: rejecting a malformed
  // timestamp would turn a perfectly good CV into `recovered` — i.e. delete it
  // over a field no screen displays. `parseCvPayload` normalises it instead
  // (see `isIsoTimestamp`), so a consumer still gets a usable value or `null`.
  updatedAt: z.string(),
  data: z.unknown(),
});

/**
 * `2026-12-09T10:20:30.000Z` or an offset form. Deliberately strict about the
 * shape and nothing else: this is a tag we stamp, not a date we compute with,
 * so it never passes through `Date` (D7).
 */
const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isIsoTimestamp(value: string): boolean {
  return ISO_TIMESTAMP.test(value);
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * How many fields an import error names before it summarises. `{"contact":{}}`
 * fails 14 checks; a toast listing all of them is a wall of text on a phone and
 * buries the one the user should fix first.
 */
const MAX_REPORTED_ISSUES = 3;

function formatIssues(issues: z.ZodIssue[]): string {
  // Format path + message only. Never include `issue.input` / received values —
  // a CV carries PII and this message can be logged or shown in the UI.
  const shown = issues
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "cv";
      return `${path}: ${issue.message}`;
    })
    .join("; ");

  const remaining = issues.length - MAX_REPORTED_ISSUES;
  return remaining > 0 ? `${shown} (+${remaining} more)` : shown;
}

function invalidResult(issues: z.ZodIssue[]): CvParseResult {
  return {
    ok: false,
    reason: "invalid",
    message: formatIssues(issues),
  };
}

/**
 * Parse and validate a raw CV payload string.
 *
 * Never throws. Accepts the current versioned envelope, or a bare legacy
 * `CvData` object (pre-versioning) which is validated and flagged as migrated.
 */
export function parseCvPayload(raw: string | null): CvParseResult {
  try {
    if (raw === null) {
      return { ok: false, reason: "empty", message: "The CV data is empty." };
    }

    // Size gate first, before `trim()` (which copies the whole string) and
    // before `JSON.parse`. An oversized payload costs one comparison, not a
    // walk over a file the import path handed us.
    if (raw.length > MAX_PAYLOAD_CHARS) {
      return {
        ok: false,
        reason: "too-large",
        // KB, not a character count: this string is read by a person choosing
        // a file, and 262144 characters is not a number anyone can act on.
        message: `The CV file is too large (limit ${MAX_PAYLOAD_CHARS / 1024} KB).`,
      };
    }

    if (raw.trim() === "") {
      // Neutral wording: this message reaches users through the import path
      // (`loadCv` maps to a status and writes its own copy), so "no saved CV"
      // would be describing the wrong thing.
      return { ok: false, reason: "empty", message: "The CV data is empty." };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        reason: "corrupt",
        message: "The CV data is not valid JSON.",
      };
    }

    if (!isRecord(parsed)) {
      return {
        ok: false,
        reason: "corrupt",
        message: "The CV data must be a JSON object.",
      };
    }

    // An envelope is identified by a `version` key of *any* type. Testing for a
    // numeric version instead sent `{"version":"2", …}` down the legacy branch,
    // where it failed CvData validation and `loadCv` deleted the key — turning
    // a mixed-version rollback into data loss. A non-numeric version is
    // unresolvable by this build, which is exactly the `unsupported` case: keep
    // the value and stop writing.
    if (Object.hasOwn(parsed, "version")) {
      if (typeof parsed.version !== "number") {
        return {
          ok: false,
          reason: "unsupported-version",
          message:
            "This CV was saved by a version of LynxDev that this build cannot read.",
        };
      }
      // Refuse future versions. A newer build may have moved or reinterpreted
      // fields; best-effort parsing would silently mangle the CV.
      if (parsed.version > CV_STORAGE_VERSION) {
        return {
          ok: false,
          reason: "unsupported-version",
          message: `This CV was saved by a newer version of LynxDev (version ${parsed.version}) and cannot be opened here.`,
        };
      }
      if (parsed.version < CV_STORAGE_VERSION) {
        return {
          ok: false,
          reason: "unsupported-version",
          message: `This CV uses an unsupported version (${parsed.version}).`,
        };
      }

      const env = envelopeSchema.safeParse(parsed);
      if (!env.success) return invalidResult(env.error.issues);

      const dataResult = cvDataSchema.safeParse(env.data.data);
      if (!dataResult.success) return invalidResult(dataResult.error.issues);

      return {
        ok: true,
        data: dataResult.data,
        migrated: false,
        // A hand-edited or truncated timestamp is reported as unknown rather
        // than passed through as if it were a date.
        updatedAt: isIsoTimestamp(env.data.updatedAt)
          ? env.data.updatedAt
          : null,
      };
    }

    // Legacy bare-CvData shape (no versioned envelope).
    const dataResult = cvDataSchema.safeParse(parsed);
    if (!dataResult.success) return invalidResult(dataResult.error.issues);

    return {
      ok: true,
      data: dataResult.data,
      migrated: true,
      updatedAt: null,
    };
  } catch {
    // Absolute last resort: this function must never throw, regardless of
    // input or runtime surprises.
    return {
      ok: false,
      reason: "corrupt",
      message: "The CV data could not be read.",
    };
  }
}
