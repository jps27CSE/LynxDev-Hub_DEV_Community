/**
 * @file
 *
 * Maps a {@link CvFinding} to the DOM id of the editor control it refers to.
 *
 * ## Why this is a pure module (and not inlined in JSX)
 *
 * The review panel (Task 6) renders a button per finding and needs to focus the
 * matching editor field on click. The editor's ids are string conventions
 * spread across `editor/*.tsx` and `editor/fields.tsx` — there is no shared
 * "id registry" type that ties them together, and `tsc` cannot tell that
 * `"cv-experience-0-bullets-item-1"` is the id a `StringListEditor` actually
 * renders. A typo produces a click that silently does nothing (the handler
 * finds no element and returns), which no gate catches.
 *
 * Keeping the mapping here — pure, no DOM, no React — makes it unit-testable.
 * `tests/cv-focus.test.ts` pins the literal id strings; a drift on either side
 * (a renamed id in the editor, or a wrong field name in the engine) fails a
 * named test instead of shipping a dead button.
 *
 * ## Contract
 *
 * - Returns the DOM id string the editor renders for that finding's target.
 * - Returns `null` for a layout finding (`pages.too-many`, `field:"layout"`)
 *   because it has no field — the caller scrolls the preview (`#cv-preview`)
 *   instead. Also returns `null` for any shape that cannot be mapped (unknown
 *   section/field, or a missing `entryIndex`/`lineIndex` where one is
 *   required). Never throws: a stale finding must not crash a click.
 * - `entryIndex`/`lineIndex` may be `0` (a real, first item). Checks use
 *   `typeof === "number"`, never truthiness.
 */
import type { CvFinding } from "./review";

/**
 * Contact field (as `reviewCv` emits it) -> the id segment `ContactSection`
 * renders.
 *
 * A table rather than `${field}` because the two vocabularies differ:
 * `fullName` renders as `cv-contact-full-name`, not `cv-contact-fullName`.
 * That is not cosmetic — the template form shipped a dead click for
 * `contact.missing-name`, the first finding every new user sees, and the
 * unit test could not catch it because it asserted the same template.
 */
const CONTACT_ID_SEGMENT: Record<string, string> = {
  fullName: "full-name",
  headline: "headline",
  email: "email",
  phone: "phone",
  location: "location",
  website: "website",
  linkedin: "linkedin",
  github: "github",
};

const EXPERIENCE_FIELDS = new Set([
  "company",
  "role",
  "location",
  "start",
  "end",
  "current",
]);

const PROJECT_FIELDS = new Set(["name", "link", "start", "end", "current"]);

const EDUCATION_FIELDS = new Set([
  "institution",
  "degree",
  "location",
  "start",
  "end",
  "details",
]);

function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function stringListItemId(idPrefix: string, lineIndex: unknown): string | null {
  if (!isIndex(lineIndex)) return null;
  return `${idPrefix}-item-${lineIndex}`;
}

/**
 * Maps a finding to the editor DOM id it should focus.
 *
 * Returns `null` when there is no focusable field target (layout findings) or
 * when the finding shape is not one this mapper knows about.
 */
export function findingFocusId(finding: CvFinding): string | null {
  const { section, field, entryIndex, lineIndex } = finding;

  // Layout / page-estimate finding: not a field. The panel scrolls the preview.
  if (field === "layout") return null;

  switch (section) {
    case "contact": {
      // `Object.hasOwn`, not a bare lookup: a field of "toString" would
      // otherwise hit the prototype chain and render a nonsense id.
      if (
        typeof field !== "string" ||
        !Object.hasOwn(CONTACT_ID_SEGMENT, field)
      )
        return null;
      return `cv-contact-${CONTACT_ID_SEGMENT[field]}`;
    }

    case "summary": {
      if (field === "summary") return "cv-summary";
      return null;
    }

    case "skills": {
      // Section-level finding (e.g. "too few skills") — focus the skills section.
      if (field === "skills" && !isIndex(entryIndex)) return "cv-skills";
      // Per-group field (defensive; no current rule emits this, but the shape is known).
      if (field === "group" && isIndex(entryIndex)) {
        return `cv-skill-group-${entryIndex}-name`;
      }
      // Per-item finding inside a skill group.
      if (field === "items" && isIndex(entryIndex)) {
        return stringListItemId(
          `cv-skill-group-${entryIndex}-items`,
          lineIndex,
        );
      }
      return null;
    }

    case "experience": {
      if (!isIndex(entryIndex)) return null;
      if (field === "bullets") {
        return stringListItemId(
          `cv-experience-${entryIndex}-bullets`,
          lineIndex,
        );
      }
      if (typeof field === "string" && EXPERIENCE_FIELDS.has(field)) {
        return `cv-experience-${entryIndex}-${field}`;
      }
      return null;
    }

    case "projects": {
      // Section-level finding (e.g. "no projects").
      if (field === "projects" && !isIndex(entryIndex)) return "cv-projects";
      if (!isIndex(entryIndex)) return null;
      if (field === "bullets") {
        return stringListItemId(`cv-project-${entryIndex}-bullets`, lineIndex);
      }
      if (field === "tech") {
        return stringListItemId(`cv-project-${entryIndex}-tech`, lineIndex);
      }
      if (typeof field === "string" && PROJECT_FIELDS.has(field)) {
        return `cv-project-${entryIndex}-${field}`;
      }
      return null;
    }

    case "education": {
      if (!isIndex(entryIndex)) return null;
      if (typeof field === "string" && EDUCATION_FIELDS.has(field)) {
        return `cv-education-${entryIndex}-${field}`;
      }
      return null;
    }

    case "extras": {
      if (!isIndex(entryIndex)) return null;
      if (field === "label") {
        return `cv-extra-group-${entryIndex}-label`;
      }
      if (field === "items") {
        return stringListItemId(
          `cv-extra-group-${entryIndex}-items`,
          lineIndex,
        );
      }
      return null;
    }

    default:
      return null;
  }
}
