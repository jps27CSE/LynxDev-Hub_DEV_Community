"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { CvDocument } from "@/components/cv/CvDocument";
import { Skeleton } from "@/components/ui/skeleton";
import { EXAMPLE_CV } from "@/config/cv/example";
import { DEFAULT_TEMPLATE_ID } from "@/config/cv/templates";
import { hasCvContent, isCvSavable } from "@/lib/cv/edit";
import { createEmptyCv } from "@/lib/cv/serialize";
import { clearCv, loadCv, saveCv } from "@/lib/cv/storage";
import type { CvData } from "@/config/cv/types";
import CvEditor from "./CvEditor";
import CvToolbar, { type CvSaveState } from "./CvToolbar";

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
 * - The editor and the preview are replaced by skeletons until that effect has
 *   run. Editing a draft before the stored CV lands would otherwise be
 *   overwritten by the load a frame later.
 *
 * Autosave
 * - `handleChange` is the only mutation point: it updates the ref, the state
 *   and the dirty flag together, so the debounced write and the flush-on-exit
 *   path can never see an older value than the form.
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
 *
 * Not here yet: JSON export/import, reset-to-file, print, the review panel.
 * Those are Tasks 5–7 and slot into `CvToolbar` / new components.
 */
export default function CvBuilder() {
  const [templateId, setTemplateId] = useState<string>(DEFAULT_TEMPLATE_ID);
  const [data, setData] = useState<CvData>(createEmptyCv);
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<CvSaveState>("idle");

  const dataRef = useRef<CvData>(data);
  const dirtyRef = useRef(false);
  const hydratedRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Read storage once, after mount. `loadCv` never throws; a corrupt value
  // comes back as `recovered` with an empty CV, so the user gets a fresh start
  // and one toast rather than a crash loop.
  useEffect(() => {
    const result = loadCv();
    dataRef.current = result.data;
    hydratedRef.current = true;
    setData(result.data);
    setHydrated(true);

    if (result.status === "recovered") {
      // The toaster is already mounted in `app/provider.tsx`; this is the same
      // `toast` the rest of the app uses.
      toast.error("Could not read the CV saved in this browser", {
        description:
          "The stored copy was damaged, so it has been removed. Start again or load the example.",
      });
    }
  }, []);

  /** Single write path. Returns whether the write was allowed, not the state. */
  const persist = useCallback((next: CvData) => {
    if (!isCvSavable(next)) return false;
    saveCv(next);
    return true;
  }, []);

  /** Clear the pending timer and write whatever the form currently holds. */
  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!hydratedRef.current || !dirtyRef.current) return;

    const written = persist(dataRef.current);
    // On unmount this is skipped (see `mountedRef`), but on a hidden
    // `visibilitychange` the tab comes back — leaving "Saving…" on screen
    // forever would be the visible result of flushing the timer away.
    if (mountedRef.current) setSaveState(written ? "saved" : "error");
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

    setSaveState("saving");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setSaveState(persist(data) ? "saved" : "error");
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
    clearCv();
    setData(empty);
    setSaveState("idle");
  }, []);

  return (
    <div className="space-y-4 sm:space-y-6">
      <CvToolbar
        templateId={templateId}
        onTemplateChange={setTemplateId}
        onLoadExample={handleLoadExample}
        onClear={handleClear}
        saveState={saveState}
        hydrated={hydrated}
        hasContent={hasCvContent(data)}
      />

      {hydrated ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
          <div className="min-w-0">
            <CvEditor data={data} onChange={handleChange} />
          </div>

          <section
            aria-label="CV preview"
            className="min-w-0 rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4 lg:sticky lg:top-20"
          >
            <p className="mb-2 text-xs text-muted-foreground">
              Live preview — the document stays white so you see exactly what
              prints.
            </p>
            <div className="overflow-x-auto">
              <div className="mx-auto w-max">
                <CvDocument
                  data={data}
                  templateId={templateId}
                  className="shadow-xl shadow-black/30"
                />
              </div>
            </div>
          </section>
        </div>
      ) : (
        <BuilderSkeleton />
      )}
    </div>
  );
}

/** Matches the real layout closely enough that hydration does not jump. */
function BuilderSkeleton() {
  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]"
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
