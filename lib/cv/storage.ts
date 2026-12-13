/**
 * @file
 *
 * SSR-safe localStorage persistence for the CV Builder (plan
 * `30-cv-builder.md` §2 D2/D9, §3).
 *
 * This is a thin, defensive wrapper over the pure CV gate in
 * `./serialize`. It owns exactly two things the gate does not: where the
 * versioned envelope is stored, and how browser storage failures are surfaced
 * to the caller. Everything about parsing, validation, migration and size
 * limits is delegated to `parseCvPayload` / `serializeCv` — this module never
 * calls `JSON.parse` and never inspects CV fields.
 *
 * Every storage function is scoped to a Clerk user id. A CV is PII in the
 * plainest sense (name, email, phone, employers), and `localStorage` is shared
 * by every account that signs in on the same browser. One origin-wide key meant
 * user B loaded user A's CV after A signed out, and B's first edit overwrote it
 * (production review finding S-1). The id is a *required* parameter, not an
 * optional scope: an optional parameter invites a future caller to fall back to
 * the shared key, which is the defect this file closes.
 *
 * Guarantees:
 * - Every function is SSR-safe: when `window`/`localStorage` is unavailable
 *   (server render, blocked storage) it returns a safe default and never
 *   throws.
 * - `saveCv` never throws and reports whether the write actually happened
 *   (`CvSaveResult`), so the UI cannot claim "saved" over a quota/privacy-mode
 *   failure. `clearCv` stays a silent no-op — there is nothing to report.
 *   In-memory editor state still works in every failure case.
 * - A corrupt, invalid, or oversized stored value never crashes the caller.
 *   `loadCv` reports it as `recovered`, quarantines the raw value under that
 *   user's quarantine key when it fits the payload cap (so a parser regression
 *   cannot destroy the only copy), then removes the bad key (best-effort; a
 *   storage error during cleanup is swallowed) so the next load is a clean
 *   `empty`, and the UI can toast once.
 * - A stored value written by a different envelope version is kept, not
 *   cleared: `loadCv` reports `unsupported` with empty data. A newer build's CV
 *   is valid data this build cannot read, and deleting it would turn a rollback
 *   into data loss. A stored `""`/whitespace value is likewise kept and reported
 *   as `empty` — blank is not damage. The caller must pause writes on
 *   `unsupported` so it is not overwritten either.
 * - A legacy bare-object payload is migrated in memory and the migrated
 *   envelope is written back (one-way) so migration happens once.
 * - A pre-scoping CV stored under the old single key is adopted by the first
 *   user to load after this deploy, then removed so the next user cannot see it
 *   (see `loadCv`).
 * - `importCvJson` validates but NEVER writes storage; the caller decides when
 *   to replace the saved CV.
 * - The paper size is a separate key (`CV_PAPER_KEY`), never part of the
 *   envelope: a printing preference must not be able to make a CV unreadable,
 *   and an export made on Letter must not impose a page size on its reader.
 *   It is deliberately *not* per user — it is a device printing preference, not
 *   PII. The template choice (`CV_TEMPLATE_KEY`) follows the same rule: a
 *   reading/layout preference, not document content.
 * - A tiny per-user marker records when the user last downloaded a backup
 *   (production review finding R-1). It is not a CV, never affects `loadCv`,
 *   and `clearCv` deliberately leaves it behind (see `clearCv`).
 * - `exportCvJson` and `buildCvFileName` never touch storage.
 * - No PII is logged.
 */

import {
  MAX_PAYLOAD_CHARS,
  createEmptyCv,
  parseCvPayload,
  serializeCv,
  type CvParseFailure,
} from "./serialize";
import { DEFAULT_PAPER_SIZE, isCvPaperSize, type CvPaperSize } from "./pages";
import {
  DEFAULT_TEMPLATE_ID,
  getCvTemplate,
  type CvTemplateId,
} from "../../config/cv/templates";
import type { CvData } from "../../config/cv/types";

/**
 * Versioned storage namespace (plan §2 D2). Bump only with a migration path.
 *
 * This string is also the exact key the pre-scoping build used for its single
 * shared CV, which is why `loadCv` still looks at it once per user: it is the
 * legacy key during adoption.
 */
export const CV_STORAGE_PREFIX = "lynxdev:cv:v1";

/** The CV envelope for one user. Never the bare prefix — that would be shared. */
export function cvStorageKey(userId: string): string {
  return `${CV_STORAGE_PREFIX}:${userId}`;
}

/**
 * Paper size lives outside the CV envelope on purpose. It is a printing
 * preference, not part of the document: inside the envelope it would need a
 * version bump, and an export made on Letter would carry a page size into
 * someone else's A4 print. Storing it separately also means a stale value here
 * can never make a CV unreadable. Untouched by `clearCv`: it is not PII and
 * clearing a CV should not silently reset the print layout.
 */
export const CV_PAPER_KEY = "lynxdev:cv:paper:v1";

/**
 * Template choice, also outside the CV envelope and also not per user. It is a
 * reading/layout preference like paper size: part of the envelope it would need
 * a version bump, and an export would carry one device's layout to its reader.
 * Untouched by `clearCv` for the same reason as the paper key.
 */
export const CV_TEMPLATE_KEY = "lynxdev:cv:template:v1";

/**
 * One-slot quarantine, per user, of the last payload `loadCv` could not read.
 * It exists so a parser bug destroys no data: the bad value is copied here
 * before the CV key is cleared, which means a later, fixed build can still
 * recover the CV. Only the most recent unrecoverable value is kept — this is a
 * support lever, not a history. Scoped per user for the same reason the CV is:
 * a quarantined CV is still a CV.
 */
export function cvRecoveredKey(userId: string): string {
  return `lynxdev:cv:recovered:v1:${userId}`;
}

/**
 * When this user last downloaded a backup of their CV, per user like everything
 * else here. It is a timestamp, not a CV: it carries no PII, it must never make
 * a CV unreadable, and it exists only so the "no recent backup" nudge knows
 * whether the user already has a copy on disk (see `lib/cv/backup.ts`).
 */
export function cvExportedKey(userId: string): string {
  return `lynxdev:cv:exported:v1:${userId}`;
}

export type CvSaveResult =
  | { ok: true }
  | { ok: false; reason: "unavailable" | "write-failed" };

export type CvLoadStatus =
  | "empty"
  | "loaded"
  | "migrated"
  | "recovered"
  | "unsupported";

export type CvLoadResult = {
  data: CvData;
  status: CvLoadStatus;
  /**
   * The envelope's `updatedAt` for a readable CV, `null` when there is nothing
   * readable (`empty`, `recovered`, `unsupported`) or the stored tag is not a
   * timestamp. `parseCvPayload` already normalises a bad tag to `null`, so this
   * is only ever a value the rest of the app may show or measure — never a
   * string that has to be re-validated at the call site.
   */
  updatedAt: string | null;
};

export type CvImportResult =
  | { ok: true; data: CvData }
  | {
      ok: false;
      /**
       * Why the file was refused, for telemetry (production review M-1). The
       * message is for the user; this is the closed vocabulary a log may hold.
       * Carried through from `parseCvPayload` rather than re-derived, so the
       * two cannot disagree.
       */
      reason: CvParseFailure;
      message: string;
    };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * The last storage object whose access probe succeeded (production review
 * finding P-5).
 *
 * `getStorage` runs on every storage operation — once per 500 ms autosave, plus
 * each load/save of the paper and template preferences — and its probe costs two
 * synchronous `setItem`/`removeItem` calls every time, plus writing and deleting
 * a transient key on the origin. A browser hands back one `Storage` object per
 * origin, so caching by identity means the probe runs once per page load.
 *
 * Identity, not a module-level boolean: the test harness swaps
 * `globalThis.localStorage` between cases, and a boolean would serve the
 * previous case's storage to the next one. A future call site that looks at a
 * second storage object is handled for the same reason.
 *
 * Only success is cached. Caching `null` would keep a user who unblocks storage
 * mid-session broken until they reload, and the failure path is not the hot one.
 */
let probedStorage: StorageLike | null = null;

function getStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    const storage: StorageLike | undefined =
      window.localStorage ??
      (globalThis as unknown as { localStorage?: StorageLike }).localStorage;
    if (!storage) return null;
    if (storage === probedStorage) return storage;
    // Probe access: some privacy modes expose the object but throw on use.
    const probe = "__cv_storage_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    probedStorage = storage;
    return storage;
  } catch {
    return null;
  }
}

function readRaw(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Silent write. Takes the key explicitly: an earlier single-key version let a
 * second feature (paper size) write its value into the CV slot, which is the
 * kind of bug that looks like "my CV turned into a piece of text".
 *
 * Returns whether `setItem` actually succeeded. Never throws: a quota,
 * privacy-mode or blocked-storage error is reported as `false`, because a
 * caller that claims success over a swallowed exception is a lie the user only
 * discovers after closing the tab.
 */
function writeAt(storage: StorageLike, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    // Quota / privacy mode — fail silently but truthfully; in-memory state
    // still works.
    return false;
  }
}

/**
 * Silent remove of one key. Takes the key explicitly so a caller cannot clear
 * the shared or another user's key by accident — the same reason `writeAt`
 * takes one.
 */
function removeRaw(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Read the saved CV for one user from localStorage.
 *
 * - missing key                -> empty (fresh start)
 * - empty/whitespace string    -> empty (kept; blank is not damage, no toast)
 * - valid envelope             -> loaded
 * - legacy bare obj            -> migrated (and the migrated envelope is
 *   persisted back)
 * - corrupt/invalid/too-large  -> recovered (raw value quarantined under that
 *   user's quarantine key when it fits the cap, then the bad key is cleared
 *   best-effort so the toast is a one-time signal, not a loop)
 * - unsupported-version        -> unsupported (key kept untouched; the caller
 *   pauses writes so a rollback cannot erase a newer build's CV)
 */
export function loadCv(userId: string): CvLoadResult {
  const storage = getStorage();
  if (!storage) {
    return { data: createEmptyCv(), status: "empty", updatedAt: null };
  }

  const scopedKey = cvStorageKey(userId);
  let raw = readRaw(storage, scopedKey);

  // One-time adoption of the CV written by the pre-scoping build, which used
  // the bare prefix as a single origin-wide key. It runs only when this user
  // has nothing stored (`null`, not `""` — a blank value is theirs and must not
  // be replaced) and only when the legacy value parses within the cap.
  //
  // The legacy value is copied raw, so `version`/`updatedAt` survive; the
  // normal flow below then handles migration and loaded status exactly as it
  // would for the scoped key. The legacy key is removed only *after* the scoped
  // write succeeded, so a failed write cannot lose the only copy.
  //
  // If the legacy value is invalid, oversized or a newer version, it is left
  // alone and this user starts empty. This build cannot know who that CV
  // belongs to, so deleting or quarantining it under the current user would
  // destroy someone else's data. The accepted consequence: the first user to
  // load after this deploy claims the pre-existing CV and the legacy key is
  // then gone, so the next user cannot. The alternative is showing one person's
  // CV to everyone.
  if (raw === null) {
    const legacyRaw = readRaw(storage, CV_STORAGE_PREFIX);
    if (legacyRaw !== null && legacyRaw.length <= MAX_PAYLOAD_CHARS) {
      const legacy = parseCvPayload(legacyRaw);
      if (legacy.ok && writeAt(storage, scopedKey, legacyRaw)) {
        removeRaw(storage, CV_STORAGE_PREFIX);
        raw = legacyRaw;
      }
    }
  }

  if (raw === null) {
    return { data: createEmptyCv(), status: "empty", updatedAt: null };
  }

  const result = parseCvPayload(raw);

  if (!result.ok) {
    if (result.reason === "empty") {
      // `null` was handled above, so this is `""` or whitespace. There is
      // nothing to recover and nothing worth clearing — report empty, keep it.
      return { data: createEmptyCv(), status: "empty", updatedAt: null };
    }

    if (result.reason === "unsupported-version") {
      // Valid data from an envelope version this build cannot read. Deleting it
      // would turn a rollback into data loss, so the key stays; the caller must
      // pause writes until the user clears it deliberately.
      return { data: createEmptyCv(), status: "unsupported", updatedAt: null };
    }

    // The stored value is unusable. Quarantine the original before clearing it
    // so a parser regression cannot destroy the only copy: the user starts
    // fresh, but a later build (or support) can still read what was here.
    //
    // The quarantine is scoped to this user — it is PII, not a diagnostic
    // shared by the browser.
    //
    // Only values within the payload cap are copied. A too-large value is not
    // worth duplicating — it may be what filled the quota in the first place —
    // and the cap is the one size this module already reasons about everywhere
    // else. The copy is best-effort: `writeAt` cannot throw, and a failed
    // quarantine must not stop the clear that prevents a recovery loop.
    if (raw.length <= MAX_PAYLOAD_CHARS) {
      writeAt(storage, cvRecoveredKey(userId), raw);
    }

    // Clear the bad key so a subsequent load sees a clean "empty" state rather
    // than recovering (and toasting) on every visit. The clear is best-effort;
    // the returned status still signals recovery.
    removeRaw(storage, scopedKey);
    return { data: createEmptyCv(), status: "recovered", updatedAt: null };
  }

  if (result.migrated) {
    // Persist the migrated envelope so migration is one-way. A write failure is
    // silent; the migrated data is still returned for this session.
    //
    // With `MAX_PAYLOAD_CHARS` at 1 MB and the schema maximum at ~786 KB
    // (measured, every section at its limit), this window is unreachable for
    // schema-valid data: the envelope cannot push a valid bare payload over the
    // cap. The check is kept as defence in depth for a future `CV_LIMITS` or cap
    // change — the invariant that keeps it honest is pinned by the schema-max
    // round-trip test in `tests/cv-storage.test.ts`. If it ever does fire, the
    // reasoning is unchanged: writing the over-cap envelope would make the next
    // load classify it `too-large`, take `recovered`, and delete the CV it had
    // just accepted. Skipping the write costs one repeated migration; writing
    // it can cost the CV.
    const migrated = serializeCv(result.data);
    if (migrated.length <= MAX_PAYLOAD_CHARS) {
      writeAt(storage, scopedKey, migrated);
    }
    // A legacy bare object has no tag of its own, so `parseCvPayload` reports
    // `null` here — an unknown edit time, which the nudge treats as "do not
    // nag". The next save stamps a real one.
    return {
      data: result.data,
      status: "migrated",
      updatedAt: result.updatedAt,
    };
  }

  return { data: result.data, status: "loaded", updatedAt: result.updatedAt };
}

/**
 * Persist one user's CV as the versioned envelope. Never throws; reports whether
 * the write happened so the caller can tell the truth in the save indicator.
 *
 * `unavailable` covers both "no storage at all" (SSR) and "storage throws on
 * probe" — from the writer's point of view they are the same: nothing can be
 * stored. `write-failed` means storage was reachable but refused this write
 * (quota full, privacy mode).
 */
export function saveCv(userId: string, data: CvData): CvSaveResult {
  const storage = getStorage();
  if (!storage) return { ok: false, reason: "unavailable" };
  return writeAt(storage, cvStorageKey(userId), serializeCv(data))
    ? { ok: true }
    : { ok: false, reason: "write-failed" };
}

/**
 * Remove this user's saved CV and their recovery quarantine. Never throws.
 *
 * Both keys go: the quarantine exists for parser incidents, not as a place to
 * keep PII after the user asked to delete their CV. The paper preference, the
 * template choice and every other user's keys are deliberately untouched —
 * deleting one CV must not reach across the browser.
 *
 * The export marker is also left untouched, on purpose. It records "the CV that
 * was here got backed up", not the CV itself, and it carries no PII. Dropping it
 * would make the backup nudge reappear for a CV the user just deleted — there is
 * no content to back up (`hasContent` is false), but the marker's absence would
 * still look like the oldest possible backup gap on the next CV they start.
 */
export function clearCv(userId: string): void {
  const storage = getStorage();
  if (!storage) return;
  removeRaw(storage, cvStorageKey(userId));
  removeRaw(storage, cvRecoveredKey(userId));
}

// ---------------------------------------------------------------------------
// Backup marker and cross-tab events
// ---------------------------------------------------------------------------

/**
 * The last time this user downloaded a backup, or `null` when the marker is
 * missing or unreadable.
 *
 * Only a parseable timestamp is returned: this value is compared with
 * `Date.parse` by `shouldSuggestBackup`, and handing back a hand-edited string
 * as if it were an ISO date would make the caller's contract a lie. A bad
 * marker reads as "unknown", which silences the nudge rather than firing it
 * forever.
 */
export function loadCvExportMarker(userId: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  const raw = readRaw(storage, cvExportedKey(userId));
  if (raw === null) return null;
  return Number.isFinite(Date.parse(raw)) ? raw : null;
}

/**
 * Record that the user has a copy of their CV on disk. Never throws.
 *
 * A failed write is silent: the nudge is advisory, not a promise, and a browser
 * that refuses this key is the same browser that refuses the CV write (which the
 * save indicator already reports). There is nothing useful to say about losing
 * a reminder.
 */
export function markCvExported(userId: string, exportedAt: string): void {
  const storage = getStorage();
  if (!storage) return;
  writeAt(storage, cvExportedKey(userId), exportedAt);
}

/**
 * Whether a `storage` event's key means *this user's CV document changed in
 * another tab* (production review finding R-3).
 *
 * `key === null` is `localStorage.clear()`: the CV is gone, so the other tab
 * must stop writing just as it would for a write. Everything else — the paper
 * preference, the export marker, another account's CV — is not this document
 * changing, and pausing writes for it would be a false alarm.
 */
export function isCvStorageEvent(key: string | null, userId: string): boolean {
  return key === null || key === cvStorageKey(userId);
}

/**
 * Serialise a CV to a JSON string for download/export. This does not touch
 * storage.
 */
export function exportCvJson(data: CvData): string {
  return serializeCv(data);
}

/**
 * Validate an imported JSON string without touching storage.
 *
 * Accepts both a versioned envelope and a legacy bare-object payload because
 * `parseCvPayload` accepts both (the migration path). A too-large payload is
 * rejected by the gate before parsing. On failure the current stored CV is left
 * untouched (this function never reads or writes storage).
 */
export function importCvJson(raw: string): CvImportResult {
  const result = parseCvPayload(raw);
  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }
  return { ok: true, data: result.data };
}

// ---------------------------------------------------------------------------
// Export file name
// ---------------------------------------------------------------------------

/** Long enough to identify a person, short enough for every file dialog. */
const FILE_NAME_SLUG_MAX = 40;

/**
 * `cv-jane-doe-2026-12-10.json`. Pure: pass `now` to pin the date in a test.
 *
 * The date is the *local* calendar date. `toISOString().slice(0, 10)` is the
 * UTC date, which is yesterday for anyone editing in the evening in a
 * negative-offset zone — the same trap D7 avoids for CV dates. A file name is
 * cosmetic, but a download dated tomorrow for a CV dated today reads as a bug.
 */
export function buildCvFileName(data: CvData, now: Date = new Date()): string {
  const slug = data.contact.fullName
    .normalize("NFKD")
    // Strip combining marks so "José" slugs to `jose`, not `jose-`.
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, FILE_NAME_SLUG_MAX)
    .replace(/-+$/, "");

  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  return slug ? `cv-${slug}-${stamp}.json` : `cv-${stamp}.json`;
}

// ---------------------------------------------------------------------------
// Paper size preference
// ---------------------------------------------------------------------------

/**
 * The paper size to print with. Never throws; an unreadable, absent or
 * unrecognised value falls back to the default rather than being stored back —
 * writing during a read would create the key on every visit.
 */
export function loadPaperSize(): CvPaperSize {
  const storage = getStorage();
  if (!storage) return DEFAULT_PAPER_SIZE;
  try {
    const raw = storage.getItem(CV_PAPER_KEY);
    return isCvPaperSize(raw) ? raw : DEFAULT_PAPER_SIZE;
  } catch {
    return DEFAULT_PAPER_SIZE;
  }
}

/** Persist the paper size. Never throws (quota / private mode). */
export function savePaperSize(paperSize: CvPaperSize): void {
  const storage = getStorage();
  if (!storage) return;
  writeAt(storage, CV_PAPER_KEY, paperSize);
}

// ---------------------------------------------------------------------------
// Template preference
// ---------------------------------------------------------------------------

/**
 * The template to render with. Never throws; an absent, unreadable or unknown
 * value falls back to the default rather than being stored back — writing
 * during a read would create the key on every visit. Unknown ids are normalised
 * through the registry here, so a removed/renamed preset cannot reach the
 * picker as an option that renders nothing.
 */
export function loadTemplateId(): CvTemplateId {
  const storage = getStorage();
  if (!storage) return DEFAULT_TEMPLATE_ID;
  try {
    const raw = storage.getItem(CV_TEMPLATE_KEY);
    return raw === null ? DEFAULT_TEMPLATE_ID : getCvTemplate(raw).id;
  } catch {
    return DEFAULT_TEMPLATE_ID;
  }
}

/** Persist the template choice. Never throws (quota / private mode). */
export function saveTemplateId(templateId: string): void {
  const storage = getStorage();
  if (!storage) return;
  // Normalise before writing: the picker only offers registry ids today, but a
  // future call site must not be able to persist a value the next load has to
  // correct anyway.
  writeAt(storage, CV_TEMPLATE_KEY, getCvTemplate(templateId).id);
}
