import { APP_VERSION } from "@/lib/app-version";

export type WhatsNewFeature = {
  title: string;
  description: string;
  icon: string;
};

export type WhatsNewData = {
  version: string;
  /**
   * Version fragment highlighted in the headline. Optional — defaults to the
   * major.minor of `version`. Set it explicitly so the gradient stays correct
   * if the headline wording changes.
   */
  highlight?: string;
  headline: string;
  summary: string;
  features: WhatsNewFeature[];
  fixesSummary: string[];
};

export const WHATS_NEW: WhatsNewData = {
  version: APP_VERSION,
  highlight: "3.2",
  headline: "LynxDEV 3.2 is here",
  summary:
    "New: a CV builder that writes the CV resume parsers can actually read — one column of real text, four templates, a review that runs on every keystroke, and a print pipeline that produces the same document at true paper size. Your CV is stored in your browser, never in our database. Everything stays free.",
  features: [
    {
      title: "Four ATS-Safe Templates",
      description:
        "Standard, Modern, Compact and Academic — each a single column of real text with standard headings. No layout tables, no icon fonts, no canvas: what an applicant tracking system parses is what you see.",
      icon: "FileUser",
    },
    {
      title: "Review While You Type",
      description:
        "Deterministic checks run on the document, not an AI guess: bullets with no number, weak openers, over-long lines, duplicated bullets, reversed dates, missing contact fields and a page-count tip measured from the rendered page.",
      icon: "FileCheck2",
    },
    {
      title: "Print at True Paper Size",
      description:
        "A4 or US Letter, laid out in millimetres and printed at full size through the browser's own pipeline — selectable text, real margins, no screenshot of a document.",
      icon: "Printer",
    },
    {
      title: "Private by Design",
      description:
        "The CV lives in your browser's local storage under your own account key, never in our database. Download a JSON backup, import it on another device, and pick up where you left off.",
      icon: "Lock",
    },
  ],
  fixesSummary: [
    "No CV data in the database — the document is stored in local storage under a per-user key, and nothing about it is sent to the server",
    'Autosave that tells the truth — a refused or failed write can no longer sit under a "Saved in this browser" label',
    "One validated envelope for save, export and import, with a size cap measured against the schema's real maximum",
    "Cross-tab guard: two tabs can no longer silently overwrite each other, and a version conflict pauses writes instead of guessing",
    "Keystroke cost cut by memoised sections and rows, a deferred preview and one ResizeObserver per template",
    "Preview scaled to the panel and measured by layout height, so the page-count tip cannot be fooled by a CSS transform",
    "Failures reported through a first-party endpoint into structured logs — no third-party tracker, no CV content in the payload",
  ],
};
