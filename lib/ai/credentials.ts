/**
 * @file
 *
 * Data layer for a member's own AI provider credential — the row in
 * `ai_credentials`, sealed with AES-256-GCM at rest (plan `31-user-ai-keys.md`
 * §6, §8 Task 4; decisions D1 / D4 / D6 / D8 / D13).
 *
 * ## Who may read what
 *
 * - `loadCredential` is the **only** function here that reads `secret`, and its
 *   return type is the only place the ciphertext appears. Callers are the AI
 *   call paths (via `lib/ai/resolve.ts`), which open it and spend it in the same
 *   request.
 * - `getCredentialMetadata` exists so the settings UI can render
 *   "OpenAI · gpt-4o-mini · ····4f2a" **without** the query ever selecting the
 *   cipher. If a UI caller ever needs something this does not return, add it
 *   here — do not reach for `loadCredential` (D4).
 * - Nothing in this module logs, throws or returns a key. The plaintext exists
 *   as a local inside `saveCredential` and dies with the request.
 *
 * ## Every query names its columns
 *
 * There is no `db.select()` in this file — only `db.select({ ... })`. That is
 * habit, not decoration: D1 exists precisely because ten call sites select whole
 * rows from `users`, and the secret lives in its own table so that habit cannot
 * reach it. A bare `select()` here would undo the point of the table, and
 * `tests/ai-credentials.test.ts` fails if one appears.
 *
 * ## One atomic upsert, never read-then-branch
 *
 * `ai_credentials` has a unique index on `user_id` and one row per user, so
 * `saveCredential` is a single `INSERT ... ON DUPLICATE KEY UPDATE`. Reading the
 * old row first and choosing between INSERT and UPDATE in JS would be a race
 * that two concurrent saves (two tabs, a double submit) lose — one of them gets
 * a duplicate-key error, or worse, the loser's write is silently dropped. The
 * database resolves the conflict, and it does so in one round trip on a pool
 * limited to 5 connections.
 *
 * ## Clearing keeps the row (D13)
 *
 * `clearCredential` sets `secret` and `last4` to `NULL` and leaves
 * `provider_id` / `model` in place. The secret is really gone — no ciphertext
 * hanging around to make a retention promise we would have to defend — while the
 * row remains as a marker of the last provider used. It is deliberately **not**
 * a soft delete: this table has no `is_deleted`, because "soft-deleted secret"
 * and "secret" are the same thing to anyone reading the table.
 *
 * ## A database failure is loud, unlike `lib/enroll-data.ts`
 *
 * `lib/enroll-data.ts` catches and returns empty, so a sleeping TiDB cluster
 * renders a dashboard with fallbacks. Here the opposite is correct: returning
 * `null` on a database error would look identical to "this user has no
 * credential" and would silently spend **our** tokens while the user believes
 * their own key is in use — the exact failure D7 forbids. So errors propagate to
 * the route, which already needs the database for `getUserContext`.
 *
 * ## Import boundary (a recorded deviation)
 *
 * The cipher is imported from `@/lib/crypto/seal`, not from
 * `@/lib/crypto/secrets` (which adds `import "server-only"`). `server-only`
 * throws from its `default` export condition, so any importer outside the
 * `react-server` condition cannot load it — including `node --import tsx --test`.
 * The pure helpers below (`normaliseKeyInput`, `normaliseModelInput`, `last4Of`)
 * and the "every query names its columns" source gate are only testable if this
 * module is importable by a test, and this repo has no separate module for them
 * (plan 31 Task 4 owns four files, not five). The client-import barrier is not
 * lost: this module imports `@/config/db`, so a `"use client"` import fails the
 * build on `Can't resolve 'net'` while `tsc` stays green — the I.9 trap, which
 * is the same class of failure the `server-only` guard produces, only later.
 * Same reasoning as `lib/ai/openai-compatible.ts`'s header. The clean fix is to
 * move the three pure helpers into `lib/ai/credential-input.ts` and restore
 * `server-only` here; recorded rather than done, because that file is outside
 * this task's ownership.
 */

import { and, eq, isNotNull } from "drizzle-orm";

import { currentKeyVersion } from "@/config/ai/keys";
import { isAiProviderId, type AiProviderId } from "@/config/ai/providers";
import { db } from "@/config/db";
import { aiCredentials } from "@/config/schema";
import { sealSecret } from "@/lib/crypto/seal";
import { withConnectRetry } from "@/lib/db-retry";
import { createLogger } from "@/lib/logger";

const log = createLogger("ai-credentials");

/**
 * Upper bound on a pasted key, in UTF-16 code units (`String.length`, which is
 * what Zod's `.max()` counts, so the save route and this guard refuse the same
 * inputs).
 *
 * Must stay **below** `SEALED_SECRET_MAX_PLAINTEXT_CHARS` (5000) in
 * `lib/crypto/seal.ts`: the cipher refuses anything longer, and a limit that sits
 * above the seal cap would turn a validation error into a 500 from the cipher.
 * Real provider keys are 40–200 characters, so 400 is generous. Pinned by
 * `tests/ai-credentials.test.ts`, which imports both constants.
 */
export const AI_KEY_MAX_CHARS = 400;

/**
 * Upper bound on a model id, matching `ai_credentials.model`
 * (`varchar(80)`). The column would truncate silently in MySQL's
 * non-strict mode and error in strict mode; neither is a good way to learn that
 * a model id is too long, so it is refused before the write. Pinned against the
 * schema source by the test file.
 */
export const AI_MODEL_MAX_CHARS = 80;

/**
 * A value was refused before it reached the database: an unknown provider, a
 * blank or oversized key, a model id carrying a control character.
 *
 * Distinct from the cipher's `SecretSealError` (which this module lets through):
 * this one means "the input is wrong", which the API route maps to a 400 with
 * the message, and the message here is safe to show because it never quotes the
 * value — the only field it could quote is the key.
 */
export class CredentialInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CredentialInputError";
  }
}

/**
 * `Bearer` in any casing, at the start, followed by whitespace **or** the end of
 * the value.
 *
 * The "or end" arm is not decoration: it was added after a smoke run against
 * TiDB showed `"Bearer   "` — a user who pasted the prefix and no key —
 * normalising to the literal string `"Bearer"` and being **stored as a key**.
 * The row then 401s at the provider for ever, with a fingerprint of `null`.
 * Requiring whitespace-or-end (rather than a bare `^bearer\b`) keeps the strip
 * conservative: no real key begins with the word, and a value like
 * `sk-bearer-1234` is untouched because the word is not at the start.
 */
const BEARER_PREFIX = /^bearer(\s+|$)/i;

/**
 * C0 and C1 control characters.
 *
 * Trimmed first, then rejected: a *trailing* `\n` from a copy-paste is a normal
 * accident and `trim()` removes it, but an *interior* CR/LF in a value that
 * travels in a JSON body and may end up in an `Authorization`-adjacent header is
 * a header-injection shape (CRLF splicing). C1 is included because Node's HTTP
 * parser and some proxies treat NEL (`\u0085`) as a line break.
 */
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * What `loadCredential` returns: the whole usable row, ciphertext included.
 * `secret` is `null` when the user cleared their key but the row remains (D13),
 * which callers must distinguish from "no row at all" (D8's platform fallback
 * covers both, but only one of them can be described as "you removed your key").
 */
export type CredentialRow = {
  providerId: AiProviderId;
  model: string;
  secret: string | null;
  keyVersion: number;
  last4: string | null;
};

/** Metadata only — never returns `secret`. Safe for any UI-facing caller. */
export type CredentialMetadata = {
  providerId: AiProviderId;
  model: string;
  last4: string | null;
  keyVersion: number;
  updatedAt: Date;
};

/**
 * Normalises a pasted key: trim, drop a leading `Bearer ` (any casing), trim
 * again.
 *
 * Idempotent, so normalising on read as well as on write cannot change a value
 * twice. An interior space is left alone — that is either not a key at all or
 * the user's business, and silently rewriting it would corrupt a value we cannot
 * validate anyway.
 *
 * The length cap is **not** applied here: this function's contract is
 * "normalise", and returning a truncated key would be worse than refusing it.
 * `saveCredential` refuses it.
 */
export function normaliseKeyInput(raw: string): string {
  return raw.trim().replace(BEARER_PREFIX, "").trim();
}

/**
 * Normalises a model id: trim, then refuse anything with an interior control
 * character.
 *
 * Trim first, deliberately: `"gpt-4o-mini\n"` is a paste and should be accepted,
 * while `"gpt-4o-mini\r\nX-Injected: 1"` must not be. Empty is left for the
 * caller to refuse, so "blank field" and "malformed field" stay distinguishable
 * errors.
 */
export function normaliseModelInput(raw: string): string {
  const trimmed = raw.trim();
  if (CONTROL_CHARS.test(trimmed)) {
    throw new CredentialInputError(
      "A model id cannot contain line breaks or control characters.",
    );
  }
  return trimmed;
}

/**
 * Last four characters of a key, for the "····4f2a" fingerprint (D4), or `null`
 * for anything shorter than 8 characters.
 *
 * The floor exists so a short value cannot be *reconstructed* from its
 * fingerprint: showing the last four of an 8-character value is showing half of
 * it. Four characters of a 40+ character secret are what Stripe and GitHub
 * display, and carry negligible entropy.
 */
export function last4Of(key: string): string | null {
  if (key.length < 8) return null;
  return key.slice(-4);
}

/**
 * Rotation predicate (§5.5 step 3): a row sealed with a version older than the
 * current one is re-sealed on its next successful decrypt. Strictly older —
 * a row sealed by a newer deploy must not be "rotated" backwards by an older
 * instance that still reads it.
 */
export function shouldResealCredential(
  storedVersion: number,
  currentVersion: number,
): boolean {
  return storedVersion < currentVersion;
}

/**
 * Resolves a stored `provider_id` against the registry, or returns `null`.
 *
 * Never falls back to the default the way `getAiProvider()` does. The stored key
 * was issued by *some* provider, and sending it to a different one would hand
 * that provider a working credential — a leak disguised as resilience. A row
 * naming a provider the registry no longer has is therefore unusable, and saying
 * so in the log is the only action available.
 */
function readProviderId(raw: string, userId: number): AiProviderId | null {
  if (isAiProviderId(raw)) return raw;
  log.warn("stored credential names a provider the registry does not have", {
    userId,
  });
  return null;
}

/**
 * The one query in this module that selects the ciphertext.
 *
 * Returns the row even when `secret` is `null` (a cleared credential), because
 * "row, no secret" and "no row" lead to different UI copy (D13). Returns `null`
 * when the provider id is unreadable (see {@link readProviderId}).
 */
export async function loadCredential(
  userId: number,
): Promise<CredentialRow | null> {
  const rows = await withConnectRetry(() =>
    db
      .select({
        provider_id: aiCredentials.provider_id,
        model: aiCredentials.model,
        secret: aiCredentials.secret,
        key_version: aiCredentials.key_version,
        last4: aiCredentials.last4,
      })
      .from(aiCredentials)
      .where(eq(aiCredentials.user_id, userId))
      .limit(1),
  );

  const row = rows[0];
  if (!row) return null;

  const providerId = readProviderId(row.provider_id, userId);
  if (providerId === null) return null;

  return {
    providerId,
    model: row.model,
    secret: row.secret,
    keyVersion: row.key_version,
    last4: row.last4,
  };
}

/**
 * Seals and stores a key, replacing whatever was there.
 *
 * Validation happens before sealing, in this order, so a refused input never
 * reaches the cipher and never becomes a 500: provider (registry membership,
 * never a fallback), model (control chars, length), key (blank, length). Then
 * one atomic upsert on `user_id`.
 *
 * `model_last_verified_at` is deliberately not written here: saving a key does
 * not verify a model, and D10 keeps "saved" and "works" as different claims.
 */
export async function saveCredential(
  userId: number,
  input: { providerId: string; model: string; key: string },
): Promise<CredentialMetadata> {
  if (!isAiProviderId(input.providerId)) {
    throw new CredentialInputError(
      "Unknown AI provider. Choose one from the provider list.",
    );
  }
  const providerId = input.providerId;

  const model = normaliseModelInput(input.model);
  if (model.length === 0) {
    throw new CredentialInputError(
      "Enter the model id to use for this provider.",
    );
  }
  if (model.length > AI_MODEL_MAX_CHARS) {
    throw new CredentialInputError(
      `A model id cannot be longer than ${AI_MODEL_MAX_CHARS} characters.`,
    );
  }

  const key = normaliseKeyInput(input.key);
  if (key.length === 0) {
    throw new CredentialInputError(
      "Enter an API key. To stop using AI features, remove the saved key instead.",
    );
  }
  if (key.length > AI_KEY_MAX_CHARS) {
    throw new CredentialInputError(
      `That does not look like an API key — it is longer than ${AI_KEY_MAX_CHARS} characters.`,
    );
  }

  // Plaintext exists only from here to the end of the request. Throws
  // MasterKeyConfigError when the deployment has no usable master key (D7) — the
  // route turns that into a 503; it must never be caught and stored as plaintext.
  const sealed = sealSecret(key, userId);
  const fingerprint = last4Of(key);

  // Written explicitly rather than left to `ON UPDATE CURRENT_TIMESTAMP`, so the
  // metadata returned below is a value that was actually sent. MySQL may round
  // it to the column's second precision; it cannot differ by more than that.
  const now = new Date();

  const row = {
    provider_id: providerId,
    model,
    secret: sealed.secret,
    key_version: sealed.keyVersion,
    last4: fingerprint,
    updated_at: now,
  };

  await withConnectRetry(() =>
    db
      .insert(aiCredentials)
      .values({ user_id: userId, ...row })
      // One statement, conflict resolved by the unique index on `user_id` —
      // see the header on why this is never read-then-branch.
      .onDuplicateKeyUpdate({ set: row }),
  );

  return {
    providerId,
    model,
    last4: fingerprint,
    keyVersion: sealed.keyVersion,
    updatedAt: now,
  };
}

/**
 * Hard-deletes the secret while keeping the row (D13): `secret` and `last4`
 * become `NULL`, `provider_id` / `model` stay as a marker of the last provider.
 *
 * Idempotent. Clearing a user with no row is a no-op rather than a 404 — the UI
 * may retry, and two tabs may both press Delete.
 *
 * `updated_at` is set explicitly because `ON UPDATE CURRENT_TIMESTAMP` fires
 * only when a value actually changes; re-clearing an already-cleared row would
 * otherwise leave the timestamp untouched.
 */
export async function clearCredential(userId: number): Promise<void> {
  await withConnectRetry(() =>
    db
      .update(aiCredentials)
      .set({ secret: null, last4: null, updated_at: new Date() })
      .where(eq(aiCredentials.user_id, userId)),
  );
}

/**
 * Rotation step 3 (§5.5): re-seals a row whose `key_version` is older than the
 * current master key, using the plaintext the caller just opened.
 *
 * Called from the two routes that decrypt a stored key for use (mentor chat,
 * `/api/ai/test` saved mode), best-effort: the caller catches and warns, because
 * a failed re-seal must not fail the request the opened key was about to serve.
 *
 * **Why the WHERE matches the old ciphertext rather than only `user_id`.** A
 * delete between the caller's read and this write leaves the row present with
 * `secret = NULL` and the old `key_version` (D13) — matching on `user_id` alone
 * would write the deleted secret back. Matching on the exact ciphertext we
 * opened also makes two concurrent re-seals of the same row harmless (the
 * second matches nothing) and can never overwrite a key the member replaced
 * meanwhile, which already carries the current version and a different
 * ciphertext.
 */
export async function resealCredentialIfStale(
  userId: number,
  opened: { secret: string; keyVersion: number; key: string },
): Promise<void> {
  if (!shouldResealCredential(opened.keyVersion, currentKeyVersion())) return;

  const sealed = sealSecret(opened.key, userId);
  if (sealed.keyVersion === opened.keyVersion) return;

  await withConnectRetry(() =>
    db
      .update(aiCredentials)
      .set({
        secret: sealed.secret,
        key_version: sealed.keyVersion,
        updated_at: new Date(),
      })
      .where(
        and(
          eq(aiCredentials.user_id, userId),
          eq(aiCredentials.secret, opened.secret),
        ),
      ),
  );
}

/**
 * Everything a settings screen may see. Selects metadata columns, none of them
 * `secret` — this is the function the UI calls, which is what makes "the browser
 * never receives a key" a property of the query and not a promise about the
 * component.
 *
 * Rows with `secret = NULL` are excluded: deleting a key keeps the row as a
 * marker (D13), but a cleared row is not a usable credential and must read as
 * "no saved key" on reload.
 */
export async function getCredentialMetadata(
  userId: number,
): Promise<CredentialMetadata | null> {
  const rows = await withConnectRetry(() =>
    db
      .select({
        provider_id: aiCredentials.provider_id,
        model: aiCredentials.model,
        last4: aiCredentials.last4,
        key_version: aiCredentials.key_version,
        updated_at: aiCredentials.updated_at,
      })
      .from(aiCredentials)
      .where(
        and(eq(aiCredentials.user_id, userId), isNotNull(aiCredentials.secret)),
      )
      .limit(1),
  );

  const row = rows[0];
  if (!row) return null;

  const providerId = readProviderId(row.provider_id, userId);
  if (providerId === null) return null;

  return {
    providerId,
    model: row.model,
    last4: row.last4,
    keyVersion: row.key_version,
    updatedAt: row.updated_at,
  };
}
