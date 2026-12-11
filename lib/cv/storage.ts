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
 * Guarantees:
 * - Every function is SSR-safe: when `window`/`localStorage` is unavailable
 *   (server render, blocked storage) it returns a safe default and never
 *   throws.
 * - `saveCv` never throws and reports whether the write actually happened
 *   (`CvSaveResult`), so the UI cannot claim "saved" over a quota/privacy-mode
 *   failure. `clearCv` stays a silent no-op — there is nothing to report.
 *   In-memory editor state still works in every failure case.
 * - A corrupt, invalid, or oversized stored value never crashes the caller.
 *   `loadCv` reports it as `recovered`, quarantines the raw value under
 *   `CV_RECOVERED_KEY` when it fits the payload cap (so a parser regression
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
 * - `importCvJson` validates but NEVER writes storage; the caller decides when
 *   to replace the saved CV.
 * - The paper size is a separate key (`CV_PAPER_KEY`), never part of the
 *   envelope: a printing preference must not be able to make a CV unreadable,
 *   and an export made on Letter must not impose a page size on its reader.
 * - `exportCvJson` and `buildCvFileName` never touch storage.
 * - No PII is logged.
 */

import {
  MAX_PAYLOAD_CHARS,
  createEmptyCv,
  parseCvPayload,
  serializeCv,
} from "./serialize";
import { DEFAULT_PAPER_SIZE, isCvPaperSize, type CvPaperSize } from "./pages";
import type { CvData } from "../../config/cv/types";

/** Versioned storage key (plan §2 D2). Bump only with a migration path. */
export const CV_STORAGE_KEY = "lynxdev:cv:v1";

/**
 * Paper size lives outside the CV envelope on purpose. It is a printing
 * preference, not part of the document: inside the envelope it would need a
 * version bump, and an export made on Letter would carry a page size into
 * someone else's A4 print. Storing it separately also means a stale value here
 * can never make a CV unreadable.
 */
export const CV_PAPER_KEY = "lynxdev:cv:paper:v1";

/**
 * One-slot quarantine of the last payload `loadCv` could not read. It exists so
 * a parser bug destroys no data: the bad value is copied here before the CV key
 * is cleared, which means a later, fixed build can still recover the CV. Only
 * the most recent unrecoverable value is kept — this is a support lever, not a
 * history — and nothing reads or deletes it automatically.
 */
export const CV_RECOVERED_KEY = "lynxdev:cv:recovered:v1";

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
};

export type CvImportResult =
  | { ok: true; data: CvData }
  | { ok: false; message: string };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function getStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    const storage: StorageLike | undefined =
      window.localStorage ??
      (globalThis as unknown as { localStorage?: StorageLike }).localStorage;
    if (!storage) return null;
    // Probe access: some privacy modes expose the object but throw on use.
    const probe = "__cv_storage_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function readRaw(storage: StorageLike): string | null {
  try {
    return storage.getItem(CV_STORAGE_KEY);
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

function removeRaw(storage: StorageLike): void {
  try {
    storage.removeItem(CV_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Read the saved CV from localStorage.
 *
 * - missing key                -> empty (fresh start)
 * - empty/whitespace string    -> empty (kept; blank is not damage, no toast)
 * - valid envelope             -> loaded
 * - legacy bare obj            -> migrated (and the migrated envelope is
 *   persisted back)
 * - corrupt/invalid/too-large  -> recovered (raw value quarantined under
 *   `CV_RECOVERED_KEY` when it fits the cap, then the bad key is cleared
 *   best-effort so the toast is a one-time signal, not a loop)
 * - unsupported-version        -> unsupported (key kept untouched; the caller
 *   pauses writes so a rollback cannot erase a newer build's CV)
 */
export function loadCv(): CvLoadResult {
  const storage = getStorage();
  if (!storage) return { data: createEmptyCv(), status: "empty" };

  const raw = readRaw(storage);
  if (raw === null) return { data: createEmptyCv(), status: "empty" };

  const result = parseCvPayload(raw);

  if (!result.ok) {
    if (result.reason === "empty") {
      // `null` was handled above, so this is `""` or whitespace. There is
      // nothing to recover and nothing worth clearing — report empty, keep it.
      return { data: createEmptyCv(), status: "empty" };
    }

    if (result.reason === "unsupported-version") {
      // Valid data from an envelope version this build cannot read. Deleting it
      // would turn a rollback into data loss, so the key stays; the caller must
      // pause writes until the user clears it deliberately.
      return { data: createEmptyCv(), status: "unsupported" };
    }

    // The stored value is unusable. Quarantine the original before clearing it
    // so a parser regression cannot destroy the only copy: the user starts
    // fresh, but a later build (or support) can still read what was here.
    //
    // Only values within the payload cap are copied. A too-large value is not
    // worth duplicating — it may be what filled the quota in the first place —
    // and the cap is the one size this module already reasons about everywhere
    // else. The copy is best-effort: `writeAt` cannot throw, and a failed
    // quarantine must not stop the clear that prevents a recovery loop.
    if (raw.length <= MAX_PAYLOAD_CHARS) {
      writeAt(storage, CV_RECOVERED_KEY, raw);
    }

    // Clear the bad key so a subsequent load sees a clean "empty" state rather
    // than recovering (and toasting) on every visit. The clear is best-effort;
    // the returned status still signals recovery.
    removeRaw(storage);
    return { data: createEmptyCv(), status: "recovered" };
  }

  if (result.migrated) {
    // Persist the migrated envelope so migration is one-way. A write failure is
    // silent; the migrated data is still returned for this session.
    //
    // The length check is not paranoia: a bare legacy payload may sit within
    // the cap, while the envelope adds ~55 characters around it. Writing that
    // over-cap value would make the *next* load classify it `too-large`, take
    // the `recovered` branch and delete the CV it had just accepted. Skipping
    // the write costs one repeated migration; performing it can cost the CV.
    const migrated = serializeCv(result.data);
    if (migrated.length <= MAX_PAYLOAD_CHARS) {
      writeAt(storage, CV_STORAGE_KEY, migrated);
    }
    return { data: result.data, status: "migrated" };
  }

  return { data: result.data, status: "loaded" };
}

/**
 * Persist a CV as the versioned envelope. Never throws; reports whether the
 * write happened so the caller can tell the truth in the save indicator.
 *
 * `unavailable` covers both "no storage at all" (SSR) and "storage throws on
 * probe" — from the writer's point of view they are the same: nothing can be
 * stored. `write-failed` means storage was reachable but refused this write
 * (quota full, privacy mode).
 */
export function saveCv(data: CvData): CvSaveResult {
  const storage = getStorage();
  if (!storage) return { ok: false, reason: "unavailable" };
  return writeAt(storage, CV_STORAGE_KEY, serializeCv(data))
    ? { ok: true }
    : { ok: false, reason: "write-failed" };
}

/** Remove the saved CV. Never throws. */
export function clearCv(): void {
  const storage = getStorage();
  if (!storage) return;
  removeRaw(storage);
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
    return { ok: false, message: result.message };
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
