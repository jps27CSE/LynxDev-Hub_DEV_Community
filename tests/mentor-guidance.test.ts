/**
 * @file
 *
 * Pins the mentor's learning manifest (`lib/mentor-guidance.ts`) against the
 * live course and roadmap registries, the filesystem routes, and the curated
 * skill catalog.
 *
 * The manifest is hand-maintained prompt text. Without these gates, adding a
 * course or roadmap silently leaves the mentor telling members it does not
 * exist — the same drift class as the blog TOC and system-design content.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { SKILL_CATALOG, SKILL_CATEGORIES } from "../config/skills";
import { allCourses } from "../config/courses";
import { getAllRoadmaps } from "../config/roadmaps";
import {
  MENTOR_COURSE_TRACKS,
  MENTOR_PLATFORM_AREAS,
  MENTOR_ROADMAP_TRACKS,
  buildLearningSection,
  buildSkillCatalogSection,
} from "../lib/mentor-guidance";

describe("mentor learning manifest drift", () => {
  it("course tracks match every configured course title", () => {
    const manifestTitles = MENTOR_COURSE_TRACKS.map((track) => track.title)
      .slice()
      .sort();
    const courseTitles = allCourses.map((course) => course.title).sort();

    assert.deepEqual(manifestTitles, courseTitles);
  });

  it("roadmap tracks match every configured roadmap title and slug", () => {
    const manifest = MENTOR_ROADMAP_TRACKS.map((track) => ({
      title: track.title,
      slug: track.slug,
    }));
    const roadmaps = getAllRoadmaps().map((roadmap) => ({
      title: roadmap.title,
      slug: roadmap.slug,
    }));

    assert.deepEqual(manifest, roadmaps);
  });

  it("every platform area href resolves to an existing route directory", () => {
    for (const area of MENTOR_PLATFORM_AREAS) {
      const dir = path.join(
        process.cwd(),
        "app",
        "(routes)",
        area.href.slice(1),
      );
      assert.ok(
        fs.existsSync(dir) && fs.statSync(dir).isDirectory(),
        `Platform area "${area.label}" points at missing route directory: ${area.href}`,
      );
    }
  });
});

describe("buildSkillCatalogSection", () => {
  it("returns one line per skill category in catalog order", () => {
    const lines = buildSkillCatalogSection().split("\n");

    assert.equal(lines.length, SKILL_CATEGORIES.length);
    SKILL_CATEGORIES.forEach((category, index) => {
      assert.ok(
        lines[index].startsWith(`${category.label}: `),
        `Line ${index} should start with "${category.label}:"`,
      );
    });
  });

  it("includes every category label and every catalog skill name", () => {
    const section = buildSkillCatalogSection();

    for (const category of SKILL_CATEGORIES) {
      assert.ok(
        section.includes(category.label),
        `missing category ${category.label}`,
      );
    }
    for (const skill of SKILL_CATALOG) {
      assert.ok(section.includes(skill.name), `missing skill ${skill.name}`);
    }
  });

  it("places each catalog skill under its own category line", () => {
    const lines = buildSkillCatalogSection().split("\n");

    for (const category of SKILL_CATEGORIES) {
      const line = lines.find((entry) =>
        entry.startsWith(`${category.label}: `),
      );
      assert.ok(line, `missing line for ${category.label}`);
      const names = SKILL_CATALOG.filter(
        (skill) => skill.category === category.id,
      ).map((skill) => skill.name);
      assert.equal(line, `${category.label}: ${names.join(", ")}`);
    }
  });
});

describe("buildLearningSection", () => {
  it("returns three bullet lines in the documented order", () => {
    const lines = buildLearningSection().split("\n");

    assert.equal(lines.length, 3);
    assert.match(lines[0], /^- Courses: /);
    assert.match(lines[1], /^- Roadmaps: /);
    assert.match(lines[2], /^- Also available: /);
  });

  it("includes every course title, roadmap title, and platform href", () => {
    const section = buildLearningSection();

    for (const course of allCourses) {
      assert.ok(
        section.includes(course.title),
        `missing course ${course.title}`,
      );
    }
    for (const roadmap of getAllRoadmaps()) {
      assert.ok(
        section.includes(roadmap.title),
        `missing roadmap ${roadmap.title}`,
      );
      assert.ok(
        section.includes(`/roadmaps/${roadmap.slug}`),
        `missing roadmap link for ${roadmap.slug}`,
      );
    }
    for (const area of MENTOR_PLATFORM_AREAS) {
      assert.ok(
        section.includes(area.href),
        `missing platform href ${area.href}`,
      );
    }
  });
});

describe("mentor-guidance source boundary", () => {
  it("imports only @/config/skills and never server or React modules", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "lib", "mentor-guidance.ts"),
      "utf8",
    );
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(
      (match) => match[1],
    );

    assert.ok(imports.length > 0, "expected at least one import");
    for (const specifier of imports) {
      assert.equal(
        specifier,
        "@/config/skills",
        `lib/mentor-guidance.ts must only import @/config/skills (found ${specifier})`,
      );
    }
    assert.ok(
      !imports.some((specifier) =>
        /config\/db|config\/courses|config\/roadmaps|react/i.test(specifier),
      ),
    );
  });
});
