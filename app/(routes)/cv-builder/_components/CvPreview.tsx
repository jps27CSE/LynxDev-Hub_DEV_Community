"use client";

import { useEffect, useRef, useState } from "react";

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
   * whether to emit `pages.too-many` (a measured tip, never a guess).
   */
  onPageEstimate?: (pages: number | null) => void;
};

/**
 * On-screen preview: the white CV document plus an advisory page estimate.
 *
 * The estimate is a tip (D10), not a promise — the browser print dialog is the
 * authority. We measure the full rendered document box (including its padding)
 * and feed that straight into `estimatePageCount`, which owns the mm math.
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

  useEffect(() => {
    const element = docRef.current;
    if (!element) return;

    const measure = () => {
      const heightPx = element.getBoundingClientRect().height;
      const { marginMm } = getCvTemplate(templateId).tokens;
      setEstimate(
        estimatePageCount({ documentHeightPx: heightPx, marginMm, paperSize }),
      );
    };

    measure();

    // Height changes when content reflows or when the paper width changes.
    // ResizeObserver catches reflow; the dependency array catches paper/template.
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => measure());
      observer.observe(element);
      return () => observer.disconnect();
    }

    return;
  }, [data, templateId, paperSize]);

  useEffect(() => {
    // A late font swap (serif fallback -> web/system font) can change line
    // breaks without triggering ResizeObserver in every browser. Re-measure once
    // fonts settle.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts?.ready) return;
    let cancelled = false;
    void fonts.ready.then(() => {
      if (cancelled) return;
      const element = docRef.current;
      if (!element) return;
      const heightPx = element.getBoundingClientRect().height;
      const { marginMm } = getCvTemplate(templateId).tokens;
      setEstimate(
        estimatePageCount({ documentHeightPx: heightPx, marginMm, paperSize }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [data, templateId, paperSize]);

  // Report the estimate upward only when the value actually changes. This is a
  // child->parent signal (the parent derives review findings from it), so an
  // unguarded call would re-render the parent on every measurement and loop.
  useEffect(() => {
    if (!onPageEstimate) return;
    const next = estimate.measured ? estimate.pageCount : null;
    if (Object.is(lastReportedRef.current, next)) return;
    lastReportedRef.current = next;
    onPageEstimate(next);
  }, [estimate.measured, estimate.pageCount, onPageEstimate]);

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
