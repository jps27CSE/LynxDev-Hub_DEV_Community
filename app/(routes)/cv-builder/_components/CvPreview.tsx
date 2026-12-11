"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { CvDocument } from "@/components/cv/CvDocument";
import { getCvTemplate } from "@/config/cv/templates";
import type { CvData } from "@/config/cv/types";
import {
  type CvPageEstimate,
  type CvPaperSize,
  estimatePageCount,
  formatPageEstimate,
} from "@/lib/cv/pages";

type Props = {
  data: CvData;
  templateId: string;
  paperSize: CvPaperSize;
  /**
   * Reported when the advisory page estimate changes. `null` while the
   * document has not been measured yet. Used by the review panel to decide
   * whether to emit `pages.too-many` (a measured tip, never a guess). Must be a
   * stable callback: it is a dependency of the measurement below.
   */
  onPageEstimate?: (pages: number | null) => void;
};

/**
 * On-screen preview: the white CV document plus an advisory page estimate.
 *
 * The estimate is a tip (D10), not a promise — the browser print dialog is the
 * authority. We measure the full rendered document box (including its padding)
 * and feed that straight into `estimatePageCount`, which owns the mm math.
 *
 * Cost discipline (finding P-3): the `ResizeObserver` and the
 * `document.fonts.ready` subscription are set up **once per template/paper
 * choice**, not once per keystroke. `measure` reads height from the DOM ref and
 * closes over only the template tokens and paper, so a new `data` value does
 * not tear the observer down and rebuild it. Re-measuring after an edit is a
 * `useLayoutEffect` keyed on `data` — one measurement, in the same paint as the
 * text, instead of a new observer graph every keystroke.
 */
export default function CvPreview({
  data,
  templateId,
  paperSize,
  onPageEstimate,
}: Props) {
  const docRef = useRef<HTMLDivElement | null>(null);
  const lastReportedRef = useRef<number | null | undefined>(undefined);
  const [estimate, setEstimate] = useState<CvPageEstimate>({
    pageCount: 1,
    documentHeightMm: 0,
    contentHeightMm: 0,
    printableHeightMm: 0,
    measured: false,
  });

  /**
   * Read the document box, turn it into a page estimate and report it. Depends
   * only on the template, the paper and the (stable) report callback — not on
   * `data` — so the observer below can reuse one instance across keystrokes.
   */
  const measure = useCallback(() => {
    const element = docRef.current;
    if (!element) return;

    const heightPx = element.getBoundingClientRect().height;
    const { marginMm } = getCvTemplate(templateId).tokens;
    const next = estimatePageCount({
      documentHeightPx: heightPx,
      marginMm,
      paperSize,
    });
    setEstimate(next);

    // Report upward only when the value actually changes. This is a
    // child->parent signal (the parent derives review findings from it), so an
    // unguarded call would re-render the parent on every measurement and loop.
    if (onPageEstimate) {
      const pages = next.measured ? next.pageCount : null;
      if (!Object.is(lastReportedRef.current, pages)) {
        lastReportedRef.current = pages;
        onPageEstimate(pages);
      }
    }
  }, [templateId, paperSize, onPageEstimate]);

  // Measure after every data change (a keystroke reflows the document). A layout
  // effect so the page-count tip updates in the same paint as the text rather
  // than a frame later. It also re-runs when `measure` changes (a template or
  // paper switch), which is exactly when a fresh measurement is wanted.
  useLayoutEffect(() => {
    measure();
  }, [data, measure]);

  // One observer and one `fonts.ready` subscription per template/paper choice.
  // `measure` is the dependency because it closes over the current template and
  // paper tokens; `data` is deliberately absent so typing does not tear the
  // observer down and rebuild it.
  useEffect(() => {
    const element = docRef.current;
    if (!element) return;

    const cleanups: Array<() => void> = [];

    // Height changes when content reflows or when the paper width changes.
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => measure());
      observer.observe(element);
      cleanups.push(() => observer.disconnect());
    }

    // A late font swap (serif fallback -> web/system font) can change line
    // breaks without triggering ResizeObserver in every browser. Re-measure once
    // fonts settle — once per subscription, not once per keystroke.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) {
      let cancelled = false;
      void fonts.ready.then(() => {
        if (!cancelled) measure();
      });
      cleanups.push(() => {
        cancelled = true;
      });
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [measure]);

  const label = estimate.measured
    ? formatPageEstimate(estimate.pageCount, paperSize)
    : "Estimating\u2026";

  return (
    <section
      id="cv-preview"
      aria-label="CV preview"
      className="min-w-0 rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4 lg:sticky lg:top-20"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">
          Live preview — the document stays white so you see exactly what
          prints.
        </p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground/80">{label}</span>
          {estimate.measured ? (
            <span className="ml-1.5">
              (advisory — the print dialog is authoritative)
            </span>
          ) : null}
        </p>
      </div>
      <div className="overflow-x-auto">
        <div className="mx-auto w-max">
          <div ref={docRef}>
            <CvDocument
              data={data}
              templateId={templateId}
              paperSize={paperSize}
              className="shadow-xl shadow-black/30"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
