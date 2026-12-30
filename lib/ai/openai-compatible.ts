/**
 * OpenAI-compatible chat adapter — one wire format, six providers
 * (plan `31-user-ai-keys.md` §8 Task 6, decisions D3 / D9).
 *
 * ## Why one adapter instead of one client library per provider
 *
 * Mistral, OpenAI, Groq, DeepSeek, OpenRouter and Together all speak
 * `POST {baseUrl}/v1/chat/completions` with `Authorization: Bearer <key>` and
 * stream `choices[0].delta.content` in SSE frames. `app/api/mentor/chat/route.ts`
 * already parsed exactly that shape against Mistral, so this module generalises
 * shipping code rather than inventing a new contract (D3). Anthropic
 * (`/v1/messages`, `content[0].delta.text`) and Gemini differ genuinely and are
 * deliberately absent.
 *
 * ## The three responsibilities, kept separate on purpose
 *
 * - `buildChatRequest` is pure: URL + `RequestInit`, and the only place a key is
 *   ever placed. It goes in the `Authorization` header and nowhere else — never
 *   the URL (query strings end up in access logs, `Referer` and proxy traces),
 *   never the body (bodies get logged by debugging middleware).
 * - `feedSse` is pure and streaming-safe. It carries an incomplete trailing line
 *   across chunk boundaries. This is the bug this module exists to fix:
 *   `app/api/mentor/chat/route.ts:97-101` splits each decoded chunk on `"\n"`
 *   independently, so an event split across two network chunks loses its
 *   `data: ` prefix or its JSON and is silently dropped — a missing word in the
 *   middle of a stream. Task 9 must switch that route to `feedSse`.
 * - `streamChat` performs exactly **one** attempt and throws `AiUpstreamError`.
 *   Retries, backoff and `AbortSignal` handling stay in `lib/mentor.ts`, because
 *   retry policy is the caller's decision and the test route (`/api/ai/test`)
 *   must not retry a key it is trying to validate.
 *
 * ## Errors (D9)
 *
 * `app/api/mentor/chat/route.ts:123-124` forwards `err.message` verbatim to the
 * browser today. Upstream bodies are not ours to publish: they can echo the
 * rejected key back (`"Incorrect API key provided: sk-..."`), they can contain
 * provider internals, and they are attacker-influenced if a base URL ever
 * changes. So every failure crosses this boundary as a **code** from a closed
 * set, and the client renders `aiErrorMessage(code)`. On non-2xx responses the
 * upstream body is never read into memory, a log line, or a message — it is
 * cancelled. (`/api/ai/test` separately reads a bounded 200 body to detect an
 * error payload returned with a success status; that text never leaves the
 * request either.)
 *
 * ## Why this file is not `import "server-only"`
 *
 * It holds no ambient secret: the key is a per-call argument, nothing is read
 * from `process.env`, and nothing is logged. Being a plain module keeps it
 * importable by `tests/ai-openai-compatible.test.ts`, which is where the SSE
 * carry-over logic is actually proven. The modules that *do* touch stored
 * secrets (`lib/crypto/*`, `lib/ai/credentials.ts`) are the ones that must be
 * server-only.
 */

/** Appended to every `baseUrl`. Registry base URLs must not carry it (D3). */
export const CHAT_COMPLETIONS_PATH = "/v1/chat/completions";

/** Matches the platform mentor's pre-BYOK values, so nothing changes by default. */
export const DEFAULT_MAX_TOKENS = 2048;
export const DEFAULT_TEMPERATURE = 0.7;

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatRequest = {
  /** From `config/ai/providers.ts` — scheme + host (+ vendor path), no `/v1`. */
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  /** Defaults to `DEFAULT_MAX_TOKENS` (2048). */
  maxTokens?: number;
  /** Defaults to `DEFAULT_TEMPERATURE` (0.7). */
  temperature?: number;
};

/**
 * The closed error vocabulary. Nothing else may reach a client, which is what
 * makes "no upstream text leaks" a structural property rather than a promise.
 */
export type AiErrorCode =
  | "invalid-key"
  | "billing-required"
  | "access-denied"
  | "request-rejected"
  | "rate-limited"
  | "upstream-error"
  | "network";

/**
 * User-facing copy, one line per code. Rules for editing:
 * - no provider name (the adapter does not know which provider the caller used,
 *   and the same text is shown for all six);
 * - no status code, no upstream wording, no key material;
 * - actionable, because there is no platform fallback (plan 32): the user has
 *   to know that replacing *their* key is the fix.
 */
const ERROR_MESSAGES: Readonly<Record<AiErrorCode, string>> = {
  "invalid-key":
    "Your AI provider rejected the API key. Replace it in your profile with a valid key.",
  "billing-required":
    "Your AI provider requires an active billing plan or subscription. Check your billing settings with the provider.",
  "access-denied":
    "Your AI provider denied access. Check that your plan supports the selected model, or choose another model in your profile.",
  "request-rejected":
    "Your AI provider does not recognise the selected model. Check the model id in your profile and make sure it belongs to this provider.",
  "rate-limited":
    "Your AI provider is rate limiting requests. Wait a moment and try again.",
  "upstream-error":
    "The AI provider could not complete that request. Try again in a moment.",
  network:
    "Could not reach the AI provider. Check your connection and try again.",
};

/**
 * The only text a client may ever see for a failure. Total over the closed set,
 * with a fallback so a value that somehow bypasses the type (a JSON body, a
 * stored string) still cannot produce `undefined` in a response.
 */
export function aiErrorMessage(code: AiErrorCode): string {
  if (Object.hasOwn(ERROR_MESSAGES, code)) return ERROR_MESSAGES[code];
  return ERROR_MESSAGES["upstream-error"];
}

/**
 * A sanitised upstream failure.
 *
 * `message` is *always* `aiErrorMessage(code)` — the constructor derives it, so
 * a call site cannot accidentally pass upstream text. `status` and
 * `retryAfterMs` exist for `lib/mentor.ts`'s retry loop (it must keep
 * `RETRYABLE_STATUS_CODES` and `Retry-After` working); neither is ever rendered
 * to a user.
 */
export class AiUpstreamError extends Error {
  readonly code: AiErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    code: AiErrorCode,
    options: { status?: number; retryAfterMs?: number } = {},
  ) {
    super(aiErrorMessage(code));
    this.name = "AiUpstreamError";
    this.code = code;
    this.status = options.status;
    this.retryAfterMs = options.retryAfterMs;
  }
}

/**
 * Pure. Builds the URL and `RequestInit` for one streaming chat completion.
 *
 * The key is placed in `Authorization` and nowhere else. Note there is no
 * `x-lynx-ai-key`-style header: after save, the browser never holds the key, so
 * there is no header to leak and no CORS surface (§7.2 of the plan).
 *
 * `apiKey` is used verbatim. Normalising a pasted `"Bearer sk-..."` or a
 * trailing newline happens once, on save (`PUT /api/user/ai-credentials`), so
 * that every call site does not have to re-implement it — and so the stored
 * value and the sent value cannot disagree.
 */
export function buildChatRequest(
  req: ChatRequest,
  signal?: AbortSignal,
): { url: string; init: RequestInit } {
  return {
    url: `${req.baseUrl}${CHAT_COMPLETIONS_PATH}`,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${req.apiKey}`,
      },
      body: JSON.stringify({
        model: req.model,
        messages: req.messages,
        stream: true,
        max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
        temperature: req.temperature ?? DEFAULT_TEMPERATURE,
      }),
      signal,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * `choices[0].delta.content`, or `null`. Guards every level rather than trusting
 * the shape: the first frame of a stream typically carries `delta.role` with no
 * `content` at all, providers add fields freely, and `deepseek-reasoner` sends
 * its thinking in a separate `reasoning_content`.
 */
function extractDelta(payload: unknown): string | null {
  if (!isRecord(payload)) return null;

  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;

  const first: unknown = choices[0];
  if (!isRecord(first)) return null;

  const delta = first.delta;
  if (!isRecord(delta)) return null;

  const content = delta.content;
  if (typeof content !== "string" || content.length === 0) return null;

  return content;
}

/**
 * Pure, streaming-safe SSE reader. Feed one decoded chunk; get back the deltas
 * that completed plus the tail that did not.
 *
 * ```ts
 * let buffer = "";
 * for (;;) {
 *   const { done, value } = await reader.read();
 *   if (done) break;
 *   const { deltas, rest } = feedSse(buffer, decoder.decode(value, { stream: true }));
 *   buffer = rest;
 *   for (const delta of deltas) emit(delta);
 * }
 * // The last event of a well-formed stream ends with a newline, but do not rely
 * // on a provider doing that: flush a dangling tail with one more call.
 * if (buffer) for (const delta of feedSse(buffer, "\n").deltas) emit(delta);
 * ```
 *
 * Handles `\r\n` endings, several events in one chunk, blank-line separators,
 * keep-alive comments, `data: [DONE]`, `data:` with or without the optional
 * space, a payload that is valid JSON but carries no `delta.content` (role-only
 * frame), and malformed JSON (skipped — a broken frame must not kill the
 * stream). A line whose `data:` prefix is itself split across chunks is carried
 * in `rest` like any other partial line, because `rest` is *unparsed text*, not
 * an unparsed event.
 */
export function feedSse(
  buffer: string,
  chunk: string,
): { deltas: string[]; rest: string } {
  const combined = buffer + chunk;
  const lines = combined.split("\n");

  // The last element is whatever follows the final newline. It may be empty (the
  // chunk ended on a boundary) or a partial line — either way it is not parsed
  // yet. This single `pop` is the whole fix for the chunk-split bug.
  const rest = lines.pop() ?? "";

  const deltas: string[] = [];

  for (const rawLine of lines) {
    // A `\r` here can only be a line ending: inside a JSON string it would be
    // the two characters `\` `r`. Stripping a trailing one makes CRLF and LF
    // streams identical without normalising the payload.
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;

    // Covers `data: {...}`, `data:{...}`, comments (`: keep-alive`) and every
    // other field name (`event:`, `id:`, `retry:`), which carry no content.
    if (!line.startsWith("data:")) continue;

    const data = line.slice("data:".length).trim();
    if (data.length === 0) continue;
    if (data === "[DONE]") continue;

    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      // A malformed frame is dropped, not thrown: one bad event must not
      // terminate a stream the user is already reading.
      continue;
    }

    const delta = extractDelta(payload);
    if (delta !== null) deltas.push(delta);
  }

  return { deltas, rest };
}

/**
 * Maps an upstream HTTP status onto the closed error vocabulary. Total: any
 * status that is not specifically understood is an `upstream-error`, so this can
 * never return `undefined` and a new provider's 422 cannot escape as a raw body.
 *
 * 401, 402 and 403 mean different things to a member and must not collapse into
 * "replace your key": a Mistral key can be valid (`GET /v1/models` 200) while
 * the account has no API subscription (402 `billing_no_api_budget_configured`)
 * or the plan does not include the chosen model (403 `tier_not_allowed`).
 * Treating 403 as an invalid key sends the member to replace a key that already
 * works. None of these are retried, which matches `RETRYABLE_STATUS_CODES`.
 *
 * 400, 404 and 422 mean the provider refused the request itself. The request
 * shape is fixed in this module, so the actionable cause is the model id: a
 * model copied from another provider (OpenRouter answers 400 "not a valid model
 * ID") or one the provider has retired (404). Collapsing those into
 * "try again in a moment" tells the member to retry a request that can never
 * succeed.
 */
export function mapUpstreamError(status: number): AiErrorCode {
  if (status === 401) return "invalid-key";
  if (status === 402) return "billing-required";
  if (status === 403) return "access-denied";
  if (status === 400 || status === 404 || status === 422) {
    return "request-rejected";
  }
  if (status === 429) return "rate-limited";
  return "upstream-error";
}

/**
 * `Retry-After` in milliseconds, or `undefined`. Same acceptance rule as
 * `backoffMs` in `lib/mentor.ts` (`Number.isFinite && > 0`), so the two cannot
 * disagree about whether a header is usable. The HTTP-date form parses to `NaN`
 * and is ignored, exactly as before — `Number()` is what the existing code does.
 */
function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.round(seconds * 1000);
}

/**
 * One attempt. No retries — see the header comment.
 *
 * Resolves with the upstream `ReadableStream` untouched: the caller owns the
 * reader, so this module never buffers a token.
 */
export async function streamChat(
  req: ChatRequest,
  signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  // Checked before the request so an already-cancelled turn cannot start a
  // provider call (and cannot spend the user's credit on a stream nobody reads).
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const { url, init } = buildChatRequest(req, signal);

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    // An abort is the caller's own decision. Wrapping it as `network` would turn
    // a cancelled turn into "could not reach the provider" in the UI, and would
    // make `lib/mentor.ts` retry something the user deliberately stopped.
    if (signal?.aborted) throw err;
    throw new AiUpstreamError("network");
  }

  if (!res.ok) {
    // Discarded, never read. Buffering it would put an upstream-controlled
    // string — potentially containing the key the provider just rejected — in
    // process memory next to the code that formats errors.
    try {
      await res.body?.cancel();
    } catch {
      // Failing to release the body must not change the error we throw, and
      // there is nothing diagnosable to log: the status already carries it.
    }

    throw new AiUpstreamError(mapUpstreamError(res.status), {
      status: res.status,
      retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after")),
    });
  }

  if (!res.body) {
    // A 200 with no body cannot be streamed. Treated as an upstream failure
    // rather than returned as an empty stream, so the caller reports an error
    // instead of silently finishing with no answer.
    throw new AiUpstreamError("upstream-error", { status: res.status });
  }

  return res.body;
}
