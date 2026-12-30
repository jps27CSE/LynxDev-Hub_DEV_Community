import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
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
import { loadCredential, resealCredentialIfStale } from "@/lib/ai/credentials";
import { openSecret, SecretDecryptError } from "@/lib/crypto/seal";
import { getKeyRing, MasterKeyConfigError } from "@/config/ai/keys";
import { getAiProvider } from "@/config/ai/providers";
import { mapUpstreamError } from "@/lib/ai/openai-compatible";
import {
  DraftTestBodySchema,
  SavedTestBodySchema,
  aiTestFailureBody,
  buildTestChatRequest,
  isProviderErrorPayload,
  normalizeDraftTestInput,
  readBoundedBodyText,
  statusForAiTestError,
} from "@/lib/ai/test-key";

const log = createLogger("api/ai/test");

const STORAGE_NOT_CONFIGURED_MESSAGE =
  "AI key storage is not configured on this server.";

const STORED_KEY_UNREADABLE_MESSAGE =
  "Stored key could not be read. Delete it and save it again.";

const NO_SAVED_KEY_MESSAGE =
  "No saved AI key was found. Save a key first, or test a draft key.";

/**
 * POST /api/ai/test
 *
 * Tests either:
 * - a draft credential `{ providerId, model, key, useSaved?: false }` (no DB write), or
 * - the stored credential `{ useSaved: true }` (decrypts server-side, no key in body).
 *
 * Security:
 * - never logs or returns key material, ciphertext, or upstream response bodies
 * - uses closed error codes/messages for provider failures
 * - master-key misconfiguration returns a 503 without env var values
 */
export async function POST(req: Request) {
  return withRequestLog("POST /api/ai/test", async () => {
    const { userId } = await auth();
    if (!userId) return unauthorized();

    const limited = await enforceDbRateLimit(
      userId,
      "ai-test",
      "/api/ai/test",
      "POST",
    );
    if (limited) return limited;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badJson();
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return badJson();
    }

    const record = body as Record<string, unknown>;
    const useSaved = record.useSaved === true;

    if (useSaved) {
      const parsed = SavedTestBodySchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error);
      return testSavedCredential(userId);
    }

    const parsed = DraftTestBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    return testDraftCredential(parsed.data);
  });
}

async function testDraftCredential(input: {
  providerId: string;
  model: string;
  key: string;
}) {
  const normalized = normalizeDraftTestInput(input);
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  return runProviderTest({
    baseUrl: normalized.baseUrl,
    apiKey: normalized.key,
    model: normalized.model,
    providerId: normalized.providerId,
    source: "draft",
  });
}

async function testSavedCredential(clerkUserId: string) {
  const dbUserId = await getDbUserIdByClerkId(clerkUserId);
  if (dbUserId === null) return notFound("User");

  const row = await loadCredential(dbUserId);
  if (!row || !row.secret) {
    return NextResponse.json({ error: NO_SAVED_KEY_MESSAGE }, { status: 400 });
  }

  let apiKey: string;
  try {
    apiKey = openSecret(row.secret, row.keyVersion, dbUserId);
  } catch (err) {
    if (err instanceof SecretDecryptError) {
      // No key material. Only metadata needed to diagnose version/ring issues.
      log.warn("stored ai credential could not be decrypted", {
        userId: dbUserId,
        keyVersion: row.keyVersion,
      });
      return NextResponse.json(
        { error: STORED_KEY_UNREADABLE_MESSAGE },
        { status: 500 },
      );
    }
    if (err instanceof MasterKeyConfigError) {
      // Distinguish "ring unset/malformed" (D7 -> 503) from "row's key_version is
      // not in a configured ring" (corrupt/unreadable row -> 500). Same rule as
      // the mentor route.
      let ringConfigured = false;
      try {
        getKeyRing();
        ringConfigured = true;
      } catch (ringError) {
        if (!(ringError instanceof MasterKeyConfigError)) throw ringError;
      }

      if (!ringConfigured) {
        log.warn("ai credential test unavailable: master key not configured", {
          userId: dbUserId,
        });
        return NextResponse.json(
          { error: STORAGE_NOT_CONFIGURED_MESSAGE },
          { status: 503 },
        );
      }

      log.warn("ai.credential.version_missing", {
        userId: dbUserId,
        keyVersion: row.keyVersion,
      });
      return NextResponse.json(
        { error: STORED_KEY_UNREADABLE_MESSAGE },
        { status: 500 },
      );
    }
    log.error("unexpected error opening stored ai credential", undefined, {
      userId: dbUserId,
      providerId: row.providerId,
      code: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json(
      { error: "Could not test the stored AI credential." },
      { status: 500 },
    );
  }

  // Rotation (§5.5 step 3): re-seal a stale-version row on this successful
  // decrypt, best-effort — a failed re-seal must not turn a working key into a
  // failed test.
  try {
    await resealCredentialIfStale(dbUserId, {
      secret: row.secret,
      keyVersion: row.keyVersion,
      key: apiKey,
    });
  } catch (err) {
    log.warn("ai.credential.reseal_failed", {
      userId: dbUserId,
      keyVersion: row.keyVersion,
      code: err instanceof Error ? err.name : "unknown",
    });
  }

  const provider = getAiProvider(row.providerId);
  return runProviderTest({
    baseUrl: provider.baseUrl,
    apiKey,
    model: row.model,
    providerId: row.providerId,
    source: "saved",
  });
}

async function runProviderTest(args: {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerId: string;
  source: "draft" | "saved";
}) {
  const { url, init } = buildTestChatRequest({
    baseUrl: args.baseUrl,
    apiKey: args.apiKey,
    model: args.model,
  });

  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  } catch (err) {
    // Do not log/return err.message: it is not ours and must not carry key data.
    const aborted = err instanceof DOMException && err.name === "TimeoutError";
    log.warn("ai provider test request failed", {
      providerId: args.providerId,
      source: args.source,
      reason: aborted ? "timeout" : "network",
    });
    const body = aiTestFailureBody("network");
    return NextResponse.json(body, { status: statusForAiTestError("network") });
  }

  if (!res.ok) {
    // Discard upstream body; it may echo key material or internal details.
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }
    const code = mapUpstreamError(res.status);
    log.warn("ai provider test rejected", {
      providerId: args.providerId,
      source: args.source,
      status: res.status,
      code,
    });
    const body = aiTestFailureBody(code);
    return NextResponse.json(body, { status: statusForAiTestError(code) });
  }

  // Success: discard the body (we only needed to know the key works), except
  // for a bounded check for a provider that returns HTTP 200 with an error
  // payload. Never log or return the upstream text.
  const bodyText = await readBoundedBodyText(res.body);
  if (isProviderErrorPayload(bodyText)) {
    log.warn("ai provider test returned an error payload with status 200", {
      providerId: args.providerId,
      source: args.source,
      status: res.status,
    });
    const body = aiTestFailureBody("upstream-error");
    return NextResponse.json(body, {
      status: statusForAiTestError("upstream-error"),
    });
  }

  return NextResponse.json({ ok: true });
}
