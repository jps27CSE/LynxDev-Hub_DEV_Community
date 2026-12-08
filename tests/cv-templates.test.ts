/**
 * Manifest gate for the CV template registry.
 *
 * A hand-maintained registry drifts silently: a preset can drop a section, a
 * section can be invented, an id can be added to the type but not the list (or
 * the other way round), or an ATS-safety token can be nudged out of range.
 * `tsc` does not catch an orphan entry or a missing one, and the renderer would
 * just quietly render the wrong thing. These tests pin the registry in BOTH
 * directions (ids <-> entries, sections <-> declared order) and assert the
 * ATS-safety invariants the "ATS-safe" claim depends on.
 *
 * Pure data only — no DOM, no React render, no DB.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CV_SECTIONS } from "../config/cv/types";
import {
  CV_TEMPLATES,
  DEFAULT_TEMPLATE_ID,
  getCvTemplate,
  isCvTemplateId,
  TEMPLATE_SECTION_UNIVERSE,
} from "../config/cv/templates";

const EXPECTED_IDS = ["standard", "modern", "compact", "academic"] as const;

describe("cv template registry — manifest", () => {
  it("exposes exactly the four v1 presets in display order, no duplicates", () => {
    const ids = CV_TEMPLATES.map((t) => t.id);
    assert.deepEqual(ids, [...EXPECTED_IDS]);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("DEFAULT_TEMPLATE_ID is standard and exists in the registry", () => {
    assert.equal(DEFAULT_TEMPLATE_ID, "standard");
    assert.ok(CV_TEMPLATES.some((t) => t.id === DEFAULT_TEMPLATE_ID));
  });

  it("every registry id is recognised by isCvTemplateId (id -> guard)", () => {
    for (const t of CV_TEMPLATES) {
      assert.equal(isCvTemplateId(t.id), true, `${t.id} should be recognised`);
    }
  });

  it("every expected CvTemplateId literal has a registry entry (guard/id -> entry)", () => {
    for (const id of EXPECTED_IDS) {
      assert.equal(isCvTemplateId(id), true);
      assert.ok(
        CV_TEMPLATES.some((t) => t.id === id),
        `missing registry entry for ${id}`,
      );
    }
  });

  it("isCvTemplateId rejects unknown, wrong-case, empty, and non-string values", () => {
    for (const bad of ["Standard", "", "google", "nope", "STANDARD"]) {
      assert.equal(isCvTemplateId(bad), false, `should reject ${bad}`);
    }
    assert.equal(isCvTemplateId(null), false);
    assert.equal(isCvTemplateId(undefined), false);
    assert.equal(isCvTemplateId(42), false);
  });
});

describe("cv template registry — getCvTemplate", () => {
  it("resolves each known id to its own template", () => {
    for (const id of EXPECTED_IDS) {
      assert.equal(getCvTemplate(id).id, id);
    }
  });

  it("falls back to standard for unknown / empty input (never throws)", () => {
    for (const bad of ["nope", "", "Standard", "google", "academic "]) {
      assert.equal(getCvTemplate(bad).id, "standard");
    }
  });
});

describe("cv template registry — section-order manifest (both directions)", () => {
  it("the section universe matches the CV_SECTIONS source of truth", () => {
    assert.deepEqual([...TEMPLATE_SECTION_UNIVERSE], [...CV_SECTIONS]);
  });

  it("every template lists every CvSection exactly once (no orphan, no duplicate)", () => {
    const universe = [...CV_SECTIONS].sort();
    for (const t of CV_TEMPLATES) {
      const order = [...t.sectionOrder];
      assert.equal(
        new Set(order).size,
        order.length,
        `${t.id} has a duplicate section`,
      );
      assert.deepEqual(
        [...order].sort(),
        universe,
        `${t.id} sectionOrder must cover every CvSection exactly once`,
      );
    }
  });

  it("no template invents a section outside CV_SECTIONS", () => {
    const allowed = new Set<string>(CV_SECTIONS);
    for (const t of CV_TEMPLATES) {
      for (const section of t.sectionOrder) {
        assert.ok(allowed.has(section), `${t.id} invented section ${section}`);
      }
    }
  });

  it("every CvSection appears in every template order (section -> template)", () => {
    for (const section of CV_SECTIONS) {
      for (const t of CV_TEMPLATES) {
        assert.ok(
          t.sectionOrder.includes(section),
          `${section} missing from ${t.id}`,
        );
      }
    }
  });
});

describe("cv template registry — section orders match the plan", () => {
  it("standard: experience, projects, skills, education in that relative order", () => {
    assert.deepEqual(
      [...getCvTemplate("standard").sectionOrder],
      [
        "contact",
        "summary",
        "experience",
        "projects",
        "skills",
        "education",
        "extras",
      ],
    );
  });

  it("modern: experience, projects, skills, education in that relative order", () => {
    assert.deepEqual(
      [...getCvTemplate("modern").sectionOrder],
      [
        "contact",
        "summary",
        "experience",
        "projects",
        "skills",
        "education",
        "extras",
      ],
    );
  });

  it("compact: experience, projects, skills, education in that relative order", () => {
    assert.deepEqual(
      [...getCvTemplate("compact").sectionOrder],
      [
        "contact",
        "summary",
        "experience",
        "projects",
        "skills",
        "education",
        "extras",
      ],
    );
  });

  it("academic: education-first, extras (publications/coursework surface) before experience", () => {
    assert.deepEqual(
      [...getCvTemplate("academic").sectionOrder],
      [
        "contact",
        "summary",
        "education",
        "extras",
        "experience",
        "skills",
        "projects",
      ],
    );
  });

  it("all four lead with contact then summary (header-positioned, still declared)", () => {
    for (const t of CV_TEMPLATES) {
      assert.equal(
        t.sectionOrder[0],
        "contact",
        `${t.id} must lead with contact`,
      );
      assert.equal(
        t.sectionOrder[1],
        "summary",
        `${t.id} must put summary second`,
      );
    }
  });
});

describe("cv template registry — ATS-safety token invariants", () => {
  it("body size is within the ATS-safe 10–11 pt range", () => {
    for (const t of CV_TEMPLATES) {
      assert.ok(
        t.tokens.bodySizePt >= 10 && t.tokens.bodySizePt <= 11,
        `${t.id}`,
      );
    }
  });

  it("page margin is within the 12–15 mm range", () => {
    for (const t of CV_TEMPLATES) {
      assert.ok(t.tokens.marginMm >= 12 && t.tokens.marginMm <= 15, `${t.id}`);
    }
  });

  it("font family is a supported single-column-safe category", () => {
    for (const t of CV_TEMPLATES) {
      assert.ok(["serif", "sans"].includes(t.tokens.fontFamily), `${t.id}`);
    }
  });

  it("density is explicit (normal or compact) and compact is the compact preset", () => {
    for (const t of CV_TEMPLATES) {
      assert.ok(["normal", "compact"].includes(t.tokens.density), `${t.id}`);
    }
    assert.equal(getCvTemplate("compact").tokens.density, "compact");
    for (const id of ["standard", "modern", "academic"] as const) {
      assert.equal(getCvTemplate(id).tokens.density, "normal", id);
    }
  });

  it("at most a single accent rule is allowed and only modern enables it", () => {
    for (const t of CV_TEMPLATES) {
      assert.equal(typeof t.tokens.accentRule, "boolean");
    }
    assert.equal(getCvTemplate("modern").tokens.accentRule, true);
    assert.equal(getCvTemplate("standard").tokens.accentRule, false);
    assert.equal(getCvTemplate("compact").tokens.accentRule, false);
    assert.equal(getCvTemplate("academic").tokens.accentRule, false);
  });

  it("no colour/icon/layout-escape tokens exist beyond the declared surface", () => {
    const allowedKeys = new Set([
      "fontFamily",
      "nameSizePt",
      "bodySizePt",
      "lineHeight",
      "headingTracking",
      "headingStyle",
      "sectionGapMm",
      "marginMm",
      "accentRule",
      "density",
    ]);
    for (const t of CV_TEMPLATES) {
      const keys = Object.keys(t.tokens).sort();
      assert.deepEqual(
        keys,
        [...allowedKeys].sort(),
        `${t.id} token surface drifted`,
      );
      // No colour channel / icon / column token smuggled in.
      for (const forbidden of [
        "color",
        "accentColor",
        "icon",
        "icons",
        "columns",
        "sidebar",
      ]) {
        assert.equal(
          forbidden in t.tokens,
          false,
          `${t.id} must not define ${forbidden}`,
        );
      }
    }
  });
});

describe("cv template registry — heading treatment tokens", () => {
  it("standard uses serif + small-caps headings (not smuggled into label)", () => {
    const t = getCvTemplate("standard");
    assert.equal(t.tokens.fontFamily, "serif");
    assert.equal(t.tokens.headingStyle, "small-caps");
    assert.equal(t.tokens.headingTracking, "normal");
  });

  it("modern uses sans + tracking-wide uppercase headings with an accent rule", () => {
    const t = getCvTemplate("modern");
    assert.equal(t.tokens.fontFamily, "sans");
    assert.equal(t.tokens.headingStyle, "uppercase");
    assert.equal(t.tokens.headingTracking, "wider");
    assert.equal(t.tokens.accentRule, true);
  });

  it("compact uses sans + tighter rhythm (smaller body, smaller gap/margin)", () => {
    const t = getCvTemplate("compact");
    assert.equal(t.tokens.fontFamily, "sans");
    assert.equal(t.tokens.bodySizePt, 10);
    assert.ok(
      t.tokens.sectionGapMm < getCvTemplate("standard").tokens.sectionGapMm,
    );
    assert.ok(t.tokens.marginMm <= getCvTemplate("standard").tokens.marginMm);
  });

  it("academic uses serif + small-caps headings and is education-first", () => {
    const t = getCvTemplate("academic");
    assert.equal(t.tokens.fontFamily, "serif");
    assert.equal(t.tokens.headingStyle, "small-caps");
    assert.equal(t.sectionOrder[2], "education");
  });
});

describe("cv template registry — copy invariants", () => {
  it("every template has a non-empty label and description", () => {
    for (const t of CV_TEMPLATES) {
      assert.equal(typeof t.label, "string");
      assert.ok(t.label.trim().length > 0, `${t.id} label`);
      assert.equal(typeof t.description, "string");
      assert.ok(t.description.trim().length > 0, `${t.id} description`);
    }
  });

  it("no description claims an endorsement (google/netflix/faang)", () => {
    const banned = /google|netflix|faang/i;
    for (const t of CV_TEMPLATES) {
      assert.equal(
        banned.test(t.description),
        false,
        `${t.id} description must not claim endorsement: ${t.description}`,
      );
      assert.equal(banned.test(t.label), false, `${t.id} label`);
    }
  });
});
