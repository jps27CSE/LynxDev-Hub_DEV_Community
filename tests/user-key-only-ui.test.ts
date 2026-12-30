/**
 * @file
 *
 * Source-shape gates for the user-key-only UI (plan `32-user-key-only-ai.md`).
 *
 * The mentor and profile components have no renderer in this repo, so these
 * assertions cannot prove the screen looks right. What they do pin is the set
 * of strings and entry points the change depends on: no "platform default"
 * promise, no Mistral branding, a setup path to `/profile#ai-key`, and the
 * anchor that link targets.
 *
 * What a green tick here does NOT mean: that a signed-in browser renders the
 * setup card or that the composer is actually disabled — that is manual §10
 * verification.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

describe("mentor UI key-required state", () => {
  const mentorChat = readSource(
    "../app/(routes)/mentor/_components/MentorChat.tsx",
  );
  const mentorPage = readSource("../app/(routes)/mentor/page.tsx");

  it("MentorChat reads hasAiCredential and handles ai_key_required", () => {
    assert.match(mentorChat, /hasAiCredential/);
    assert.match(mentorChat, /ai_key_required/);
  });

  it("MentorChat links to the profile AI key anchor", () => {
    assert.match(mentorChat, /\/profile#ai-key/);
  });

  it("mentor UI no longer advertises Mistral as the fixed provider", () => {
    assert.equal(/mistral/i.test(mentorChat), false);
    assert.equal(/mistral/i.test(mentorPage), false);
  });

  it("mentor UI no longer promises a platform default", () => {
    assert.equal(/platform default/i.test(mentorChat), false);
  });
});

describe("profile AI key UI", () => {
  const aiKeySection = readSource(
    "../app/(routes)/profile/_components/AiKeySection.tsx",
  );

  it("exposes the #ai-key anchor the mentor setup link targets", () => {
    assert.match(aiKeySection, /id="ai-key"/);
  });

  it("no longer promises a platform default anywhere in its copy", () => {
    assert.equal(/platform default/i.test(aiKeySection), false);
  });
});
