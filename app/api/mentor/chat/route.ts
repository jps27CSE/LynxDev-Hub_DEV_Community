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
import { loadCredential } from "@/lib/ai/credentials";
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

const MessageSchema = z.object({
  message: z.string().min(1).max(10000),
});

const log = createLogger("mentor-chat");

const CREDENTIAL_UNAVAILABLE_MESSAGE =
  "AI key storage is not configured on this server.";
const CREDENTIAL_UNREADABLE_MESSAGE =
  "Your saved AI key could not be read. Delete it in Settings and save it again.";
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

    return NextResponse.json({ context: ctx, history: [] });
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
    // Resolve the credential source. A missing row, or a cleared row (secret null),
    // means "no user credential" and falls back to the platform key (D8).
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

    const resolved = resolveCredential(userCredential, {
      apiKey: process.env.MISTRAL_API_KEY ?? "",
    });

    const systemPrompt = buildSystemPrompt(ctx);

    const apiMessages: Message[] = [
      { role: "system", content: systemPrompt },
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
                encoder.encode(JSON.stringify({ token: delta })),
              );
            }
          }

          if (buffer) {
            const { deltas } = feedSse(buffer, "\n");
            for (const delta of deltas) {
              controller.enqueue(
                encoder.encode(JSON.stringify({ token: delta })),
              );
            }
          }

          controller.enqueue(encoder.encode(JSON.stringify({ done: true })));
          controller.close();
        } catch (err: unknown) {
          let safeMessage = GENERIC_AI_ERROR_MESSAGE;
          if (err instanceof AiUpstreamError) {
            if (resolved.source === "user" && err.code === "invalid-key") {
              safeMessage =
                "Your AI key was rejected. Update it in Settings, or remove it to use the platform default.";
            } else {
              safeMessage = aiErrorMessage(err.code);
            }
          }

          log.warn("ai.chat.stream_failed", {
            source: resolved.source,
            code: err instanceof AiUpstreamError ? err.code : "unknown",
          });

          controller.enqueue(
            encoder.encode(JSON.stringify({ error: safeMessage })),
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
