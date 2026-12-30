/**
 * @file
 *
 * Guards `lib/crypto/seal.ts` — the AES-256-GCM seal that protects a member's
 * own AI provider key at rest in TiDB (plan 31, D5, §5.1).
 *
 * Why this suite matters more than most: every other failure in this repo is
 * recoverable by editing a row. A crypto failure here either loses a credential
 * permanently (wrong bytes for a version) or leaks it (a repeated nonce, a
 * missing AAD, an error message that quotes the plaintext). None of those show
 * up in a type, a build, or a manual click-through.
 *
 * Four properties are asserted that nothing else in the repo can check:
 *
 *   1. **Nonce freshness.** Sealing the same key twice must produce different
 *      ciphertexts. With a fixed IV, GCM leaks the XOR of the two plaintexts and
 *      the authentication key — and both ciphertexts still verify, so no
 *      round-trip test would notice.
 *   2. **AAD binding.** A row moved to another user must fail to open. Without
 *      `setAAD` it opens perfectly, which is why the cross-user case is here and
 *      not left to the data layer.
 *   3. **No oracle.** Every data-shape failure reports one identical message,
 *      so an attacker cannot learn which part of a forgery was accepted. And no
 *      message contains the plaintext, the ciphertext, the master key, or the
 *      user id.
 *   4. **Laziness.** `next build` prerenders routes that import the cipher, so
 *      nothing may touch the environment at import. The fresh-instance cases
 *      load a genuinely separate module with the environment cleared.
 *
 * Not asserted, stated honestly: `lib/crypto/secrets.ts` (the `server-only`
 * re-export) is not imported here — it cannot be, since `server-only` throws
 * outside the `react-server` condition. That the guard works is a build-time
 * claim, verified by building, not by a green tick in this file.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  AI_KEYS_HISTORICAL_PREFIX,
  AI_KEYS_MASTER_KEY_ENV,
  AI_KEYS_VERSION_ENV,
  MasterKeyConfigError,
  currentKeyVersion,
  resetKeyRingCache,
} from "../config/ai/keys";
import {
  SEALED_SECRET_IV_BYTES,
  SEALED_SECRET_MAX_PLAINTEXT_CHARS,
  SEALED_SECRET_SEPARATOR,
  SEALED_SECRET_TAG_BYTES,
  SecretDecryptError,
  SecretSealError,
  openSecret,
  sealSecret,
} from "../lib/crypto/seal";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Version 1 key: 0x01..0x20, distinct bytes and a base64 no message contains. */
const KEY_V1 = Buffer.from(Array.from({ length: 32 }, (_, index) => index + 1));
/** Version 2 key: 0xFF..0xE0 — same shape, different bytes, so a mix-up shows. */
const KEY_V2 = Buffer.from(
  Array.from({ length: 32 }, (_, index) => 0xff - index),
);

const B64_V1 = KEY_V1.toString("base64");
const B64_V2 = KEY_V2.toString("base64");

const CURRENT = AI_KEYS_MASTER_KEY_ENV;
const VERSION = AI_KEYS_VERSION_ENV;

/**
 * A distinctive id: a message containing "4242" is a message echoing the user
 * id, and no fixed sentence in the module contains those digits by accident.
 */
const USER_ID = 4242;

/** A realistic provider key shape. Never a real one. */
const PROVIDER_KEY = "sk-probe-0123456789abcdef0123456789abcdef";

// ---------------------------------------------------------------------------
// Environment isolation
// ---------------------------------------------------------------------------

/**
 * Every AI-key variable as it was before this file ran.
 *
 * Restoring beats clearing: a developer who exported a key in their shell should
 * get it back when the suite finishes, and a suite that deletes it is a side
 * effect nobody asked for. `AI_KEYS_MASTER_KEY_VERSION` is covered by the prefix
 * rule too (it starts with `AI_KEYS_MASTER_KEY_V`), which is exactly the trap
 * `historicalVersion()` in `config/ai/keys.ts` guards against.
 */
function snapshotAiKeyEnv(): Map<string, string> {
  const snapshot = new Map<string, string>();
  for (const name of Object.keys(process.env)) {
    if (!isAiKeyVar(name)) continue;
    const value = process.env[name];
    if (value === undefined) continue;
    snapshot.set(name, value);
  }
  return snapshot;
}

function isAiKeyVar(name: string): boolean {
  return name === CURRENT || name.startsWith(AI_KEYS_HISTORICAL_PREFIX);
}

const ORIGINAL_ENV = snapshotAiKeyEnv();

/** Deletes every AI-key variable and drops the parsed ring. */
function clearAiKeyEnv(): void {
  for (const name of Object.keys(process.env)) {
    if (isAiKeyVar(name)) delete process.env[name];
  }
  resetKeyRingCache();
}

/** Restores the pre-suite environment and drops the parsed ring. */
function restoreAiKeyEnv(): void {
  clearAiKeyEnv();
  for (const [name, value] of ORIGINAL_ENV) process.env[name] = value;
  resetKeyRingCache();
}

/**
 * Installs exactly `entries` as the AI-key environment, then drops the ring.
 *
 * `resetKeyRingCache()` is mandatory: the ring is cached after the first
 * success, so without it every case after the first would silently run against
 * the previous case's keys.
 */
function useAiKeyEnv(entries: Record<string, string>): void {
  clearAiKeyEnv();
  for (const [name, value] of Object.entries(entries)) {
    process.env[name] = value;
  }
  resetKeyRingCache();
}

beforeEach(() => {
  restoreAiKeyEnv();
  useAiKeyEnv({ [CURRENT]: B64_V1 });
});

afterEach(restoreAiKeyEnv);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** `[iv, tag, ciphertext]` — throws if the format is not three parts. */
function splitSecret(secret: string): [string, string, string] {
  const parts = secret.split(SEALED_SECRET_SEPARATOR);
  assert.equal(
    parts.length,
    3,
    "a sealed secret must have exactly three parts",
  );
  return [parts[0], parts[1], parts[2]];
}

function joinSecret(parts: readonly string[]): string {
  return parts.join(SEALED_SECRET_SEPARATOR);
}

/**
 * XORs the first byte of the part at `index` and re-encodes it.
 *
 * Flipping a *decoded* byte rather than a base64 character matters: changing the
 * last base64 character of a part can land entirely in the padding bits, which
 * `Buffer.from(x, "base64")` discards, and the "tampered" secret would be
 * byte-identical to the original.
 */
function flipFirstByteOfPart(secret: string, index: number): string {
  const parts = [...splitSecret(secret)];
  const bytes = Buffer.from(parts[index], "base64");
  assert.ok(bytes.length > 0, "cannot flip a byte of an empty part");
  bytes[0] = bytes[0] ^ 0xff;
  parts[index] = bytes.toString("base64");
  return joinSecret(parts);
}

/** Runs `run` and returns the message of the error it threw. */
function captureMessage(run: () => unknown): string {
  try {
    run();
  } catch (error: unknown) {
    if (error instanceof Error) return error.message;
    throw error;
  }
  return assert.fail("expected the call to throw");
}

// ---------------------------------------------------------------------------
// A fresh module instance, for the import-time assertion
// ---------------------------------------------------------------------------

type SealModule = {
  sealSecret: (plaintext: string, userId: number) => unknown;
  openSecret: (secret: string, keyVersion: number, userId: number) => unknown;
};

function isSealModule(value: unknown): value is SealModule {
  if (typeof value !== "object" || value === null) return false;
  return (
    typeof Reflect.get(value, "sealSecret") === "function" &&
    typeof Reflect.get(value, "openSecret") === "function"
  );
}

let probeCount = 0;

/**
 * Imports `lib/crypto/seal.ts` as a *second* instance.
 *
 * ESM keys modules by URL, so a distinct query string gives a module whose
 * top-level body has never been evaluated in this process — which is what makes
 * the laziness assertion meaningful rather than a restatement of the static
 * import at the top of this file.
 */
async function importFreshSeal(): Promise<SealModule> {
  probeCount += 1;
  const url = new URL("../lib/crypto/seal.ts", import.meta.url);
  url.searchParams.set("fresh", String(probeCount));

  const imported: unknown = await import(url.href);
  assert.ok(
    isSealModule(imported),
    "a fresh import of lib/crypto/seal.ts should expose sealSecret and openSecret",
  );
  return imported;
}

// ---------------------------------------------------------------------------
// Round trip
// ---------------------------------------------------------------------------

describe("sealSecret / openSecret — round trip", () => {
  it("round-trips a provider key exactly", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.equal(
      openSecret(sealed.secret, sealed.keyVersion, USER_ID),
      PROVIDER_KEY,
    );
  });

  it("reports the current key version, which is what a row stores", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.equal(sealed.keyVersion, currentKeyVersion());
    assert.equal(sealed.keyVersion, 1);
  });

  it("round-trips a 200-character ASCII key", () => {
    const key = `sk-${"a".repeat(197)}`;
    assert.equal(key.length, 200);

    const sealed = sealSecret(key, USER_ID);

    assert.equal(openSecret(sealed.secret, sealed.keyVersion, USER_ID), key);
  });

  it("round-trips a unicode key byte-for-byte (emoji, combining marks)", () => {
    // U+0065 U+0301 is "e" plus a combining acute: two code units that look like
    // one character. A cipher that normalises would return "é" (U+00E9) and the
    // provider would reject a key that the user pasted correctly.
    const key = "sk-🔐-clé-e\u0301-👨‍👩‍👧‍👦-Ω-ж";

    const sealed = sealSecret(key, USER_ID);
    const opened = openSecret(sealed.secret, sealed.keyVersion, USER_ID);

    assert.equal(opened, key);
    assert.ok(
      Buffer.from(opened, "utf8").equals(Buffer.from(key, "utf8")),
      "the UTF-8 bytes must survive unchanged, not just the rendered string",
    );
  });

  it("seals the plaintext unchanged — no trimming or normalisation", () => {
    // Manual test matrix row 6 says a pasted value is normalised on save. That
    // is the save path's decision; the cipher must not silently make it, or a
    // key whose trailing character is significant would be corrupted at rest.
    const key = "  sk-padded-key\n";

    const sealed = sealSecret(key, USER_ID);

    assert.equal(openSecret(sealed.secret, sealed.keyVersion, USER_ID), key);
  });

  it("does not contain the plaintext anywhere in the sealed value", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const plaintextBase64 = Buffer.from(PROVIDER_KEY, "utf8").toString(
      "base64",
    );

    assert.equal(sealed.secret.includes(PROVIDER_KEY), false);
    assert.equal(sealed.secret.includes(plaintextBase64), false);
  });
});

// ---------------------------------------------------------------------------
// Format
// ---------------------------------------------------------------------------

describe("sealed format", () => {
  it("is three base64 parts: a 12-byte IV, a 16-byte tag, then the ciphertext", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    assert.equal(
      Buffer.from(iv, "base64").length,
      SEALED_SECRET_IV_BYTES,
      "the IV part must decode to 12 bytes",
    );
    assert.equal(
      Buffer.from(tag, "base64").length,
      SEALED_SECRET_TAG_BYTES,
      "the tag part must decode to 16 bytes",
    );
    assert.equal(
      Buffer.from(ciphertext, "base64").length,
      Buffer.byteLength(PROVIDER_KEY, "utf8"),
      "GCM ciphertext is the same length as the plaintext",
    );
    assert.equal(SEALED_SECRET_IV_BYTES, 12);
    assert.equal(SEALED_SECRET_TAG_BYTES, 16);
  });
});

// ---------------------------------------------------------------------------
// Rule 1 — a fresh IV per seal
// ---------------------------------------------------------------------------

describe("nonce freshness", () => {
  it("produces a different secret every time the same key is sealed", () => {
    // The single most important assertion in this file. GCM nonce reuse under
    // one key leaks the XOR of the plaintexts and the authentication key, and
    // both ciphertexts still verify — so nothing else would catch it.
    const first = sealSecret(PROVIDER_KEY, USER_ID);
    const second = sealSecret(PROVIDER_KEY, USER_ID);

    assert.notEqual(first.secret, second.secret);
  });

  it("uses a different IV and different ciphertext, not just different encoding", () => {
    const first = splitSecret(sealSecret(PROVIDER_KEY, USER_ID).secret);
    const second = splitSecret(sealSecret(PROVIDER_KEY, USER_ID).secret);

    assert.notEqual(first[0], second[0], "the IVs must differ");
    assert.notEqual(first[2], second[2], "the ciphertexts must differ");
  });

  it("never repeats an IV across many seals of the same key", () => {
    const ivs = new Set<string>();
    for (let attempt = 0; attempt < 64; attempt += 1) {
      ivs.add(splitSecret(sealSecret(PROVIDER_KEY, USER_ID).secret)[0]);
    }

    assert.equal(ivs.size, 64);
  });

  it("opens both of two seals of the same key", () => {
    const first = sealSecret(PROVIDER_KEY, USER_ID);
    const second = sealSecret(PROVIDER_KEY, USER_ID);

    assert.equal(
      openSecret(first.secret, first.keyVersion, USER_ID),
      PROVIDER_KEY,
    );
    assert.equal(
      openSecret(second.secret, second.keyVersion, USER_ID),
      PROVIDER_KEY,
    );
  });
});

// ---------------------------------------------------------------------------
// Rule 2 — the user id is the AAD
// ---------------------------------------------------------------------------

describe("AAD binding to the user", () => {
  it("refuses to open with a different user id", () => {
    // A ciphertext copied onto another account's row. Without `setAAD` this
    // decrypts perfectly and the other user's key is silently spent.
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () => openSecret(sealed.secret, sealed.keyVersion, USER_ID + 1),
      SecretDecryptError,
    );
  });

  it("refuses to open with a user id that differs only in representation", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    for (const other of [USER_ID * 10, USER_ID + 1, 1, 999999]) {
      assert.throws(
        () => openSecret(sealed.secret, sealed.keyVersion, other),
        SecretDecryptError,
      );
    }
  });

  it("rejects a user id that is not a positive integer", () => {
    // `String()` maps NaN, 1.5 and -0 onto values that are not user ids, so an
    // unchecked derivation would give several accounts one AAD namespace.
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => sealSecret(PROVIDER_KEY, bad), SecretSealError);
    }

    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => openSecret(sealed.secret, sealed.keyVersion, bad),
        SecretDecryptError,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Rule 3 — tampering and truncation
// ---------------------------------------------------------------------------

describe("tamper detection", () => {
  it("throws when one ciphertext byte is flipped", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () =>
        openSecret(
          flipFirstByteOfPart(sealed.secret, 2),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when one tag byte is flipped", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () =>
        openSecret(
          flipFirstByteOfPart(sealed.secret, 1),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when one IV byte is flipped", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () =>
        openSecret(
          flipFirstByteOfPart(sealed.secret, 0),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when the IV part is truncated", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    assert.throws(
      () =>
        openSecret(
          joinSecret([iv.slice(0, -4), tag, ciphertext]),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when the tag part is truncated", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    assert.throws(
      () =>
        openSecret(
          joinSecret([iv, tag.slice(0, -4), ciphertext]),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when the ciphertext part is truncated", () => {
    // Shortening the ciphertext removes the bytes the tag was computed over, so
    // this is caught by the tag check rather than by a length pre-check.
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    assert.throws(
      () =>
        openSecret(
          joinSecret([iv, tag, ciphertext.slice(0, -4)]),
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when a part is empty", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    for (const parts of [
      ["", tag, ciphertext],
      [iv, "", ciphertext],
      [iv, tag, ""],
    ]) {
      assert.throws(
        () => openSecret(joinSecret(parts), sealed.keyVersion, USER_ID),
        SecretDecryptError,
      );
    }
  });

  it("throws when there is an extra part", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () =>
        openSecret(
          `${sealed.secret}${SEALED_SECRET_SEPARATOR}AAAA`,
          sealed.keyVersion,
          USER_ID,
        ),
      SecretDecryptError,
    );
  });

  it("throws when the whole secret is truncated mid-string", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    for (const length of [1, 8, 16, 24]) {
      assert.throws(
        () =>
          openSecret(
            sealed.secret.slice(0, length),
            sealed.keyVersion,
            USER_ID,
          ),
        SecretDecryptError,
      );
    }
  });

  it("throws for an empty or non-base64 secret", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    for (const bad of ["", "not-a-secret", "....", "a.b.c"]) {
      assert.throws(
        () => openSecret(bad, sealed.keyVersion, USER_ID),
        SecretDecryptError,
      );
    }
  });

  it("throws when the ciphertext is opened with a different key version's key", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    useAiKeyEnv({
      [CURRENT]: B64_V2,
      [VERSION]: "2",
      [`${AI_KEYS_HISTORICAL_PREFIX}1`]: B64_V1,
    });

    assert.throws(
      () => openSecret(sealed.secret, 2, USER_ID),
      SecretDecryptError,
    );
  });
});

// ---------------------------------------------------------------------------
// Rule 4 — one message, no oracle
// ---------------------------------------------------------------------------

describe("error messages leak nothing", () => {
  it("reports every data-shape failure with one identical message", () => {
    // If "wrong tag" and "wrong user" produced different text, an attacker could
    // learn which half of a forgery was accepted.
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    const messages = [
      captureMessage(() =>
        openSecret(sealed.secret, sealed.keyVersion, USER_ID + 1),
      ),
      captureMessage(() =>
        openSecret(
          flipFirstByteOfPart(sealed.secret, 2),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() =>
        openSecret(
          joinSecret([iv.slice(0, -4), tag, ciphertext]),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() =>
        openSecret(
          joinSecret([iv, tag.slice(0, -4), ciphertext]),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() =>
        openSecret(
          joinSecret([iv, tag, ciphertext.slice(0, -4)]),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() =>
        openSecret(
          joinSecret([iv, tag, ciphertext, "AAAA"]),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() => openSecret("", sealed.keyVersion, USER_ID)),
    ];

    const distinct = new Set(messages);
    assert.equal(
      distinct.size,
      1,
      "every decrypt failure must share one message",
    );

    const [only] = [...distinct];
    assert.ok(only.length > 0, "the message must not be blank");
  });

  it("never puts the plaintext, its base64, the ciphertext or the master key in a message", () => {
    const plaintext = "sk-leak-probe-never-logged";
    const sealed = sealSecret(plaintext, USER_ID);
    const [iv, tag, ciphertext] = splitSecret(sealed.secret);

    const probes = [
      plaintext,
      Buffer.from(plaintext, "utf8").toString("base64"),
      sealed.secret,
      iv,
      tag,
      ciphertext,
      B64_V1,
      B64_V2,
      KEY_V1.toString("hex"),
      String(USER_ID),
    ];

    const messages = [
      captureMessage(() =>
        openSecret(sealed.secret, sealed.keyVersion, USER_ID + 1),
      ),
      captureMessage(() =>
        openSecret(
          flipFirstByteOfPart(sealed.secret, 2),
          sealed.keyVersion,
          USER_ID,
        ),
      ),
      captureMessage(() =>
        openSecret(`${sealed.secret}.AAAA`, sealed.keyVersion, USER_ID),
      ),
      captureMessage(() => openSecret("", sealed.keyVersion, USER_ID)),
      captureMessage(() => sealSecret("   ", USER_ID)),
      captureMessage(() => sealSecret("", USER_ID)),
      captureMessage(() =>
        sealSecret("x".repeat(SEALED_SECRET_MAX_PLAINTEXT_CHARS + 1), USER_ID),
      ),
      captureMessage(() => sealSecret(plaintext, 0)),
    ];

    for (const [index, message] of messages.entries()) {
      for (const probe of probes) {
        assert.equal(
          message.includes(probe),
          false,
          `error message #${index} contained a value it must never echo`,
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Rule 5 — key versions and rotation
// ---------------------------------------------------------------------------

describe("key versions", () => {
  it("seals with the current version when the ring has several", () => {
    useAiKeyEnv({
      [CURRENT]: B64_V2,
      [VERSION]: "2",
      [`${AI_KEYS_HISTORICAL_PREFIX}1`]: B64_V1,
    });

    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.equal(sealed.keyVersion, 2);
    assert.equal(openSecret(sealed.secret, 2, USER_ID), PROVIDER_KEY);
  });

  it("opens a version-1 secret while version 2 is current", () => {
    // The whole reason `key_version` is stored (D6, §5.5 step 3): rotation must
    // not make existing rows undecryptable.
    const sealedAtV1 = sealSecret(PROVIDER_KEY, USER_ID);
    assert.equal(sealedAtV1.keyVersion, 1);

    useAiKeyEnv({
      [CURRENT]: B64_V2,
      [VERSION]: "2",
      [`${AI_KEYS_HISTORICAL_PREFIX}1`]: B64_V1,
    });
    assert.equal(currentKeyVersion(), 2);

    assert.equal(
      openSecret(sealedAtV1.secret, sealedAtV1.keyVersion, USER_ID),
      PROVIDER_KEY,
    );
  });

  it("refuses a version that is not in the ring", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    assert.throws(
      () => openSecret(sealed.secret, 7, USER_ID),
      MasterKeyConfigError,
    );
  });

  it("refuses a version that is not a positive integer", () => {
    const sealed = sealSecret(PROVIDER_KEY, USER_ID);

    for (const bad of [0, -1, 1.5]) {
      assert.throws(
        () => openSecret(sealed.secret, bad, USER_ID),
        MasterKeyConfigError,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Rules 6 and 7 — input bounds
// ---------------------------------------------------------------------------

describe("plaintext bounds", () => {
  it("refuses empty and whitespace-only plaintext", () => {
    for (const blank of ["", " ", "\n", "\t \r\n", "\u00a0"]) {
      assert.throws(() => sealSecret(blank, USER_ID), SecretSealError);
    }
  });

  it("refuses plaintext over the limit and accepts exactly the limit", () => {
    const atLimit = "k".repeat(SEALED_SECRET_MAX_PLAINTEXT_CHARS);
    const overLimit = "k".repeat(SEALED_SECRET_MAX_PLAINTEXT_CHARS + 1);

    assert.throws(() => sealSecret(overLimit, USER_ID), SecretSealError);

    const sealed = sealSecret(atLimit, USER_ID);
    assert.equal(
      openSecret(sealed.secret, sealed.keyVersion, USER_ID),
      atLimit,
    );
  });

  it("counts the limit in UTF-16 code units, matching the API's Zod bound", () => {
    // 2500 astral characters are 5000 code units: accepted. 2501 are 5002:
    // refused. Pinned so a future "count code points, it is more correct" change
    // fails here instead of silently disagreeing with `.max(5000)` on the route.
    const atLimit = "🔐".repeat(2500);
    assert.equal(atLimit.length, SEALED_SECRET_MAX_PLAINTEXT_CHARS);
    assert.doesNotThrow(() => sealSecret(atLimit, USER_ID));

    assert.throws(
      () => sealSecret("🔐".repeat(2501), USER_ID),
      SecretSealError,
    );
  });
});

// ---------------------------------------------------------------------------
// D7 — fail closed, but lazily
// ---------------------------------------------------------------------------

describe("unconfigured master key", () => {
  it("imports without a master key and fails on first use instead", async () => {
    clearAiKeyEnv();

    const fresh = await importFreshSeal();

    // Reaching this line is the assertion: an import-time throw would have made
    // `next build` fail on every machine without the key, CI included.
    assert.ok(isSealModule(fresh));
  });

  it("throws MasterKeyConfigError, not a decrypt error, when the ring is unset", () => {
    clearAiKeyEnv();

    assert.throws(
      () => sealSecret(PROVIDER_KEY, USER_ID),
      MasterKeyConfigError,
    );
    assert.throws(
      () => openSecret("a.b.c", 1, USER_ID),
      MasterKeyConfigError,
      "an unconfigured deployment must not look like a corrupt row",
    );
  });

  it("is not mistaken for a SecretDecryptError by a caller that catches it", () => {
    clearAiKeyEnv();

    try {
      openSecret("a.b.c", 1, USER_ID);
      assert.fail("expected the call to throw");
    } catch (error: unknown) {
      assert.ok(error instanceof MasterKeyConfigError);
      assert.equal(error instanceof SecretDecryptError, false);
      assert.equal(error instanceof SecretSealError, false);
    }
  });
});
