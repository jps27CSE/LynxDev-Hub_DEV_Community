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
 * - `saveCv` and `clearCv` fail silently (quota / privacy mode), matching the
 *   `lib/roadmap-progress.ts` pattern. In-memory editor state still works.
 * - A corrupt, invalid, or oversized stored value never crashes the caller.
 *   `loadCv` reports it as `recovered`, removes the bad key (best-effort; a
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
 * - No PII is logged.
 */

import { createEmptyCv, parseCvPayload, serializeCv } from "./serialize";
import type { CvData } from "../../config/cv/types";

/** Versioned storage key (plan §2 D2). Bump only with a migration path. */
export const CV_STORAGE_KEY = "lynxdev:cv:v1";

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

function writeRaw(storage: StorageLike, value: string): void {
  try {
    storage.setItem(CV_STORAGE_KEY, value);
  } catch {
    // Quota / privacy mode — fail silently; in-memory state still works.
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
 * - corrupt/invalid/too-large  -> recovered (bad key cleared best-effort so the
 *   toast is a one-time signal, not a loop)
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

    // The stored value is unusable. Clear it so a subsequent load sees a clean
    // "empty" state rather than recovering (and toasting) on every visit. The
    // clear is best-effort; the returned status still signals recovery.
    removeRaw(storage);
    return { data: createEmptyCv(), status: "recovered" };
  }

  if (result.migrated) {
    // Persist the migrated envelope so migration is one-way. A write failure is
    // silent; the migrated data is still returned for this session.
    writeRaw(storage, serializeCv(result.data));
    return { data: result.data, status: "migrated" };
  }

  return { data: result.data, status: "loaded" };
}

/** Persist a CV as the versioned envelope. Never throws. */
export function saveCv(data: CvData): void {
  const storage = getStorage();
  if (!storage) return;
  writeRaw(storage, serializeCv(data));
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
