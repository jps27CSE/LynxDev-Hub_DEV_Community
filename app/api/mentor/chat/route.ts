import { NextResponse } from "next/server";
import { z } from "zod";
import {
  validationError,
  badJson,
  unauthorized,
  notFound,
  serverError,
} from "@/lib/api-error";
import { auth } from "@clerk/nextjs/server";
import { MENTOR_ENABLED } from "@/config/mentor";
import { enforceDbRateLimit } from "@/lib/db-rate-limit";
import { withRequestLog } from "@/lib/request-log";
import { createLogger } from "@/lib/logger";
import {
  getCredentialMetadata,
  loadCredential,
  resealCredentialIfStale,
} from "@/lib/ai/credentials";
import { openSecret, SecretDecryptError } from "@/lib/crypto/seal";
import { getKeyRing, MasterKeyConfigError } from "@/config/ai/keys";
import { resolveCredential } from "@/lib/ai/resolve";
import type { UserCredentialInput } from "@/lib/ai/resolve";
import {
  AiUpstreamError,
  aiErrorMessage,
  feedSse,
} from "@/lib/ai/openai-compatible";
import {
  getUserContext,
  buildSystemPrompt,
  streamChatWithRetry,
} from "@/lib/mentor";
import type { Message } from "@/lib/mentor";
import {
  parseMentorContextRef,
  MENTOR_CONTEXT_REF_MAX_CHARS,
} from "@/lib/mentor-context";
import { resolveMentorContext } from "@/lib/mentor-context-data";
import { encodeMentorEvent } from "@/lib/mentor-stream";

const MessageSchema = z.object({
  message: z.string().min(1).max(10000),
  context: z.string().max(MENTOR_CONTEXT_REF_MAX_CHARS).optional(),
});

const log = createLogger("mentor-chat");

const CREDENTIAL_UNAVAILABLE_MESSAGE =
  "AI key storage is not configured on this server.";
const CREDENTIAL_UNREADABLE_MESSAGE =
  "Your saved AI key could not be read. Delete it in Profile and save it again.";
const AI_KEY_REQUIRED_MESSAGE =
  "Add your own AI key in Profile to use the AI mentor.";
const GENERIC_AI_ERROR_MESSAGE = "The AI request failed. Please try again.";

function isMasterKeyConfigured(): boolean {
  try {
    getKeyRing();
    return true;
  } catch (error) {
    if (error instanceof MasterKeyConfigError) return false;
    throw error;
  }
}

export async function GET() {
  return withRequestLog("GET /api/mentor/chat", async () => {
    if (!MENTOR_ENABLED) {
      return NextResponse.json(
        { error: "Mentor is currently unavailable" },
        { status: 503 },
      );
    }

    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "mentor-chat-context",
      "/api/mentor/chat",
      "GET",
    );
    if (limited) return limited;

    const ctx = await getUserContext(userId);
    if (!ctx) return notFound("User");

    const credential = await getCredentialMetadata(ctx.id);

    return NextResponse.json({
      context: ctx,
      history: [],
      hasAiCredential: credential !== null,
    });
  });
}

export async function POST(req: Request) {
  return withRequestLog("POST /api/mentor/chat", async () => {
    if (!MENTOR_ENABLED) {
      return NextResponse.json(
        { error: "Mentor is currently unavailable" },
        { status: 503 },
      );
    }

    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "mentor-chat",
      "/api/mentor/chat",
      "POST",
    );
    if (limited) return limited;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badJson();
    }

    const parsed = MessageSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    const { message } = parsed.data;

    const ctx = await getUserContext(userId);
    if (!ctx) return notFound("User");

    const credentialRow = await loadCredential(ctx.id);

    let userCredential: UserCredentialInput | null = null;
    // A missing row, or a cleared row (secret null), means "no user credential".
    // There is no platform fallback (plan 32): the gate below returns 412.
    if (credentialRow?.secret) {
      try {
        const key = openSecret(
          credentialRow.secret,
          credentialRow.keyVersion,
          ctx.id,
        );
        userCredential = {
          providerId: credentialRow.providerId,
          model: credentialRow.model,
          key,
        };

        // Rotation (§5.5 step 3): a row sealed with an older master-key version
        // is re-sealed at the current version on this successful decrypt.
        // Best-effort — a failed re-seal must not fail the chat the key just
        // proved it can serve.
        try {
          await resealCredentialIfStale(ctx.id, {
            secret: credentialRow.secret,
            keyVersion: credentialRow.keyVersion,
            key,
          });
        } catch (error) {
          log.warn("ai.credential.reseal_failed", {
            userId: ctx.id,
            keyVersion: credentialRow.keyVersion,
            code: error instanceof Error ? error.name : "unknown",
          });
        }
      } catch (error) {
        if (error instanceof MasterKeyConfigError) {
          // Distinguish "ring unset/malformed" (D7 -> 503) from "row's key_version
          // is not in a configured ring" (corrupt/unreadable row -> 500). getKeyRing()
          // is cached on success and not cached on failure, so a second call tells us
          // whether the ring itself is usable.
          if (!isMasterKeyConfigured()) {
            log.warn("ai.credential.ring_unavailable", {
              userId: ctx.id,
            });
            return NextResponse.json(
              { error: CREDENTIAL_UNAVAILABLE_MESSAGE },
              { status: 503 },
            );
          }

          log.warn("ai.credential.version_missing", {
            userId: ctx.id,
            keyVersion: credentialRow.keyVersion,
          });
          return serverError(CREDENTIAL_UNREADABLE_MESSAGE);
        }

        if (error instanceof SecretDecryptError) {
          log.warn("ai.credential.decrypt_failed", {
            userId: ctx.id,
            keyVersion: credentialRow.keyVersion,
          });
          return serverError(CREDENTIAL_UNREADABLE_MESSAGE);
        }

        log.error("ai.credential.open_failed", error, { userId: ctx.id });
        return serverError(GENERIC_AI_ERROR_MESSAGE);
      }
    }

    const resolved = resolveCredential(userCredential);
    if (!resolved) {
      return NextResponse.json(
        { error: AI_KEY_REQUIRED_MESSAGE, code: "ai_key_required" },
        { status: 412 },
      );
    }

    const systemPrompt = buildSystemPrompt(ctx);

    // The ref names content; the route resolves the text server-side so a
    // tampered body can choose which content is attached, never add its own
    // instructions. A malformed or stale ref resolves to null and is ignored.
    const contextRef = parseMentorContextRef(parsed.data.context);
    const attached = contextRef ? await resolveMentorContext(contextRef) : null;
    const systemPromptWithContext = attached
      ? `${systemPrompt}\n\n## Current Context\n${attached.text}`
      : systemPrompt;

    const apiMessages: Message[] = [
      { role: "system", content: systemPromptWithContext },
      { role: "user", content: message },
    ];

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const upstream = await streamChatWithRetry({
            baseUrl: resolved.provider.baseUrl,
            apiKey: resolved.apiKey,
            model: resolved.model,
            messages: apiMessages,
          });
          const reader = upstream.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const { deltas, rest } = feedSse(
              buffer,
              decoder.decode(value, { stream: true }),
            );
            buffer = rest;

            for (const delta of deltas) {
              controller.enqueue(
                encoder.encode(encodeMentorEvent({ token: delta })),
              );
            }
          }

          if (buffer) {
            const { deltas } = feedSse(buffer, "\n");
            for (const delta of deltas) {
              controller.enqueue(
                encoder.encode(encodeMentorEvent({ token: delta })),
              );
            }
          }

          controller.enqueue(encoder.encode(encodeMentorEvent({ done: true })));
          controller.close();
        } catch (err: unknown) {
          let safeMessage = GENERIC_AI_ERROR_MESSAGE;
          if (err instanceof AiUpstreamError) {
            safeMessage = aiErrorMessage(err.code);
          }

          log.warn("ai.chat.stream_failed", {
            providerId: resolved.providerId,
            code: err instanceof AiUpstreamError ? err.code : "unknown",
          });

          controller.enqueue(
            encoder.encode(encodeMentorEvent({ error: safeMessage })),
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  });
}
