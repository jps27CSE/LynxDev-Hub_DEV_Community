/**
 * @file
 *
 * Deterministic review findings for CV data (plan `30-cv-builder.md` §2 D5,
 * D6, D7, D10). This is the "integrity checks" layer: it turns a
 * {@link CvData} into a list of actionable findings the editor can point at.
 *
 * Guarantees (pinned by `tests/cv-review.test.ts`):
 * - Pure and dependency-free at runtime except for `lib/cv/dates.ts` and the
 *   type/constant imports from `config/cv/types.ts`. No DOM, no localStorage,
 *   no React, no DB, no logging — safe under `node:test` and inside a Client
 *   Component.
 * - Deterministic: same input -> same findings in the same order. Output is
 *   sorted by `CV_SECTIONS` order, then `entryIndex`, then `lineIndex`, then
 *   `id`.
 * - Never throws for any `CvData` that passed the serialization gate, and
 *   never mutates its input.
 * - Findings carry NO user-authored text in `message`. Location is identified
 *   by section/index ("Experience entry 2 has no end date"), never by echoing
 *   a company name, project name, or bullet. A CV is PII and messages may be
 *   surfaced in logs or tooltips.
 *
 * Non-goals / deliberate omissions:
 * - No invented rules beyond the plan's table. No "style score", no AI, no
 *   grammar checks.
 * - No defensive handling for impossible shapes (e.g. missing arrays on a
 *   value cast as `CvData`). The serialization gate owns shape validity; this
 *   module assumes the type contract.
 * - Page count is never guessed here. `pages.too-many` fires only when the
 *   caller supplies a measured `estimatedPages` (Task 5 / DOM measurement).
 */
import { CV_SECTIONS, type CvData, type CvSection } from "@/config/cv/types";
import { compareMonths, isValidMonth } from "./dates";

export type CvFindingSeverity = "error" | "warning" | "tip";

export type CvFinding = {
  /** Stable machine id, e.g. "contact.missing-email". */
  id: string;
  severity: CvFindingSeverity;
  section: CvSection;
  /** Human-readable sentence. Contains no user-authored text. */
  message: string;
  /** Index in the section array (experience/projects/education/skills/extras). */
  entryIndex?: number;
  /** Bullet index within an entry. */
  lineIndex?: number;
  /** Field name the editor should focus, e.g. "email", "start", "bullets". */
  field?: string;
};

export type CvReviewOptions = {
  /**
   * Measured page count from the rendered document (Task 5). Omit to skip the
   * page rule — this module never guesses a page count.
   */
  estimatedPages?: number;
};

export type CvReviewSummary = {
  errors: number;
  warnings: number;
  tips: number;
  total: number;
};

/**
 * Weak bullet openers that describe activity instead of impact. Matched
 * case-insensitively against the start of the bullet after trimming leading
 * whitespace. Order does not matter (we check with startsWith).
 */
const WEAK_OPENERS = [
  "responsible for",
  "worked on",
  "helped",
  "assisted",
  "participated in",
  "involved in",
] as const;

/**
 * Heuristic characters-per-line for a 10.5 pt body line at the template width.
 * Not a measurement — the real page count comes from the DOM in Task 5. Used
 * only for the `summary.too-long` tip.
 */
const SUMMARY_CHARS_PER_LINE = 95;
const SUMMARY_MAX_LINES = 3;
const BULLET_MAX_CHARS = 160;
const MIN_SKILL_ITEMS = 5;

const SECTION_ORDER = new Map<CvSection, number>(
  CV_SECTIONS.map((section, index) => [section, index]),
);

function sectionRank(section: CvSection): number {
  return SECTION_ORDER.get(section) ?? Number.MAX_SAFE_INTEGER;
}

function compareFindings(a: CvFinding, b: CvFinding): number {
  const sectionDiff = sectionRank(a.section) - sectionRank(b.section);
  if (sectionDiff !== 0) return sectionDiff;

  const aEntry = a.entryIndex ?? -1;
  const bEntry = b.entryIndex ?? -1;
  if (aEntry !== bEntry) return aEntry - bEntry;

  const aLine = a.lineIndex ?? -1;
  const bLine = b.lineIndex ?? -1;
  if (aLine !== bLine) return aLine - bLine;

  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function isBlank(value: string): boolean {
  return value.trim() === "";
}

function isEmptyBullet(bullet: string): boolean {
  return bullet.trim() === "";
}

function normalizeBullet(bullet: string): string {
  return bullet.trim().replace(/\s+/g, " ").toLowerCase();
}

function hasWeakOpener(bullet: string): boolean {
  const normalized = bullet.trimStart().toLowerCase();
  return WEAK_OPENERS.some((opener) => normalized.startsWith(opener));
}

function countSkillItems(data: CvData): number {
  let total = 0;
  for (const group of data.skills) {
    total += group.items.length;
  }
  return total;
}

type BulletLocation = {
  section: "experience" | "projects";
  entryIndex: number;
  lineIndex: number;
  bullet: string;
};

function collectBullets(data: CvData): BulletLocation[] {
  const locations: BulletLocation[] = [];

  data.experience.forEach((entry, entryIndex) => {
    entry.bullets.forEach((bullet, lineIndex) => {
      if (isEmptyBullet(bullet)) return;
      locations.push({
        section: "experience",
        entryIndex,
        lineIndex,
        bullet,
      });
    });
  });

  data.projects.forEach((entry, entryIndex) => {
    entry.bullets.forEach((bullet, lineIndex) => {
      if (isEmptyBullet(bullet)) return;
      locations.push({
        section: "projects",
        entryIndex,
        lineIndex,
        bullet,
      });
    });
  });

  return locations;
}

function pushBulletFindings(
  findings: CvFinding[],
  location: BulletLocation,
): void {
  const { section, entryIndex, lineIndex, bullet } = location;
  const entryLabel = section === "experience" ? "Experience" : "Project";
  const entryNumber = entryIndex + 1;
  const bulletNumber = lineIndex + 1;

  if (bullet.length > BULLET_MAX_CHARS) {
    findings.push({
      id: "bullet.too-long",
      severity: "warning",
      section,
      entryIndex,
      lineIndex,
      field: "bullets",
      message: `${entryLabel} entry ${entryNumber}, bullet ${bulletNumber} is longer than ${BULLET_MAX_CHARS} characters and may wrap past two lines.`,
    });
  }

  if (!/\d/.test(bullet)) {
    findings.push({
      id: "bullet.no-metric",
      severity: "warning",
      section,
      entryIndex,
      lineIndex,
      field: "bullets",
      message: `${entryLabel} entry ${entryNumber}, bullet ${bulletNumber} has no number; add a measurable outcome where possible.`,
    });
  }

  if (hasWeakOpener(bullet)) {
    findings.push({
      id: "bullet.weak-opener",
      severity: "warning",
      section,
      entryIndex,
      lineIndex,
      field: "bullets",
      message: `${entryLabel} entry ${entryNumber}, bullet ${bulletNumber} starts with a passive opener; lead with an action and the result.`,
    });
  }
}

function pushDuplicateBulletFindings(
  findings: CvFinding[],
  locations: BulletLocation[],
): void {
  const seen = new Set<string>();

  for (const location of locations) {
    const key = normalizeBullet(location.bullet);
    if (seen.has(key)) {
      const entryLabel =
        location.section === "experience" ? "Experience" : "Project";
      findings.push({
        id: "bullet.duplicate",
        severity: "warning",
        section: location.section,
        entryIndex: location.entryIndex,
        lineIndex: location.lineIndex,
        field: "bullets",
        message: `${entryLabel} entry ${location.entryIndex + 1}, bullet ${location.lineIndex + 1} duplicates an earlier bullet; keep each bullet specific.`,
      });
    } else {
      seen.add(key);
    }
  }
}

/**
 * Reviews a CV and returns deterministic findings.
 *
 * The returned array is a new array; the input is not mutated.
 */
export function reviewCv(
  data: CvData,
  options: CvReviewOptions = {},
): CvFinding[] {
  const findings: CvFinding[] = [];

  // Contact
  if (isBlank(data.contact.fullName)) {
    findings.push({
      id: "contact.missing-name",
      severity: "error",
      section: "contact",
      field: "fullName",
      message: "Full name is missing; a recruiter cannot identify the CV.",
    });
  }

  if (isBlank(data.contact.email)) {
    findings.push({
      id: "contact.missing-email",
      severity: "error",
      section: "contact",
      field: "email",
      message: "Email is missing; there is no way to reply.",
    });
  }

  if (isBlank(data.contact.phone)) {
    findings.push({
      id: "contact.missing-phone",
      severity: "error",
      section: "contact",
      field: "phone",
      message: "Phone number is missing; add a second contact route.",
    });
  }

  // Summary
  const summary = data.summary.trim();
  if (summary.length > 0) {
    const estimatedLines = Math.ceil(summary.length / SUMMARY_CHARS_PER_LINE);
    if (estimatedLines > SUMMARY_MAX_LINES) {
      findings.push({
        id: "summary.too-long",
        severity: "tip",
        section: "summary",
        field: "summary",
        message:
          "Summary is longer than three lines; recruiters skim, so keep it short.",
      });
    }
  }

  // Skills
  if (countSkillItems(data) < MIN_SKILL_ITEMS) {
    findings.push({
      id: "skills.too-few",
      severity: "warning",
      section: "skills",
      field: "skills",
      message:
        "Fewer than 5 skills are listed; ATS keyword matching may miss the CV.",
    });
  }

  // Experience
  data.experience.forEach((entry, entryIndex) => {
    const entryNumber = entryIndex + 1;
    const startValid = isValidMonth(entry.start);
    const endValid = isValidMonth(entry.end);

    if (!startValid) {
      findings.push({
        id: "experience.missing-start",
        severity: "error",
        section: "experience",
        entryIndex,
        field: "start",
        message: `Experience entry ${entryNumber} is missing a valid start date.`,
      });
    }

    if (!entry.current && !endValid) {
      findings.push({
        id: "experience.missing-end",
        severity: "error",
        section: "experience",
        entryIndex,
        field: "end",
        message: `Experience entry ${entryNumber} is missing an end date and is not marked current.`,
      });
    }

    if (
      startValid &&
      endValid &&
      compareMonths(entry.end as string, entry.start) < 0
    ) {
      findings.push({
        id: "experience.reversed-dates",
        severity: "error",
        section: "experience",
        entryIndex,
        field: "end",
        message: `Experience entry ${entryNumber} has an end date before the start date.`,
      });
    }
  });

  // Projects
  if (data.projects.length === 0) {
    findings.push({
      id: "projects.none",
      severity: "warning",
      section: "projects",
      field: "projects",
      message:
        "No projects are listed; projects are the strongest section for junior candidates.",
    });
  }

  // Bullets (experience + projects) and duplicates across both sections.
  const bulletLocations = collectBullets(data);
  for (const location of bulletLocations) {
    pushBulletFindings(findings, location);
  }
  pushDuplicateBulletFindings(findings, bulletLocations);

  // Page count (advisory, only when measured by caller).
  if (options.estimatedPages !== undefined && options.estimatedPages > 1) {
    findings.push({
      id: "pages.too-many",
      severity: "tip",
      section: "summary",
      field: "layout",
      message:
        "The CV is estimated at more than one page; keep it to one page unless you have 10+ years of experience.",
    });
  }

  return findings.sort(compareFindings);
}

/**
 * Summarizes findings by severity. Does not mutate the input array.
 */
export function summarizeFindings(
  findings: readonly CvFinding[],
): CvReviewSummary {
  let errors = 0;
  let warnings = 0;
  let tips = 0;

  for (const finding of findings) {
    if (finding.severity === "error") errors += 1;
    else if (finding.severity === "warning") warnings += 1;
    else tips += 1;
  }

  return { errors, warnings, tips, total: findings.length };
}
