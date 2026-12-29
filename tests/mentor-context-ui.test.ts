/**
 * @file
 *
 * Structural gates for the mentor in-context UI wiring (plan 33, Task 4).
 *
 * The page and chat are React components with no renderer in this repo, so
 * these assertions cannot prove the chip is visible or that a signed-in send
 * streams an answer about the attached page. What they pin is the contract:
 *
 *   - the page awaits `searchParams`, sanitises the prompt, resolves the ref's
 *     label server-side through the guarded re-export, and forwards the
 *     canonical ref;
 *   - the chat sends only `attachedContext.ref` — never the label or href —
 *     and keeps `attachedContext` in `sendMessage`'s dependency list;
 *   - the chip renders the label with a remove control, and New Chat clears
 *     the chip and input.
 *
 * What a green tick here does NOT mean: that the prefilled input and chip look
 * right in a browser. That is manual verification.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Structural checks target code, not prose: doc comments name the traps. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

const page = stripComments(readSource("../app/(routes)/mentor/page.tsx"));
const chat = stripComments(
  readSource("../app/(routes)/mentor/_components/MentorChat.tsx"),
);

describe("mentor page — searchParams prefill and context label", () => {
  it("awaits searchParams after the auth and enabled gates", () => {
    assert.match(
      page,
      /searchParams:\s*Promise<\{[\s\S]*?context\?: string;[\s\S]*?prompt\?: string;?\s*\}>/,
    );
    assert.match(page, /const params = await searchParams;/);

    const authGate = page.indexOf("if (!userId) redirect(");
    const enabledGate = page.indexOf("if (!MENTOR_ENABLED)");
    const paramsRead = page.indexOf("const params = await searchParams;");
    assert.ok(authGate >= 0 && enabledGate > authGate);
    assert.ok(paramsRead > enabledGate);
  });

  it("sanitizes the prompt and resolves the ref through the server-only boundary", () => {
    assert.match(page, /sanitizeMentorPrompt\(params\.prompt\)/);
    assert.match(page, /parseMentorContextRef\(params\.context\)/);
    assert.match(page, /resolveMentorContextLabel\(ref\)/);
    assert.match(page, /formatMentorContextRef\(ref\)/);
    assert.match(page, /from "@\/lib\/mentor-context-data"/);
    assert.equal(page.includes("mentor-context-resolve"), false);
  });
});

describe("mentor chat — attached context chip and POST ref", () => {
  it("initializes input and attached context from props", () => {
    assert.match(
      chat,
      /const \[input, setInput\] = useState\(initialPrompt \?\? ""\)/,
    );
    assert.match(
      chat,
      /const \[attachedContext, setAttachedContext\] = useState\(entryContext \?\? null\)/,
    );
  });

  it("resets input and attached context when the entry query changes", () => {
    assert.match(
      chat,
      /useEffect\(\(\) => \{\s*setInput\(initialPrompt \?\? ""\);/,
    );
    assert.match(
      chat,
      /\}, \[initialPrompt, entryRef, entryLabel, entryHref\]\);/,
    );
  });

  it("keeps the rejected draft visible alongside the key setup card", () => {
    assert.match(chat, /setRejectedPrompt\(msg\.trim\(\)\)/);
    assert.match(chat, /Your message was not sent/);
    assert.match(chat, /\{rejectedPrompt\}/);
  });

  it("sends only the ref as context in the POST body", () => {
    const bodyStart = chat.indexOf("body: JSON.stringify({");
    const signalAt = chat.indexOf("signal: controller.signal", bodyStart);
    assert.ok(bodyStart >= 0 && signalAt > bodyStart);
    const body = chat.slice(bodyStart, signalAt);

    assert.match(body, /attachedContext\.ref/);
    assert.equal(body.includes("attachedContext.label"), false);
    assert.equal(body.includes("attachedContext.href"), false);
  });

  it("includes attachedContext in sendMessage's dependency list", () => {
    assert.match(chat, /\[streaming, hasAiCredential, attachedContext\]/);
  });

  it("renders the label chip with a remove control that detaches", () => {
    assert.match(chat, /attachedContext\.label/);
    assert.match(chat, /aria-label="Remove attached context"/);
    assert.match(chat, /onClick=\{\(\) => setAttachedContext\(null\)\}/);
  });

  it("New Chat clears messages, input and attached context", () => {
    const match = chat.match(/const newChat = \(\) => \{([\s\S]*?)\n  \};/);
    assert.ok(match, "newChat body should be found");
    assert.match(match[1], /setMessages\(\[\]\)/);
    assert.match(match[1], /setInput\(""\)/);
    assert.match(match[1], /setAttachedContext\(null\)/);
  });
});
