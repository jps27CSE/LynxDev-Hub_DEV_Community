/**
 * @file
 *
 * Pins `lib/cv/pages.ts` — the advisory page-count estimate (plan
 * `30-cv-builder.md` §2 D10, §4 Task 5).
 *
 * WHAT THIS SUITE IS FOR. The page count is *advisory*: the print preview is
 * the authority, and nothing here claims otherwise. But two failure modes are
 * unacceptable on a document a user is about to send to a recruiter:
 *
 *   1. **Lying wildly** — reporting 1 page for a three-page CV, or `0 pages`,
 *      or a count that ignores the paper size. The arithmetic is pinned below
 *      with the intermediate values spelled out, so a refactor that changes
 *      the model has to change a number here on purpose.
 *   2. **Crashing the preview** — the estimator runs against a DOM measurement
 *      that is legitimately absent on the first paint and can be `NaN` if a
 *      ref is not mounted. `NaN` propagating into the panel would render
 *      `Estimated NaN pages`; a `throw` would take the editor down. Degenerate
 *      input is covered exhaustively below.
 *
 * WHAT THIS SUITE CANNOT PROVE. It cannot prove the caller measures the right
 * element, at the right width, or that Chrome paginates the document the way
 * the arithmetic assumes. Those live in `Task 5B`/`Task 5C` (the preview
 * wiring and the print stylesheet) and need a real browser. Two in-file notes
 * are the honest boundary: the estimate converts a measurement, it does not
 * make one.
 *
 * Deliberately pinned behaviours beyond the obvious:
 *   - **Padding counts once, not once per page.** A 594 mm document on A4 with
 *     14 mm margins is estimated at **3** pages, not 2: 28 mm of that height is
 *     page padding, leaving 566 mm of content against a 269 mm printable area.
 *     The other model (box height / paper height) would say 2. Ours is chosen
 *     because the question the number answers is "does my content fit", and a
 *     future "fix" to 2 must fail here first.
 *   - **Half a millimetre of tolerance.** An A4 document measures ~297.13 mm in
 *     a DOM, so without `PAGE_FIT_TOLERANCE_MM` every exactly-one-page CV would
 *     estimate at 2 pages forever. Both sides of the tolerance are pinned.
 *   - **A margin that eats the page is not a zero-page document.** It reports
 *     `measured: false`, never a divide-by-zero.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CV_PAPER_SIZES,
  DEFAULT_PAPER_SIZE,
  MM_PER_PX,
  PAGE_FIT_TOLERANCE_MM,
  buildPrintPageRule,
  estimatePageCount,
  formatPageEstimate,
  getCvPaperSize,
  isCvPaperSize,
  mmToPx,
  pxToMm,
} from "../lib/cv/pages";

/** Float comparison for mm values, which are computed through 25.4/96. */
function closeTo(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${expected} ± ${epsilon}, got ${actual}`,
  );
}

const A4_PRINTABLE_14MM = CV_PAPER_SIZES.a4.heightMm - 2 * 14; // 269
const LETTER_PRINTABLE_14MM = CV_PAPER_SIZES.letter.heightMm - 2 * 14; // 251.4

describe("paper sizes", () => {
  it("defines A4 as 210 x 297 mm", () => {
    assert.equal(CV_PAPER_SIZES.a4.widthMm, 210);
    assert.equal(CV_PAPER_SIZES.a4.heightMm, 297);
    assert.equal(CV_PAPER_SIZES.a4.label, "A4");
    assert.equal(CV_PAPER_SIZES.a4.id, "a4");
  });

  it("defines US Letter as 215.9 x 279.4 mm (8.5 x 11 in)", () => {
    assert.equal(CV_PAPER_SIZES.letter.widthMm, 215.9);
    assert.equal(CV_PAPER_SIZES.letter.heightMm, 279.4);
    assert.equal(CV_PAPER_SIZES.letter.label, "US Letter");
    assert.equal(CV_PAPER_SIZES.letter.id, "letter");
  });

  it("defaults to A4", () => {
    assert.equal(DEFAULT_PAPER_SIZE, "a4");
  });

  it("exposes the CSS @page size keyword for each paper", () => {
    // The print rule is injected into a <style> (D5) and must emit the exact
    // CSS keyword — a wrong keyword silently falls back to the browser default.
    assert.equal(CV_PAPER_SIZES.a4.cssPageSize, "A4");
    assert.equal(CV_PAPER_SIZES.letter.cssPageSize, "letter");
  });

  it("accepts only the known ids, case-sensitively", () => {
    assert.ok(isCvPaperSize("a4"));
    assert.ok(isCvPaperSize("letter"));
    assert.ok(!isCvPaperSize("A4"));
    assert.ok(!isCvPaperSize("LETTER"));
    assert.ok(!isCvPaperSize("b5"));
    assert.ok(!isCvPaperSize(""));
    assert.ok(!isCvPaperSize(null));
    assert.ok(!isCvPaperSize(undefined));
    assert.ok(!isCvPaperSize(4));
    assert.ok(!isCvPaperSize({ id: "a4" }));
    // Declared array/object keys are not paper sizes; `Object.hasOwn` (not
    // truthiness) is what keeps this from matching the prototype chain.
    assert.ok(!isCvPaperSize("toString"));
    assert.ok(!isCvPaperSize("constructor"));
  });

  it("falls back to A4 for an unknown id instead of throwing", () => {
    assert.equal(getCvPaperSize("letter").id, "letter");
    assert.equal(getCvPaperSize("b5").id, "a4");
    assert.equal(getCvPaperSize("").id, "a4");
    assert.equal(getCvPaperSize("PAPER").id, "a4");
  });
});

describe("px <-> mm conversion", () => {
  it("uses CSS's 96 dpi inch", () => {
    assert.equal(MM_PER_PX, 25.4 / 96);
    closeTo(pxToMm(96), 25.4, 1e-12);
    closeTo(mmToPx(25.4), 96, 1e-12);
  });

  it("round-trips", () => {
    for (const mm of [1, 12, 210, 215.9, 279.4, 297, 1122.52]) {
      closeTo(pxToMm(mmToPx(mm)), mm, 1e-9);
    }
  });

  it("puts A4's 210 mm width at the 794 px the plan states", () => {
    // D10 names 794 px @ 96 dpi as the fixed preview width; 210 mm is
    // 793.70 px, which rounds to it. Pinned so the constant cannot drift into
    // a different dpi assumption unnoticed.
    closeTo(mmToPx(210), 793.7007874015749, 1e-9);
    assert.equal(Math.round(mmToPx(210)), 794);
  });
});

describe("estimatePageCount — one page", () => {
  it("reports an exactly-A4 document as 1 page", () => {
    // 297 mm total, 14 mm padding each edge => 269 mm content,
    // against 269 mm printable. 269/269 = 1, minus tolerance => 0.998 => 1.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 14,
      paperSize: "a4",
    });

    assert.equal(estimate.pageCount, 1);
    assert.equal(estimate.measured, true);
    closeTo(estimate.documentHeightMm, 297);
    closeTo(estimate.contentHeightMm, 269);
    closeTo(estimate.printableHeightMm, A4_PRINTABLE_14MM);
  });

  it("reports a short document as 1 page", () => {
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(295),
      marginMm: 14,
    });

    assert.equal(estimate.pageCount, 1);
    closeTo(estimate.contentHeightMm, 267);
  });

  it("reports a document shorter than its own padding as 1 page", () => {
    // Nothing to fit; must not produce 0 or a negative count.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(28),
      marginMm: 14,
    });

    assert.equal(estimate.pageCount, 1);
    assert.equal(estimate.contentHeightMm, 0);
    assert.equal(estimate.measured, true);
  });

  it("defaults to A4 when no paper size is given", () => {
    const withDefault = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 14,
    });
    const explicitA4 = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 14,
      paperSize: "a4",
    });

    assert.deepEqual(withDefault, explicitA4);
  });
});

describe("estimatePageCount — just over one page", () => {
  it("reports 2 pages for content 1 mm past the printable area", () => {
    // 298 mm total => 270 mm content; (270 - 0.5) / 269 = 1.0019 => 2.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(298),
      marginMm: 14,
    });

    assert.equal(estimate.pageCount, 2);
    assert.equal(estimate.measured, true);
  });

  it("reports 2 pages at 300 mm", () => {
    // (300 - 28 - 0.5) / 269 = 1.0093 => 2.
    assert.equal(
      estimatePageCount({ documentHeightPx: mmToPx(300), marginMm: 14 })
        .pageCount,
      2,
    );
  });

  it("treats sub-half-millimetre overflow as fitting, and pins the tolerance", () => {
    // A DOM cannot measure 297 mm exactly (getBoundingClientRect gives
    // ~297.0007 mm, scrollHeight ~297.13 mm), so 0.4 mm over must still be
    // 1 page or every one-page CV would estimate at 2 forever.
    assert.equal(PAGE_FIT_TOLERANCE_MM, 0.5);

    // (297.4 - 28 - 0.5) / 269 = 0.9996 => 1.
    assert.equal(
      estimatePageCount({ documentHeightPx: mmToPx(297.4), marginMm: 14 })
        .pageCount,
      1,
    );
    // 1 mm over is outside the tolerance => 2.
    assert.equal(
      estimatePageCount({ documentHeightPx: mmToPx(298), marginMm: 14 })
        .pageCount,
      2,
    );
  });
});

describe("estimatePageCount — tall documents", () => {
  it("ceils a multi-page document", () => {
    // 810 mm total => 782 mm content; (782 - 0.5) / 269 = 2.905 => 3.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(810),
      marginMm: 14,
    });

    assert.equal(estimate.pageCount, 3);
    closeTo(estimate.contentHeightMm, 782);
  });

  it("counts page padding once, not once per page", () => {
    // 594 mm is exactly two 297 mm sheets, but 28 mm of it is padding, so the
    // content is 566 mm against a 269 mm printable area:
    //   (566 - 0.5) / 269 = 2.10 => 3.
    // The other plausible model (box height / paper height = 2) is rejected:
    // 566 mm of content does not fit in two 269 mm areas. Pinned so the model
    // is a decision, not an accident.
    assert.equal(
      estimatePageCount({ documentHeightPx: mmToPx(594), marginMm: 14 })
        .pageCount,
      3,
    );
  });

  it("scales monotonically and stays an integer >= 1 across a sweep", () => {
    let previous = 1;

    for (let mm = 1; mm <= 1500; mm += 37) {
      const { pageCount, measured } = estimatePageCount({
        documentHeightPx: mmToPx(mm),
        marginMm: 14,
      });

      assert.equal(measured, true);
      assert.ok(Number.isInteger(pageCount), `${pageCount} at ${mm} mm`);
      assert.ok(pageCount >= 1, `${pageCount} at ${mm} mm`);
      assert.ok(pageCount >= previous, `not monotonic at ${mm} mm`);
      previous = pageCount;
    }
  });
});

describe("estimatePageCount — margins", () => {
  it("a smaller margin can mean fewer pages, not just more room", () => {
    // 567 mm total. With 14 mm margins: (539 - 0.5) / 269 = 2.0019 => 3.
    // With 12 mm margins (the compact template): printable 273,
    // (543 - 0.5) / 273 = 1.987 => 2. Pinned as a direction, so an inverted
    // margin formula fails here.
    const wide = estimatePageCount({
      documentHeightPx: mmToPx(567),
      marginMm: 14,
    });
    const narrow = estimatePageCount({
      documentHeightPx: mmToPx(567),
      marginMm: 12,
    });

    assert.equal(wide.pageCount, 3);
    assert.equal(narrow.pageCount, 2);
    closeTo(wide.printableHeightMm, 269);
    closeTo(narrow.printableHeightMm, 273);
  });

  it("reports the printable height for each template margin", () => {
    const compact = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 12,
    });
    const academic = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 15,
    });

    closeTo(compact.printableHeightMm, 273);
    closeTo(academic.printableHeightMm, 267);
  });

  it("keeps content height at zero when the padding exceeds the measurement", () => {
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(20),
      marginMm: 14,
    });

    assert.equal(estimate.pageCount, 1);
    assert.equal(estimate.contentHeightMm, 0);
  });
});

describe("estimatePageCount — paper size", () => {
  it("needs more pages on Letter, which is shorter", () => {
    // 560 mm total, 532 mm content.
    //   A4:    (532 - 0.5) / 269   = 1.976 => 2
    //   Letter:(532 - 0.5) / 251.4 = 2.114 => 3
    const a4 = estimatePageCount({
      documentHeightPx: mmToPx(560),
      marginMm: 14,
      paperSize: "a4",
    });
    const letter = estimatePageCount({
      documentHeightPx: mmToPx(560),
      marginMm: 14,
      paperSize: "letter",
    });

    assert.equal(a4.pageCount, 2);
    assert.equal(letter.pageCount, 3);
    closeTo(letter.printableHeightMm, LETTER_PRINTABLE_14MM);
  });

  it("pins the trap: an A4-height measurement estimated for Letter is 2 pages", () => {
    // Height depends on line wrapping, so a document measured at 210 mm is not
    // the same document at 215.9 mm. Measuring at A4 and selecting Letter must
    // over-count (269 mm content vs 251.4 mm printable), never under-count —
    // an under-count is the one that tells the user "one page" when it is not.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 14,
      paperSize: "letter",
    });

    assert.equal(estimate.pageCount, 2);
  });
});

describe("estimatePageCount — degenerate input", () => {
  const degenerateHeights = [
    0,
    -0.1,
    -1,
    -1122.52,
    Number.NaN,
    Infinity,
    -Infinity,
  ];

  it("returns 1 page and measured:false for unusable heights", () => {
    for (const documentHeightPx of degenerateHeights) {
      const estimate = estimatePageCount({ documentHeightPx, marginMm: 14 });

      assert.equal(estimate.pageCount, 1, `height ${documentHeightPx}`);
      assert.equal(estimate.measured, false, `height ${documentHeightPx}`);
      assert.equal(estimate.documentHeightMm, 0);
      assert.equal(estimate.contentHeightMm, 0);
      // The paper-derived number is still true and is kept so the caller can
      // render "269 mm printable" before any measurement exists.
      closeTo(estimate.printableHeightMm, A4_PRINTABLE_14MM);
    }
  });

  it("never returns NaN or Infinity in any field", () => {
    for (const documentHeightPx of degenerateHeights) {
      const estimate = estimatePageCount({ documentHeightPx, marginMm: 14 });

      for (const [key, value] of Object.entries(estimate)) {
        if (typeof value !== "number") continue;
        assert.ok(Number.isFinite(value), `${key} is ${value}`);
      }
    }
  });

  it("never throws, and never returns a count below 1", () => {
    for (const documentHeightPx of degenerateHeights) {
      const { pageCount } = estimatePageCount({
        documentHeightPx,
        marginMm: 14,
      });

      assert.ok(pageCount >= 1);
      assert.ok(Number.isInteger(pageCount));
    }
  });

  it("treats a non-finite or negative margin as unusable", () => {
    for (const marginMm of [Number.NaN, Infinity, -Infinity, -1]) {
      const estimate = estimatePageCount({
        documentHeightPx: mmToPx(297),
        marginMm,
      });

      assert.equal(estimate.pageCount, 1, `margin ${marginMm}`);
      assert.equal(estimate.measured, false, `margin ${marginMm}`);
      assert.equal(estimate.printableHeightMm, 0);
    }
  });

  it("treats a margin that consumes the whole page as unmeasurable, not as zero pages", () => {
    // A4 is 297 mm tall, so a 200 mm margin leaves -103 mm. Dividing by that
    // would produce a negative or infinite count; the guard must fire first.
    const estimate = estimatePageCount({
      documentHeightPx: mmToPx(297),
      marginMm: 200,
    });

    assert.equal(estimate.pageCount, 1);
    assert.equal(estimate.measured, false);
    assert.equal(estimate.printableHeightMm, 0);
    assert.ok(Number.isFinite(estimate.pageCount));
  });
});

describe("formatPageEstimate", () => {
  it("builds the advisory label with correct pluralisation", () => {
    assert.equal(formatPageEstimate(1), "Estimated 1 page (A4)");
    assert.equal(formatPageEstimate(2), "Estimated 2 pages (A4)");
    assert.equal(formatPageEstimate(3, "a4"), "Estimated 3 pages (A4)");
  });

  it("names the selected paper", () => {
    assert.equal(
      formatPageEstimate(2, "letter"),
      "Estimated 2 pages (US Letter)",
    );
  });

  it("never prints NaN, zero or a negative count", () => {
    assert.equal(formatPageEstimate(0), "Estimated 1 page (A4)");
    assert.equal(formatPageEstimate(-3), "Estimated 1 page (A4)");
    assert.equal(formatPageEstimate(Number.NaN), "Estimated 1 page (A4)");
    assert.equal(formatPageEstimate(Infinity), "Estimated 1 page (A4)");
  });

  it("rounds a fractional count up, matching the estimator", () => {
    assert.equal(formatPageEstimate(2.2), "Estimated 3 pages (A4)");
  });
});

describe("buildPrintPageRule — @page size for the print pipeline (D5)", () => {
  it("emits the A4 keyword for A4", () => {
    assert.equal(
      buildPrintPageRule("a4"),
      "@page { size: A4 portrait; margin: 0; }",
    );
  });

  it("emits the letter keyword for US Letter (not A4)", () => {
    // The regression this exists to catch: Letter mapped to "A4" silently
    // prints on the wrong paper size with no error.
    assert.equal(
      buildPrintPageRule("letter"),
      "@page { size: letter portrait; margin: 0; }",
    );
  });

  it("defaults to A4 when no paper size is given", () => {
    assert.equal(
      buildPrintPageRule(),
      "@page { size: A4 portrait; margin: 0; }",
    );
    assert.equal(
      buildPrintPageRule(undefined),
      "@page { size: A4 portrait; margin: 0; }",
    );
  });

  it("falls back to A4 for an unknown id instead of throwing", () => {
    assert.equal(
      // @ts-expect-error - runtime fallback is the contract under test
      buildPrintPageRule("b5"),
      "@page { size: A4 portrait; margin: 0; }",
    );
  });

  it("forces margin: 0 so the document padding is not doubled", () => {
    // The document renders its own margin as padding; a browser page margin
    // would stack on top and push content off the sheet.
    assert.match(buildPrintPageRule("a4"), /margin:\s*0/);
    assert.match(buildPrintPageRule("letter"), /margin:\s*0/);
  });
});
