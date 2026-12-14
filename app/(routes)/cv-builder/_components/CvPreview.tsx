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
  getCvPaperSize,
  mmToPx,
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
 * Fit to width
 * ------------
 * The document is drawn at its real paper width (`210mm` = ~794 CSS px) because
 * that is what makes the preview trustworthy — line breaks and page count are
 * the print result. A side panel is 520–640 px, so the document is scaled down
 * to fit by a wrapper transform rather than left to overflow: the previous
 * `overflow-x-auto` cut the right third of every CV until the reader scrolled
 * sideways inside the panel.
 *
 * Two consequences worth stating:
 *
 * - The measurement must not read a transformed box. `getBoundingClientRect()`
 *   includes ancestor transforms, so measuring the scaled document would shrink
 *   the height and under-report pages. `offsetHeight` is the layout height and
 *   is unaffected by `transform`; it rounds to an integer, which is well inside
 *   `PAGE_FIT_TOLERANCE_MM`.
 * - Scaling changes pixels, not layout: `mm` and `pt` are absolute, so line
 *   breaks and the number of pages are identical to the 1:1 render. The print
 *   portal still renders at full size (§ in `CvBuilder`).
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
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const lastReportedRef = useRef<number | null | undefined>(undefined);
  const [estimate, setEstimate] = useState<CvPageEstimate>({
    pageCount: 1,
    documentHeightMm: 0,
    contentHeightMm: 0,
    printableHeightMm: 0,
    measured: false,
  });
  /** Unscaled document height, so the scaled wrapper can reserve the right space. */
  const [documentHeightPx, setDocumentHeightPx] = useState(0);
  /** Width available to the document inside this panel. `null` until measured. */
  const [availableWidth, setAvailableWidth] = useState<number | null>(null);

  const documentWidthPx = mmToPx(getCvPaperSize(paperSize).widthMm);
  const scale =
    availableWidth === null ? 1 : Math.min(1, availableWidth / documentWidthPx);

  /**
   * Read the document box, turn it into a page estimate and report it. Depends
   * only on the template, the paper and the (stable) report callback — not on
   * `data` — so the observer below can reuse one instance across keystrokes.
   */
  const measure = useCallback(() => {
    const element = docRef.current;
    if (!element) return;

    // `offsetHeight`, not `getBoundingClientRect()` — see the fit-to-width note
    // above: the wrapper applies a `transform`, and a rect would measure the
    // scaled box, under-reporting the page count.
    const heightPx = element.offsetHeight;
    setDocumentHeightPx(heightPx);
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

  // Track the panel width so the document can be scaled to fit it. A layout
  // effect so the first paint is already scaled rather than showing one frame of
  // a cut-off CV. The document is sized from this state, and that sized box is
  // what the observer watches — the two cannot feed each other, because the
  // observed element is the full-width viewport, not the scaled document.
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) return;

    const update = () => {
      const width = element.clientWidth;
      setAvailableWidth((previous) => (previous === width ? previous : width));
    };
    update();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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
      // Sticks inside the page's own scroll container at `lg` (see the note on
      // `CvBuilderPage`) rather than inside the app shell, whose `overflow-hidden`
      // ancestors never scroll and therefore gave `sticky` nothing to stick to.
      // `top-0` resolves against that scroller's padding box, so the panel keeps
      // the page's 24px inset while the form scrolls past it. `max-h` + its own
      // `overflow-y` keep a two-page CV reachable: without it a tall document
      // would push the panel's bottom below the viewport and the page count with
      // it. Deliberately no `overscroll-contain` here — a one-page CV leaves this
      // panel with nothing to scroll, and containing the gesture there would trap
      // the wheel over a third of the screen.
      className="min-w-0 scrollbar-thin rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">
          Live preview, scaled to fit — the document stays white so you see what
          prints; the print dialog renders it at full size.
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
      {/*
       * The document is laid out at full paper width and then scaled to the
       * panel. The inner spacer carries the *scaled* height so the section
       * reserves exactly the space the CV visually occupies — without it the
       * scaled document would leave a tall empty gap below itself, because
       * `transform` does not affect layout.
       */}
      <div ref={viewportRef} className="overflow-hidden">
        <div
          style={{
            width: documentWidthPx * scale,
            height: documentHeightPx > 0 ? documentHeightPx * scale : undefined,
            position: "relative",
            marginInline: "auto",
          }}
        >
          <div
            style={{
              width: documentWidthPx,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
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
      </div>
    </section>
  );
}
