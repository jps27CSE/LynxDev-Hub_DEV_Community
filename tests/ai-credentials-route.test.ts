/**
 * Pure unit tests for the AI credential route helpers (plan 31, Task 5).
 *
 * DB-free by design: this imports only pure helpers from `lib/ai/test-key.ts`.
 * The actual route handlers (`app/api/user/ai-credentials/route.ts`,
 * `app/api/ai/test/route.ts`) are NOT unit-tested here because they depend on
 * Clerk auth, DB rate limiting, TiDB, and secret sealing. Those paths are
 * covered by manual verification per the plan's test matrix / Task 10.
 *
 * Focus:
 * - request-shape validation is strict (no key accepted in saved-test mode)
 * - status mapping never returns success for provider failures
 * - test request builder never places the key in URL or body
 * - failure bodies/messages never echo key material
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AI_KEY_MAX_CHARS,
  AI_TEST_BODY_MAX_BYTES,
  AI_TEST_MESSAGES,
  aiTestFailureBody,
  buildTestChatRequest,
  isProviderErrorPayload,
  normalizeDraftTestInput,
  normaliseKeyInput,
  parseAiTestBody,
  readBoundedBodyText,
  statusForAiTestError,
} from "../lib/ai/test-key";
import { aiErrorMessage, type AiErrorCode } from "../lib/ai/openai-compatible";

const FAKE_KEY = "sk-test-DO-NOT-LEAK-0123456789abcdef";

describe("parseAiTestBody", () => {
  it("accepts a saved-key test body", () => {
    const result = parseAiTestBody({ useSaved: true });
    assert.deepEqual(result, { ok: true, data: { kind: "saved" } });
  });

  it("rejects a saved-key test body that also carries a key (leak/ambiguity)", () => {
    const result = parseAiTestBody({ useSaved: true, key: FAKE_KEY });
    assert.equal(result.ok, false);
  });

  it("rejects a saved-key test body with unknown fields", () => {
    const result = parseAiTestBody({ useSaved: true, providerId: "openai" });
    assert.equal(result.ok, false);
  });

  it("accepts a draft test body", () => {
    const result = parseAiTestBody({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: FAKE_KEY,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.kind, "draft");
      if (result.data.kind === "draft") {
        assert.equal(result.data.providerId, "openai");
        assert.equal(result.data.model, "gpt-4o-mini");
        assert.equal(result.data.key, FAKE_KEY);
      }
    }
  });

  it("accepts a draft test body with useSaved:false", () => {
    const result = parseAiTestBody({
      useSaved: false,
      providerId: "groq",
      model: "llama-3.3-70b-versatile",
      key: FAKE_KEY,
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.data.kind, "draft");
  });

  it("rejects draft body missing key", () => {
    const result = parseAiTestBody({
      providerId: "openai",
      model: "gpt-4o-mini",
    });
    assert.equal(result.ok, false);
  });

  it("rejects draft body missing model", () => {
    const result = parseAiTestBody({ providerId: "openai", key: FAKE_KEY });
    assert.equal(result.ok, false);
  });

  it("rejects draft body missing providerId", () => {
    const result = parseAiTestBody({ model: "gpt-4o-mini", key: FAKE_KEY });
    assert.equal(result.ok, false);
  });

  it("rejects non-object bodies", () => {
    assert.equal(parseAiTestBody(null).ok, false);
    assert.equal(parseAiTestBody("hi").ok, false);
    assert.equal(parseAiTestBody([]).ok, false);
  });

  it("rejects draft body with unknown extra fields", () => {
    const result = parseAiTestBody({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: FAKE_KEY,
      secret: "oops",
    });
    assert.equal(result.ok, false);
  });

  it("rejects useSaved with non-boolean true-ish value", () => {
    const result = parseAiTestBody({ useSaved: "true" });
    assert.equal(result.ok, false);
  });
});

describe("normalizeDraftTestInput", () => {
  it("normalises Bearer prefix and trims", () => {
    const result = normalizeDraftTestInput({
      providerId: "openai",
      model: " gpt-4o-mini ",
      key: "  Bearer   sk-test-abc12345  ",
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.model, "gpt-4o-mini");
      assert.equal(result.key, "sk-test-abc12345");
      assert.equal(result.providerId, "openai");
      assert.equal(result.baseUrl, "https://api.openai.com");
    }
  });

  it("rejects unknown provider", () => {
    const result = normalizeDraftTestInput({
      providerId: "anthropic",
      model: "claude-3",
      key: "sk-ant-test-12345678",
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /Unknown AI provider/);
      assert.equal(result.error.includes("sk-ant"), false);
    }
  });

  it("rejects control characters in model id", () => {
    const result = normalizeDraftTestInput({
      providerId: "openai",
      model: "gpt-4o-mini\r\nX-Injected: 1",
      key: "sk-test-abc12345",
    });
    assert.equal(result.ok, false);
  });

  it("rejects empty key after normalisation", () => {
    const result = normalizeDraftTestInput({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: "   Bearer    ",
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /API key/);
  });

  it("rejects oversized key", () => {
    const result = normalizeDraftTestInput({
      providerId: "openai",
      model: "gpt-4o-mini",
      key: "a".repeat(AI_KEY_MAX_CHARS + 1),
    });
    assert.equal(result.ok, false);
  });

  it("rejects empty model after normalisation", () => {
    const result = normalizeDraftTestInput({
      providerId: "openai",
      model: "   ",
      key: "sk-test-abc12345",
    });
    assert.equal(result.ok, false);
  });
});

describe("normaliseKeyInput", () => {
  it("strips Bearer prefix case-insensitively", () => {
    assert.equal(normaliseKeyInput("Bearer sk-abc"), "sk-abc");
    assert.equal(normaliseKeyInput("bearer sk-abc"), "sk-abc");
    assert.equal(normaliseKeyInput("BEARER   sk-abc"), "sk-abc");
  });

  it("does not strip a key that merely starts with Bearer-ish text", () => {
    assert.equal(normaliseKeyInput("Bearerish"), "Bearerish");
  });
});

describe("buildTestChatRequest", () => {
  it("places key in Authorization header only and never in URL or body", () => {
    const { url, init } = buildTestChatRequest({
      baseUrl: "https://api.openai.com",
      apiKey: FAKE_KEY,
      model: "gpt-4o-mini",
    });

    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(url.includes(FAKE_KEY), false);
    assert.equal(url.includes("key="), false);

    const headers = init.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${FAKE_KEY}`);
    assert.equal(headers["Content-Type"], "application/json");

    const body = String(init.body);
    assert.equal(body.includes(FAKE_KEY), false);
    assert.equal(body.includes("Authorization"), false);

    const parsed = JSON.parse(body) as Record<string, unknown>;
    assert.equal(parsed.model, "gpt-4o-mini");
    assert.equal(parsed.stream, false);
    assert.equal(parsed.max_tokens, 1);
    assert.equal(parsed.temperature, 0);
    assert.deepEqual(parsed.messages, AI_TEST_MESSAGES);
  });
});

describe("statusForAiTestError", () => {
  it("maps invalid-key to 400", () => {
    assert.equal(statusForAiTestError("invalid-key"), 400);
  });

  it("maps billing-required to 402", () => {
    assert.equal(statusForAiTestError("billing-required"), 402);
  });

  it("maps access-denied to 403", () => {
    assert.equal(statusForAiTestError("access-denied"), 403);
  });

  it("maps request-rejected to 400", () => {
    assert.equal(statusForAiTestError("request-rejected"), 400);
  });

  it("maps rate-limited to 429", () => {
    assert.equal(statusForAiTestError("rate-limited"), 429);
  });

  it("maps upstream-error to 502", () => {
    assert.equal(statusForAiTestError("upstream-error"), 502);
  });

  it("maps network to 502", () => {
    assert.equal(statusForAiTestError("network"), 502);
  });

  it("never maps any known error to a success status", () => {
    const codes: AiErrorCode[] = [
      "invalid-key",
      "billing-required",
      "access-denied",
      "request-rejected",
      "rate-limited",
      "upstream-error",
      "network",
    ];
    for (const code of codes) {
      const status = statusForAiTestError(code);
      assert.equal(status >= 400, true, `${code} mapped to ${status}`);
      assert.equal(status < 600, true, `${code} mapped to ${status}`);
    }
  });
});

describe("aiTestFailureBody", () => {
  it("contains only safe fields and never echoes a key", () => {
    const codes: AiErrorCode[] = [
      "invalid-key",
      "billing-required",
      "access-denied",
      "request-rejected",
      "rate-limited",
      "upstream-error",
      "network",
    ];

    for (const code of codes) {
      const body = aiTestFailureBody(code);
      assert.deepEqual(Object.keys(body).sort(), ["code", "message", "ok"]);
      assert.equal(body.ok, false);
      assert.equal(body.code, code);
      assert.equal(body.message, aiErrorMessage(code));
      assert.equal(body.message.includes(FAKE_KEY), false);
      assert.equal(body.message.includes("sk-"), false);
      assert.equal(JSON.stringify(body).includes(FAKE_KEY), false);
    }
  });
});

describe("isProviderErrorPayload — 200 responses carrying an error", () => {
  it("detects an error object or non-empty string", () => {
    assert.equal(
      isProviderErrorPayload('{"error":{"message":"bad key"}}'),
      true,
    );
    assert.equal(isProviderErrorPayload('{"error":"bad key"}'), true);
    assert.equal(isProviderErrorPayload('{"error":404}'), true);
  });

  it("does not flag a normal success or a falsey error field", () => {
    for (const body of [
      "",
      "not json",
      "null",
      "[]",
      "{}",
      '{"choices":[]}',
      '{"error":null}',
      '{"error":false}',
      '{"error":""}',
      '{"error":"   "}',
    ]) {
      assert.equal(isProviderErrorPayload(body), false, body);
    }
  });

  it("never echoes the upstream error text", () => {
    const body = JSON.stringify({ error: { message: FAKE_KEY } });
    assert.equal(isProviderErrorPayload(body), true);
    assert.equal(body.includes(FAKE_KEY), true);
    // The route returns aiTestFailureBody("upstream-error"), not this text.
    assert.equal(
      JSON.stringify(aiTestFailureBody("upstream-error")).includes(FAKE_KEY),
      false,
    );
  });
});

describe("readBoundedBodyText", () => {
  const encoder = new TextEncoder();

  function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
    return new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
  }

  it("returns the full body when under the limit", async () => {
    assert.equal(
      await readBoundedBodyText(streamOf('{"ok":', "true}")),
      '{"ok":true}',
    );
  });

  it("stops at the byte limit and cancels the stream", async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode("hello world"));
      },
      cancel() {
        cancelled = true;
      },
    });

    const text = await readBoundedBodyText(stream, 5);
    assert.equal(text, "hello");
    assert.equal(cancelled, true);
  });

  it("handles a null body and a byte limit larger than the body", async () => {
    assert.equal(await readBoundedBodyText(null), "");
    assert.equal(await readBoundedBodyText(streamOf("short")), "short");
    assert.equal(AI_TEST_BODY_MAX_BYTES, 64 * 1024);
  });
});
