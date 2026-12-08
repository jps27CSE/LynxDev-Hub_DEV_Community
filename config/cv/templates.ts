/**
 * Template registry for the CV builder. Pure data — no React, no Zod, no DB,
 * no `Date`, no imports from `lib/` (config must not depend on lib).
 *
 * ## Section-order contract (option a: full, declared order)
 *
 * `sectionOrder` contains every `CvSection` exactly once. `contact` and
 * `summary` are included (not split into a separate "body" list) so the
 * manifest gate can assert both directions — no orphan section, no invented
 * section — against the real `CV_SECTIONS` union. The renderer treats
 * `contact` as the document header and `summary` as the lead block, but that
 * is a rendering concern; the registry still declares their canonical position.
 *
 * The plan's table shows only the body emphasis per preset; the full orders
 * below preserve those relative orderings while including all sections:
 *   - standard / modern / compact: Experience → Projects → Skills → Education
 *     (contact+summary lead; extras last).
 *   - academic: Education → (extras = Research/Publications/Coursework surface)
 *     → Experience → Skills → Projects (contact+summary lead). "Publications &
 *     Coursework" maps to the existing `extras` section and `education.details`
 *     field — the section union is fixed and no new section is invented.
 *
 * ## Token notes
 *
 * - `headingStyle: "small-caps" | "uppercase" | "plain"` is the single source
 *   of truth for heading treatment. "Small-caps headings" (standard, academic)
 *   is represented as `headingStyle: "small-caps"` (the renderer applies
 *   `font-variant-caps: small-caps` / equivalent). "Tracking-wide uppercase
 *   headings" (modern) is `headingStyle: "uppercase"` + `headingTracking:
 *   "wider"`. This avoids smuggling meaning into a label string.
 * - Tokens are data, not Tailwind class strings — the renderer decides the
 *   class/style mapping.
 * - ATS safety is encoded as invariants: single-column (structural, no token
 *   needed), body 10–11 pt, 12–15 mm margins, at most one accent rule, no
 *   icons, no colour token beyond `accentRule`.
 */

import { CV_SECTIONS, type CvSection } from "./types";

export type CvTemplateId = "standard" | "modern" | "compact" | "academic";

export type CvTemplateTokens = {
  /** Font family category the renderer maps to a concrete stack. */
  fontFamily: "serif" | "sans";
  /** Name/heading display size in points. */
  nameSizePt: number;
  /** Body text size in points (ATS-safe range: 10–11). */
  bodySizePt: number;
  /** Unitless line height. */
  lineHeight: number;
  /** Letter-spacing treatment for section headings. */
  headingTracking: "normal" | "wide" | "wider";
  /**
   * Heading treatment. "small-caps" = font-variant small-caps (standard,
   * academic). "uppercase" = uppercase transform (modern). "plain" = no
   * transform/variant.
   */
  headingStyle: "small-caps" | "uppercase" | "plain";
  /** Vertical gap between sections in mm. */
  sectionGapMm: number;
  /** Page margin in mm (A4/Letter both use this for the on-screen preview). */
  marginMm: number;
  /** A single accent rule is allowed; no other colour/decoration. */
  accentRule: boolean;
  /** Overall density. "compact" tightens scale/spacing to help fit one page. */
  density: "normal" | "compact";
};

export type CvTemplate = {
  id: CvTemplateId;
  label: string;
  description: string;
  /** Every CvSection exactly once, in render order. See file header. */
  sectionOrder: readonly CvSection[];
  tokens: CvTemplateTokens;
};

const STANDARD: CvTemplate = {
  id: "standard",
  label: "Standard",
  description:
    "Serif, clear hierarchy, small-caps headings. A conservative single-column layout that parses cleanly.",
  sectionOrder: [
    "contact",
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "extras",
  ],
  tokens: {
    fontFamily: "serif",
    nameSizePt: 22,
    bodySizePt: 10.5,
    lineHeight: 1.35,
    headingTracking: "normal",
    headingStyle: "small-caps",
    sectionGapMm: 4,
    marginMm: 14,
    accentRule: false,
    density: "normal",
  },
};

const MODERN: CvTemplate = {
  id: "modern",
  label: "Modern",
  description:
    "Sans-serif, bold name, a single accent rule, and tracking-wide uppercase headings. Single-column and ATS-safe.",
  sectionOrder: [
    "contact",
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "extras",
  ],
  tokens: {
    fontFamily: "sans",
    nameSizePt: 24,
    bodySizePt: 10.5,
    lineHeight: 1.35,
    headingTracking: "wider",
    headingStyle: "uppercase",
    sectionGapMm: 4,
    marginMm: 14,
    accentRule: true,
    density: "normal",
  },
};

const COMPACT: CvTemplate = {
  id: "compact",
  label: "Compact",
  description:
    "Sans-serif at a tighter scale and rhythm, built to fit more on one page without sacrificing readability.",
  sectionOrder: [
    "contact",
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "extras",
  ],
  tokens: {
    fontFamily: "sans",
    nameSizePt: 20,
    bodySizePt: 10,
    lineHeight: 1.25,
    headingTracking: "wide",
    headingStyle: "uppercase",
    sectionGapMm: 2.5,
    marginMm: 12,
    accentRule: false,
    density: "compact",
  },
};

const ACADEMIC: CvTemplate = {
  id: "academic",
  label: "Academic",
  description:
    "Serif, education-first. Publications and coursework sit in the extras and education details sections.",
  sectionOrder: [
    "contact",
    "summary",
    "education",
    "extras",
    "experience",
    "skills",
    "projects",
  ],
  tokens: {
    fontFamily: "serif",
    nameSizePt: 22,
    bodySizePt: 10.5,
    lineHeight: 1.35,
    headingTracking: "normal",
    headingStyle: "small-caps",
    sectionGapMm: 4,
    marginMm: 15,
    accentRule: false,
    density: "normal",
  },
};

/**
 * The four v1 presets, in display order. Every entry is single-column, 10–11 pt
 * body, 12–15 mm margins, at most one accent rule, no icons.
 */
export const CV_TEMPLATES: readonly CvTemplate[] = [
  STANDARD,
  MODERN,
  COMPACT,
  ACADEMIC,
] as const;

export const DEFAULT_TEMPLATE_ID: CvTemplateId = "standard";

const TEMPLATE_BY_ID: Readonly<Record<CvTemplateId, CvTemplate>> = {
  standard: STANDARD,
  modern: MODERN,
  compact: COMPACT,
  academic: ACADEMIC,
};

export function isCvTemplateId(value: unknown): value is CvTemplateId {
  return typeof value === "string" && Object.hasOwn(TEMPLATE_BY_ID, value);
}

/**
 * Resolve a template id. Unknown ids fall back to `standard` (never throws) so
 * a stale/pasted id cannot break the builder.
 */
export function getCvTemplate(id: string): CvTemplate {
  if (isCvTemplateId(id)) {
    return TEMPLATE_BY_ID[id];
  }
  return TEMPLATE_BY_ID[DEFAULT_TEMPLATE_ID];
}

/**
 * Re-exported for tests/gates that want the canonical section list without
 * importing from types directly. (The source of truth is `CV_SECTIONS` in
 * types.ts.)
 */
export const TEMPLATE_SECTION_UNIVERSE: readonly CvSection[] = CV_SECTIONS;
