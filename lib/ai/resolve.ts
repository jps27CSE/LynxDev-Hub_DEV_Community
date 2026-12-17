/**
 * Credential resolver — picks the credential an AI call will use (plan
 * `31-user-ai-keys.md` §8 Task 7, amended by plan `32-user-key-only-ai.md`:
 * there is no platform key and no platform fallback).
 *
 * ## Pure and DB-free
 *
 * This module decides; it does not read the database and it does not decrypt.
 * Decryption belongs in the route/data layer (`lib/ai/credentials.ts` opens the
 * sealed row, the route catches a decrypt failure). Keeping that boundary here
 * means the resolver is cheap to test with no env vars, no master key, and no
 * mysql2 import — and it means this module can never accidentally log or leak a
 * secret, because it never touches ciphertext.
 *
 * ## The input is already-opened plaintext
 *
 * `UserCredentialInput.key` is the plaintext key *after* `openSecret()`. The
 * resolver never sees a `CredentialRow.secret` ciphertext. A cleared row
 * (`secret === null`, D13) is represented by the caller passing `user = null`.
 *
 * ## What "unusable" means here (and what it does not)
 *
 * `resolveCredential` returns `null` when there is no usable user credential:
 * `user` is null, the key is empty/whitespace, the model is empty/whitespace,
 * or the provider id is not a known registry id. The route turns `null` into an
 * actionable "add your AI key in Profile" response; it must never substitute a
 * different provider or a platform key.
 *
 * It must NOT paper over a credential that *was* present but failed in a way the
 * caller should surface: a decrypt/tag failure, or an upstream 401 that means the
 * key is wrong. Those happen before or after resolution (decrypt in the route,
 * 401 in the adapter) and must be reported to the user. Because the resolver
 * only ever receives an already-opened, already-validated shape, it cannot
 * observe those failures; the comment is here so a future edit does not
 * "helpfully" collapse them into a fallback.
 */

import {
  getAiProvider,
  isAiProviderId,
  type AiProvider,
  type AiProviderId,
} from "@/config/ai/providers";

export type ResolvedCredential = {
  /** Full provider record (baseUrl etc.) for the adapter. */
  provider: AiProvider;
  providerId: AiProviderId;
  /** The model id to send, trimmed. */
  model: string;
  /** The plaintext API key to send as Bearer. */
  apiKey: string;
};

/**
 * An already-opened user credential. `key` is plaintext (post-decrypt) — never a
 * ciphertext and never a value read back from the UI.
 */
export type UserCredentialInput = {
  providerId: AiProviderId;
  model: string;
  /** Plaintext key, already opened by the data layer. */
  key: string;
};

function normaliseModel(model: string | undefined): string {
  return typeof model === "string" ? model.trim() : "";
}

/**
 * Resolve the member's credential for an AI call, or `null` when there is no
 * usable credential. No platform key exists; callers must handle `null`.
 *
 * The key is trimmed for the emptiness check and the trimmed value is returned;
 * outer whitespace is never meaningful in an API key, but interior characters
 * are left untouched (the resolver does not rewrite secrets).
 */
export function resolveCredential(
  user: UserCredentialInput | null,
): ResolvedCredential | null {
  if (user === null) return null;

  const key = user.key.trim();
  const model = normaliseModel(user.model);

  // Only use the user's credential when it is fully usable. An unknown
  // provider id must NOT resolve to the default provider while carrying the
  // user's key — that would send their secret to the wrong vendor. The typed
  // AiProviderId + the DB layer's readProviderId() make this unreachable in
  // practice; the guard keeps the invariant local to this function.
  if (
    key.length === 0 ||
    model.length === 0 ||
    !isAiProviderId(user.providerId)
  ) {
    return null;
  }

  return {
    provider: getAiProvider(user.providerId),
    providerId: user.providerId,
    model,
    apiKey: key,
  };
}
