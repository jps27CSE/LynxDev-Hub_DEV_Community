/**
 * @file
 *
 * Advisory page-count estimate for the CV builder (plan `30-cv-builder.md`
 * §2 D10, §4 Task 5).
 *
 * ## This is an ESTIMATE, and it is labelled as one
 *
 * CSS cannot count pages, and nothing in this repository may claim otherwise.
 * The real count is decided by the browser's pagination when the print
 * stylesheet runs; the print preview is the authority. What this module does
 * is convert one measured height into a plausible number so the review panel
 * can say "estimated 2 pages" while the user types. D10 accepts ±1 of the
 * print dialog as the accuracy bar.
 *
 * ## What the caller must pass: the FULL document height, including padding
 *
 * `documentHeightPx` is the height of the rendered CV document box **including
 * the template's page padding on both edges** — exactly what
 * `element.scrollHeight` (integer, rounded) or
 * `element.getBoundingClientRect().height` (fractional) returns for
 * `components/cv/CvDocument.tsx`, which is `box-sizing: border-box` with
 * `padding: {marginMm}mm` and `min-height: 297mm`.
 *
 * That definition is chosen deliberately, and the alternative is rejected:
 *
 *   - Full box (chosen): the caller pipes a DOM measurement straight in, and
 *     the padding correction happens here, once, where it is tested.
 *   - Content-only (rejected): every call site would have to subtract
 *     `2 * marginMm` in pixels before calling, duplicating a conversion that
 *     is easy to forget. A wrong height there is invisible — the estimate
 *     still renders a number.
 *
 * The two margins are subtracted once because they are *page* padding, not
 * content: an exactly-A4 document measures 297 mm (269 mm of content plus
 * 14 mm above and below), and that is one page, not one-and-a-bit. This does
 * mean padding counts once, not once per page — see `estimatePageCount` for
 * the consequence that has, pinned by a test.
 *
 * ## The measurement must be taken at the selected paper's width
 *
 * Height depends on line wrapping, so a document measured at 210 mm (A4) is
 * not the same document at 215.9 mm (Letter). Measuring at A4 and estimating
 * for Letter is defensible arithmetic on the wrong input; `tests/cv-pages.test`
 * pins that it produces a larger, not smaller, count, because Letter is
 * shorter.
 *
 * ## The formula
 *
 *   documentHeightMm  = documentHeightPx * (25.4 / 96)      // CSS px -> mm
 *   contentHeightMm   = max(0, documentHeightMm - 2*marginMm)
 *   printableHeightMm = paperHeightMm - 2*marginMm
 *   pageCount         = max(1, ceil((contentHeightMm - TOLERANCE) / printableHeightMm))
 *
 * `PAGE_FIT_TOLERANCE_MM` exists because a DOM cannot measure 297 mm exactly:
 * `getBoundingClientRect()` returns ~1122.52 px (297.0007 mm) and
 * `scrollHeight` returns 1123 px (297.13 mm). Without the tolerance, an
 * exactly-A4 document would estimate at 2 pages forever. Half a millimetre is
 * ~0.2% of a page — small enough to stay honest, large enough to absorb real
 * measurement noise and browser print scaling.
 *
 * ## Why this module has no imports and no DOM
 *
 * It must be importable from a Client Component (`CvBuilder` will call it after
 * measuring) without dragging a runtime into the bundle (I.9 / Known Debt), and
 * it must be testable with `node:test`, which has no renderer (plan §6). No
 * `window`, no `document`, no React, no `config/` import — `marginMm` is passed
 * in rather than read from a template, so the function has no opinion on which
 * template produced it.
 */

/** Paper the CV is printed on. A4 is the default (plan §4 Task 5). */
export type CvPaperSize = "a4" | "letter";

export type CvPaperSizeInfo = {
  id: CvPaperSize;
  /** Human label for the UI (`"A4"`, `"US Letter"`). */
  label: string;
  widthMm: number;
  heightMm: number;
  /**
   * CSS `@page size` keyword for this paper. Must be one of the two values the
   * print rule emits (`A4` or `letter`); kept as data so a mapping bug fails a
   * test instead of silently printing the wrong size.
   */
  cssPageSize: "A4" | "letter";
};

/**
 * The two paper sizes, in millimetres, exactly as ISO 216 and ANSI/ASME Y14.1
 * define them. Letter is 8.5 x 11 in = 215.9 x 279.4 mm.
 */
export const CV_PAPER_SIZES = {
  a4: { id: "a4", label: "A4", widthMm: 210, heightMm: 297, cssPageSize: "A4" },
  letter: {
    id: "letter",
    label: "US Letter",
    widthMm: 215.9,
    heightMm: 279.4,
    cssPageSize: "letter",
  },
} as const satisfies Record<CvPaperSize, CvPaperSizeInfo>;

/** A4 unless the user picks otherwise. */
export const DEFAULT_PAPER_SIZE: CvPaperSize = "a4";

/**
 * CSS's canonical conversion: 96 CSS pixels per inch, 25.4 mm per inch.
 * Exported so the estimate can be audited against the number it used, and so
 * tests convert with the same constant rather than a copy.
 */
export const MM_PER_PX = 25.4 / 96;

/**
 * Distance within a page boundary, in mm, that is still reported as fitting.
 * See the file header: DOM measurement cannot represent 297 mm exactly.
 */
export const PAGE_FIT_TOLERANCE_MM = 0.5;

/** Converts CSS pixels to millimetres. Pure arithmetic — see `estimatePageCount` for validation. */
export function pxToMm(px: number): number {
  return px * MM_PER_PX;
}

/** Converts millimetres to CSS pixels. Pure arithmetic — see `estimatePageCount` for validation. */
export function mmToPx(mm: number): number {
  return mm / MM_PER_PX;
}

/** True only for the two known paper ids. Narrows `unknown`, for untrusted storage values. */
export function isCvPaperSize(value: unknown): value is CvPaperSize {
  return typeof value === "string" && Object.hasOwn(CV_PAPER_SIZES, value);
}

/**
 * Resolve a paper id. Unknown ids fall back to A4 (never throws), matching
 * `getCvTemplate`: a stale or pasted id in localStorage must not break the
 * builder, and a silent fallback to the default is the same size the preview
 * is already drawing.
 */
export function getCvPaperSize(value: string): CvPaperSizeInfo {
  if (isCvPaperSize(value)) {
    return CV_PAPER_SIZES[value];
  }
  return CV_PAPER_SIZES[DEFAULT_PAPER_SIZE];
}

export type PageEstimateArgs = {
  /**
   * Full rendered document height in CSS px, **including** the template's
   * `marginMm` padding on both edges (see file header). This is the number a
   * DOM measurement gives, not a content-only height.
   */
  documentHeightPx: number;
  /** Page margin from the active template's tokens (12–15 mm in this repo). */
  marginMm: number;
  /** Defaults to A4. The measurement should have been taken at this width. */
  paperSize?: CvPaperSize;
};

export type CvPageEstimate = {
  /** Advisory page count. Always an integer, always >= 1. */
  pageCount: number;
  /** `documentHeightPx` converted to mm, padding included. `0` when unmeasured. */
  documentHeightMm: number;
  /** `documentHeightMm` minus the two page margins — the height that must fit. `0` when unmeasured. */
  contentHeightMm: number;
  /** Paper height minus the two page margins. `0` when the margin leaves no printable area. */
  printableHeightMm: number;
  /**
   * `false` when the input could not be measured yet (NaN/Infinity, a negative
   * or zero height, a non-finite/negative margin, or a margin that consumes the
   * whole page). `pageCount` is still 1 so callers cannot crash, but the UI
   * should render "—" rather than an estimate it has not measured: SSR and the
   * first paint legitimately have no height.
   */
  measured: boolean;
};

/**
 * Estimate how many printed pages `documentHeightPx` needs on `paperSize`.
 *
 * ESTIMATE, not a fact (D10). The print preview decides the real count; this
 * exists so the panel can warn about length without rendering anything.
 *
 * Never throws and never returns `NaN`/`Infinity`: degenerate input yields
 * `{ pageCount: 1, ...zeroed, measured: false }`. See `CvPageEstimate`.
 */
export function estimatePageCount(args: PageEstimateArgs): CvPageEstimate {
  // `getCvPaperSize` cannot throw, so a stored id from an older build is safe.
  const paper = getCvPaperSize(args.paperSize ?? DEFAULT_PAPER_SIZE);
  const { documentHeightPx, marginMm } = args;

  const marginIsUsable = Number.isFinite(marginMm) && marginMm >= 0;
  const printableHeightMm = marginIsUsable
    ? Math.max(0, paper.heightMm - 2 * marginMm)
    : 0;

  if (
    !Number.isFinite(documentHeightPx) ||
    documentHeightPx <= 0 ||
    printableHeightMm <= 0
  ) {
    // Nothing measurable. Report one page rather than NaN, and set
    // `measured: false` so the caller does not present this as a result.
    return {
      pageCount: 1,
      documentHeightMm: 0,
      contentHeightMm: 0,
      printableHeightMm,
      measured: false,
    };
  }

  const documentHeightMm = pxToMm(documentHeightPx);
  const contentHeightMm = Math.max(0, documentHeightMm - 2 * marginMm);
  const pageCount = Math.max(
    1,
    Math.ceil((contentHeightMm - PAGE_FIT_TOLERANCE_MM) / printableHeightMm),
  );

  return {
    pageCount,
    documentHeightMm,
    contentHeightMm,
    printableHeightMm,
    measured: true,
  };
}

/**
 * UI label for an estimated count: `"Estimated 1 page (A4)"`.
 *
 * Formatting only — the count comes from `estimatePageCount`, and this helper
 * does not measure anything. Defensive on its input for the same reason the
 * estimate is: a UI label must not render `NaN` or `0 pages`. A fractional
 * count is rounded up, matching the estimator's `ceil`.
 */
export function formatPageEstimate(
  pageCount: number,
  paperSize: CvPaperSize = DEFAULT_PAPER_SIZE,
): string {
  const safeCount = Number.isFinite(pageCount)
    ? Math.max(1, Math.ceil(pageCount))
    : 1;
  const paper = getCvPaperSize(paperSize);

  return `Estimated ${safeCount} ${safeCount === 1 ? "page" : "pages"} (${paper.label})`;
}

/**
 * Pure `@page` rule for the active paper size (plan D5, Task 5B).
 *
 * `@page size` cannot be switched by a class, so the caller injects this rule
 * into a `<style>` element and updates it when the paper changes. `margin: 0`
 * is required because the document renders its own margin as padding; a
 * non-zero browser page margin would double it and push content off the sheet.
 *
 * Unknown ids fall back to A4 via `getCvPaperSize` (never throws) — the same
 * contract as the rest of this module.
 */
export function buildPrintPageRule(paperSize?: CvPaperSize): string {
  const paper = getCvPaperSize(paperSize ?? DEFAULT_PAPER_SIZE);
  return `@page { size: ${paper.cssPageSize} portrait; margin: 0; }`;
}
