/**
 * Pure helpers for `POST /api/ai/test` (plan 31, Task 5, D4/D9/D10).
 *
 * No DB, no secrets, no logging. Safe to import from `node:test`.
 *
 * Responsibilities:
 * - parse/validate the two accepted request shapes (draft test vs saved-key test)
 * - normalise draft inputs (same rules as credential saving: trim, Bearer strip,
 *   control-char rejection) without importing db-backed credential modules
 * - build the one-shot, non-streaming provider request (key in Authorization header only)
 * - map a sanitised AiErrorCode to an HTTP status for the route response
 *
 * This module deliberately does NOT perform the fetch, read credentials, or open
 * secrets. Those are side effects owned by the route handler.
 */

import { z } from "zod";
import {
  CHAT_COMPLETIONS_PATH,
  aiErrorMessage,
  type AiErrorCode,
  type ChatMessage,
} from "@/lib/ai/openai-compatible";
import { getAiProvider, isAiProviderId } from "@/config/ai/providers";

/** Must match `AI_KEY_MAX_CHARS` in lib/ai/credentials.ts (pinned by tests). */
export const AI_KEY_MAX_CHARS = 400;
/** Must match `AI_MODEL_MAX_CHARS` in lib/ai/credentials.ts (pinned by tests). */
export const AI_MODEL_MAX_CHARS = 80;

/** The fixed probe message sent to the provider. Kept small and deterministic. */
export const AI_TEST_USER_MESSAGE = "Reply with the word ok.";

/** Messages for the one-shot test. No system prompt needed for a connectivity/key check. */
export const AI_TEST_MESSAGES: ChatMessage[] = [
  { role: "user", content: AI_TEST_USER_MESSAGE },
];

// Mirror credentials.ts normalisation rules (kept local to avoid db import).
const BEARER_PREFIX = /^bearer(\s+|$)/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

export function normaliseKeyInput(raw: string): string {
  return raw.trim().replace(BEARER_PREFIX, "").trim();
}

export function normaliseModelInput(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (CONTROL_CHARS.test(trimmed)) {
    return {
      ok: false,
      error: "A model id cannot contain line breaks or control characters.",
    };
  }
  return { ok: true, value: trimmed };
}

export const SavedTestBodySchema = z
  .object({
    useSaved: z.literal(true),
  })
  .strict();

export const DraftTestBodySchema = z
  .object({
    providerId: z.string().trim().min(1).max(64),
    model: z.string().trim().min(1).max(AI_MODEL_MAX_CHARS),
    key: z.string().min(1).max(AI_KEY_MAX_CHARS),
    useSaved: z.literal(false).optional(),
  })
  .strict();

export type AiTestBody =
  | { kind: "saved" }
  | { kind: "draft"; providerId: string; model: string; key: string };

/**
 * Parse the POST /api/ai/test body.
 *
 * Strict by design:
 * - `{ useSaved: true }` means "test the stored credential" and carries no key.
 * - `{ providerId, model, key, useSaved?: false }` means "test this draft".
 * - anything else (mixed shapes, unknown fields, missing fields) is rejected.
 */
export function parseAiTestBody(
  body: unknown,
): { ok: true; data: AiTestBody } | { ok: false } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false };
  }

  const record = body as Record<string, unknown>;
  if (record.useSaved === true) {
    const parsed = SavedTestBodySchema.safeParse(body);
    if (!parsed.success) return { ok: false };
    return { ok: true, data: { kind: "saved" } };
  }

  const parsed = DraftTestBodySchema.safeParse(body);
  if (!parsed.success) return { ok: false };

  return {
    ok: true,
    data: {
      kind: "draft",
      providerId: parsed.data.providerId,
      model: parsed.data.model,
      key: parsed.data.key,
    },
  };
}

export type NormalizedDraftTestInput =
  | {
      ok: true;
      providerId: string;
      model: string;
      key: string;
      baseUrl: string;
    }
  | { ok: false; error: string };

/**
 * Normalise and validate a draft test input.
 *
 * Uses the same normalisation rules as credential saving so "test" and "save"
 * agree. Never returns the key in error messages.
 */
export function normalizeDraftTestInput(input: {
  providerId: string;
  model: string;
  key: string;
}): NormalizedDraftTestInput {
  if (!isAiProviderId(input.providerId)) {
    return {
      ok: false,
      error: "Unknown AI provider. Choose one from the provider list.",
    };
  }

  const modelResult = normaliseModelInput(input.model);
  if (!modelResult.ok) return modelResult;
  const model = modelResult.value;
  if (model.length === 0) {
    return { ok: false, error: "Enter the model id to test." };
  }
  if (model.length > AI_MODEL_MAX_CHARS) {
    return {
      ok: false,
      error: `A model id cannot be longer than ${AI_MODEL_MAX_CHARS} characters.`,
    };
  }

  const key = normaliseKeyInput(input.key);
  if (key.length === 0) {
    return { ok: false, error: "Enter an API key to test." };
  }
  if (key.length > AI_KEY_MAX_CHARS) {
    return {
      ok: false,
      error: `An API key cannot be longer than ${AI_KEY_MAX_CHARS} characters.`,
    };
  }

  const provider = getAiProvider(input.providerId);
  return {
    ok: true,
    providerId: input.providerId,
    model,
    key,
    baseUrl: provider.baseUrl,
  };
}

/**
 * Build a non-streaming, one-token provider probe request.
 *
 * The key is placed ONLY in the Authorization header. Never in the URL, never in
 * the body. This is intentionally separate from `buildChatRequest()` which forces
 * `stream: true` for the mentor's SSE flow.
 */
export function buildTestChatRequest(req: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages?: ChatMessage[];
}): { url: string; init: RequestInit } {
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
        messages: req.messages ?? AI_TEST_MESSAGES,
        stream: false,
        max_tokens: 1,
        temperature: 0,
      }),
    },
  };
}

/**
 * Map a sanitised AI error code to an HTTP status for the test endpoint.
 *
 * - invalid-key  -> 400 (user-provided credential is wrong; actionable)
 * - billing-required -> 402 (provider requires a paid/subscribed account)
 * - access-denied -> 403 (key works, but plan/model access is refused)
 * - request-rejected -> 400 (the provider refused the request; usually the model id)
 * - rate-limited -> 429 (provider rate limit)
 * - upstream-error/network -> 502 (provider unavailable / bad gateway)
 */
export function statusForAiTestError(code: AiErrorCode): number {
  switch (code) {
    case "invalid-key":
      return 400;
    case "billing-required":
      return 402;
    case "access-denied":
      return 403;
    case "request-rejected":
      return 400;
    case "rate-limited":
      return 429;
    case "upstream-error":
    case "network":
      return 502;
    default: {
      // Exhaustiveness guard: if AiErrorCode grows, this should fail to typecheck.
      const _exhaustive: never = code;
      return _exhaustive;
    }
  }
}

/**
 * Safe JSON body for a failed provider test. Contains only the closed error code
 * and its safe message - never upstream body, never key.
 */
export function aiTestFailureBody(code: AiErrorCode): {
  ok: false;
  code: AiErrorCode;
  message: string;
} {
  return { ok: false, code, message: aiErrorMessage(code) };
}
