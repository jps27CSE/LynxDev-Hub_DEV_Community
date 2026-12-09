/**
 * @file
 *
 * Renders the editor to static HTML and asserts that every element a review
 * finding can point at actually exists in the markup.
 *
 * ## Why this file exists
 *
 * `tests/cv-focus.test.ts` pins the *shape* of the mapper, but it compares
 * hand-written strings against hand-written strings. Two real bugs shipped
 * through that gap:
 *
 * 1. `contact.missing-name` (the first finding every new user sees) mapped to
 *    `cv-contact-fullName`, while `ContactSection` renders
 *    `cv-contact-full-name`. The test asserted `cv-contact-${field}` — the
 *    implementation's own formula — so both were wrong together and the test
 *    stayed green.
 * 2. `EditorSection` received `id="cv-skills"` / `id="cv-projects"` as a prop
 *    and never put it on the element, so `skills.too-few` and `projects.none`
 *    pointed at nothing.
 *
 * A third hand-written table would have the same weakness. So this test renders
 * the component (`react-dom/server`, no browser, no jsdom) and checks membership
 * in the ids that actually came out. Nothing here restates an id string: the
 * expected value is whatever the editor printed, and the assertion is that the
 * mapper agrees with it.
 *
 * Not covered: focus, scroll, or event handling. This proves the target exists,
 * not that clicking it behaves — that stays a manual check.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import CvEditor from "../app/(routes)/cv-builder/_components/CvEditor";
import { EXAMPLE_CV } from "../config/cv/example";
import { findingFocusId } from "../lib/cv/focus";
import { reviewCv, type CvFinding } from "../lib/cv/review";
import { createEmptyCv } from "../lib/cv/serialize";
import type { CvData } from "../config/cv/types";

function renderEditor(data: CvData): string[] {
  const html = renderToStaticMarkup(
    createElement(CvEditor, { data, onChange: () => {} }),
  );
  return Array.from(html.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
}

function finding(overrides: Partial<CvFinding>): CvFinding {
  return {
    id: "synthetic",
    severity: "warning",
    section: "contact",
    message: "synthetic",
    ...overrides,
  };
}

/**
 * One synthetic finding per field the mapper knows how to resolve, using
 * indices that exist in `EXAMPLE_CV` (2 jobs, 2 projects, 1 education entry,
 * 3 skill groups, extras). This is the mapper's whole surface, not a sample.
 */
const MAPPABLE: CvFinding[] = [
  ...(
    [
      "fullName",
      "headline",
      "email",
      "phone",
      "location",
      "website",
      "linkedin",
      "github",
    ] as const
  ).map((field) => finding({ section: "contact", field })),
  finding({ section: "summary", field: "summary" }),
  finding({ section: "skills", field: "skills" }),
  finding({ section: "skills", field: "group", entryIndex: 0 }),
  finding({ section: "skills", field: "items", entryIndex: 0, lineIndex: 0 }),
  ...(["company", "role", "location", "start", "end", "current"] as const).map(
    (field) => finding({ section: "experience", entryIndex: 0, field }),
  ),
  finding({
    section: "experience",
    entryIndex: 0,
    field: "bullets",
    lineIndex: 0,
  }),
  finding({ section: "projects", field: "projects" }),
  ...(["name", "link", "start", "end", "current"] as const).map((field) =>
    finding({ section: "projects", entryIndex: 0, field }),
  ),
  finding({ section: "projects", entryIndex: 0, field: "tech", lineIndex: 0 }),
  finding({
    section: "projects",
    entryIndex: 0,
    field: "bullets",
    lineIndex: 0,
  }),
  ...(
    ["institution", "degree", "location", "start", "end", "details"] as const
  ).map((field) => finding({ section: "education", entryIndex: 0, field })),
  finding({ section: "extras", entryIndex: 0, field: "label" }),
  finding({ section: "extras", entryIndex: 0, field: "items", lineIndex: 0 }),
];

test("every mappable finding points at an id the editor actually renders", () => {
  const ids = new Set(renderEditor(EXAMPLE_CV));

  for (const item of MAPPABLE) {
    const id = findingFocusId(item);
    assert.ok(
      id !== null,
      `${item.section}/${String(item.field)} must map to an id`,
    );
    assert.ok(
      ids.has(id),
      `${item.section}/${String(item.field)} maps to "${id}", which is not in the rendered editor`,
    );
  }
});

test("findings on an empty CV point at rendered elements, not dead ids", () => {
  const data = createEmptyCv();
  const ids = new Set(renderEditor(data));
  const findings = reviewCv(data);

  assert.ok(findings.length > 0, "the empty CV is expected to have findings");

  for (const item of findings) {
    const id = findingFocusId(item);
    // Layout findings deliberately have no element; the panel scrolls instead.
    if (id === null) continue;
    assert.ok(
      ids.has(id),
      `${item.id} maps to "${id}", which is not in the rendered empty editor`,
    );
  }
});

test("review findings on the example CV point at rendered elements", () => {
  const ids = new Set(renderEditor(EXAMPLE_CV));

  for (const item of reviewCv(EXAMPLE_CV, { estimatedPages: 2 })) {
    const id = findingFocusId(item);
    if (id === null) continue;
    assert.ok(ids.has(id), `${item.id} maps to "${id}", which is not rendered`);
  }
});

test("the editor renders no duplicate ids", () => {
  // A duplicate id makes getElementById return the wrong field — a focusing bug
  // that no type or unit test above would see.
  for (const [name, data] of [
    ["example", EXAMPLE_CV],
    ["empty", createEmptyCv()],
  ] as const) {
    const ids = renderEditor(data);
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) duplicates.add(id);
      seen.add(id);
    }
    assert.deepEqual(
      [...duplicates],
      [],
      `${name} CV renders duplicate ids: ${[...duplicates].join(", ")}`,
    );
  }
});
