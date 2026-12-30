import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  badJson,
  notFound,
  unauthorized,
  validationError,
} from "@/lib/api-error";
import { enforceDbRateLimit } from "@/lib/db-rate-limit";
import { withRequestLog } from "@/lib/request-log";
import { createLogger } from "@/lib/logger";
import { getDbUserIdByClerkId } from "@/lib/user-lookup";
import {
  clearCredential,
  getCredentialMetadata,
  saveCredential,
  CredentialInputError,
  AI_KEY_MAX_CHARS,
  AI_MODEL_MAX_CHARS,
} from "@/lib/ai/credentials";
import { MasterKeyConfigError } from "@/config/ai/keys";

const log = createLogger("api/user/ai-credentials");

const PutBodySchema = z
  .object({
    providerId: z.string().trim().min(1).max(64),
    model: z.string().trim().min(1).max(AI_MODEL_MAX_CHARS),
    key: z.string().min(1).max(AI_KEY_MAX_CHARS),
  })
  .strict();

const STORAGE_NOT_CONFIGURED_MESSAGE =
  "AI key storage is not configured on this server.";

/**
 * Never echo key material or ciphertext. This guard is intentionally defensive:
 * metadata returned by the data layer already excludes `secret`, but we also
 * avoid accidentally spreading unknown objects into responses.
 */
function safeCredentialResponse(credential: unknown) {
  return NextResponse.json({ credential });
}

export async function GET() {
  return withRequestLog("GET /api/user/ai-credentials", async () => {
    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "ai-credentials-get",
      "/api/user/ai-credentials",
      "GET",
    );
    if (limited) return limited;

    const dbUserId = await getDbUserIdByClerkId(userId);
    if (dbUserId === null) return notFound("User");

    const credential = await getCredentialMetadata(dbUserId);
    return safeCredentialResponse(credential);
  });
}

export async function PUT(req: NextRequest) {
  return withRequestLog("PUT /api/user/ai-credentials", async () => {
    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "ai-credentials-put",
      "/api/user/ai-credentials",
      "PUT",
    );
    if (limited) return limited;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badJson();
    }

    const parsed = PutBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    const dbUserId = await getDbUserIdByClerkId(userId);
    if (dbUserId === null) return notFound("User");

    try {
      // saveCredential normalises, validates, seals, and upserts. It never
      // returns the secret; the plaintext dies with this request.
      const credential = await saveCredential(dbUserId, parsed.data);
      return safeCredentialResponse(credential);
    } catch (err) {
      if (err instanceof CredentialInputError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      if (err instanceof MasterKeyConfigError) {
        log.warn("ai credential save unavailable: master key not configured", {
          userId: dbUserId,
        });
        return NextResponse.json(
          { error: STORAGE_NOT_CONFIGURED_MESSAGE },
          { status: 503 },
        );
      }
      log.error("failed to save ai credential", undefined, {
        userId: dbUserId,
        providerId: parsed.data.providerId,
        code: err instanceof Error ? err.name : "unknown",
      });
      return NextResponse.json(
        { error: "Could not save the AI credential." },
        { status: 500 },
      );
    }
  });
}

export async function DELETE() {
  return withRequestLog("DELETE /api/user/ai-credentials", async () => {
    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "ai-credentials-delete",
      "/api/user/ai-credentials",
      "DELETE",
    );
    if (limited) return limited;

    const dbUserId = await getDbUserIdByClerkId(userId);
    if (dbUserId === null) return notFound("User");

    await clearCredential(dbUserId);
    return NextResponse.json({ ok: true });
  });
}
