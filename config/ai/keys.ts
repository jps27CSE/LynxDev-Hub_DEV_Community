/**
 * Master-key ring for user-supplied AI credentials (plan 31, D6/D7, §5.2/§5.5).
 *
 * `lib/crypto/secrets.ts` seals every stored provider key with AES-256-GCM and
 * records the version of the master key that sealed it. This module owns the
 * other half of that contract: which bytes a version number means.
 *
 * Two rules here are deliberate and must not be "improved":
 *
 * 1. **Nothing is parsed at import time.** `next build` prerenders routes that
 *    transitively import this module, and CI has no business holding the key.
 *    A missing or malformed key throws `MasterKeyConfigError` from the first
 *    *call* (`getKeyRing`, `getKeyForVersion`, `currentKeyVersion`) and never
 *    from the import. An import-time throw converts a config problem into a
 *    broken build on every machine that does not have the key — which is
 *    every machine that is not the production deployment.
 * 2. **No import statements.** Base64 decoding and a length check are all this
 *    needs; the cipher lives in `lib/crypto/secrets.ts`. Zero dependencies is
 *    what keeps the file importable from anywhere (build-time checks, route
 *    handlers, tests) without dragging `config/db` or `node:crypto` along.
 *    Same reasoning as `config/site-notice.ts` (I.9).
 *
 * Rotation (§5.5): generate a new key, keep the old one as
 * `AI_KEYS_MASTER_KEY_V<old>`, set `AI_KEYS_MASTER_KEY` to the new value and
 * bump `AI_KEYS_MASTER_KEY_VERSION`. Reads keep working for every version still
 * present in the environment; a row is re-sealed at the current version on its
 * next successful use. Delete an old key only when
 * `SELECT COUNT(*) FROM ai_credentials WHERE key_version = <old> AND secret IS NOT NULL`
 * returns 0 — cleared credentials keep their old version with `secret = NULL`,
 * so counting them would block retirement forever. Dropping the key earlier
 * makes active rows permanently undecryptable.
 *
 * Errors are operator-facing. They name the environment variable and the
 * expected size and never contain the key, any part of it, or the decoded
 * bytes: a config error must not become the leak it is warning about. Call
 * sites must map `MasterKeyConfigError` to a generic 503 rather than forwarding
 * the message to a browser.
 */

export const AI_KEYS_MASTER_KEY_ENV = "AI_KEYS_MASTER_KEY";
export const AI_KEYS_VERSION_ENV = "AI_KEYS_MASTER_KEY_VERSION";
export const AI_KEYS_HISTORICAL_PREFIX = "AI_KEYS_MASTER_KEY_V";

/** AES-256 takes a 32-byte key. Anything else is a config error, not a fallback. */
export const MASTER_KEY_BYTES = 32;

/**
 * Padded length of a base64 string holding `MASTER_KEY_BYTES` bytes (44 for 32).
 * Derived rather than written as a literal so the message cannot drift from the
 * check it describes.
 */
const BASE64_CHARS = Math.ceil(MASTER_KEY_BYTES / 3) * 4;

/**
 * Standard base64 only — no base64url, no stray characters.
 *
 * `Buffer.from(text, "base64")` silently skips invalid characters, so without
 * this a key pasted with one corrupted character would decode to 32 *different*
 * bytes and be accepted. That is worse than a hard failure: every credential
 * sealed with it would be undecryptable while the config looks correct.
 */
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/** Canonical positive integers: no sign, no leading zero, no decimal point. */
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

/** `ai_credentials.key_version` is a signed MySQL INT; versions must fit it. */
export const MAX_KEY_VERSION = 2147483647;

const GENERATION_HINT = `Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`;

export class MasterKeyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MasterKeyConfigError";
  }
}

export type MasterKeyRing = {
  /** Version new writes seal with. */
  currentVersion: number;
  /**
   * Every version readable in this process, current included. The `Buffer`s are
   * shared, not copied — treat them as read-only.
   */
  keys: ReadonlyMap<number, Buffer>;
};

let cachedRing: MasterKeyRing | null = null;

/**
 * The version suffix of a rotation slot, or `null` if `name` is not one.
 *
 * `AI_KEYS_MASTER_KEY_VERSION` also starts with `AI_KEYS_MASTER_KEY_V`
 * (`V` + `ERSION`), so the digits-only test is what separates a rotation slot
 * from the version variable itself. Do not relax it to a "starts with V" check.
 */
function historicalVersion(name: string): number | null {
  if (!name.startsWith(AI_KEYS_HISTORICAL_PREFIX)) return null;

  const suffix = name.slice(AI_KEYS_HISTORICAL_PREFIX.length);
  if (!POSITIVE_INTEGER_PATTERN.test(suffix)) return null;

  const version = Number(suffix);
  if (!Number.isSafeInteger(version) || version > MAX_KEY_VERSION) {
    throw new MasterKeyConfigError(
      `${name} is out of range; it must be a positive integer no larger than ${MAX_KEY_VERSION}.`,
    );
  }
  return version;
}

/**
 * `AI_KEYS_MASTER_KEY_VERSION`, defaulting to 1 when unset or blank (§5.2).
 *
 * The raw value is never echoed, not even in the failure message: pasting a key
 * into the wrong variable is a plausible mistake, and this message can reach a
 * log.
 */
function parseKeyVersion(name: string, raw: string | undefined): number {
  if (raw === undefined || raw.trim().length === 0) return 1;

  const trimmed = raw.trim();
  if (!POSITIVE_INTEGER_PATTERN.test(trimmed)) {
    throw new MasterKeyConfigError(
      `${name} must be a positive integer such as 1, 2 or 3. The configured value is not one. It is not repeated here in case a key was pasted into this variable by mistake.`,
    );
  }

  const version = Number(trimmed);
  if (!Number.isSafeInteger(version) || version > MAX_KEY_VERSION) {
    throw new MasterKeyConfigError(
      `${name} is out of range; it must be a positive integer no larger than ${MAX_KEY_VERSION}.`,
    );
  }
  return version;
}

function decodeMasterKey(name: string, raw: string): Buffer {
  const encoded = raw.trim();

  if (encoded.length === 0) {
    throw new MasterKeyConfigError(
      `${name} is empty. It must hold exactly ${MASTER_KEY_BYTES} bytes encoded as base64 (${BASE64_CHARS} characters). ${GENERATION_HINT}`,
    );
  }

  if (!BASE64_PATTERN.test(encoded)) {
    throw new MasterKeyConfigError(
      `${name} is not valid standard base64. It must hold exactly ${MASTER_KEY_BYTES} bytes encoded as base64 (${BASE64_CHARS} characters). ${GENERATION_HINT}`,
    );
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== MASTER_KEY_BYTES) {
    throw new MasterKeyConfigError(
      `${name} must decode to exactly ${MASTER_KEY_BYTES} bytes; got ${key.length}. ${GENERATION_HINT}`,
    );
  }

  return key;
}

/** Reads and validates the whole ring. Throws; the caller caches the result. */
function buildRing(): MasterKeyRing {
  const rawCurrent = process.env[AI_KEYS_MASTER_KEY_ENV];
  if (rawCurrent === undefined) {
    throw new MasterKeyConfigError(
      `${AI_KEYS_MASTER_KEY_ENV} is not set. It must hold exactly ${MASTER_KEY_BYTES} bytes encoded as base64 (${BASE64_CHARS} characters). ${GENERATION_HINT}`,
    );
  }

  const currentVersion = parseKeyVersion(
    AI_KEYS_VERSION_ENV,
    process.env[AI_KEYS_VERSION_ENV],
  );
  const keys = new Map<number, Buffer>();
  keys.set(currentVersion, decodeMasterKey(AI_KEYS_MASTER_KEY_ENV, rawCurrent));

  // Sorted so a config with several broken slots always reports the lowest one,
  // instead of depending on the property order of `process.env`.
  for (const name of Object.keys(process.env).sort()) {
    const version = historicalVersion(name);
    if (version === null) continue;

    const raw = process.env[name];
    // A blank slot is "not configured", the same as an absent one: `.env` files
    // and the Vercel UI both make it easy to declare a variable and leave it
    // empty, and failing on that would punish a harmless leftover.
    if (raw === undefined || raw.trim().length === 0) continue;

    if (version === currentVersion) {
      throw new MasterKeyConfigError(
        `${name} duplicates the current version (${AI_KEYS_VERSION_ENV}=${currentVersion}). Two values could claim to be version ${currentVersion}, so this is refused rather than guessed at. Remove ${name} or change ${AI_KEYS_VERSION_ENV}.`,
      );
    }

    keys.set(version, decodeMasterKey(name, raw));
  }

  return Object.freeze({ currentVersion, keys });
}

/**
 * The parsed ring, cached after the first success.
 *
 * Failures are deliberately not cached: a process whose env was fixed (a test,
 * or a restart with corrected config) should not need a cache reset to see it.
 */
export function getKeyRing(): MasterKeyRing {
  if (cachedRing !== null) return cachedRing;

  const ring = buildRing();
  cachedRing = ring;
  return ring;
}

/** The bytes for `version`, or a `MasterKeyConfigError` naming it. */
export function getKeyForVersion(version: number): Buffer {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new MasterKeyConfigError(
      `Key version must be a positive integer; got ${String(version)}.`,
    );
  }

  const key = getKeyRing().keys.get(version);
  if (key === undefined) {
    throw new MasterKeyConfigError(
      `No master key is configured for version ${version}. Set ${AI_KEYS_HISTORICAL_PREFIX}${version} to that key encoded as base64 (${MASTER_KEY_BYTES} bytes), or correct ${AI_KEYS_VERSION_ENV}.`,
    );
  }

  return key;
}

/** The version new writes must seal with. Throws when the ring is unconfigured. */
export function currentKeyVersion(): number {
  return getKeyRing().currentVersion;
}

/** Drops the cached ring. Test hook — nothing in the app calls this. */
export function resetKeyRingCache(): void {
  cachedRing = null;
}
