/**
 * @file
 *
 * Manifest gate for the AI provider registry — `config/ai/providers.ts`
 * (plan `31-user-ai-keys.md` §8 Task 3, decisions D2 / D3 / D12).
 *
 * A hand-maintained registry drifts silently. A provider can be dropped from
 * the array, an id can be added to the `AiProviderId` union but never get an
 * entry, a `baseUrl` can gain a trailing slash so the adapter's
 * `${baseUrl}/v1/chat/completions` join produces `//v1/...`, or a default model
 * can be longer than the `varchar(80)` column that stores it. `tsc` catches
 * none of those, and at runtime the failures are either a 404 from a provider
 * or a silently wrong value written to TiDB.
 *
 * ## Why the "both directions" checks look redundant
 *
 * They are not. `AI_PROVIDER_IDS` is derived from `AI_PROVIDERS`, so comparing
 * the two is tautological *today* — it exists to stop someone re-declaring the
 * id list by hand later. The real gate is `EXPECTED_IDS`: a literal list of the
 * six ids, written out here rather than imported, so dropping a provider from
 * the array fails this file. `EXHAUSTIVE_IDS` is the other half:
 *
 *     const EXHAUSTIVE_IDS: Record<AiProviderId, true> = { ... }
 *
 * If `"google"` is added to the union and not added here, **this file stops
 * compiling**, which forces the test author to update `EXPECTED_IDS` in the
 * same edit. So "id added to the type but missing from the array" fails at
 * `tsc` time, and "provider dropped from the array" fails at test time.
 *
 * ## What this file deliberately does NOT assert
 *
 * URL *liveness*. Whether `https://console.groq.com/keys` still resolves is a
 * fact about the internet, and a test that asserts it makes `npm test` fail on
 * a train. Also not asserted: that the six default models are still served by
 * their vendors — that needs a key. Both were checked by hand with `curl` on
 * 2026-12-15 (the registry's header records the result), and the shape checks
 * below are what CI can honestly own.
 *
 * Database-free, network-free, seconds-fast.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  AI_PROVIDERS,
  AI_PROVIDER_IDS,
  DEFAULT_AI_PROVIDER_ID,
  getAiProvider,
  isAiProviderId,
  type AiProviderId,
} from "../config/ai/providers";

/**
 * The six v1 providers, in the exact order the select must show them. Written
 * as literals on purpose — importing this from the registry would assert
 * nothing. Mirrors `tests/cv-templates.test.ts`.
 */
const EXPECTED_IDS: readonly AiProviderId[] = [
  "mistral",
  "openai",
  "groq",
  "deepseek",
  "openrouter",
  "together",
];

/**
 * Compile-time exhaustiveness guard. `Record<AiProviderId, true>` requires a
 * property for every union member, so a new id breaks `tsc` here. Used at
 * runtime below so it cannot be optimised into an unused declaration.
 */
const EXHAUSTIVE_IDS: Record<AiProviderId, true> = {
  mistral: true,
  openai: true,
  groq: true,
  deepseek: true,
  openrouter: true,
  together: true,
};

/** What the adapter appends to every `baseUrl` (D3). */
const CHAT_PATH = "/v1/chat/completions";

describe("ai provider registry — manifest", () => {
  it("exposes exactly the six v1 providers, in select order, with no duplicate ids", () => {
    const ids = AI_PROVIDERS.map((provider) => provider.id);
    assert.deepEqual(ids, [...EXPECTED_IDS]);
    assert.equal(new Set(ids).size, ids.length, "duplicate provider id");
  });

  it("AI_PROVIDER_IDS matches AI_PROVIDERS element for element", () => {
    assert.deepEqual(
      [...AI_PROVIDER_IDS],
      AI_PROVIDERS.map((p) => p.id),
    );
    assert.equal(AI_PROVIDER_IDS.length, AI_PROVIDERS.length);
    assert.equal(
      new Set(AI_PROVIDER_IDS).size,
      AI_PROVIDER_IDS.length,
      "duplicate id in AI_PROVIDER_IDS",
    );
  });

  it("every registry id is recognised by isAiProviderId (registry -> guard)", () => {
    for (const provider of AI_PROVIDERS) {
      assert.equal(
        isAiProviderId(provider.id),
        true,
        `${provider.id} should be recognised`,
      );
    }
  });

  it("every declared AiProviderId has a registry entry (type -> registry)", () => {
    for (const id of Object.keys(EXHAUSTIVE_IDS)) {
      assert.equal(isAiProviderId(id), true);
      assert.ok(
        AI_PROVIDERS.some((provider) => provider.id === id),
        `missing registry entry for ${id}`,
      );
    }
  });

  it("no registry entry exists for an id outside the declared union (registry -> type)", () => {
    const declared = new Set(Object.keys(EXHAUSTIVE_IDS));
    for (const provider of AI_PROVIDERS) {
      assert.ok(
        declared.has(provider.id),
        `${provider.id} is not a declared AiProviderId`,
      );
    }
    assert.deepEqual(
      [...declared].sort(),
      [...EXPECTED_IDS].sort(),
      "EXHAUSTIVE_IDS and EXPECTED_IDS disagree",
    );
  });

  it("DEFAULT_AI_PROVIDER_ID is mistral and exists in the registry", () => {
    assert.equal(DEFAULT_AI_PROVIDER_ID, "mistral");
    assert.ok(AI_PROVIDERS.some((p) => p.id === DEFAULT_AI_PROVIDER_ID));
    assert.ok(AI_PROVIDER_IDS.includes(DEFAULT_AI_PROVIDER_ID));
  });
});

describe("ai provider registry — getAiProvider", () => {
  it("resolves each id to the provider that carries it", () => {
    for (const id of EXPECTED_IDS) {
      assert.equal(getAiProvider(id).id, id);
    }
  });

  it("returns the very object the registry exposes (no shadow copy)", () => {
    for (const provider of AI_PROVIDERS) {
      assert.equal(
        getAiProvider(provider.id),
        provider,
        `${provider.id} resolved to a different object than AI_PROVIDERS holds`,
      );
    }
  });

  it("falls back to the default for unknown and case-variant ids (never throws)", () => {
    for (const bad of [
      "google",
      "",
      " ",
      "OpenAI",
      "MISTRAL",
      "mistral ",
      "nope",
    ]) {
      assert.equal(
        getAiProvider(bad).id,
        DEFAULT_AI_PROVIDER_ID,
        `should fall back for ${JSON.stringify(bad)}`,
      );
    }
  });

  it("never resolves a prototype-chain key", () => {
    for (const key of [
      "__proto__",
      "constructor",
      "toString",
      "hasOwnProperty",
      "valueOf",
      "prototype",
      "isPrototypeOf",
    ]) {
      assert.equal(getAiProvider(key).id, DEFAULT_AI_PROVIDER_ID, key);
      assert.equal(isAiProviderId(key), false, key);
    }
  });

  it("is total — arbitrary strings never throw", () => {
    const weird = [
      "\n",
      "mistral\n",
      "𝕞𝕚𝕤𝕥𝕣𝕒𝕝",
      "a".repeat(10_000),
      "../../etc/passwd",
      "https://evil.example",
    ];
    for (const input of weird) {
      assert.equal(getAiProvider(input).id, DEFAULT_AI_PROVIDER_ID);
    }
  });
});

describe("ai provider registry — isAiProviderId", () => {
  it("accepts every registered id", () => {
    for (const id of AI_PROVIDER_IDS) {
      assert.equal(isAiProviderId(id), true, id);
    }
  });

  it("rejects unknown, empty and wrong-case strings", () => {
    for (const bad of ["google", "", " ", "Mistral", "OPENAI", "openrouter "]) {
      assert.equal(isAiProviderId(bad), false, bad);
    }
  });

  it("rejects non-string values", () => {
    for (const bad of [
      null,
      undefined,
      42,
      0,
      true,
      false,
      {},
      [],
      Symbol("x"),
    ]) {
      assert.equal(isAiProviderId(bad), false);
    }
  });
});

describe("ai provider registry — baseUrl contract", () => {
  it("every baseUrl is https", () => {
    for (const provider of AI_PROVIDERS) {
      assert.ok(
        provider.baseUrl.startsWith("https://"),
        `${provider.id}: ${provider.baseUrl}`,
      );
      assert.equal(new URL(provider.baseUrl).protocol, "https:", provider.id);
    }
  });

  it("no baseUrl has a trailing slash", () => {
    for (const provider of AI_PROVIDERS) {
      assert.equal(
        provider.baseUrl.endsWith("/"),
        false,
        `${provider.id} must not end with "/" (the adapter adds the path)`,
      );
    }
  });

  it("no baseUrl already carries the /v1 suffix the adapter appends", () => {
    for (const provider of AI_PROVIDERS) {
      const { pathname } = new URL(provider.baseUrl);
      assert.equal(
        pathname.endsWith("/v1"),
        false,
        `${provider.id} baseUrl must not end in /v1`,
      );
      assert.equal(
        provider.baseUrl.includes(CHAT_PATH),
        false,
        `${provider.id} baseUrl must not include the chat path`,
      );
    }
  });

  it("appending /v1/chat/completions yields a parseable https URL with a host", () => {
    for (const provider of AI_PROVIDERS) {
      const url = new URL(`${provider.baseUrl}${CHAT_PATH}`);
      assert.equal(url.protocol, "https:", provider.id);
      assert.ok(url.host.length > 0, `${provider.id} has no host`);
      assert.equal(url.pathname.endsWith(CHAT_PATH), true, provider.id);
      // A doubled slash is the failure mode a trailing slash would cause.
      assert.equal(
        url.href.includes("//v1"),
        false,
        `${provider.id} produced ${url.href}`,
      );
      assert.equal(url.search, "", provider.id);
      assert.equal(url.hash, "", provider.id);
    }
  });

  it("baseUrl carries no query, fragment, credentials or port", () => {
    for (const provider of AI_PROVIDERS) {
      const url = new URL(provider.baseUrl);
      assert.equal(url.search, "", provider.id);
      assert.equal(url.hash, "", provider.id);
      assert.equal(url.username, "", provider.id);
      assert.equal(url.password, "", provider.id);
      assert.equal(url.port, "", provider.id);
    }
  });

  it("baseUrls are unique — two providers cannot share an endpoint", () => {
    const urls = AI_PROVIDERS.map((p) => p.baseUrl);
    assert.equal(new Set(urls).size, urls.length);
  });
});

describe("ai provider registry — copy and column limits", () => {
  it("every provider has a non-empty label, defaultModel and modelPlaceholder", () => {
    for (const provider of AI_PROVIDERS) {
      for (const field of [
        "label",
        "defaultModel",
        "modelPlaceholder",
      ] as const) {
        const value = provider[field];
        assert.equal(typeof value, "string", `${provider.id}.${field}`);
        assert.ok(
          value.trim().length > 0,
          `${provider.id}.${field} must not be blank`,
        );
      }
    }
  });

  it("defaultModel fits the varchar(80) column that stores it", () => {
    for (const provider of AI_PROVIDERS) {
      assert.ok(
        provider.defaultModel.length <= 80,
        `${provider.id}.defaultModel is ${provider.defaultModel.length} chars, column is varchar(80)`,
      );
    }
  });

  it("model ids contain no whitespace — a pasted trailing space is not an id", () => {
    for (const provider of AI_PROVIDERS) {
      assert.equal(
        /\s/.test(provider.defaultModel),
        false,
        `${provider.id}: ${provider.defaultModel}`,
      );
    }
  });

  it("keysUrl and docsUrl are https URLs with a host", () => {
    for (const provider of AI_PROVIDERS) {
      for (const field of ["keysUrl", "docsUrl"] as const) {
        const raw = provider[field];
        assert.ok(
          raw.startsWith("https://"),
          `${provider.id}.${field}: ${raw}`,
        );
        const url = new URL(raw);
        assert.equal(url.protocol, "https:", `${provider.id}.${field}`);
        assert.ok(url.host.length > 0, `${provider.id}.${field}`);
      }
    }
  });

  it("note, when present, is a non-empty trimmed string", () => {
    for (const provider of AI_PROVIDERS) {
      if (provider.note === undefined) continue;
      assert.equal(typeof provider.note, "string", provider.id);
      assert.ok(provider.note.trim().length > 0, `${provider.id}.note`);
      assert.equal(provider.note, provider.note.trim(), `${provider.id}.note`);
    }
  });
});

describe("ai provider registry — suggested models", () => {
  it("every suggestion has a usable model id and non-empty label", () => {
    for (const provider of AI_PROVIDERS) {
      for (const suggestion of provider.suggestedModels ?? []) {
        assert.ok(
          suggestion.id.length > 0,
          `${provider.id}: empty suggestion id`,
        );
        assert.equal(
          /\s/.test(suggestion.id),
          false,
          `${provider.id}: ${suggestion.id} contains whitespace`,
        );
        assert.ok(
          suggestion.id.length <= 80,
          `${provider.id}: ${suggestion.id} exceeds varchar(80)`,
        );
        assert.ok(
          suggestion.label.trim().length > 0,
          `${provider.id}: ${suggestion.id} has no label`,
        );
        assert.equal(
          suggestion.label,
          suggestion.label.trim(),
          `${provider.id}: ${suggestion.id} label is untrimmed`,
        );
      }
    }
  });

  it("suggestion ids are unique within a provider", () => {
    for (const provider of AI_PROVIDERS) {
      const ids = (provider.suggestedModels ?? []).map((s) => s.id);
      assert.equal(
        new Set(ids).size,
        ids.length,
        `${provider.id} has duplicate suggestions`,
      );
    }
  });

  it("a provider with suggestions lists its default model", () => {
    for (const provider of AI_PROVIDERS) {
      if (!provider.suggestedModels) continue;
      assert.ok(
        provider.suggestedModels.some((s) => s.id === provider.defaultModel),
        `${provider.id}.defaultModel is not among its suggestions`,
      );
    }
  });

  it("OpenRouter marks its :free models as free and offers at least one", () => {
    const openrouter = AI_PROVIDERS.find((p) => p.id === "openrouter");
    assert.ok(openrouter);
    const suggestions = openrouter.suggestedModels ?? [];
    assert.ok(suggestions.some((s) => s.free === true));
    for (const suggestion of suggestions) {
      assert.equal(
        suggestion.free === true,
        suggestion.id.endsWith(":free"),
        `${suggestion.id}: free flag and :free suffix disagree`,
      );
    }
  });

  it("Mistral makes no free claim — its API has no free chat tier", () => {
    const mistral = AI_PROVIDERS.find((p) => p.id === "mistral");
    assert.ok(mistral);
    for (const suggestion of mistral.suggestedModels ?? []) {
      assert.equal(suggestion.free, undefined, suggestion.id);
    }
  });
});

describe("ai provider registry — D12 module boundary", () => {
  it("config/ai/providers.ts imports nothing (a client component reads it)", () => {
    const source = readFileSync(
      new URL("../config/ai/providers.ts", import.meta.url),
      "utf8",
    );
    // Strip block and line comments first: the header *explains* the rule and
    // would otherwise match its own text.
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^[ \t]*\/\/.*$/gm, "");

    assert.equal(
      /(^|\n)\s*import\s/.test(code),
      false,
      "config/ai/providers.ts must not import — see D12 / known debt I.9",
    );
    assert.equal(
      /\brequire\s*\(/.test(code),
      false,
      "config/ai/providers.ts must not require — see D12 / known debt I.9",
    );
    assert.equal(
      /(^|\n)\s*export\s+\*\s+from\s/.test(code),
      false,
      "a re-export would reintroduce the dependency",
    );
  });
});
