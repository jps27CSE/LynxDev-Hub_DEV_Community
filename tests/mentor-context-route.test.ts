/**
 * @file
 *
 * Structural gates for the mentor chat route accepting a context ref
 * (plan 33, Task 3).
 *
 * The route handler itself is not unit-tested: it depends on Clerk auth, a
 * database rate limiter, TiDB, the AI key ring and an upstream provider. What
 * is pinned here is the shape that keeps a query-string ref from becoming
 * prompt text:
 *
 *   - the body schema accepts an optional, length-capped `context` ref;
 *   - the route parses that ref and resolves the text server-side;
 *   - the raw body value appears exactly once — as the parser argument;
 *   - the system prompt only gains the resolved `attached.text`;
 *   - an unresolvable ref adds no status code (it is ignored, plan D5).
 *
 * What a green tick here does NOT mean: that a signed-in POST actually streams
 * an answer about the attached chapter/problem/lesson. That is manual
 * verification.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MENTOR_CONTEXT_REF_MAX_CHARS } from "../lib/mentor-context";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Structural checks target code, not prose: doc comments name the traps. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

const route = stripComments(readSource("../app/api/mentor/chat/route.ts"));

describe("mentor chat route — body schema", () => {
  it("caps the optional context ref at the shared 200-char bound", () => {
    assert.equal(MENTOR_CONTEXT_REF_MAX_CHARS, 200);
    assert.match(
      route,
      /context:\s*z\s*\.string\(\)\s*\.max\(MENTOR_CONTEXT_REF_MAX_CHARS\)\s*\.optional\(\)/,
    );
  });

  it("keeps the existing message bounds unchanged", () => {
    assert.match(route, /message:\s*z\.string\(\)\.min\(1\)\.max\(10000\)/);
  });
});

describe("mentor chat route — ref is resolved, never interpolated", () => {
  it("imports the parser and the server resolver", () => {
    assert.match(
      route,
      /import\s*\{[^}]*parseMentorContextRef[^}]*\}\s*from\s*"@\/lib\/mentor-context"/,
    );
    assert.match(
      route,
      /import\s*\{\s*resolveMentorContext\s*\}\s*from\s*"@\/lib\/mentor-context-data"/,
    );
  });

  it("uses the raw body context exactly once, as the parser argument", () => {
    const occurrences = route.match(/parsed\.data\.context/g) ?? [];
    assert.equal(occurrences.length, 1);
    assert.match(route, /parseMentorContextRef\(parsed\.data\.context\)/);
  });

  it("resolves the parsed ref and treats a null result as no context", () => {
    assert.match(
      route,
      /const contextRef = parseMentorContextRef\(parsed\.data\.context\);/,
    );
    assert.match(
      route,
      /const attached = contextRef\s*\?\s*await resolveMentorContext\(contextRef\)\s*:\s*null;/,
    );
  });

  it("appends only the resolved text to the system prompt", () => {
    assert.match(
      route,
      /const systemPromptWithContext = attached\s*\?\s*`\$\{systemPrompt\}\\n\\n## Current Context\\n\$\{attached\.text\}`\s*:\s*systemPrompt;/,
    );
    assert.match(
      route,
      /\{ role: "system", content: systemPromptWithContext \}/,
    );
    assert.equal(/\$\{[^}]*parsed\.data\.context/.test(route), false);
  });

  it("does not turn a missing or stale ref into an error response", () => {
    assert.equal(/if\s*\(\s*!contextRef\s*\)/.test(route), false);
    assert.equal(/if\s*\(\s*!attached\s*\)/.test(route), false);
  });
});
