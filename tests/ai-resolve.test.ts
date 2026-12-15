/**
 * @file
 *
 * DB-free tests for `lib/ai/resolve.ts` (plan `31-user-ai-keys.md` §8 Task 7).
 *
 * The resolver is pure: it picks the platform default vs. a member's own
 * already-opened credential. It does not decrypt, does not read the database,
 * and does not touch the network — so every branch is exercisable with plain
 * inputs. This file asserts the decision table, not storage or crypto.
 *
 * What a green tick here does NOT mean: that `openSecret()` ran, that the row
 * was loaded, or that an upstream 401 was surfaced. The decrypt/401 boundary is
 * the route's job (documented in `lib/ai/resolve.ts`); this suite covers only
 * the selection logic that runs after a credential has been opened (or found
 * absent).
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getAiProvider } from "../config/ai/providers";
import { platformCredential, resolveCredential } from "../lib/ai/resolve";

const PLATFORM_KEY = "platform-mistral-env-key";
const USER_KEY = "sk-user-openai-secret-1234";

describe("resolveCredential — user credential wins when usable", () => {
  it("returns the user credential when key, model and provider are usable", () => {
    const resolved = resolveCredential(
      { providerId: "openai", model: "gpt-4o-mini", key: USER_KEY },
      { apiKey: PLATFORM_KEY },
    );

    assert.deepEqual(resolved, {
      source: "user",
      provider: getAiProvider("openai"),
      providerId: "openai",
      model: "gpt-4o-mini",
      apiKey: USER_KEY,
    });
  });

  it("resolves the provider through the registry (openai row carries openai baseUrl)", () => {
    const resolved = resolveCredential(
      { providerId: "openai", model: "gpt-4o-mini", key: USER_KEY },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "user");
    assert.equal(resolved.provider.id, "openai");
    assert.equal(resolved.provider.baseUrl, "https://api.openai.com");
  });

  it("trims the user model and returns the trimmed value", () => {
    const resolved = resolveCredential(
      {
        providerId: "groq",
        model: "  llama-3.3-70b-versatile  ",
        key: USER_KEY,
      },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "user");
    assert.equal(resolved.model, "llama-3.3-70b-versatile");
  });

  it("trims outer whitespace from the key but preserves the meaningful content exactly", () => {
    // Outer whitespace is never meaningful in an API key (copy/paste artefact),
    // so trimming is safe. Interior characters must not be rewritten.
    const resolved = resolveCredential(
      {
        providerId: "openai",
        model: "gpt-4o-mini",
        key: "  sk-user-openai-secret-1234  ",
      },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "user");
    assert.equal(resolved.apiKey, "sk-user-openai-secret-1234");
  });

  it("does not rewrite interior key characters", () => {
    const interior = "sk-user  with\tinterior"; // pathological but must not be corrupted
    const resolved = resolveCredential(
      { providerId: "openai", model: "gpt-4o-mini", key: interior },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.apiKey, interior);
  });
});

describe("resolveCredential — falls back to platform when there is no usable user credential", () => {
  it("uses the platform when the user credential is null", () => {
    const resolved = resolveCredential(null, { apiKey: PLATFORM_KEY });

    assert.equal(resolved.source, "platform");
    assert.equal(resolved.providerId, "mistral");
    assert.equal(resolved.apiKey, PLATFORM_KEY);
  });

  it("uses the platform when the user key is empty (cleared-secret case maps to this)", () => {
    const resolved = resolveCredential(
      { providerId: "openai", model: "gpt-4o-mini", key: "" },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "platform");
    assert.equal(resolved.providerId, "mistral");
    assert.equal(resolved.apiKey, PLATFORM_KEY);
  });

  it("uses the platform when the user key is whitespace-only", () => {
    const resolved = resolveCredential(
      { providerId: "openai", model: "gpt-4o-mini", key: "   \n\t  " },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "platform");
    assert.equal(resolved.apiKey, PLATFORM_KEY);
  });

  it("uses the platform when the user model is empty/whitespace (no usable credential)", () => {
    // A key without a model is not a usable credential; require both (plan Task 7).
    const resolved = resolveCredential(
      { providerId: "openai", model: "   ", key: USER_KEY },
      { apiKey: PLATFORM_KEY },
    );

    assert.equal(resolved.source, "platform");
    assert.equal(resolved.apiKey, PLATFORM_KEY);
  });
});

describe("resolveCredential — platform defaults", () => {
  it("defaults the platform model to mistral-large-latest", () => {
    const resolved = resolveCredential(null, { apiKey: PLATFORM_KEY });

    assert.equal(resolved.model, "mistral-large-latest");
    assert.equal(resolved.provider.baseUrl, "https://api.mistral.ai");
  });

  it("uses an explicit platform model when given", () => {
    const resolved = resolveCredential(null, {
      apiKey: PLATFORM_KEY,
      model: "mistral-small-latest",
    });

    assert.equal(resolved.source, "platform");
    assert.equal(resolved.model, "mistral-small-latest");
  });

  it("falls back to the default model when the explicit platform model is blank", () => {
    const resolved = resolveCredential(null, {
      apiKey: PLATFORM_KEY,
      model: "   ",
    });

    assert.equal(resolved.model, "mistral-large-latest");
  });
});

describe("platformCredential helper", () => {
  it("builds a platform credential with the mistral provider and default model", () => {
    const resolved = platformCredential(PLATFORM_KEY);

    assert.deepEqual(resolved, {
      source: "platform",
      provider: getAiProvider("mistral"),
      providerId: "mistral",
      model: "mistral-large-latest",
      apiKey: PLATFORM_KEY,
    });
  });

  it("accepts an explicit model override", () => {
    const resolved = platformCredential(PLATFORM_KEY, "mistral-small-latest");
    assert.equal(resolved.model, "mistral-small-latest");
    assert.equal(resolved.source, "platform");
  });
});
