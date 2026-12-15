/**
 * @file
 *
 * AES-256-GCM sealing for a member's own AI provider key (plan 31, D5, §5).
 * A key is sealed on save, stored as one ciphertext string in TiDB, and opened
 * only inside a server request that is about to spend it (D4, D8).
 *
 * ## Why this file is separate from `./secrets.ts`
 *
 * `server-only`'s package export map throws from its `default` condition and
 * resolves to an empty module only under the `react-server` condition. The test
 * runner (`node --import tsx --test`, no conditions set) therefore cannot
 * import a module that does `import "server-only"` — it throws on import, which
 * would make this cipher untestable. So the implementation lives here, with no
 * guard, and `./secrets.ts` adds the guard for application code. Do not
 * collapse the two by dropping the guard: the guard is what turns "a Client
 * Component imported the cipher" into a build error rather than a runtime
 * surprise (D12).
 *
 * ## Format
 *
 * `base64(iv) + "." + base64(tag) + "." + base64(ciphertext)` — always exactly
 * three parts. The plan's §5 sketch wrote this as a single base64 blob; the
 * three-part form is kept because the IV and the tag are fixed-length, so
 * separating them makes a truncation or a wrong part count a named failure
 * instead of a silent shift of every subsequent byte. One column, no length
 * arithmetic in SQL, and a human can see the three parts.
 *
 * ## Rules that must hold (each pinned by `tests/crypto-secrets.test.ts`)
 *
 * 1. A fresh `randomBytes(12)` IV per seal. GCM nonce reuse under the same key
 *    leaks the XOR of the plaintexts *and* the authentication key, so sealing
 *    the same key twice must never produce the same `secret`.
 * 2. The user id is the AAD. A ciphertext copied onto another user's row fails
 *    to open even for someone with write access to the table.
 * 3. The tag is verified by `decipher.final()`. A tampered, truncated or
 *    malformed secret throws; it never decrypts to garbage that we would then
 *    send to a provider.
 * 4. `sealSecret` reports the version that sealed it, so rotation (§5.5) is an
 *    operational step instead of a migration that loses everyone's key.
 * 5. The plaintext is stored exactly as given — no trimming, no normalisation.
 *    A trailing newline may be part of a key, and the cipher is the wrong layer
 *    to decide. Normalising a pasted value is the save path's job.
 *
 * ## Two error classes, one taxonomy
 *
 * `SecretDecryptError` means the *data* is unusable: wrong user, tampered
 * ciphertext, truncated or malformed secret. Every one of those paths throws
 * the same fixed message, because a message that varies with the failure is a
 * decryption oracle.
 *
 * `MasterKeyConfigError` (from `config/ai/keys.ts`) means the *deployment* is
 * misconfigured: no key, a bad key, or a `keyVersion` that is not in the ring.
 * It is deliberately not converted into a decrypt error — a corrupt row and an
 * unset environment variable need opposite responses (500 + log vs 503), and
 * collapsing them would send an operator hunting through rows for an env bug.
 *
 * ## Nothing here logs
 *
 * No `console.*`, no logger import, no value in any message. The decryption
 * failure carries no `cause` either: Node's OpenSSL errors do not include key
 * material, but `lib/logger.ts` walks `cause` (I.8) and this is not the place to
 * find out whether that is still true.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { currentKeyVersion, getKeyForVersion } from "@/config/ai/keys";

/** Between the three base64 parts of a `secret`. */
export const SEALED_SECRET_SEPARATOR = ".";

/** GCM standard nonce length. Not a tunable. */
export const SEALED_SECRET_IV_BYTES = 12;

/** GCM authentication tag length in bytes (128 bits). */
export const SEALED_SECRET_TAG_BYTES = 16;

/**
 * Upper bound on the plaintext a caller may seal.
 *
 * The column is `text`, so the database would accept far more; an unbounded
 * seal is an unbounded write, an unbounded row read on every AI call, and a
 * request body nobody validated. Real provider keys are 40–200 characters.
 *
 * Measured in UTF-16 code units (`String.length`), which is what Zod's `.max()`
 * counts, so this guard and the API route's schema refuse the same inputs. A
 * limit that counted code points here and code units there would disagree by a
 * factor of two on emoji for no benefit.
 */
export const SEALED_SECRET_MAX_PLAINTEXT_CHARS = 5000;

const ALGORITHM = "aes-256-gcm";

/**
 * The only message a decryption failure may carry.
 *
 * Fixed on purpose: distinguishing "wrong tag" from "wrong IV length" from
 * "wrong user" would tell an attacker which half of a forgery attempt worked.
 */
const DECRYPT_FAILED_MESSAGE = "Unable to decrypt the stored credential.";

const INVALID_USER_ID_MESSAGE =
  "The user id used to bind this credential must be a positive integer.";

/** What `sealSecret` returns: one column value plus the version that made it. */
export type SealedSecret = {
  /** `base64(iv).base64(tag).base64(ciphertext)` */
  secret: string;
  /** Master-key version that sealed it. Stored alongside; required to open. */
  keyVersion: number;
};

/** The stored value cannot be opened: wrong user, tampered, or malformed. */
export class SecretDecryptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecretDecryptError";
  }
}

/** A value was refused before sealing: empty, too long, or an unusable id. */
export class SecretSealError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecretSealError";
  }
}

/** The constructors of the two error classes above, for `aadFor`. */
type SecretErrorClass = new (message: string) => Error;

/**
 * The AAD bytes for `userId`.
 *
 * `String(userId)` is used rather than a packed integer because it is
 * reproducible by hand: someone holding a row can open a Node REPL, rebuild the
 * AAD and find out whether a key or a user id is the problem. A packed
 * big-endian integer would be marginally stricter and completely opaque.
 *
 * Validated, because the derivation is only injective if the id is a canonical
 * integer: `NaN`, `1.5` and `-0` all stringify to something that is not a user
 * id, and two different call sites producing the same AAD would quietly bind
 * two accounts' ciphertexts to one namespace.
 */
function aadFor(userId: number, ErrorClass: SecretErrorClass): Buffer {
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw new ErrorClass(INVALID_USER_ID_MESSAGE);
  }
  return Buffer.from(String(userId), "utf8");
}

/** A `SecretDecryptError` with the one fixed message. */
function decryptFailed(): SecretDecryptError {
  return new SecretDecryptError(DECRYPT_FAILED_MESSAGE);
}

/**
 * Seals `plaintext` for `userId` under the current master-key version.
 *
 * Throws `SecretSealError` for an empty or oversized plaintext, and
 * `MasterKeyConfigError` (from the ring) when the environment is unusable.
 */
export function sealSecret(plaintext: string, userId: number): SealedSecret {
  // Argument checks first: they are the caller's contract and do not depend on
  // whether the deployment happens to have a master key.
  if (plaintext.trim().length === 0) {
    throw new SecretSealError(
      "Refusing to seal an empty credential. Delete the stored key instead of sealing a blank one.",
    );
  }
  if (plaintext.length > SEALED_SECRET_MAX_PLAINTEXT_CHARS) {
    throw new SecretSealError(
      `Refusing to seal a credential longer than ${SEALED_SECRET_MAX_PLAINTEXT_CHARS} characters.`,
    );
  }

  const aad = aadFor(userId, SecretSealError);

  const keyVersion = currentKeyVersion();
  const key = getKeyForVersion(keyVersion);

  // Fresh per seal (rule 1). Never derived from the plaintext, the user id, or
  // a counter: a repeated nonce under the same key is a total break of GCM.
  const iv = randomBytes(SEALED_SECRET_IV_BYTES);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    secret: [iv, tag, ciphertext]
      .map((part) => part.toString("base64"))
      .join(SEALED_SECRET_SEPARATOR),
    keyVersion,
  };
}

/**
 * Opens a `secret` produced by {@link sealSecret} for `userId`.
 *
 * Throws `SecretDecryptError` when the value cannot be opened, and
 * `MasterKeyConfigError` when `keyVersion` is not in the configured ring.
 */
export function openSecret(
  secret: string,
  keyVersion: number,
  userId: number,
): string {
  // Ring first: an unset or unknown key is an operator problem, and reporting it
  // as a decrypt failure would send the operator looking at the row.
  const key = getKeyForVersion(keyVersion);
  const aad = aadFor(userId, SecretDecryptError);

  const parts = secret.split(SEALED_SECRET_SEPARATOR);
  if (parts.length !== 3) throw decryptFailed();

  // `Buffer.from(x, "base64")` ignores invalid characters rather than throwing,
  // so these decodes are lenient by design. Strictness would not add safety —
  // the GCM tag is the check that matters — and it could not change the
  // observable outcome, since every branch below throws the same message.
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const ciphertext = Buffer.from(parts[2], "base64");

  if (
    iv.length !== SEALED_SECRET_IV_BYTES ||
    tag.length !== SEALED_SECRET_TAG_BYTES
  ) {
    throw decryptFailed();
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    // `final()` is where the tag is verified, so a wrong key, a wrong user id, a
    // flipped byte and a truncated ciphertext all land here. One message, no
    // `cause`, no rethrow of the original.
    throw decryptFailed();
  }
}
