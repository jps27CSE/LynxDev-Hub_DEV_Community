/**
 * @file
 *
 * DB-free tests for `lib/ai/resolve.ts` (plan `31-user-ai-keys.md` §8 Task 7,
 * amended by plan `32-user-key-only-ai.md`).
 *
 * The resolver is pure: it turns a member's already-opened credential into the
 * shape the adapter needs, or `null` when there is nothing usable. It does not
 * decrypt, does not read the database, does not touch the network, and does not
 * read a platform environment key — there is no platform fallback.
 *
 * What a green tick here does NOT mean: that `openSecret()` ran, that the row
 * was loaded, or that an upstream 401 was surfaced. The decrypt/401 boundary is
 * the route's job (documented in `lib/ai/resolve.ts`); this suite covers only
 * the selection logic that runs after a credential has been opened (or found
 * absent).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { getAiProvider } from "../config/ai/providers";
import { resolveCredential } from "../lib/ai/resolve";

const USER_KEY = "sk-user-openai-secret-1234";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

describe("resolveCredential — usable user credential wins", () => {
  it("returns the user credential when key, model and provider are usable", () => {
    const resolved = resolveCredential({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: USER_KEY,
    });

    assert.deepEqual(resolved, {
      provider: getAiProvider("openai"),
      providerId: "openai",
      model: "gpt-4o-mini",
      apiKey: USER_KEY,
    });
  });

  it("resolves the provider through the registry (openai row carries openai baseUrl)", () => {
    const resolved = resolveCredential({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: USER_KEY,
    });

    assert.notEqual(resolved, null);
    assert.equal(resolved?.provider.id, "openai");
    assert.equal(resolved?.provider.baseUrl, "https://api.openai.com");
  });

  it("trims the user model and returns the trimmed value", () => {
    const resolved = resolveCredential({
      providerId: "groq",
      model: "  llama-3.3-70b-versatile  ",
      key: USER_KEY,
    });

    assert.equal(resolved?.model, "llama-3.3-70b-versatile");
  });

  it("trims outer whitespace from the key but preserves the meaningful content exactly", () => {
    // Outer whitespace is never meaningful in an API key (copy/paste artefact),
    // so trimming is safe. Interior characters must not be rewritten.
    const resolved = resolveCredential({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: "  sk-user-openai-secret-1234  ",
    });

    assert.equal(resolved?.apiKey, "sk-user-openai-secret-1234");
  });

  it("does not rewrite interior key characters", () => {
    const interior = "sk-user  with\tinterior"; // pathological but must not be corrupted
    const resolved = resolveCredential({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: interior,
    });

    assert.equal(resolved?.apiKey, interior);
  });
});

describe("resolveCredential — no usable credential returns null (no platform fallback)", () => {
  it("returns null when there is no user credential", () => {
    assert.equal(resolveCredential(null), null);
  });

  it("returns null when the user key is empty (cleared-secret case maps to this)", () => {
    assert.equal(
      resolveCredential({
        providerId: "openai",
        model: "gpt-4o-mini",
        key: "",
      }),
      null,
    );
  });

  it("returns null when the user key is whitespace-only", () => {
    assert.equal(
      resolveCredential({
        providerId: "openai",
        model: "gpt-4o-mini",
        key: "   \n\t  ",
      }),
      null,
    );
  });

  it("returns null when the user model is empty/whitespace (no usable credential)", () => {
    // A key without a model is not a usable credential; require both.
    assert.equal(
      resolveCredential({ providerId: "openai", model: "   ", key: USER_KEY }),
      null,
    );
  });

  it("returns null for an unknown provider id, never the default provider", () => {
    // Falling back to the default provider while carrying the user's key would
    // send their secret to the wrong vendor.
    assert.equal(
      resolveCredential({
        providerId: "unknown-provider" as never,
        model: "gpt-4o-mini",
        key: USER_KEY,
      }),
      null,
    );
  });
});

describe("platform AI key is gone (plan 32 source gates)", () => {
  it("resolve.ts and mentor.ts never read MISTRAL_API_KEY or name platformCredential", () => {
    for (const path of ["../lib/ai/resolve.ts", "../lib/mentor.ts"]) {
      const source = readSource(path);
      assert.ok(
        !source.includes("MISTRAL_API_KEY"),
        `${path} still references MISTRAL_API_KEY`,
      );
      assert.ok(
        !source.includes("platformCredential"),
        `${path} still references platformCredential`,
      );
    }
  });

  it("lib/mentor.ts no longer exports callMistral", () => {
    const source = readSource("../lib/mentor.ts");
    assert.ok(
      !/export\s+async\s+function\s+callMistral\b/.test(source),
      "callMistral is dead code once the platform key is removed",
    );
  });

  it("mentor route rejects a missing key with 412 ai_key_required and never reads MISTRAL_API_KEY", () => {
    const source = readSource("../app/api/mentor/chat/route.ts");
    assert.ok(
      !source.includes("MISTRAL_API_KEY"),
      "mentor route still reads the deleted platform key",
    );
    assert.equal(
      /platform default/i.test(source),
      false,
      "mentor route still promises a platform default",
    );
    assert.match(source, /code:\s*"ai_key_required"/);
    assert.match(source, /status:\s*412/);
  });

  it("mentor GET reports hasAiCredential so the page can gate the composer", () => {
    const source = readSource("../app/api/mentor/chat/route.ts");
    assert.match(source, /hasAiCredential\s*:/);
    assert.match(source, /getCredentialMetadata\(/);
  });
});
