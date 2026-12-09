/**
 * @file
 *
 * Guards `lib/cv/review.ts` — deterministic, PII-safe review findings for CV
 * data (plan `30-cv-builder.md` §2 D5, D6, D7, D10).
 *
 * The review engine is the product's "ATS/integrity checks" layer: it runs in
 * the editor (Client Component) and must also be cheap to run under `node:test`.
 * These tests pin the contract that keeps it honest:
 * - Pure and deterministic: same input -> same findings in the same order; the
 *   input is never mutated.
 * - PII-safe: finding messages identify location by section/index, never by
 *   echoing user-authored text (company names, bullet text, etc.).
 * - The rule set is exactly the plan's table: one firing and one non-firing
 *   case per rule, plus the documented empty-CV minimum set.
 * - No defensive "impossible shape" test is written (e.g. missing arrays on a
 *   cast `CvData`). The serialization gate owns shape validity; the engine
 *   assumes the type contract.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { CV_SECTIONS, type CvData } from "../config/cv/types";
import { createEmptyCv } from "../lib/cv/serialize";
import { reviewCv, summarizeFindings } from "../lib/cv/review";

function cloneCv<T>(value: T): T {
  return structuredClone(value);
}

function baseCv(): CvData {
  return {
    contact: {
      fullName: "Alex Rivera",
      headline: "Software Engineer",
      email: "alex.rivera@example.com",
      phone: "+1 555-0100",
      location: "Bengaluru, India",
      website: "https://alexrivera.dev",
      linkedin: "https://www.linkedin.com/in/alexrivera",
      github: "https://github.com/alexrivera",
    },
    summary: "Backend engineer who ships reliable APIs.",
    skills: [
      { group: "Languages", items: ["TypeScript", "Go", "Python"] },
      { group: "Tools", items: ["Postgres", "Docker"] },
    ],
    experience: [
      {
        company: "Acme Corp",
        role: "Software Engineer",
        location: "Bengaluru, India",
        start: "2022-06",
        end: null,
        current: true,
        bullets: [
          "Built an ingestion service handling 50000 events per minute.",
          "Cut p95 API latency from 420ms to 110ms by reworking query plans.",
        ],
      },
    ],
    projects: [
      {
        name: "Logscope",
        link: "https://github.com/alexrivera/logscope",
        tech: ["Go", "SQLite"],
        start: "2023-01",
        end: "2023-04",
        current: false,
        bullets: ["Built a local log search TUI indexing 2 million lines."],
      },
    ],
    education: [
      {
        institution: "State University",
        degree: "B.S. Computer Science",
        location: "Chennai, India",
        start: "2016-08",
        end: "2020-05",
        details: "GPA 8.4/10.",
      },
    ],
    extras: [{ label: "Awards", items: ["Hackathon Winner 2023"] }],
  };
}

function ids(findings: ReturnType<typeof reviewCv>): string[] {
  return findings.map((finding) => finding.id);
}

function findingsById(
  findings: ReturnType<typeof reviewCv>,
  id: string,
): ReturnType<typeof reviewCv> {
  return findings.filter((finding) => finding.id === id);
}

function assertNoUserTextInMessages(
  data: CvData,
  findings: ReturnType<typeof reviewCv>,
): void {
  // The rule is "no user-authored text in message". We pin it by checking that
  // no message contains a value the user typed into this fixture.
  const userText = [
    data.contact.fullName,
    data.contact.email,
    data.contact.headline,
    data.experience[0]?.company,
    data.experience[0]?.role,
    data.projects[0]?.name,
    data.projects[0]?.bullets[0],
    "Acme Corp",
    "Logscope",
    "alex.rivera@example.com",
  ].filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );

  for (const finding of findings) {
    for (const text of userText) {
      assert.equal(
        finding.message.includes(text),
        false,
        `message leaked user text (${text}): ${finding.message}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Baseline / contract
// ---------------------------------------------------------------------------

test("a clean, fully populated CV produces zero findings", () => {
  const data = baseCv();
  const findings = reviewCv(data);
  assert.deepEqual(findings, []);
  assert.deepEqual(summarizeFindings(findings), {
    errors: 0,
    warnings: 0,
    tips: 0,
    total: 0,
  });
});

test("an empty CV produces the documented minimum set", () => {
  const findings = reviewCv(createEmptyCv());
  // Same section (contact) + no entry/line -> tiebreak by id, so email < name < phone.
  assert.deepEqual(ids(findings), [
    "contact.missing-email",
    "contact.missing-name",
    "contact.missing-phone",
    "skills.too-few",
    "projects.none",
  ]);
  assert.deepEqual(summarizeFindings(findings), {
    errors: 3,
    warnings: 2,
    tips: 0,
    total: 5,
  });
});

test("summarizeFindings returns zeros for an empty array and does not mutate it", () => {
  const findings = [] as ReturnType<typeof reviewCv>;
  const before = JSON.stringify(findings);
  assert.deepEqual(summarizeFindings(findings), {
    errors: 0,
    warnings: 0,
    tips: 0,
    total: 0,
  });
  assert.equal(JSON.stringify(findings), before);
});

test("reviewCv does not mutate its input", () => {
  const data = baseCv();
  data.experience[0].bullets.push(
    "Responsible for keeping the system running.",
  );
  const before = cloneCv(data);
  reviewCv(data);
  assert.deepEqual(data, before);
});

test("findings carry no user-authored text in messages", () => {
  const data = baseCv();
  data.contact.fullName = "";
  data.experience[0].company = "Secret Employer";
  data.experience[0].bullets = ["Responsible for secret launch of 3 services."];
  const findings = reviewCv(data);
  assert.ok(findings.length > 0);
  assertNoUserTextInMessages(data, findings);
});

// ---------------------------------------------------------------------------
// Contact rules
// ---------------------------------------------------------------------------

test("contact.missing-name fires for an empty name and not for a non-empty one", () => {
  const bad = baseCv();
  bad.contact.fullName = "   ";
  const good = baseCv();
  assert.equal(findingsById(reviewCv(bad), "contact.missing-name").length, 1);
  assert.equal(findingsById(reviewCv(good), "contact.missing-name").length, 0);
});

test("contact.missing-email fires for an empty email and not for a non-empty one", () => {
  const bad = baseCv();
  bad.contact.email = "";
  const good = baseCv();
  const [finding] = findingsById(reviewCv(bad), "contact.missing-email");
  assert.ok(finding);
  assert.equal(finding.severity, "error");
  assert.equal(finding.section, "contact");
  assert.equal(finding.field, "email");
  assert.equal(findingsById(reviewCv(good), "contact.missing-email").length, 0);
});

test("contact.missing-phone fires for an empty phone and not for a non-empty one", () => {
  const bad = baseCv();
  bad.contact.phone = " \t ";
  const good = baseCv();
  assert.equal(findingsById(reviewCv(bad), "contact.missing-phone").length, 1);
  assert.equal(findingsById(reviewCv(good), "contact.missing-phone").length, 0);
});

// ---------------------------------------------------------------------------
// Experience date rules
// ---------------------------------------------------------------------------

test("experience.missing-start fires for an invalid start and not for a valid one", () => {
  const bad = baseCv();
  bad.experience[0].start = "2022";
  const good = baseCv();
  const [finding] = findingsById(reviewCv(bad), "experience.missing-start");
  assert.ok(finding);
  assert.equal(finding.entryIndex, 0);
  assert.equal(finding.field, "start");
  assert.equal(
    findingsById(reviewCv(good), "experience.missing-start").length,
    0,
  );
});

test("experience.missing-end fires when not current and end is missing/invalid", () => {
  const missing = baseCv();
  missing.experience[0].current = false;
  missing.experience[0].end = null;

  const invalid = baseCv();
  invalid.experience[0].current = false;
  invalid.experience[0].end = "2024";

  const current = baseCv();
  current.experience[0].current = true;
  current.experience[0].end = null;

  const closed = baseCv();
  closed.experience[0].current = false;
  closed.experience[0].end = "2024-05";

  assert.equal(
    findingsById(reviewCv(missing), "experience.missing-end").length,
    1,
  );
  assert.equal(
    findingsById(reviewCv(invalid), "experience.missing-end").length,
    1,
  );
  assert.equal(
    findingsById(reviewCv(current), "experience.missing-end").length,
    0,
  );
  assert.equal(
    findingsById(reviewCv(closed), "experience.missing-end").length,
    0,
  );
});

test("experience.reversed-dates fires when end is before start, not when equal or after", () => {
  const reversed = baseCv();
  reversed.experience[0].current = false;
  reversed.experience[0].start = "2024-06";
  reversed.experience[0].end = "2024-05";

  const equal = baseCv();
  equal.experience[0].current = false;
  equal.experience[0].start = "2024-06";
  equal.experience[0].end = "2024-06";

  const ordered = baseCv();
  ordered.experience[0].current = false;
  ordered.experience[0].start = "2024-05";
  ordered.experience[0].end = "2024-06";

  assert.equal(
    findingsById(reviewCv(reversed), "experience.reversed-dates").length,
    1,
  );
  assert.equal(
    findingsById(reviewCv(equal), "experience.reversed-dates").length,
    0,
  );
  assert.equal(
    findingsById(reviewCv(ordered), "experience.reversed-dates").length,
    0,
  );
});

test("reversed-dates does not fire when either date is invalid (other rules own that)", () => {
  const badStart = baseCv();
  badStart.experience[0].current = false;
  badStart.experience[0].start = "bad";
  badStart.experience[0].end = "2024-01";

  const badEnd = baseCv();
  badEnd.experience[0].current = false;
  badEnd.experience[0].start = "2024-01";
  badEnd.experience[0].end = "bad";

  assert.equal(
    findingsById(reviewCv(badStart), "experience.reversed-dates").length,
    0,
  );
  assert.equal(
    findingsById(reviewCv(badEnd), "experience.reversed-dates").length,
    0,
  );
});

// ---------------------------------------------------------------------------
// Bullet rules
// ---------------------------------------------------------------------------

test("bullet.too-long fires per offending bullet with the right lineIndex", () => {
  const data = baseCv();
  data.experience[0].bullets = [
    "Shipped 3 stable releases on schedule.",
    "Built and operated a resilient ingestion pipeline that processed 50000 events per minute with retries, backpressure, and alerting so the on-call load dropped by 30 percent across two quarters.",
    "Cut p95 API latency from 420ms to 110ms by reworking query plans.",
  ];

  const findings = findingsById(reviewCv(data), "bullet.too-long");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].section, "experience");
  assert.equal(findings[0].entryIndex, 0);
  assert.equal(findings[0].lineIndex, 1);
  assert.equal(findings[0].field, "bullets");
});

test("bullet.no-metric fires when a bullet has no digit and not when it does", () => {
  const data = baseCv();
  data.experience[0].bullets = [
    "Improved the developer experience for the team.",
    "Improved developer onboarding by 2 weeks.",
  ];
  const findings = findingsById(reviewCv(data), "bullet.no-metric");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].lineIndex, 0);
});

test("bullet.weak-opener fires for passive openers case-insensitively and ignores leading whitespace", () => {
  const data = baseCv();
  data.experience[0].bullets = [
    "Responsible for maintaining the deployment pipeline for 3 services.",
    "  WORKED ON the checkout flow serving 1000 users.",
    "Helped the team ship 4 features.",
    "Assisted with migrating 2 services.",
    "Participated in on-call for 6 months.",
    "Involved in designing 1 API.",
    "Built a deployment pipeline for 3 services.",
  ];

  const findings = findingsById(reviewCv(data), "bullet.weak-opener");
  assert.deepEqual(
    findings.map((finding) => finding.lineIndex),
    [0, 1, 2, 3, 4, 5],
  );
  assert.ok(findings.every((finding) => finding.severity === "warning"));
});

test("empty/whitespace-only bullets are skipped entirely", () => {
  const data = baseCv();
  data.experience[0].bullets = ["", "   ", "\t", "Shipped 2 features."];
  const findings = reviewCv(data).filter(
    (finding) =>
      finding.section === "experience" && finding.field === "bullets",
  );
  assert.deepEqual(findings, []);
});

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------

test("bullet.duplicate reports the second and later occurrence, not the first", () => {
  const data = baseCv();
  data.experience[0].bullets = [
    "Cut p95 latency from 420ms to 110ms.",
    "Shipped 3 features for the billing team.",
    "  cut   p95 LATENCY from 420ms to 110ms.  ",
  ];

  const findings = findingsById(reviewCv(data), "bullet.duplicate");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].section, "experience");
  assert.equal(findings[0].entryIndex, 0);
  assert.equal(findings[0].lineIndex, 2);
});

test("bullet.duplicate flags a project bullet that repeats an experience bullet", () => {
  const data = baseCv();
  data.experience[0].bullets = [
    "Built a local log search TUI indexing 2 million lines.",
  ];
  data.projects[0].bullets = [
    "Built a local log search TUI indexing 2 million lines.",
  ];

  const findings = findingsById(reviewCv(data), "bullet.duplicate");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].section, "projects");
  assert.equal(findings[0].entryIndex, 0);
  assert.equal(findings[0].lineIndex, 0);
});

// ---------------------------------------------------------------------------
// Skills / projects / summary / pages
// ---------------------------------------------------------------------------

test("skills.too-few fires below 5 total items and not at 5", () => {
  const few = baseCv();
  few.skills = [
    { group: "Languages", items: ["TypeScript", "Go"] },
    { group: "Tools", items: ["Postgres", "Docker"] },
  ];
  const enough = baseCv();
  enough.skills = [
    {
      group: "Core",
      items: ["TypeScript", "Go", "Python", "Postgres", "Docker"],
    },
  ];
  const zero = baseCv();
  zero.skills = [];

  assert.equal(findingsById(reviewCv(few), "skills.too-few").length, 1);
  assert.equal(findingsById(reviewCv(enough), "skills.too-few").length, 0);
  assert.equal(findingsById(reviewCv(zero), "skills.too-few").length, 1);
});

test("projects.none fires when there are no projects and not when one exists", () => {
  const none = baseCv();
  none.projects = [];
  const one = baseCv();
  assert.equal(findingsById(reviewCv(none), "projects.none").length, 1);
  assert.equal(findingsById(reviewCv(one), "projects.none").length, 0);
});

test("summary.too-long uses the 95-char-per-line heuristic (3 lines max)", () => {
  const ok = baseCv();
  ok.summary = "x".repeat(95 * 3); // exactly 3 lines -> no finding
  const tooLong = baseCv();
  tooLong.summary = "x".repeat(95 * 3 + 1); // 4th line -> tip
  const empty = baseCv();
  empty.summary = "   ";

  assert.equal(findingsById(reviewCv(ok), "summary.too-long").length, 0);
  assert.equal(findingsById(reviewCv(tooLong), "summary.too-long").length, 1);
  assert.equal(findingsById(reviewCv(empty), "summary.too-long").length, 0);
});

test("pages.too-many fires only when estimatedPages > 1; omitted means no finding", () => {
  const data = baseCv();
  assert.equal(findingsById(reviewCv(data), "pages.too-many").length, 0);
  assert.equal(findingsById(reviewCv(data, {}), "pages.too-many").length, 0);
  assert.equal(
    findingsById(reviewCv(data, { estimatedPages: 1 }), "pages.too-many")
      .length,
    0,
  );
  const findings = findingsById(
    reviewCv(data, { estimatedPages: 2 }),
    "pages.too-many",
  );
  assert.equal(findings.length, 1);
  const [finding] = findings;
  assert.equal(finding.severity, "tip");
  // Pinned for Task 6 focus mapping: layout finding -> no field focus target.
  assert.equal(finding.section, "summary");
  assert.equal(finding.field, "layout");
  assert.equal(finding.entryIndex, undefined);
  assert.equal(finding.lineIndex, undefined);
});

// ---------------------------------------------------------------------------
// Ordering / determinism
// ---------------------------------------------------------------------------

test("findings are ordered by CV_SECTIONS order, then entryIndex, then lineIndex, then id", () => {
  const data = baseCv();
  data.contact.fullName = "";
  data.contact.email = "";
  data.summary = "x".repeat(400); // summary tip
  data.skills = []; // skills warning
  data.experience = [
    {
      company: "A",
      role: "R",
      location: "L",
      start: "2024-06",
      end: "2024-01", // reversed
      current: false,
      bullets: ["Responsible for building the API."], // weak opener + no metric
    },
    {
      company: "B",
      role: "R",
      location: "L",
      start: "bad", // missing start
      end: null,
      current: false, // missing end
      bullets: ["Built 1 thing."],
    },
  ];
  data.projects = [];

  const findings = reviewCv(data);
  const sectionIndexes = findings.map((finding) =>
    CV_SECTIONS.indexOf(finding.section),
  );
  const sorted = [...sectionIndexes].sort((a, b) => a - b);
  assert.deepEqual(sectionIndexes, sorted);

  // Within the same section+entry the lineIndex must be non-decreasing, and
  // ids at the same location must be lexicographic.
  for (let i = 1; i < findings.length; i++) {
    const prev = findings[i - 1];
    const next = findings[i];
    if (prev.section !== next.section) continue;
    const prevEntry = prev.entryIndex ?? -1;
    const nextEntry = next.entryIndex ?? -1;
    if (prevEntry !== nextEntry) {
      assert.ok(prevEntry < nextEntry);
      continue;
    }
    const prevLine = prev.lineIndex ?? -1;
    const nextLine = next.lineIndex ?? -1;
    if (prevLine !== nextLine) {
      assert.ok(prevLine < nextLine);
      continue;
    }
    assert.ok(prev.id <= next.id);
  }

  // Sanity: known ids are present across sections.
  const idSet = new Set(ids(findings));
  assert.ok(idSet.has("contact.missing-name"));
  assert.ok(idSet.has("summary.too-long"));
  assert.ok(idSet.has("skills.too-few"));
  assert.ok(idSet.has("experience.reversed-dates"));
  assert.ok(idSet.has("experience.missing-start"));
  assert.ok(idSet.has("projects.none"));
});

test("reviewCv is deterministic across repeated calls", () => {
  const data = baseCv();
  data.projects = [];
  data.contact.email = "";
  const a = reviewCv(data);
  const b = reviewCv(data);
  assert.deepEqual(a, b);
});
