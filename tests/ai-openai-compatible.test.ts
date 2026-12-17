/**
 * @file
 *
 * Tests for the OpenAI-compatible adapter — `lib/ai/openai-compatible.ts`
 * (plan `31-user-ai-keys.md` §8 Task 6, decisions D3 / D9).
 *
 * Three groups of assertions, and they exist for different reasons:
 *
 * 1. **`feedSse` carry-over.** This is a real bug being fixed, not a refactor.
 *    `app/api/mentor/chat/route.ts:97-101` splits each decoded chunk on `"\n"`
 *    independently, so an SSE event that straddles two network chunks loses its
 *    `data: ` prefix or its JSON and is silently dropped mid-answer. The test
 *    named "an event split across two chunks is not lost" is the regression
 *    gate; the rest of the group pins the frame grammar around it.
 * 2. **Error sanitisation (D9).** `route.ts:123-124` forwards `err.message` to
 *    the browser today. Upstream bodies quote the rejected key back
 *    (`"Incorrect API key provided: sk-..."`), so the assertion that the throw
 *    contains neither the fake key nor the upstream wording is the leak gate.
 * 3. **Where the key travels.** `Authorization` only — never the URL (access
 *    logs, proxy traces, `Referer`) and never the JSON body (debug middleware
 *    logs bodies). Asserted by serialising both and searching.
 *
 * ## What this file deliberately does not assert
 *
 * `callMistral`'s retry loop (`lib/mentor.ts`). Testing it means stubbing `fetch`
 * *and* importing `lib/mentor.ts`, which reaches `config/db` and drags mysql2
 * into the suite for a CI minute (`.agent/ENGINEERING.md`: keep `tests/`
 * database-free). The loop's retry/`Retry-After` semantics are therefore
 * preserved by construction — `RETRYABLE_STATUS_CODES`, `backoffMs`, `sleep` and
 * the `MAX_ATTEMPTS` bound are untouched — and verified by reading the diff, not
 * by a green tick here.
 *
 * Network-free: `globalThis.fetch` is stubbed per test and restored in
 * `afterEach`. Nothing here can fail on a train.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { AI_PROVIDERS } from "../config/ai/providers";
import {
  AiUpstreamError,
  CHAT_COMPLETIONS_PATH,
  DEFAULT_MAX_TOKENS,
  DEFAULT_TEMPERATURE,
  aiErrorMessage,
  buildChatRequest,
  feedSse,
  mapUpstreamError,
  streamChat,
  type AiErrorCode,
  type ChatMessage,
  type ChatRequest,
} from "../lib/ai/openai-compatible";

const REAL_FETCH = globalThis.fetch;

/** A key with a shape a grep would catch, so a leak is visible in a diff. */
const FAKE_KEY = "sk-test-DO-NOT-LEAK-0123456789abcdef";

const MESSAGES: ChatMessage[] = [
  { role: "system", content: "You are Lynx." },
  { role: "user", content: "Explain closures." },
];

const BASE_REQUEST: ChatRequest = {
  baseUrl: "https://api.mistral.ai",
  apiKey: FAKE_KEY,
  model: "mistral-large-latest",
  messages: MESSAGES,
};

/** One SSE data frame, formatted the way every provider in the registry does. */
function frame(content: string): string {
  return `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
}

/** Raw JSON frame, for shapes `frame()` cannot express. */
function rawFrame(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type FetchCall = { url: string; init: RequestInit };

/**
 * Replaces `globalThis.fetch` and records every call. `afterEach` restores the
 * real one, so a failing assertion cannot leak the stub into another test.
 */
function stubFetch(
  handler: (url: string, init: RequestInit) => Response | Promise<Response>,
): FetchCall[] {
  const calls: FetchCall[] = [];
  const stub: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const requestInit = init ?? {};
    calls.push({ url, init: requestInit });
    return handler(url, requestInit);
  };
  globalThis.fetch = stub;
  return calls;
}

/** Returns the rejection reason, or fails the test if the promise resolves. */
async function captureRejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  assert.fail("expected the promise to reject, but it resolved");
}

function narrowToUpstreamError(err: unknown): AiUpstreamError {
  assert.ok(
    err instanceof AiUpstreamError,
    `expected an AiUpstreamError, got ${String(err)}`,
  );
  return err;
}

function parseBody(init: RequestInit): Record<string, unknown> {
  assert.equal(typeof init.body, "string", "body must be a JSON string");
  const parsed: unknown = JSON.parse(String(init.body));
  assert.ok(
    typeof parsed === "object" && parsed !== null,
    "body must parse to an object",
  );
  return { ...parsed };
}

/** Reads a whole response body back to text. */
async function drain(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

afterEach(() => {
  globalThis.fetch = REAL_FETCH;
});

describe("buildChatRequest — url", () => {
  it("builds exactly ${baseUrl}/v1/chat/completions", () => {
    const { url } = buildChatRequest(BASE_REQUEST);
    assert.equal(url, `https://api.mistral.ai${CHAT_COMPLETIONS_PATH}`);
    assert.equal(url, "https://api.mistral.ai/v1/chat/completions");
  });

  it("keeps a vendor path segment that the provider requires", () => {
    // Groq's baseUrl carries `/openai`; the adapter appends, it does not replace.
    const { url } = buildChatRequest({
      ...BASE_REQUEST,
      baseUrl: "https://api.groq.com/openai",
    });
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
  });

  it("produces a valid URL for every registry baseUrl (no doubled slash)", () => {
    for (const provider of AI_PROVIDERS) {
      const { url } = buildChatRequest({
        ...BASE_REQUEST,
        baseUrl: provider.baseUrl,
      });
      const parsed = new URL(url);
      assert.equal(parsed.protocol, "https:", provider.id);
      assert.equal(parsed.pathname.endsWith(CHAT_COMPLETIONS_PATH), true);
      assert.equal(url.includes("//v1"), false, `${provider.id}: ${url}`);
      assert.equal(parsed.search, "", provider.id);
    }
  });
});

describe("buildChatRequest — the key travels in the header only", () => {
  it("puts the key in Authorization and nowhere else in url, body or headers", () => {
    const { url, init } = buildChatRequest(BASE_REQUEST);
    const headers = new Headers(init.headers);
    const body = String(init.body);

    assert.equal(headers.get("authorization"), `Bearer ${FAKE_KEY}`);

    // The three places a key must never be: the URL, the JSON body, and any
    // header other than Authorization.
    assert.equal(url.includes(FAKE_KEY), false, "key leaked into the URL");
    assert.equal(body.includes(FAKE_KEY), false, "key leaked into the body");
    for (const [name, value] of headers.entries()) {
      if (name === "authorization") continue;
      assert.equal(
        value.includes(FAKE_KEY),
        false,
        `key leaked into the ${name} header`,
      );
    }
  });

  it("sends POST with a JSON content type", () => {
    const { init } = buildChatRequest(BASE_REQUEST);
    const headers = new Headers(init.headers);
    assert.equal(init.method, "POST");
    assert.equal(headers.get("content-type"), "application/json");
  });

  it("does not normalise the key — that happens once, on save", () => {
    const { init } = buildChatRequest({ ...BASE_REQUEST, apiKey: "plain-key" });
    const headers = new Headers(init.headers);
    assert.equal(headers.get("authorization"), "Bearer plain-key");
  });
});

describe("buildChatRequest — payload", () => {
  it("always requests a stream", () => {
    const body = parseBody(buildChatRequest(BASE_REQUEST).init);
    assert.equal(body.stream, true);
  });

  it("defaults max_tokens to 2048 and temperature to 0.7", () => {
    const body = parseBody(buildChatRequest(BASE_REQUEST).init);
    assert.equal(DEFAULT_MAX_TOKENS, 2048);
    assert.equal(DEFAULT_TEMPERATURE, 0.7);
    assert.equal(body.max_tokens, 2048);
    assert.equal(body.temperature, 0.7);
  });

  it("honours maxTokens and temperature overrides, including 1 token", () => {
    // `POST /api/ai/test` (D10) uses exactly this shape.
    const body = parseBody(
      buildChatRequest({ ...BASE_REQUEST, maxTokens: 1, temperature: 0 }).init,
    );
    assert.equal(body.max_tokens, 1);
    assert.equal(body.temperature, 0);
  });

  it("passes model and messages through verbatim, in order", () => {
    const body = parseBody(buildChatRequest(BASE_REQUEST).init);
    assert.equal(body.model, "mistral-large-latest");
    assert.deepEqual(body.messages, MESSAGES);
  });
});

describe("buildChatRequest — abort signal", () => {
  it("forwards the signal to fetch so the request can be cancelled", () => {
    const controller = new AbortController();
    const { init } = buildChatRequest(BASE_REQUEST, controller.signal);
    assert.equal(init.signal, controller.signal);
  });

  it("omits an undefined signal rather than inventing one", () => {
    const { init } = buildChatRequest(BASE_REQUEST);
    assert.equal(init.signal, undefined);
  });
});

describe("feedSse — frame grammar", () => {
  it("extracts a single delta from one complete frame", () => {
    const { deltas, rest } = feedSse("", frame("Hello"));
    assert.deepEqual(deltas, ["Hello"]);
    assert.equal(rest, "");
  });

  it("extracts two deltas from one chunk", () => {
    const { deltas, rest } = feedSse("", frame("Hello") + frame(" world"));
    assert.deepEqual(deltas, ["Hello", " world"]);
    assert.equal(rest, "");
  });

  it("an event split across two chunks is not lost", () => {
    // The regression this module exists for: the old route split each chunk on
    // "\n" independently, so this event was dropped entirely.
    const whole = frame("Hello");
    const cut = 17; // mid-payload, inside the JSON string

    const first = feedSse("", whole.slice(0, cut));
    assert.deepEqual(first.deltas, [], "no complete event yet");
    assert.equal(first.rest, whole.slice(0, cut), "partial line is carried");

    const second = feedSse(first.rest, whole.slice(cut));
    assert.deepEqual(second.deltas, ["Hello"]);
    assert.equal(second.rest, "");
  });

  it("an event split in the middle of the `data:` prefix is not lost", () => {
    const whole = frame("Hi");
    const first = feedSse("", "da");
    assert.deepEqual(first.deltas, []);
    assert.equal(first.rest, "da");

    const second = feedSse(first.rest, whole.slice(2));
    assert.deepEqual(second.deltas, ["Hi"]);
  });

  it("handles \\r\\n line endings", () => {
    const toCrlf = (chunk: string) => chunk.replace(/\n/g, "\r\n");
    const { deltas, rest } = feedSse(
      "",
      toCrlf(frame("a")) + toCrlf(frame("b")),
    );
    assert.deepEqual(deltas, ["a", "b"]);
    assert.equal(rest, "");
  });

  it("handles a CRLF pair split across the chunk boundary", () => {
    const crlf = frame("x").replace(/\n/g, "\r\n");
    const cut = crlf.indexOf("\r");
    const first = feedSse("", crlf.slice(0, cut + 1)); // up to and including \r
    const second = feedSse(first.rest, crlf.slice(cut + 1));
    assert.deepEqual(first.deltas, [], "the event has no line terminator yet");
    assert.deepEqual(second.deltas, ["x"]);
    assert.equal(second.rest, "");
  });

  it("ignores data: [DONE]", () => {
    const { deltas } = feedSse("", frame("bye") + "data: [DONE]\n\n");
    assert.deepEqual(deltas, ["bye"]);
  });

  it("skips malformed JSON without throwing and keeps the good frames", () => {
    const { deltas } = feedSse(
      "",
      "data: {not json}\n\n" + frame("still here") + "data: ]\n\n",
    );
    assert.deepEqual(deltas, ["still here"]);
  });

  it("emits nothing for a role-only frame (no delta.content)", () => {
    const { deltas } = feedSse(
      "",
      rawFrame({ choices: [{ delta: { role: "assistant" } }] }) + frame("hi"),
    );
    assert.deepEqual(deltas, ["hi"]);
  });

  it("emits nothing for an empty, non-string or missing content", () => {
    const { deltas } = feedSse(
      "",
      rawFrame({ choices: [{ delta: { content: "" } }] }) +
        rawFrame({ choices: [{ delta: { content: 42 } }] }) +
        rawFrame({ choices: [{ delta: null }] }) +
        rawFrame({ choices: [] }) +
        rawFrame({}) +
        rawFrame([1, 2, 3]) +
        rawFrame("a string") +
        frame("real"),
    );
    assert.deepEqual(deltas, ["real"]);
  });

  it("ignores blank lines, keep-alive comments and non-data fields", () => {
    const { deltas } = feedSse(
      "",
      "\n\n: keep-alive\n\nevent: message\nid: 7\nretry: 100\n" + frame("ok"),
    );
    assert.deepEqual(deltas, ["ok"]);
  });

  it("accepts `data:` without the optional space", () => {
    const payload = JSON.stringify({ choices: [{ delta: { content: "x" } }] });
    const { deltas } = feedSse("", `data:${payload}\n\n`);
    assert.deepEqual(deltas, ["x"]);
  });

  it("carries a trailing partial frame after emitting earlier ones", () => {
    const { deltas, rest } = feedSse("", frame("first") + 'data: {"choi');
    assert.deepEqual(deltas, ["first"]);
    assert.equal(rest, 'data: {"choi');
  });

  it("flushes a final event that has no trailing newline", () => {
    // Providers normally end with a newline; the caller must not have to trust
    // that. `feedSse(rest, "\n")` at end-of-stream completes the frame.
    const withoutNewline = frame("last").trimEnd();
    const { deltas, rest } = feedSse("", withoutNewline);
    assert.deepEqual(deltas, [], "no line terminator, so nothing is complete");
    assert.equal(rest, withoutNewline);

    const flushed = feedSse(rest, "\n");
    assert.deepEqual(flushed.deltas, ["last"]);
    assert.equal(flushed.rest, "");
  });

  it("never throws for arbitrary junk", () => {
    const junk = [
      "\u0000\u0001\u0002",
      "data:",
      "data: ",
      "data: [DONE]",
      "::::",
      '{"choices":[{"delta":{"content":"x"}}]}',
      "x".repeat(10_000),
      "𝕕𝕒𝕥𝕒",
    ];
    for (const chunk of junk) {
      assert.doesNotThrow(() => feedSse("", chunk));
      assert.doesNotThrow(() => feedSse("data: partial", chunk));
    }
  });
});

describe("mapUpstreamError", () => {
  it("maps 401 to invalid-key", () => {
    assert.equal(mapUpstreamError(401), "invalid-key");
  });

  it("maps 402 to billing-required instead of blaming the key", () => {
    // Mistral and others return 402 when the account has no API subscription
    // or budget. The key is valid; the fix is billing, not replacing the key.
    assert.equal(mapUpstreamError(402), "billing-required");
  });

  it("maps 403 to access-denied instead of blaming the key", () => {
    // Mistral returns 403 tier_not_allowed for a valid key whose plan does
    // not include the requested model. Calling that "invalid key" sends the
    // member to replace a key that already works.
    assert.equal(mapUpstreamError(403), "access-denied");
  });

  it("maps 400, 404 and 422 to request-rejected", () => {
    // OpenRouter returns 400 "not a valid model ID" for a model from another
    // provider; 404 means the model was removed. The request shape is fixed,
    // so the actionable cause is the model id, not a transient failure.
    for (const status of [400, 404, 422]) {
      assert.equal(
        mapUpstreamError(status),
        "request-rejected",
        String(status),
      );
    }
  });

  it("maps 429 to rate-limited", () => {
    assert.equal(mapUpstreamError(429), "rate-limited");
  });

  it("maps every 5xx the retry loop knows to upstream-error", () => {
    for (const status of [500, 502, 503, 504]) {
      assert.equal(mapUpstreamError(status), "upstream-error", String(status));
    }
  });

  it("keeps the remaining 4xx family as upstream-error", () => {
    for (const status of [408, 409, 413]) {
      assert.equal(mapUpstreamError(status), "upstream-error", String(status));
    }
  });

  it("is total — an unmapped status (418) is still in the closed set", () => {
    assert.equal(mapUpstreamError(418), "upstream-error");
    for (let status = 0; status < 600; status++) {
      const code = mapUpstreamError(status);
      assert.equal(
        code === "invalid-key" ||
          code === "billing-required" ||
          code === "access-denied" ||
          code === "request-rejected" ||
          code === "rate-limited" ||
          code === "upstream-error" ||
          code === "network",
        true,
        `${status} produced ${String(code)}`,
      );
    }
  });
});

describe("aiErrorMessage", () => {
  /**
   * Compile-time exhaustiveness: a new `AiErrorCode` without copy here fails
   * `tsc`, and the loop below then fails for the missing line.
   */
  const EXHAUSTIVE_CODES: Record<AiErrorCode, true> = {
    "invalid-key": true,
    "billing-required": true,
    "access-denied": true,
    "request-rejected": true,
    "rate-limited": true,
    "upstream-error": true,
    network: true,
  };

  it("has non-empty, distinct copy for every code", () => {
    const messages = Object.keys(EXHAUSTIVE_CODES).map((code) => {
      const message = aiErrorMessage(code as AiErrorCode);
      assert.equal(typeof message, "string", code);
      assert.ok(message.trim().length > 0, `${code} has no copy`);
      return message;
    });
    assert.equal(new Set(messages).size, messages.length, "copy is duplicated");
  });

  it("invalid-key copy directs the member to replace their key, not to a platform default", () => {
    const message = aiErrorMessage("invalid-key");
    assert.equal(/platform default/i.test(message), false);
    assert.match(message, /profile/i);
  });

  it("billing-required copy points at billing/subscription, not the key", () => {
    const message = aiErrorMessage("billing-required");
    assert.match(message, /billing|subscription/i);
    assert.equal(/replace/i.test(message), false);
  });

  it("access-denied copy points at plan/model access, not replacing the key", () => {
    const message = aiErrorMessage("access-denied");
    assert.match(message, /model|plan/i);
    assert.equal(/replace/i.test(message), false);
  });

  it("request-rejected copy points at the model id, not the key or a transient failure", () => {
    const message = aiErrorMessage("request-rejected");
    assert.match(message, /model/i);
    assert.equal(/replace/i.test(message), false);
    assert.equal(/try again in a moment/i.test(message), false);
  });

  it("never contains key-shaped text or upstream wording", () => {
    for (const code of Object.keys(EXHAUSTIVE_CODES) as AiErrorCode[]) {
      const message = aiErrorMessage(code);
      assert.equal(/sk-[A-Za-z0-9]/.test(message), false, code);
      assert.equal(/bearer/i.test(message), false, code);
      assert.equal(/incorrect api key/i.test(message), false, code);
      assert.equal(message.includes(FAKE_KEY), false, code);
      // No status codes or raw HTTP phrasing: the user cannot act on "502".
      assert.equal(/\b[45]\d\d\b/.test(message), false, code);
    }
  });

  it("falls back to a safe message for a value outside the union", () => {
    // The runtime guard exists for a value that bypassed the type (a stored
    // string, a JSON body); the cast is the only way to reach it from a test.
    const unknownCode = "not-a-code" as AiErrorCode;
    assert.equal(aiErrorMessage(unknownCode), aiErrorMessage("upstream-error"));
  });
});

describe("streamChat — success", () => {
  it("returns the upstream body as an unread stream", async () => {
    const calls = stubFetch(
      () =>
        new Response(encoder.encode(frame("hi")), {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
    );

    const stream = await streamChat(BASE_REQUEST);
    assert.equal(typeof stream.getReader, "function");
    assert.equal(await drain(stream), frame("hi"));
    assert.equal(calls.length, 1);
  });

  it("sends the key in the Authorization header, never in the URL", async () => {
    const calls = stubFetch(() => new Response("", { status: 200 }));

    await streamChat(BASE_REQUEST);

    assert.equal(calls.length, 1);
    const sent = calls[0];
    assert.equal(
      sent.url,
      `https://api.mistral.ai${CHAT_COMPLETIONS_PATH}`,
      "the URL must not carry the key or a query string",
    );
    assert.equal(sent.url.includes(FAKE_KEY), false);
    assert.equal(new URL(sent.url).search, "");
    assert.equal(String(sent.init.body).includes(FAKE_KEY), false);
    assert.equal(
      new Headers(sent.init.headers).get("authorization"),
      `Bearer ${FAKE_KEY}`,
    );
    assert.equal(sent.init.method, "POST");
  });
});

describe("streamChat — sanitised failures (D9)", () => {
  it("throws invalid-key for a 401 without leaking the upstream body", async () => {
    const leakedBody = JSON.stringify({
      error: `Incorrect API key provided: ${FAKE_KEY}`,
    });
    stubFetch(() => new Response(leakedBody, { status: 401 }));

    const err = narrowToUpstreamError(
      await captureRejection(streamChat(BASE_REQUEST)),
    );

    assert.equal(err.code, "invalid-key");
    assert.equal(err.status, 401);
    assert.equal(err.name, "AiUpstreamError");
    assert.equal(err.message, aiErrorMessage("invalid-key"));

    // The assertion this group exists for: the provider quoted the key back,
    // and none of it may reach a client.
    assert.equal(err.message.includes(FAKE_KEY), false, "key leaked");
    assert.equal(
      err.message.includes("Incorrect API key"),
      false,
      "body leaked",
    );
    assert.equal(err.message.includes("401"), false, "status leaked");
  });

  it("throws rate-limited for a 429 and parses Retry-After", async () => {
    stubFetch(
      () =>
        new Response("slow down", {
          status: 429,
          headers: { "retry-after": "2" },
        }),
    );

    const err = narrowToUpstreamError(
      await captureRejection(streamChat(BASE_REQUEST)),
    );
    assert.equal(err.code, "rate-limited");
    assert.equal(err.status, 429);
    assert.equal(
      err.retryAfterMs,
      2000,
      "lib/mentor.ts's backoff depends on this",
    );
  });

  it("ignores a Retry-After that is not a positive number of seconds", async () => {
    for (const header of ["Wed, 21 Oct 2015 07:28:00 GMT", "0", "-3", "soon"]) {
      stubFetch(
        () =>
          new Response("", { status: 429, headers: { "retry-after": header } }),
      );
      const err = narrowToUpstreamError(
        await captureRejection(streamChat(BASE_REQUEST)),
      );
      assert.equal(err.retryAfterMs, undefined, header);
    }
  });

  it("throws upstream-error for a 5xx and keeps the status for the retry loop", async () => {
    stubFetch(() => new Response("<html>bad gateway</html>", { status: 502 }));

    const err = narrowToUpstreamError(
      await captureRejection(streamChat(BASE_REQUEST)),
    );
    assert.equal(err.code, "upstream-error");
    assert.equal(err.status, 502);
    assert.equal(err.message.includes("bad gateway"), false);
  });

  it("throws network when fetch itself fails, with no status", async () => {
    stubFetch(() => Promise.reject(new TypeError("fetch failed")));

    const err = narrowToUpstreamError(
      await captureRejection(streamChat(BASE_REQUEST)),
    );
    assert.equal(err.code, "network");
    assert.equal(err.status, undefined);
    assert.equal(err.message, aiErrorMessage("network"));
    assert.equal(err.message.includes("fetch failed"), false);
  });

  it("throws upstream-error for a 200 with no body", async () => {
    stubFetch(() => new Response(null, { status: 200 }));

    const err = narrowToUpstreamError(
      await captureRejection(streamChat(BASE_REQUEST)),
    );
    assert.equal(err.code, "upstream-error");
    assert.equal(err.status, 200);
  });

  it("every thrown AiUpstreamError message equals aiErrorMessage(code)", async () => {
    // Structural: the class derives its message, so a call site cannot pass
    // upstream text through the constructor.
    for (const [status, code] of [
      [400, "request-rejected"],
      [401, "invalid-key"],
      [402, "billing-required"],
      [403, "access-denied"],
      [404, "request-rejected"],
      [429, "rate-limited"],
      [500, "upstream-error"],
    ] as const) {
      stubFetch(() => new Response("leak me", { status }));
      const err = narrowToUpstreamError(
        await captureRejection(streamChat(BASE_REQUEST)),
      );
      assert.equal(err.code, code);
      assert.equal(err.message, aiErrorMessage(code));
      assert.equal(err.message.includes("leak me"), false);
    }
  });
});

describe("streamChat — abort", () => {
  it("rejects immediately for an already-aborted signal, without calling out", async () => {
    const calls = stubFetch(() => new Response("", { status: 200 }));
    const controller = new AbortController();
    controller.abort();

    const err = await captureRejection(
      streamChat(BASE_REQUEST, controller.signal),
    );

    assert.equal(
      err instanceof AiUpstreamError,
      false,
      "abort is not upstream",
    );
    assert.ok(err instanceof Error);
    assert.equal(err.name, "AbortError");
    assert.equal(
      calls.length,
      0,
      "an aborted turn must not reach the provider",
    );
  });

  it("rethrows an abort raised by fetch instead of relabelling it as network", async () => {
    const controller = new AbortController();
    stubFetch(() => {
      controller.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });

    const err = await captureRejection(
      streamChat(BASE_REQUEST, controller.signal),
    );

    assert.equal(err instanceof AiUpstreamError, false);
    assert.ok(err instanceof Error);
    assert.equal(err.name, "AbortError");
  });
});
