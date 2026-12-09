/**
 * @file
 *
 * Guards `lib/cv/focus.ts` — the pure mapping from a review finding to the DOM
 * id the editor renders for it (plan `30-cv-builder.md` §4 Task 6).
 *
 * The two files this mapping connects (`lib/cv/review.ts` finding shapes and
 * `app/(routes)/cv-builder/_components/editor/*` rendered ids) are not linked
 * by a type. `tsc` cannot tell that `"cv-experience-0-bullets-item-1"` is the
 * id `StringListEditor` actually renders, and a dead click is silent at
 * runtime (no element found → no focus, no error). So this test pins the
 * literal id strings as the contract.
 *
 * Coverage is one case per mapped field/section, plus the failure modes that
 * would otherwise crash or mis-focus: `pages.too-many` (layout), a falsy-but-
 * valid index of 0, missing index where required, and unknown fields.
 *
 * The last test reads the editor source itself. The expectations above are
 * still literals written by hand, so on their own they pin the mapper against
 * whatever the author believed the editor renders — which is exactly the bug
 * the first version shipped. The source gate makes the other half of the
 * contract observable: rename an id in `editor/*.tsx` and this file fails,
 * instead of a click silently doing nothing.
 */

const EDITOR_DIR = new URL(
  "../app/(routes)/cv-builder/_components/editor/",
  import.meta.url,
);

function editorSource(file: string): string {
  return readFileSync(new URL(file, EDITOR_DIR), "utf8");
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { findingFocusId } from "../lib/cv/focus";
import type { CvFinding } from "../lib/cv/review";

function finding(overrides: Partial<CvFinding>): CvFinding {
  return {
    id: "test.finding",
    severity: "warning",
    section: "contact",
    message: "test",
    ...overrides,
  };
}

test("contact fields map to the ids ContactSection renders", () => {
  // Literal pairs, not `cv-contact-${field}`: the first version of this test
  // used the implementation's own formula, so it agreed with a mapper that
  // pointed at `cv-contact-fullName` while the editor rendered
  // `cv-contact-full-name`. Both were wrong together and the test was green.
  const cases: Array<[string, string]> = [
    ["fullName", "cv-contact-full-name"],
    ["headline", "cv-contact-headline"],
    ["email", "cv-contact-email"],
    ["phone", "cv-contact-phone"],
    ["location", "cv-contact-location"],
    ["website", "cv-contact-website"],
    ["linkedin", "cv-contact-linkedin"],
    ["github", "cv-contact-github"],
  ];
  for (const [field, expected] of cases) {
    assert.equal(
      findingFocusId(finding({ section: "contact", field })),
      expected,
      field,
    );
  }
});

test("summary maps to cv-summary", () => {
  assert.equal(
    findingFocusId(
      finding({
        id: "summary.too-long",
        severity: "tip",
        section: "summary",
        field: "summary",
      }),
    ),
    "cv-summary",
  );
});

test("experience date/role fields map to the entry id", () => {
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 2, field: "start" }),
    ),
    "cv-experience-2-start",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 0, field: "end" }),
    ),
    "cv-experience-0-end",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 1, field: "company" }),
    ),
    "cv-experience-1-company",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 1, field: "role" }),
    ),
    "cv-experience-1-role",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 1, field: "location" }),
    ),
    "cv-experience-1-location",
  );
});

test("experience bullet maps to the StringListEditor row id (entryIndex 0 is valid)", () => {
  // entryIndex 0 is the first entry — a falsy-index bug would return null here.
  assert.equal(
    findingFocusId(
      finding({
        section: "experience",
        entryIndex: 0,
        lineIndex: 0,
        field: "bullets",
      }),
    ),
    "cv-experience-0-bullets-item-0",
  );
  assert.equal(
    findingFocusId(
      finding({
        section: "experience",
        entryIndex: 1,
        lineIndex: 3,
        field: "bullets",
      }),
    ),
    "cv-experience-1-bullets-item-3",
  );
});

test("project fields map, including bullets and tech rows", () => {
  assert.equal(
    findingFocusId(
      finding({ section: "projects", entryIndex: 0, field: "name" }),
    ),
    "cv-project-0-name",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "projects", entryIndex: 0, field: "link" }),
    ),
    "cv-project-0-link",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "projects", entryIndex: 2, field: "start" }),
    ),
    "cv-project-2-start",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "projects", entryIndex: 2, field: "end" }),
    ),
    "cv-project-2-end",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "projects", entryIndex: 0, field: "current" }),
    ),
    "cv-project-0-current",
  );
  assert.equal(
    findingFocusId(
      finding({
        section: "projects",
        entryIndex: 1,
        lineIndex: 2,
        field: "bullets",
      }),
    ),
    "cv-project-1-bullets-item-2",
  );
  assert.equal(
    findingFocusId(
      finding({
        section: "projects",
        entryIndex: 0,
        lineIndex: 1,
        field: "tech",
      }),
    ),
    "cv-project-0-tech-item-1",
  );
});

test("projects.none (section-level, no entryIndex) maps to the projects section", () => {
  assert.equal(
    findingFocusId(
      finding({ id: "projects.none", section: "projects", field: "projects" }),
    ),
    "cv-projects",
  );
});

test("education fields map to the entry id", () => {
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 0, field: "institution" }),
    ),
    "cv-education-0-institution",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 0, field: "degree" }),
    ),
    "cv-education-0-degree",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 1, field: "location" }),
    ),
    "cv-education-1-location",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 1, field: "start" }),
    ),
    "cv-education-1-start",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 1, field: "end" }),
    ),
    "cv-education-1-end",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "education", entryIndex: 0, field: "details" }),
    ),
    "cv-education-0-details",
  );
});

test("skills section-level finding maps to the skills section; item maps to row id", () => {
  assert.equal(
    findingFocusId(
      finding({ id: "skills.too-few", section: "skills", field: "skills" }),
    ),
    "cv-skills",
  );
  assert.equal(
    findingFocusId(
      finding({
        section: "skills",
        entryIndex: 0,
        lineIndex: 0,
        field: "items",
      }),
    ),
    "cv-skill-group-0-items-item-0",
  );
  assert.equal(
    findingFocusId(
      finding({ section: "skills", entryIndex: 1, field: "group" }),
    ),
    "cv-skill-group-1-name",
  );
});

test("extras label and item map to the group ids", () => {
  assert.equal(
    findingFocusId(
      finding({ section: "extras", entryIndex: 0, field: "label" }),
    ),
    "cv-extra-group-0-label",
  );
  assert.equal(
    findingFocusId(
      finding({
        section: "extras",
        entryIndex: 2,
        lineIndex: 0,
        field: "items",
      }),
    ),
    "cv-extra-group-2-items-item-0",
  );
});

test("pages.too-many is a layout finding and returns null (caller scrolls preview)", () => {
  assert.equal(
    findingFocusId(
      finding({
        id: "pages.too-many",
        severity: "tip",
        section: "summary",
        field: "layout",
      }),
    ),
    null,
  );
});

test("unmappable shapes return null instead of throwing", () => {
  // Missing entryIndex where one is required.
  assert.equal(
    findingFocusId(finding({ section: "experience", field: "start" })),
    null,
  );
  // Missing lineIndex for a list row.
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: 0, field: "bullets" }),
    ),
    null,
  );
  // Unknown field.
  assert.equal(
    findingFocusId(finding({ section: "contact", field: "fax" })),
    null,
  );
  // Unknown section (defensive).
  assert.equal(
    findingFocusId(
      finding({ section: "nope" as CvFinding["section"], field: "x" }),
    ),
    null,
  );
  // Negative index.
  assert.equal(
    findingFocusId(
      finding({ section: "experience", entryIndex: -1, field: "start" }),
    ),
    null,
  );
});

// ---------------------------------------------------------------------------
// Source gate: the ids the mapper produces must exist in the editor's markup.
//
// This is the direction the literal expectations cannot see. Each entry names
// the file that renders a family of ids, the `idPrefix` it derives them from,
// and the suffixes the mapper can emit for that family. If a section renames
// `-company` to `-employer`, this fails here rather than at a dead click.
// ---------------------------------------------------------------------------

test("every dynamic id the mapper emits exists in the editor source", () => {
  const families: Array<{
    file: string;
    prefix: string;
    suffixes: string[];
  }> = [
    {
      file: "ExperienceSection.tsx",
      prefix: "cv-experience-${index}",
      suffixes: ["company", "role", "location", "start", "end", "current"],
    },
    {
      file: "ProjectsSection.tsx",
      prefix: "cv-project-${index}",
      suffixes: ["name", "link", "start", "end", "current"],
    },
    {
      file: "EducationSection.tsx",
      prefix: "cv-education-${index}",
      suffixes: [
        "institution",
        "degree",
        "location",
        "start",
        "end",
        "details",
      ],
    },
    {
      file: "SkillsSection.tsx",
      prefix: "cv-skill-group-${index}",
      suffixes: ["name"],
    },
    {
      file: "ExtrasSection.tsx",
      prefix: "cv-extra-group-${index}",
      suffixes: ["label"],
    },
  ];

  for (const { file, prefix, suffixes } of families) {
    const source = editorSource(file);
    assert.ok(
      source.includes("idPrefix = `" + prefix + "`"),
      `${file} must declare idPrefix \`${prefix}\``,
    );
    for (const suffix of suffixes) {
      assert.ok(
        source.includes("id={`${idPrefix}-" + suffix + "`}"),
        `${file} must render id={\`\${idPrefix}-${suffix}\`}`,
      );
    }
  }

  // StringListEditor row ids ("<idPrefix>-item-<index>") are the target of
  // every bullets/tech/items finding.
  assert.ok(
    editorSource("fields.tsx").includes("id={`${idPrefix}-item-${index}`}"),
    "fields.tsx must render StringListEditor row ids as `-item-<index>`",
  );
});

test("every static id the mapper emits exists in the editor source", () => {
  const staticIds: Array<[string, string]> = [
    ["ContactSection.tsx", "cv-contact-full-name"],
    ["ContactSection.tsx", "cv-contact-headline"],
    ["ContactSection.tsx", "cv-contact-email"],
    ["ContactSection.tsx", "cv-contact-phone"],
    ["ContactSection.tsx", "cv-contact-location"],
    ["ContactSection.tsx", "cv-contact-website"],
    ["ContactSection.tsx", "cv-contact-linkedin"],
    ["ContactSection.tsx", "cv-contact-github"],
    ["ContactSection.tsx", "cv-summary"],
    ["SkillsSection.tsx", "cv-skills"],
    ["ProjectsSection.tsx", "cv-projects"],
  ];

  for (const [file, id] of staticIds) {
    assert.ok(
      editorSource(file).includes(`id="${id}"`),
      `${file} must render id="${id}"`,
    );
  }
});
