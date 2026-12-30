/**
 * @file
 *
 * Pins the server-side "Ask Lynx" resolver (`lib/mentor-context-resolve.ts`).
 *
 * What is asserted here:
 *   - real content resolves (a shipped top-LeetCode problem, a shipped DSA
 *     lesson) with the expected label, link and context text;
 *   - in-house `db:<id>` problem keys link to `/problems/<id>`, not
 *     `/problems/db:<id>`;
 *   - deleted or tampered content resolves to `null` (never throws);
 *   - long DSA lessons are truncated to `MENTOR_CONTEXT_MAX_CHARS` with the
 *     visible marker, and `code` sections stay out of the prompt because their
 *     solution is the answer the learner is meant to write;
 *   - `resolveMentorContextLabel` never evaluates the prose thunk;
 *   - the source imports only content loaders, never a request object, a
 *     component, or `config/db`.
 *
 * What a green tick here does NOT mean: that the real lesson lookup works
 * against TiDB (the lesson cases inject fakes because `npm test` runs with no
 * `DATABASE_URL`), or that `server-only` turns a client import into a build
 * error (that is a bundler behaviour — `lib/crypto/secrets.ts` has the same
 * unasserted guard).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  resolveMentorContext,
  resolveMentorContextLabel,
  type MentorContextDataDeps,
} from "../lib/mentor-context-resolve";
import { MENTOR_CONTEXT_MAX_CHARS } from "../lib/mentor-context";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Structural checks target code, not prose: doc comments name the traps. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

function fakeDeps(
  overrides: Partial<MentorContextDataDeps> = {},
): MentorContextDataDeps {
  return {
    getCourseById: async () => null,
    getChaptersByCourseId: async () => [],
    resolveWorkspaceProblem: async () => null,
    ...overrides,
  };
}

describe("resolveMentorContext — real content", () => {
  it("resolves a shipped top problem with statement text", async () => {
    const resolved = await resolveMentorContext({
      kind: "problem",
      key: "merge-sorted-array",
    });

    assert.ok(resolved, "expected merge-sorted-array to resolve");
    assert.equal(resolved.label, "Merge Sorted Array");
    assert.equal(resolved.href, "/problems/merge-sorted-array");
    assert.match(resolved.text, /You are given two integer arrays/);
    assert.ok(resolved.text.length <= MENTOR_CONTEXT_MAX_CHARS);
  });

  it("resolves a shipped DSA lesson and skips its code section", async () => {
    const resolved = await resolveMentorContext({
      kind: "dsa",
      moduleSlug: "foundations",
      lessonSlug: "measuring-cost",
    });

    assert.ok(resolved, "expected foundations/measuring-cost to resolve");
    assert.equal(resolved.label, "Foundations of DSA — Measuring cost (Big-O)");
    assert.equal(resolved.href, "/dsa/foundations/lesson/measuring-cost");
    assert.match(resolved.text, /^Lesson: Measuring cost \(Big-O\)/);
    assert.equal(
      resolved.text.includes("function countPairs"),
      false,
      "code section solution leaked into the context text",
    );
  });

  it("truncates a long DSA lesson at the context cap with a marker", async () => {
    const resolved = await resolveMentorContext({
      kind: "dsa",
      moduleSlug: "graphs",
      lessonSlug: "representation",
    });

    assert.ok(resolved, "expected graphs/representation to resolve");
    assert.equal(resolved.text.length, MENTOR_CONTEXT_MAX_CHARS);
    assert.ok(resolved.text.endsWith("…"));
  });
});

describe("resolveMentorContext — links and deleted content", () => {
  it("strips the db: prefix from an in-house problem link", async () => {
    let lookupKey: string | null = null;
    const resolved = await resolveMentorContext(
      { kind: "problem", key: "db:42" },
      fakeDeps({
        resolveWorkspaceProblem: async (slug) => {
          lookupKey = slug;
          return {
            key: "db:42",
            title: "In-House Problem",
            difficulty: "easy",
            topics: ["arrays"],
            statement: "Sum two numbers.",
          };
        },
      }),
    );

    assert.ok(resolved);
    assert.equal(lookupKey, "42");
    assert.equal(resolved.href, "/problems/42");
    assert.equal(resolved.label, "In-House Problem");
    assert.match(resolved.text, /Difficulty: easy/);
    assert.match(resolved.text, /Topics: arrays/);
    assert.match(resolved.text, /Sum two numbers\./);
  });

  it("returns null for a missing problem", async () => {
    const resolved = await resolveMentorContext({
      kind: "problem",
      key: "definitely-not-a-problem",
    });
    assert.equal(resolved, null);
  });

  it("returns null when the course no longer exists", async () => {
    const resolved = await resolveMentorContext(
      { kind: "lesson", courseId: 999999, chapterId: 1 },
      fakeDeps({ getCourseById: async () => null }),
    );
    assert.equal(resolved, null);
  });

  it("returns null when the chapter no longer exists in the course", async () => {
    const resolved = await resolveMentorContext(
      { kind: "lesson", courseId: 2, chapterId: 7 },
      fakeDeps({
        getCourseById: async () => ({ id: 2, title: "Alpha Course" }),
        getChaptersByCourseId: async () => [
          { id: 8, title: "Other Chapter", content: { instructions: "x" } },
        ],
      }),
    );
    assert.equal(resolved, null);
  });

  it("returns null for a missing DSA module or lesson", async () => {
    assert.equal(
      await resolveMentorContext({
        kind: "dsa",
        moduleSlug: "gone",
        lessonSlug: "gone",
      }),
      null,
    );
    assert.equal(
      await resolveMentorContext({
        kind: "dsa",
        moduleSlug: "foundations",
        lessonSlug: "gone",
      }),
      null,
    );
  });
});

describe("resolveMentorContext — lesson formatting and label-only lookup", () => {
  const lessonDeps = fakeDeps({
    getCourseById: async (id) =>
      id === 2 ? { id: 2, title: "Alpha Course" } : null,
    getChaptersByCourseId: async () => [
      {
        id: 7,
        title: "Chapter Seven",
        content: { instructions: "Do the thing." },
      },
    ],
  });

  it("builds the lesson label, href and instruction text", async () => {
    const resolved = await resolveMentorContext(
      { kind: "lesson", courseId: 2, chapterId: 7 },
      lessonDeps,
    );

    assert.ok(resolved);
    assert.equal(resolved.label, "Alpha Course — Chapter Seven");
    assert.equal(resolved.href, "/learn/2/7");
    assert.match(resolved.text, /Alpha Course/);
    assert.match(resolved.text, /Chapter Seven/);
    assert.match(resolved.text, /Do the thing\./);
  });

  it("resolveMentorContextLabel returns label and href without prose", async () => {
    const resolved = await resolveMentorContextLabel(
      { kind: "lesson", courseId: 2, chapterId: 7 },
      lessonDeps,
    );

    assert.deepEqual(resolved, {
      label: "Alpha Course — Chapter Seven",
      href: "/learn/2/7",
    });
    assert.equal(resolved !== null && "text" in resolved, false);
  });

  it("never evaluates the chapter prose thunk for label lookup", async () => {
    const poisoningDeps = fakeDeps({
      getCourseById: async () => ({ id: 2, title: "Alpha Course" }),
      getChaptersByCourseId: async () => [
        {
          id: 7,
          title: "Chapter Seven",
          get content(): { instructions: string } {
            throw new Error("prose should not be read for a chip");
          },
        },
      ],
    });

    const resolved = await resolveMentorContextLabel(
      { kind: "lesson", courseId: 2, chapterId: 7 },
      poisoningDeps,
    );
    assert.equal(resolved?.label, "Alpha Course — Chapter Seven");
  });
});

describe("mentor-context source boundaries", () => {
  const resolver = stripComments(
    readSource("../lib/mentor-context-resolve.ts"),
  );
  const serverEntry = stripComments(
    readSource("../lib/mentor-context-data.ts"),
  );

  it("resolver imports only the allowed content modules", () => {
    const specifiers = [
      ...resolver.matchAll(/(?:from|import)\s+"([^"]+)"/g),
    ].map((match) => match[1]);

    assert.deepEqual(specifiers.sort(), [
      "@/config/dsa/registry",
      "@/lib/course-data",
      "@/lib/mentor-context",
      "@/lib/problem-data",
    ]);
    assert.match(resolver, /truncateMentorContext/);
  });

  it("resolver never reads a request, a component or config/db", () => {
    for (const forbidden of [
      /\breq\b/,
      /headers\(/,
      /searchParams/,
      /cookies\(/,
      /components\//,
      /config\/db/,
      /react/,
    ]) {
      assert.equal(
        forbidden.test(resolver),
        false,
        `resolver source matches forbidden pattern ${forbidden}`,
      );
    }
  });

  it("server entry is guarded with server-only and re-exports the resolver", () => {
    assert.match(serverEntry, /^import "server-only";/m);
    assert.match(serverEntry, /resolveMentorContext/);
    assert.match(serverEntry, /resolveMentorContextLabel/);
    assert.equal(/config\/db|components\//.test(serverEntry), false);
  });
});
