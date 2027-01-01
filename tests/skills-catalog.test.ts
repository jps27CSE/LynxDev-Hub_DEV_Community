/**
 * @file
 *
 * Pins `config/skills.ts` — the dependency-free skill catalog and suggestion
 * rules shared by the profile skill combobox (client) and the mentor prompt
 * (server).
 *
 * Catalog integrity is asserted in both directions: every suggestion points at
 * a real category, every category has at least one suggestion, and canonical
 * names / aliases cannot collide (an alias equal to another canonical name
 * would make suggestion exclusion and category summaries ambiguous).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_PROFILE_SKILLS,
  SKILL_CATALOG,
  SKILL_CATEGORIES,
  isSameSkill,
  isSkillSelected,
  normalizeSkillQuery,
  suggestSkills,
  summarizeSkillCategories,
} from "../config/skills";

describe("skill catalog integrity", () => {
  it("exposes nine categories with the expected ids and labels", () => {
    assert.deepEqual(
      SKILL_CATEGORIES.map((category) => category.id),
      [
        "languages",
        "frontend",
        "backend",
        "data",
        "ai",
        "devops",
        "testing",
        "stacks",
        "fundamentals",
      ],
    );
    assert.deepEqual(
      SKILL_CATEGORIES.map((category) => category.label),
      [
        "Languages",
        "Frontend",
        "Backend",
        "Databases & Data",
        "AI & ML",
        "DevOps & Cloud",
        "Testing",
        "Modern Stacks",
        "CS Fundamentals",
      ],
    );
  });

  it("has unique canonical names case-insensitively", () => {
    const names = SKILL_CATALOG.map((skill) => skill.name.toLowerCase());
    assert.equal(new Set(names).size, names.length);
  });

  it("has unique aliases and no alias equal to any canonical name", () => {
    const canonical = new Set(
      SKILL_CATALOG.map((skill) => skill.name.toLowerCase()),
    );
    const aliases = SKILL_CATALOG.flatMap((skill) =>
      (skill.aliases ?? []).map((alias) => alias.toLowerCase()),
    );

    assert.equal(new Set(aliases).size, aliases.length);
    for (const alias of aliases) {
      assert.ok(
        !canonical.has(alias),
        `alias "${alias}" collides with a canonical skill name`,
      );
    }
  });

  it("points every suggestion at an existing category", () => {
    const categoryIds = new Set(
      SKILL_CATEGORIES.map((category) => category.id),
    );
    for (const skill of SKILL_CATALOG) {
      assert.ok(
        categoryIds.has(skill.category),
        `${skill.name} references unknown category ${skill.category}`,
      );
    }
  });

  it("gives every category at least one suggestion", () => {
    for (const category of SKILL_CATEGORIES) {
      assert.ok(
        SKILL_CATALOG.some((skill) => skill.category === category.id),
        `category ${category.id} has no suggestions`,
      );
    }
  });

  it("pins MAX_PROFILE_SKILLS to 50", () => {
    assert.equal(MAX_PROFILE_SKILLS, 50);
  });

  it("marks the required featured skills", () => {
    for (const name of [
      "React",
      "Next.js",
      "TypeScript",
      "Node.js",
      "Python",
      "PostgreSQL",
      "Docker",
      "AWS",
    ]) {
      const skill = SKILL_CATALOG.find((entry) => entry.name === name);
      assert.ok(skill, `${name} missing from catalog`);
      assert.equal(skill.featured, true, `${name} should be featured`);
    }
  });

  it("includes the required seed skills in their categories", () => {
    const expected: Record<string, string[]> = {
      languages: [
        "TypeScript",
        "JavaScript",
        "Python",
        "Java",
        "C#",
        "C++",
        "Go",
        "Rust",
        "SQL",
        "Bash",
      ],
      frontend: [
        "HTML",
        "CSS",
        "React",
        "Next.js",
        "Vue.js",
        "Angular",
        "SvelteKit",
        "Tailwind CSS",
        "React Native",
        "Redux Toolkit",
      ],
      backend: [
        "Node.js",
        "Express",
        "NestJS",
        "FastAPI",
        "Django",
        "Spring Boot",
        "ASP.NET Core",
        "GraphQL",
        "REST APIs",
        "tRPC",
      ],
      data: [
        "PostgreSQL",
        "MySQL",
        "MongoDB",
        "Redis",
        "Prisma",
        "Drizzle ORM",
        "Elasticsearch",
        "Kafka",
      ],
      ai: [
        "Machine Learning",
        "PyTorch",
        "TensorFlow",
        "LangChain",
        "RAG",
        "Vector Databases",
        "Prompt Engineering",
        "MLOps",
      ],
      devops: [
        "Docker",
        "Kubernetes",
        "AWS",
        "Azure",
        "Google Cloud",
        "CI/CD",
        "GitHub Actions",
        "Terraform",
        "Linux",
        "Nginx",
      ],
      testing: ["Jest", "Vitest", "Playwright", "Cypress", "Testing Library"],
      stacks: [
        "MERN Stack",
        "MEAN Stack",
        "T3 Stack",
        "Full-Stack TypeScript",
        "Serverless",
        "Microservices",
        "Monorepo (Turborepo)",
        "Edge Functions",
      ],
      fundamentals: [
        "Data Structures & Algorithms",
        "System Design",
        "Operating Systems",
        "Computer Networks",
        "Database Design",
      ],
    };

    for (const [category, names] of Object.entries(expected)) {
      for (const name of names) {
        const skill = SKILL_CATALOG.find((entry) => entry.name === name);
        assert.ok(skill, `missing catalog skill ${name}`);
        assert.equal(skill.category, category, `${name} category mismatch`);
      }
    }
  });

  it("includes the required aliases", () => {
    const required: Array<[string, string]> = [
      ["JS", "JavaScript"],
      ["TS", "TypeScript"],
      ["React.js", "React"],
      ["NextJS", "Next.js"],
      ["Node", "Node.js"],
      ["Postgres", "PostgreSQL"],
      ["Tailwind", "Tailwind CSS"],
      ["K8s", "Kubernetes"],
      ["ML", "Machine Learning"],
      ["DSA", "Data Structures & Algorithms"],
    ];

    for (const [alias, canonical] of required) {
      const skill = SKILL_CATALOG.find((entry) => entry.name === canonical);
      assert.ok(skill, `missing catalog skill ${canonical}`);
      assert.ok(
        (skill.aliases ?? []).some(
          (candidate) => candidate.toLowerCase() === alias.toLowerCase(),
        ),
        `${canonical} should have alias ${alias}`,
      );
    }
  });
});

describe("normalizeSkillQuery / isSameSkill", () => {
  it("trims, lowercases, and collapses internal whitespace", () => {
    assert.equal(normalizeSkillQuery("  React   Native  "), "react native");
    assert.equal(normalizeSkillQuery("\tNext.js\n"), "next.js");
    assert.equal(normalizeSkillQuery("   "), "");
  });

  it("compares skills case-insensitively with trimmed/collapsed whitespace", () => {
    assert.equal(isSameSkill("  react  ", "REACT"), true);
    assert.equal(isSameSkill("React  Native", "react native"), true);
    assert.equal(isSameSkill("React", "React Native"), false);
  });
});

describe("isSkillSelected", () => {
  it("matches canonical names and aliases case-insensitively", () => {
    const react = SKILL_CATALOG.find((entry) => entry.name === "React");
    assert.ok(react);
    assert.equal(isSkillSelected(react, ["react"]), true);
    assert.equal(isSkillSelected(react, ["React.js"]), true);
    assert.equal(isSkillSelected(react, ["Vue.js"]), false);
  });
});

describe("suggestSkills — filtering and ranking", () => {
  it("returns featured skills first for an empty query", () => {
    const result = suggestSkills("", [], 8);
    assert.equal(result.length, 8);
    assert.equal(result[0].name, "React");
    assert.equal(result[1].name, "Next.js");
    assert.deepEqual(
      result.map((skill) => skill.name),
      [
        "React",
        "Next.js",
        "TypeScript",
        "Node.js",
        "Python",
        "PostgreSQL",
        "Docker",
        "AWS",
      ],
    );
  });

  it("defaults the limit to 8", () => {
    assert.equal(suggestSkills("", []).length, 8);
  });

  it("ranks name prefix matches first", () => {
    assert.equal(suggestSkills("rea", [], 8)[0].name, "React");
  });

  it("ranks alias prefix matches", () => {
    assert.equal(suggestSkills("js", [], 8)[0].name, "JavaScript");
  });

  it("normalizes the query before matching", () => {
    assert.equal(suggestSkills("  TAILWIND  ", [], 8)[0].name, "Tailwind CSS");
  });

  it("returns an empty array when nothing matches", () => {
    assert.deepEqual(suggestSkills("zzz-no-match", [], 8), []);
  });

  it("returns an empty array when limit is zero or negative", () => {
    assert.deepEqual(suggestSkills("react", [], 0), []);
    assert.deepEqual(suggestSkills("react", [], -1), []);
  });

  it("excludes already selected canonical skills", () => {
    const result = suggestSkills("", ["React"], 8);
    assert.equal(
      result.some((skill) => skill.name === "React"),
      false,
    );
  });

  it("excludes selected skills case-insensitively", () => {
    const result = suggestSkills("react", ["react"], 8);
    assert.equal(
      result.some((skill) => skill.name === "React"),
      false,
    );
  });

  it("excludes catalog skills when an alias is already selected", () => {
    const result = suggestSkills("react", ["React.js"], 8);
    assert.equal(
      result.some((skill) => skill.name === "React"),
      false,
    );
  });

  it("returns nothing when every catalog skill is selected", () => {
    const allNames = SKILL_CATALOG.map((skill) => skill.name);
    assert.deepEqual(suggestSkills("", allNames, 8), []);
  });

  it("applies the limit after filtering selected skills", () => {
    const result = suggestSkills("", ["React"], 3);
    assert.equal(result.length, 3);
    assert.equal(new Set(result.map((skill) => skill.name)).size, 3);
    assert.equal(
      result.some((skill) => skill.name === "React"),
      false,
    );
  });

  it("ranks alias prefix matches above name substring matches", () => {
    const result = suggestSkills("js", [], 8);
    const js = result.findIndex((skill) => skill.name === "JavaScript");
    const next = result.findIndex((skill) => skill.name === "Next.js");
    assert.ok(js >= 0 && next >= 0, "expected JavaScript and Next.js matches");
    assert.ok(js < next, "alias prefix should outrank name substring");
  });
});

describe("summarizeSkillCategories", () => {
  it("returns matched categories in SKILL_CATEGORIES order", () => {
    assert.deepEqual(
      summarizeSkillCategories(["React", "PostgreSQL", "Docker"]).map(
        (category) => category.id,
      ),
      ["frontend", "data", "devops"],
    );
  });

  it("dedupes repeated matches, including aliases and casing", () => {
    const result = summarizeSkillCategories(["React", "react.js", "REACT"]);
    assert.equal(result.length, 1);
    assert.equal(result[0].id, "frontend");
    assert.equal(result[0].label, "Frontend");
  });

  it("ignores custom or unmatched skills", () => {
    assert.deepEqual(summarizeSkillCategories(["CustomMade"]), []);
  });

  it("returns an empty array for an empty selection", () => {
    assert.deepEqual(summarizeSkillCategories([]), []);
  });

  it("orders categories by SKILL_CATEGORIES regardless of input order", () => {
    assert.deepEqual(
      summarizeSkillCategories(["Docker", "React"]).map(
        (category) => category.id,
      ),
      ["frontend", "devops"],
    );
  });
});
