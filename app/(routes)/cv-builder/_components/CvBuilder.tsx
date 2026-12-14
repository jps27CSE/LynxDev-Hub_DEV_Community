"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useUser } from "@clerk/nextjs";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EXAMPLE_CV } from "@/config/cv/example";
import { DEFAULT_TEMPLATE_ID } from "@/config/cv/templates";
import type { CvData } from "@/config/cv/types";
import { shouldSuggestBackup } from "@/lib/cv/backup";
import { hasCvContent, inspectCvSavability } from "@/lib/cv/edit";
import { DEFAULT_PAPER_SIZE, type CvPaperSize } from "@/lib/cv/pages";
import { reviewCv, summarizeFindings } from "@/lib/cv/review";
import { createEmptyCv, MAX_PAYLOAD_CHARS } from "@/lib/cv/serialize";
import {
  buildCvFileName,
  clearCv,
  exportCvJson,
  importCvJson,
  isCvStorageEvent,
  loadCv,
  loadCvExportMarker,
  loadPaperSize,
  loadTemplateId,
  markCvExported,
  saveCv,
  savePaperSize,
  saveTemplateId,
} from "@/lib/cv/storage";
import { reportCvFailure } from "@/lib/cv/telemetry";
import BackupNudge from "./BackupNudge";
import CvEditor from "./CvEditor";
import CvPreview from "./CvPreview";
import CvReviewPanel from "./CvReviewPanel";
import CvToolbar, { type CvSaveState } from "./CvToolbar";
import PrintPortal from "./PrintPortal";
import { findingFocusId } from "@/lib/cv/focus";
import type { CvFinding } from "@/lib/cv/review";

/** Debounce window for the write. Long enough to coalesce typing, short enough
 * that closing the tab mid-sentence loses nothing (the flush handles that, this
 * is the second line of defence). */
const AUTOSAVE_DELAY_MS = 500;

/**
 * Client owner of the CV: one `data` value, one writer, one autosave.
 *
 * Hydration
 * - The first render always uses `createEmptyCv()`. Storage is read in an
 *   effect, never during render, so the server HTML and the first client render
 *   agree — `localStorage` does not exist on the server, and reading it during
 *   render is the classic way this component becomes a hydration error.
 * - The stored CV is per signed-in user (finding S-1). The read waits for
 *   `useUser`: loading under a guessed id would be the shared-key defect again.
 *   Clerk can switch accounts in the same tab without a reload, so the effect is
 *   keyed on the id and resets the in-memory document before loading the next
 *   user's — otherwise A's CV would still be on screen (and under a dirty flag)
 *   when B signs in.
 * - The editor and the preview are replaced by skeletons until that effect has
 *   run. Editing a draft before the stored CV lands would otherwise be
 *   overwritten by the load a frame later.
 *
 * Autosave
 * - `handleChange` and `dispatch` are the only mutation points: together they
 *   update the ref, the state and the dirty flag as one step, so the debounced
 *   write and the flush-on-exit path can never see an older value than the form.
 *   `dispatch` applies an updater to the latest value (so memoized rows cannot
 *   clobber a sibling); `handleChange` replaces the whole document (import,
 *   load example, clear).
 * - 500 ms after the last change, `persist` writes. Validity is checked first:
 *   `saveCv` does not validate but `loadCv` deletes what it cannot parse, so
 *   writing an unsaveable draft (a new experience entry with no start month)
 *   would destroy the saved CV on the next visit. Unsaved reads as an error
 *   state with a visible reason, never as a silent write.
 * - `pagehide` and a hidden `visibilitychange` flush immediately — mobile
 *   browsers background a tab without firing `beforeunload`, and unmount gets
 *   the same treatment for in-app navigation.
 * - Nothing is written before hydration finishes, and nothing is written when
 *   nothing changed: arriving at the page does not count as an edit.
 * - A write the browser refuses (quota, privacy mode) is *reported*, not
 *   swallowed: the indicator says the CV is not saved and the autosave path
 *   toasts once per session. A "Saved" claim over data that disappears on close
 *   is the most damaging lie this screen could tell.
 * - Autosave is paused while a CV from another envelope version occupies
 *   storage (`loadCv` reports `unsupported`). The form still works in memory,
 *   but nothing is written and a visible notice explains why — otherwise the
 *   first keystroke would overwrite the newer CV.
 *
 * Other tabs (production review finding R-3)
 * - `localStorage` is shared by every tab on the origin, and the `storage` event
 *   fires only in the *other* tabs, so this tab learns when one of them wrote
 *   the same CV. There is no merge and no silent adoption: the user is looking
 *   at this document, and swapping it under them is the same surprise as losing
 *   it. Writes stop here instead ("paused"), so the next autosave cannot
 *   overwrite the other tab's version, and the only way forward is a reload,
 *   which re-reads storage and starts from the value both tabs agree on.
 *
 * Backup nudge and "saved at" (production review finding R-1)
 * - The CV exists in this browser and nowhere else, and browsers clear storage
 *   without asking. The next visit then looks exactly like a first visit, so the
 *   warning has to come before the loss: a dismissible prompt offers a JSON
 *   download once the saved CV is more than a day old and the last export is
 *   older than the last edit (`lib/cv/backup.ts`).
 * - `navigator.storage.persist()` is requested once per page load, best-effort
 *   and unannounced: ITP eviction is not preventable, only less likely, so
 *   telling the user their CV is now safe would be a promise the browser never
 *   made.
 * - The indicator shows *when* the last save happened, so a stale copy is
 *   visible instead of reading as "saved" forever.
 *
 * Review
 * - Findings are derived (`useMemo`), never stored as editable state. The page
 *   estimate comes up from `CvPreview` (measured DOM height); until it arrives
 *   the page-count tip is omitted rather than guessed.
 *
 * Export / import
 * - Export builds a Blob from `exportCvJson(data)` in a click handler — no
 *   effect — because a browser decides whether a download happens at the click,
 *   not a frame later. The object URL is revoked in `finally`.
 * - Import is validated before it is applied and applied through
 *   `handleChange`, so it inherits the single-writer path, the autosave debounce
 *   and the write gates. A rejected file never touches the current CV.
 * - Paper size is saved/restored under its own key, outside the CV envelope: a
 *   printing preference must not be able to make a CV unreadable, and an export
 *   must not impose a page size on whoever opens it.
 */
/** What one attempt at writing the CV produced. */
type PersistOutcome =
  | "ok"
  | "invalid"
  | "too-large"
  | "paused"
  | "storage-failed";

/** Maps a write attempt to the indicator state the toolbar renders. */
function saveStateFor(outcome: PersistOutcome): CvSaveState {
  if (outcome === "ok") return "saved";
  if (outcome === "too-large") return "too-large";
  if (outcome === "storage-failed") return "storage-failed";
  // "invalid" and "paused" both mean nothing was written; the indicator shows
  // the paused copy from its own prop, so "error" is only reachable for a
  // malformed value.
  return "error";
}

export default function CvBuilder() {
  const { user, isLoaded: isUserLoaded } = useUser();
  const userId = user?.id ?? null;
  const [templateId, setTemplateId] = useState<string>(DEFAULT_TEMPLATE_ID);
  const [paperSize, setPaperSize] = useState<CvPaperSize>(DEFAULT_PAPER_SIZE);
  const [data, setData] = useState<CvData>(createEmptyCv);
  const [hydrated, setHydrated] = useState(false);
  /**
   * The id whose CV is currently in `data`. Compared against the live id during
   * render so the frame between a user switch and the load effect shows the
   * skeleton, not the previous user's document.
   */
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<CvSaveState>("idle");
  const [estimatedPages, setEstimatedPages] = useState<number | null>(null);
  // True when a CV written by another envelope version is stored but unreadable
  // here. Autosave must stay paused so it is not overwritten.
  const [storageConflict, setStorageConflict] = useState(false);
  /**
   * Another tab wrote this user's CV (R-3). Writes pause here until a reload,
   * because the next autosave would otherwise silently overwrite that version.
   * Separate from `storageConflict`: the document on this screen is readable, so
   * Download stays available.
   */
  const [writesBlocked, setWritesBlocked] = useState(false);
  /** Envelope `updatedAt` of the saved copy, shown as "Saved · <time>". */
  const [savedAt, setSavedAt] = useState<string | null>(null);
  /** Last time the user downloaded a backup, from the export marker (R-1). */
  const [exportedAt, setExportedAt] = useState<string | null>(null);
  /**
   * `Date.now()` sampled in the load effect, never during render: the server and
   * the client read the clock at different moments, and a value derived from it
   * in the render path is the classic hydration mismatch. `null` means "not
   * measured yet", which the nudge treats as "do not show".
   */
  const [nowMs, setNowMs] = useState<number | null>(null);
  /**
   * A parsed import waiting for confirmation. The file has already been read
   * and validated, but nothing has been applied: cancelling must leave the
   * current CV byte-identical, so the toolbar only ever receives the name.
   */
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: CvData;
  } | null>(null);

  const dataRef = useRef<CvData>(data);
  const dirtyRef = useRef(false);
  const hydratedRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflictRef = useRef(false);
  /** Mirrors `writesBlocked` for `persist`/`flush`, which are stable callbacks. */
  const writesBlockedRef = useRef(false);
  /** `navigator.storage.persist()` is asked once per page load, not per effect. */
  const persistRequestedRef = useRef(false);
  /**
   * The signed-in user id, mirrored into a ref so `persist` can stay a stable
   * callback (`[]` deps is what keeps the debounce and the flush closure from
   * being rebuilt on every render) while still writing to the *current* user.
   * `null` means the id is not known yet and no write is allowed.
   */
  const userIdRef = useRef<string | null>(null);
  /**
   * Whether this session has already told the user that storage refused the
   * write. The indicator is truthful but quiet, and this is a data-loss
   * condition, so it gets one toast — not one per keystroke burst.
   */
  const storageFailureToastRef = useRef(false);

  // Read storage for the signed-in user. Keyed on the id, not `[]`: Clerk can
  // sign one account out and another in without a reload, and a mount-only
  // effect would leave user B looking at user A's CV with A's data still under
  // a dirty flag — the same leak, through memory instead of storage.
  useEffect(() => {
    if (!isUserLoaded || !userId) return;

    // Record the owner before anything can write. `persist` reads only this
    // ref, so the write path stays stable while always targeting the live user;
    // while it is `null`, `persist` refuses to write at all.
    userIdRef.current = userId;

    // Drop a pending write from the previous user and reset every per-document
    // flag, so the debounce cannot persist the old `data` under the new key in
    // the moment before this effect's new data lands.
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    dirtyRef.current = false;
    conflictRef.current = false;
    writesBlockedRef.current = false;
    hydratedRef.current = false;
    setHydrated(false);
    setLoadedUserId(null);
    setStorageConflict(false);
    setWritesBlocked(false);
    setSaveState("idle");
    setEstimatedPages(null);
    setSavedAt(null);
    setExportedAt(null);
    setNowMs(null);

    // R-1: ask the browser to treat this origin's storage as persistent. ITP
    // eviction is not preventable by script, only made less likely, so this is
    // fire-and-forget: no UI claim about the result, no toast, and nothing on
    // the render path waits for it. A rejected promise (Safari denies it in some
    // modes) is the same as no answer, which is why it is swallowed.
    if (!persistRequestedRef.current) {
      persistRequestedRef.current = true;
      const storageManager = navigator.storage;
      if (storageManager && typeof storageManager.persist === "function") {
        void storageManager.persist().catch(() => {});
      }
    }

    // `loadCv` never throws; a corrupt value comes back as `recovered` with an
    // empty CV, so the user gets a fresh start and one toast rather than a
    // crash loop. It also adopts a pre-scoping CV for the first user to load
    // (see `lib/cv/storage.ts`).
    const result = loadCv(userId);
    dataRef.current = result.data;
    hydratedRef.current = true;
    setData(result.data);
    // The saved-at time travels with the load rather than being read from the
    // envelope here: `loadCv` already normalised a bad tag to `null`, and a
    // second reader would be a second definition of "usable timestamp".
    setSavedAt(result.updatedAt);
    // Whether this CV was ever downloaded. Read here, not in `handleExport`,
    // because the answer only changes on load/user switch/export.
    setExportedAt(loadCvExportMarker(userId));
    // Sampled once, in an effect (never during render), so the nudge's clock
    // cannot disagree between the server and the client.
    setNowMs(Date.now());
    // Paper size and template choice are preferences, not part of the CV, so
    // they live under their own keys and are restored here rather than in
    // `useState`: the server and the first client render must both use the
    // defaults, or the markup disagrees (hydration).
    setPaperSize(loadPaperSize());
    setTemplateId(loadTemplateId());
    setHydrated(true);
    setLoadedUserId(userId);

    if (result.status === "recovered") {
      // M-1: a stored CV was deleted. This is the signal that turns a parser
      // regression from "users are quiet" into a count.
      reportCvFailure({ event: "cv.load", reason: "recovered" });
      // The toaster is already mounted in `app/provider.tsx`; this is the same
      // `toast` the rest of the app uses.
      toast.error("Could not read the CV saved for your account", {
        description:
          "The stored copy was damaged, so it has been removed. Start again or load the example.",
      });
    } else if (result.status === "unsupported") {
      reportCvFailure({ event: "cv.load", reason: "unsupported" });
      // Not damage: a newer build's CV this one cannot read. Keep it and pause
      // writes — returning empty data with autosave on would destroy it on the
      // first keystroke.
      conflictRef.current = true;
      setStorageConflict(true);
      toast.info("A CV from a newer version of LynxDev is saved here", {
        description:
          "It has been left in place and saving is paused so it is not overwritten. Clear the CV to start over.",
      });
    }
  }, [isUserLoaded, userId]);

  // Cross-tab guard (R-3). The `storage` event fires in every *other* tab of the
  // same origin — which is exactly the information this tab was missing — and
  // never for this tab's own writes, so an ordinary autosave cannot pause
  // itself. `isCvStorageEvent` matches only this user's CV key (and
  // `localStorage.clear()`, reported as `key === null`); the paper preference,
  // the export marker and another account's CV are not this document changing.
  useEffect(() => {
    if (!userId) return;

    const onStorage = (event: StorageEvent) => {
      if (!isCvStorageEvent(event.key, userId)) return;

      // Drop a pending write before pausing. The debounce was armed before the
      // other tab's value arrived and would otherwise fire 500 ms later over
      // it — the exact overwrite this guard exists to prevent.
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      writesBlockedRef.current = true;
      setWritesBlocked(true);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId]);

  /**
   * Single write path. Returns *why* it did not write, because "invalid",
   * "too large" and "storage refused it" need different words on screen — and
   * the first two have something the user can go and fix, while the last one is
   * a browser condition whose only escape is a backup.
   */
  const persist = useCallback((next: CvData): PersistOutcome => {
    // No id means the only fallback would be a shared key — the cross-user leak
    // this scope closed. Refuse to write rather than guess whose CV this is.
    const owner = userIdRef.current;
    if (!owner) return "paused";
    // While another build's CV is stored, any write would destroy it. This is
    // the last line of defence; the autosave and flush paths also skip.
    if (conflictRef.current) return "paused";
    // Another tab wrote this CV (R-3). Writing now would make the *other* tab's
    // version the one that silently disappears, so this tab stops instead. The
    // user resolves it with a reload.
    if (writesBlockedRef.current) return "paused";
    const savability = inspectCvSavability(next);
    if (!savability.ok) {
      // Reported from the single write path rather than beside each toast, so
      // autosave, `flush` and any future caller are covered by one call. The
      // reporter dedupes, so a repeated failure is one count per page load.
      reportCvFailure({ event: "cv.save", reason: savability.reason });
      return savability.reason;
    }
    const result = saveCv(owner, next);
    if (!result.ok) {
      // Storage refused the write: full, blocked, or a privacy mode. The user
      // sees the toast/indicator; this is what makes the rate of it visible.
      reportCvFailure({ event: "cv.save", reason: "storage-failed" });
      return "storage-failed";
    }
    return "ok";
  }, []);

  /** Clear the pending timer and write whatever the form currently holds. */
  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!hydratedRef.current || !dirtyRef.current) return;

    // Writes are paused during a version conflict; flushing would only flip the
    // indicator to a misleading "fix the dates" error.
    if (conflictRef.current) return;
    // Same for the cross-tab guard: the pending write was already dropped when
    // the other tab's event arrived, and a flush here would recreate it.
    if (writesBlockedRef.current) return;

    const written = persist(dataRef.current);
    // The timestamp is taken after a confirmed write, and only then: a failed
    // write must not make the CV look freshly saved. On unmount this is skipped
    // (see `mountedRef`).
    if (written === "ok" && mountedRef.current) {
      setSavedAt(new Date().toISOString());
    }
    // On unmount this is skipped (see `mountedRef`), but on a hidden
    // `visibilitychange` the tab comes back — leaving "Saving…" on screen
    // forever would be the visible result of flushing the timer away.
    if (mountedRef.current) setSaveState(saveStateFor(written));
  }, [persist]);

  // Declared before the listener effect so its cleanup runs first and the
  // flush-on-unmount below knows not to touch state.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !dirtyRef.current) return;
    // Saving is paused while another build's CV occupies storage.
    if (conflictRef.current) return;
    // ...and while another tab owns the newer copy (R-3).
    if (writesBlockedRef.current) return;

    setSaveState("saving");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const outcome = persist(data);
      // Only a confirmed write stamps the time; `persist` reports the browser's
      // answer, so "Saved · 14:03" cannot cover a refused write.
      if (outcome === "ok") setSavedAt(new Date().toISOString());
      setSaveState(saveStateFor(outcome));
      // This is the path where a toast can actually be seen, so it is the one
      // that warns. `flush` runs on pagehide/unmount, where a toast is pointless
      // or immediately destroyed — it only updates the indicator. Once per
      // session: a failed write repeats on every burst, and an error toast per
      // 500 ms would read as a malfunction.
      if (outcome === "storage-failed" && !storageFailureToastRef.current) {
        storageFailureToastRef.current = true;
        toast.error("This browser refused to save your CV", {
          description:
            "Storage is full or blocked. Your edits are still in this tab, but they will be lost if you close it — download a backup from the toolbar.",
        });
      }
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [data, hydrated, persist]);

  // Flush on the two ways a tab goes away without unmounting, plus unmount.
  useEffect(() => {
    const onPageHide = () => flush();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flush();
    };
  }, [flush]);

  const handleChange = useCallback((next: CvData) => {
    dataRef.current = next;
    dirtyRef.current = true;
    setData(next);
  }, []);

  /**
   * Apply a function to the latest CV. Stable identity so memoized rows do not
   * re-render, and `dataRef` (not a captured prop) so a row that has not
   * re-rendered still applies its patch to the current document.
   *
   * This exists because memoized rows and value-passing handlers are a silent
   * data-loss bug together: a row that skips its render keeps the old root
   * `CvData` in its closures, so editing section B after typing in section A
   * would apply B's patch to a stale document and discard A's edit. Passing an
   * updater instead means the patch is computed from `dataRef.current` at the
   * moment it runs — the same reasoning as a functional `setState` updater.
   *
   * Absolute writes (import, load example, clear) still go through
   * `handleChange`: they replace the whole document, not patch a field.
   */
  const dispatch = useCallback((updater: (current: CvData) => CvData) => {
    const current = dataRef.current;
    const next = updater(current);
    if (next === current) return;
    dataRef.current = next;
    dirtyRef.current = true;
    setData(next);
  }, []);

  /**
   * Stable so `CvPreview`'s measurement effect does not re-run (and re-measure)
   * because the callback prop changed identity.
   */
  const handlePageEstimate = useCallback((pages: number | null) => {
    setEstimatedPages(pages);
  }, []);

  const handleLoadExample = useCallback(() => {
    // Clone: `EXAMPLE_CV` is a module constant shared by the review engine's
    // fixtures and the renderer, so the editor must never hold the original.
    const example = structuredClone(EXAMPLE_CV);
    dataRef.current = example;
    dirtyRef.current = true;
    setData(example);
  }, []);

  const handleClear = useCallback(() => {
    // Drop the pending write first, or the debounce would resurrect the CV a
    // moment after the user deleted it.
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const empty = createEmptyCv();
    dataRef.current = empty;
    dirtyRef.current = false;
    // Clear is the explicit, confirmed destructive action: it also removes a
    // newer build's CV and lifts the write pause so saving resumes. It clears
    // only this user's CV and quarantine — never the paper preference or
    // another account's keys.
    conflictRef.current = false;
    // The cross-tab guard is lifted too: this Clear removed the other tab's
    // copy from storage, so there is nothing left to protect, and leaving the
    // guard up would strand the user's fresh CV until a reload that would
    // drop it. Mirrors the version-conflict lift above.
    writesBlockedRef.current = false;
    const owner = userIdRef.current;
    if (owner) clearCv(owner);
    setData(empty);
    setStorageConflict(false);
    setWritesBlocked(false);
    setSaveState("idle");
    // The saved copy is gone, so there is no save time to show. The export
    // marker stays: it records a download that happened, not this document.
    setSavedAt(null);
  }, []);

  const handlePaperSizeChange = useCallback((next: CvPaperSize) => {
    // Written immediately, not debounced: it is a one-value preference, not the
    // document, and a reload right after switching should keep the choice.
    savePaperSize(next);
    setPaperSize(next);
  }, []);

  const handleTemplateChange = useCallback((next: string) => {
    // Same rule as paper size: a preference written immediately, not as part of
    // the debounced document, so a reload keeps the layout the user picked.
    saveTemplateId(next);
    setTemplateId(next);
  }, []);

  /**
   * Download the current CV as JSON. The only backup the app offers — the CV
   * itself exists in this browser's localStorage and nowhere else.
   */
  const handleExport = useCallback(() => {
    // A backup must be restorable *by this build*, or it is not a backup. The
    // first version exported whatever was on screen, including a draft the
    // parser rejects, so the app handed out files it then refused to import.
    const savability = inspectCvSavability(data);
    if (!savability.ok) {
      toast.error("This CV cannot be exported yet", {
        description: `${savability.message} A backup taken now would not load back, so nothing was downloaded.`,
      });
      return;
    }

    const blob = new Blob([exportCvJson(data)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = buildCvFileName(data);
      link.rel = "noopener";
      link.click();
    } finally {
      // Revoked on a later task, not in `finally`'s same task: Firefox can drop
      // a blob download whose URL is gone before it resolved. One second is
      // invisible to the user and keeps a few KB alive briefly.
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    }

    // R-1: remember that this CV was downloaded, so the backup nudge stays quiet
    // until the next edit. The marker records the *click*: a browser reports
    // nothing about whether a download completed, and `link.click()` is
    // fire-and-forget, so this is the only signal available. It is advisory — if
    // the download was blocked, the nudge stays hidden and the CV is still on
    // screen to export again.
    const exportedAt = new Date().toISOString();
    const owner = userIdRef.current;
    if (owner) markCvExported(owner, exportedAt);
    setExportedAt(exportedAt);
  }, [data]);

  /** Read and validate a picked file. Applies nothing until confirmed. */
  const handleImportFile = useCallback(async (file: File) => {
    // `file.size` is bytes, and UTF-8 never encodes a character in fewer bytes
    // than the string's code-unit count, so a file under the byte cap can never
    // exceed the character cap inside `importCvJson`. This check can therefore
    // only refuse early — it never lets an over-limit payload reach the parser.
    if (file.size > MAX_PAYLOAD_CHARS) {
      reportCvFailure({ event: "cv.import", reason: "too-large" });
      toast.error("That file is too large", {
        description: `The limit is ${MAX_PAYLOAD_CHARS / 1024} KB.`,
      });
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      toast.error("Could not read that file", {
        description:
          "Try picking it again, or download a fresh copy of your CV.",
      });
      return;
    }

    const result = importCvJson(text);
    if (!result.ok) {
      // The reason, not the message: which check refused the file is the
      // operational question; the field-level sentence is for the user.
      reportCvFailure({ event: "cv.import", reason: result.reason });
      // `message` names the field and the expectation, never the file's
      // contents, so it is safe to show. Current data is untouched — nothing
      // was applied.
      toast.error("That file is not a valid CV", {
        description: result.message,
      });
      return;
    }

    setPendingImport({ fileName: file.name, data: result.data });
  }, []);

  const handleConfirmImport = useCallback(() => {
    if (!pendingImport) return;
    // Same path as any other edit: ref, dirty flag and state together, so
    // autosave writes it 500 ms later and a tab close flushes it. Calling
    // `saveCv` directly here would bypass the conflict and validity gates.
    handleChange(pendingImport.data);
    setPendingImport(null);
    // No save promise here: the write happens on the 500 ms debounce and the
    // indicator owns that claim. Saying "saved" before storage has accepted it
    // is the optimistic wording the review flagged.
    toast.success("CV imported", {
      description: `${pendingImport.fileName} is now in the editor.`,
    });
  }, [pendingImport, handleChange]);

  const handleCancelImport = useCallback(() => {
    setPendingImport(null);
  }, []);

  const handlePrint = useCallback(() => {
    // The print portal always renders the current state, so no flush needed
    // before printing — the document in #cv-print-root is already up to date.
    window.print();
  }, []);

  /**
   * The editor reads live `data` so typing never lags. The preview and the
   * review panel can afford to trail by a frame, so they read the deferred
   * value: while the user is mid-keystroke React keeps the previous document
   * for the expensive render (the CV document, the review engine) and catches
   * up when the browser is idle. This is `useDeferredValue`, not
   * `startTransition`, because the keystroke itself must stay synchronous.
   */
  const deferredData = useDeferredValue(data);

  const findings = useMemo(
    () =>
      reviewCv(deferredData, estimatedPages ? { estimatedPages } : undefined),
    [deferredData, estimatedPages],
  );
  const summary = useMemo(() => summarizeFindings(findings), [findings]);

  const handleFocusFinding = useCallback((finding: CvFinding) => {
    const id = findingFocusId(finding);
    if (id) {
      const el = document.getElementById(id);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: "center" });
        return;
      }
    }
    // Layout finding (or a stale/missing target): bring the preview into view.
    const preview = document.getElementById("cv-preview");
    if (preview) {
      preview.scrollIntoView({ block: "center" });
    }
  }, []);

  // The builder is only meaningful once we know which user's CV to load. This
  // state should be unreachable (the route is protected by `proxy.ts`), but an
  // honest message beats a blank skeleton that never resolves.
  if (isUserLoaded && !userId) {
    return (
      <Alert className="border-border/60 bg-card">
        <AlertTitle>Sign in to build your CV</AlertTitle>
        <AlertDescription>
          Your CV is saved in this browser under your account, so the builder
          needs to know who you are before it can show or save one. Sign in and
          reload this page.
        </AlertDescription>
      </Alert>
    );
  }

  // `hydrated` alone is not enough: after a user switch the old document is
  // still in state for one render, and showing it under the new account is the
  // leak this scoping is about. Only treat the data as ready when it belongs to
  // the current id.
  const ready = hydrated && userId !== null && loadedUserId === userId;
  const hasContent = ready && hasCvContent(data);

  /**
   * The backup nudge (R-1). `nowMs` is state sampled in the load effect, so
   * nothing here reads the clock during render. The rule itself is pure and
   * tested in `tests/cv-backup.test.ts`.
   *
   * The two pause states suppress it on purpose: the prompt's only action is
   * Download, and with a version conflict the screen holds no readable CV while
   * with a cross-tab conflict the saved copy belongs to the other tab — asking
   * someone to back up a document that is not the one they will keep is worse
   * than staying quiet.
   */
  const suggestBackup =
    ready &&
    !storageConflict &&
    !writesBlocked &&
    nowMs !== null &&
    shouldSuggestBackup({
      hasContent,
      updatedAt: savedAt,
      exportedAt,
      nowMs,
    });

  return (
    <div className="space-y-4 sm:space-y-6">
      <CvToolbar
        templateId={templateId}
        onTemplateChange={handleTemplateChange}
        paperSize={paperSize}
        onPaperSizeChange={handlePaperSizeChange}
        onPrint={handlePrint}
        onExport={handleExport}
        onImportFile={handleImportFile}
        pendingImportName={pendingImport?.fileName ?? null}
        onConfirmImport={handleConfirmImport}
        onCancelImport={handleCancelImport}
        onLoadExample={handleLoadExample}
        onClear={handleClear}
        saveState={saveState}
        hydrated={ready}
        savingPaused={storageConflict}
        writesBlocked={writesBlocked}
        savedAt={savedAt}
        hasContent={hasContent}
      />

      {ready ? (
        <>
          {storageConflict ? <StorageConflictNotice /> : null}
          {/*
           * Suppressed while a version conflict is showing: that notice already
           * says saving is paused and Download is unavailable, and this one says
           * Download still works. Two notices contradicting each other is worse
           * than the one the user can act on.
           */}
          {writesBlocked && !storageConflict ? <OtherTabNotice /> : null}
          {suggestBackup ? <BackupNudge onDownload={handleExport} /> : null}
          {/*
           * Two columns, one scroller. `lg:items-start` is what gives the
           * preview something to travel within: stretched, its box would equal
           * the row and `sticky` would have nowhere to move.
           */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,600px)]">
            <div className="min-w-0 space-y-4">
              <CvReviewPanel
                findings={findings}
                summary={summary}
                onFocus={handleFocusFinding}
              />
              <CvEditor data={data} dispatch={dispatch} />
            </div>

            <CvPreview
              data={deferredData}
              templateId={templateId}
              paperSize={paperSize}
              onPageEstimate={handlePageEstimate}
            />
          </div>
        </>
      ) : (
        <BuilderSkeleton />
      )}

      {/*
       * Print copy stays on live `data`, not `deferredData`. Rendering the
       * hidden document costs ~1–15 ms versus the editor's hundreds, and a
       * deferred value could print a stale document if the user hits Ctrl+P
       * immediately after typing — correctness beats that cost.
       */}
      <PrintPortal data={data} templateId={templateId} paperSize={paperSize} />
    </div>
  );
}

/**
 * Shown while a CV from another envelope version occupies storage. Saving is
 * paused in this state, so the notice is the only place that explains why edits
 * are not being written — and how to get out (Clear, the confirmed destructive
 * path).
 */
function StorageConflictNotice() {
  return (
    <Alert className="border-amber-500/40 bg-amber-500/10">
      <AlertTriangle className="text-amber-600 dark:text-amber-400" />
      <AlertTitle>Newer CV saved in this browser</AlertTitle>
      <AlertDescription>
        <p>
          A CV saved by a newer version of LynxDev is stored in this browser.
          This version cannot read it, so the form below starts empty and saving
          is paused so the newer copy is not overwritten. To start over, use
          Clear (with the confirmation) — that deletes the newer copy from this
          browser.
        </p>
        <p className="mt-2">
          Import is disabled too: a file loaded now could not be saved. Clear
          first if you would rather start from a backup you downloaded earlier.
        </p>
        <p className="mt-2">
          Download is disabled as well. It exports what is on screen, and in
          this state the screen is empty — the newer CV cannot be read by this
          build, so there is nothing it could put in the file. Copying it out
          requires a build that can read it.
        </p>
      </AlertDescription>
    </Alert>
  );
}

/**
 * Shown when a `storage` event says another tab wrote this CV (R-3).
 *
 * Saving is paused here so the tab the user is *not* looking at does not get
 * overwritten. Reload is the only way forward, and deliberately not automatic:
 * this screen is the version the user can see, so replacing it without a click
 * would be the same surprise as losing it. Import is disabled because a file
 * applied now could not be saved until the reload; Download is not, because the
 * CV on this screen is readable and a copy of it is exactly what someone with
 * two diverged documents may need.
 */
function OtherTabNotice() {
  return (
    <Alert className="border-amber-500/40 bg-amber-500/10">
      <AlertTriangle className="text-amber-600 dark:text-amber-400" />
      <AlertTitle>This CV changed in another tab</AlertTitle>
      <AlertDescription>
        <p>
          This CV was changed in another tab. Saving is paused here so that
          version is not overwritten — reload to continue.
        </p>
        <p className="mt-2">
          Download still works if you need a copy of this screen. Import is
          disabled until you reload.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => window.location.reload()}
        >
          Reload
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** Matches the real layout closely enough that hydration does not jump. */
function BuilderSkeleton() {
  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,600px)]"
      aria-hidden
    >
      <div className="space-y-4">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-border/60 bg-card p-4 sm:p-5"
          >
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-64 max-w-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4">
        <Skeleton className="h-[420px] w-full" />
      </div>
    </div>
  );
}
