/**
 * Dependency-free type model for the CV Builder.
 *
 * This file holds only types, limits, and the section union — no imports at all
 * (no React, no Zod, no `config/db`, no runtime). It must stay importable by
 * both Client Components and pure `lib/` code without dragging a runtime into
 * the browser bundle (see I.9 / Known Debt). The Zod schema that validates
 * untrusted JSON lives in `lib/cv/serialize.ts` (plan D1a), not here.
 *
 * Shape invariants encoded by convention (and enforced by that Zod schema):
 * - `""` means "absent" for optional text fields (`website`, `linkedin`,
 *   `github`, `summary`, `link`, `details`). Never `undefined` or `null`.
 *   Imported and edited JSON must round-trip to identical shapes, and a
 *   renderer must never branch on `undefined` vs `""`.
 * - Dates are `YYYY-MM` strings compared lexicographically. Never construct a
 *   `Date` from them — `new Date("2024-01")` parses as UTC midnight and renders
 *   as Dec 2023 in negative-offset timezones. `lib/cv/dates.ts` owns
 *   `isValidMonth` and formatting; this file only types the strings.
 * - `skills[].items`, `tech`, and `bullets` are individual strings (one array
 *   element per bullet / skill / tech), not newline-blobbed text. The editor
 *   splits textareas into these arrays; the renderer joins with `", "` or `<li>`.
 */

export type CvContact = {
  fullName: string;
  headline: string; // e.g. "Software Engineer — Backend"
  email: string;
  phone: string;
  location: string; // "Bengaluru, India" — city and country, no street address
  website: string;
  linkedin: string; // full URL or handle; the renderer decides how to display it
  github: string;
};

export type CvSkillGroup = {
  group: string; // "Languages", "Frameworks", "Tools"
  items: string[]; // ["TypeScript", "Go"]
};

export type CvExperienceItem = {
  company: string;
  role: string;
  location: string;
  start: string; // YYYY-MM, always present
  /**
   * YYYY-MM when the role has ended, or `null` when it is current.
   * Invariant: `end` is `null` exactly when `current` is true. Not encoded as
   * a discriminated union (that would complicate the form); the Zod schema
   * enforces it.
   */
  end: string | null;
  current: boolean;
  bullets: string[]; // one array element per bullet, no leading "•"
};

export type CvProjectItem = {
  name: string;
  link: string; // "" when none
  tech: string[]; // ["React", "Postgres"]
  start: string | null;
  end: string | null;
  /**
   * Invariant: `end` is `null` exactly when `current` is true (same contract as
   * `CvExperienceItem.end`); the Zod schema enforces it.
   */
  current: boolean;
  bullets: string[];
};

export type CvEducationItem = {
  institution: string;
  degree: string;
  location: string;
  start: string | null;
  end: string | null;
  details: string; // coursework, GPA, thesis — "" when none
};

export type CvExtraGroup = {
  label: string; // "Awards", "Certifications", "Publications", "Open Source"
  items: string[];
};

export type CvData = {
  contact: CvContact;
  summary: string; // "" when none
  skills: CvSkillGroup[];
  experience: CvExperienceItem[];
  projects: CvProjectItem[];
  education: CvEducationItem[];
  extras: CvExtraGroup[];
};

/** Section keys in canonical display order. */
export const CV_SECTIONS = [
  "contact",
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
  "extras",
] as const;

export type CvSection = (typeof CV_SECTIONS)[number];

/**
 * Maximum lengths and counts enforced by both the Zod schema
 * (`lib/cv/serialize.ts`) and the editor inputs, so no magic numbers are
 * duplicated across layers.
 */
export const CV_LIMITS = {
  // Contact / short single-line fields.
  fullName: 120,
  headline: 160,
  email: 254,
  line: 120, // generic short single-line field (location, role, degree, etc.)
  url: 300,

  // Long-form text.
  summary: 1200,
  bullet: 500,
  details: 600,

  // Labeled collection items.
  skillItem: 60,
  groupLabel: 60,

  // Collection sizes.
  maxEntries: 30, // max items in experience / projects / education / extras groups
  maxBullets: 20, // max bullets per experience or project entry
  maxSkillsPerGroup: 40,
  maxSkillGroups: 12, // max skill groups in skills[]
  maxExtraItems: 20, // max items within a single extras group
  maxExtraGroups: 12, // max groups in extras[]
} as const;
