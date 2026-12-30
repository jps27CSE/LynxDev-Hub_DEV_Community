/**
 * @file
 *
 * Pins `config/ai/keys.ts` — the master-key ring that turns a version number
 * into the bytes that seal a user's AI credential (plan 31, D7, §5.2, §5.5).
 *
 * Why this file exists at all: the module is the only thing standing between a
 * rotation and permanent data loss. A row records the version that sealed it
 * (D6), so if a version resolves to the *wrong* bytes the failure is a GCM auth
 * error on every row of that version, and if a version resolves to *no* bytes
 * the credential is unrecoverable. Neither is visible from a type.
 *
 * Two properties are asserted here that nothing else in the repo can check:
 *
 *   - **Laziness.** `next build` prerenders routes that import this module, so
 *     an import-time throw breaks CI on a machine that legitimately has no key.
 *     The two `importFreshKeys()` cases load a genuinely separate module
 *     instance (query-string cache-bust) with the environment broken and assert
 *     the import resolves. Note the static import at the top of this file
 *     already proves it once: if the module threw on load, no test here would
 *     run.
 *   - **No key material in messages.** A config error is the one place a value
 *     is in hand and a string is being built. Every failure path is checked
 *     against the key's base64, its hex and its raw bytes.
 *
 * Not asserted, stated honestly: the ciphertext this key protects is in
 * `lib/crypto/secrets.ts` and is covered by `tests/crypto-secrets.test.ts`.
 * This suite only proves the key *selection*; it says nothing about AES.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  AI_KEYS_HISTORICAL_PREFIX,
  AI_KEYS_MASTER_KEY_ENV,
  AI_KEYS_VERSION_ENV,
  MASTER_KEY_BYTES,
  MasterKeyConfigError,
  currentKeyVersion,
  getKeyForVersion,
  getKeyRing,
  resetKeyRingCache,
} from "../config/ai/keys";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** 0x01..0x20 — distinct bytes, and a base64 prefix no message could contain. */
const KEY_A = Buffer.from(Array.from({ length: 32 }, (_, index) => index + 1));
/** 0xFF..0xE0 — same shape, different bytes, so a mix-up is visible. */
const KEY_B = Buffer.from(
  Array.from({ length: 32 }, (_, index) => 0xff - index),
);
const KEY_31 = Buffer.alloc(31, 0x07);
const KEY_33 = Buffer.alloc(33, 0x07);

const B64_A = KEY_A.toString("base64");
const B64_B = KEY_B.toString("base64");

const CURRENT = AI_KEYS_MASTER_KEY_ENV;
const VERSION = AI_KEYS_VERSION_ENV;

/**
 * Removes every variable this module reads, then drops the cache.
 *
 * `AI_KEYS_MASTER_KEY_VERSION` is removed by the prefix rule too — it starts
 * with `AI_KEYS_MASTER_KEY_V`, which is exactly the trap `historicalVersion()`
 * guards against, and is the reason the loop does not rely on `startsWith`
 * alone for correctness.
 */
function clearAiKeyEnv(): void {
  for (const name of Object.keys(process.env)) {
    if (name === CURRENT || name.startsWith(AI_KEYS_HISTORICAL_PREFIX)) {
      delete process.env[name];
    }
  }
  resetKeyRingCache();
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

/** Everything an error message must never contain, for a given key. */
function leakProbes(key: Buffer): string[] {
  const base64 = key.toString("base64");
  return [
    base64,
    base64.slice(0, 12),
    base64.slice(0, 4),
    key.toString("hex"),
    key.toString("latin1"),
  ];
}

// ---------------------------------------------------------------------------
// A fresh module instance, for the import-time assertions
// ---------------------------------------------------------------------------

type KeysModule = {
  getKeyRing: () => unknown;
  MasterKeyConfigError: new (message?: string) => Error;
};

function isKeysModule(value: unknown): value is KeysModule {
  if (typeof value !== "object" || value === null) return false;
  return (
    typeof Reflect.get(value, "getKeyRing") === "function" &&
    typeof Reflect.get(value, "MasterKeyConfigError") === "function"
  );
}

let probeCount = 0;

/**
 * Imports `config/ai/keys.ts` as a *second* instance.
 *
 * ESM keys modules by URL, so a distinct query string gives a module whose
 * cache has never been populated — which is what makes the laziness assertions
 * meaningful rather than a restatement of state left behind by an earlier test.
 * Without the query the import would return the already-evaluated module, and
 * an import-time throw would have happened long before this line.
 */
async function importFreshKeys(): Promise<KeysModule> {
  probeCount += 1;
  const url = new URL("../config/ai/keys.ts", import.meta.url);
  url.searchParams.set("fresh", String(probeCount));

  const imported: unknown = await import(url.href);
  assert.ok(
    isKeysModule(imported),
    "a fresh import of config/ai/keys.ts should expose getKeyRing and MasterKeyConfigError",
  );
  return imported;
}

beforeEach(clearAiKeyEnv);
afterEach(clearAiKeyEnv);

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

describe("getKeyRing — parsing", () => {
  it("parses a valid 32-byte key and defaults the version to 1", () => {
    process.env[CURRENT] = B64_A;

    const ring = getKeyRing();

    assert.equal(ring.currentVersion, 1);
    assert.equal(ring.keys.size, 1);
    assert.deepEqual(ring.keys.get(1), KEY_A);
    assert.equal(currentKeyVersion(), 1);
  });

  it("honours an explicit version", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "7";

    assert.equal(getKeyRing().currentVersion, 7);
    assert.equal(currentKeyVersion(), 7);
    assert.deepEqual(getKeyForVersion(7), KEY_A);
  });

  it("reads a historical key at its own version while a newer key is current", () => {
    process.env[CURRENT] = B64_B;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}1`] = B64_A;

    const ring = getKeyRing();

    assert.equal(ring.currentVersion, 2);
    assert.equal(ring.keys.size, 2);
    assert.deepEqual(
      getKeyForVersion(1),
      KEY_A,
      "the retired key must still open v1 rows",
    );
    assert.deepEqual(getKeyForVersion(2), KEY_B);
  });

  it("stores decoded bytes, not the base64 text", () => {
    process.env[CURRENT] = B64_A;

    const key = getKeyForVersion(1);

    assert.equal(key.length, MASTER_KEY_BYTES);
    assert.deepEqual(key, KEY_A);
    assert.notEqual(
      key.toString("utf8"),
      B64_A,
      "the cache must hold bytes, not the env string",
    );
  });

  it("treats a blank historical slot as absent", () => {
    // Vercel and .env files both make it easy to declare a variable and leave it
    // empty; that is a leftover, not a rotation in progress.
    process.env[CURRENT] = B64_B;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}1`] = "   ";

    const ring = getKeyRing();

    assert.equal(ring.keys.size, 1);
    assert.throws(() => getKeyForVersion(1), MasterKeyConfigError);
  });

  it("trims surrounding whitespace from the key and the version", () => {
    // A trailing newline pasted from a password manager is the common case. It
    // must not change which bytes the key decodes to, or the value would differ
    // from the one the operator believes they configured.
    process.env[CURRENT] = `  ${B64_A}\n`;
    process.env[VERSION] = " 2 ";

    assert.equal(currentKeyVersion(), 2);
    assert.deepEqual(getKeyForVersion(2), KEY_A);
  });

  it("accepts unpadded base64 (pinned deliberately, not an accident)", () => {
    // `Buffer.from(..., "base64")` accepts the 43-character unpadded form. That
    // is tolerable — same bytes — but it is pinned so tightening
    // BASE64_PATTERN to require padding is a decision rather than a side effect.
    process.env[CURRENT] = B64_A.replace(/=+$/, "");

    assert.deepEqual(getKeyForVersion(1), KEY_A);
  });

  it("does not mistake the version variable for a rotation slot", () => {
    // AI_KEYS_MASTER_KEY_VERSION starts with AI_KEYS_MASTER_KEY_V. If the suffix
    // check were "starts with V" instead of "digits only", the version variable
    // would be decoded as a key.
    assert.ok(
      VERSION.startsWith(AI_KEYS_HISTORICAL_PREFIX),
      "the trap this module avoids: the version variable shares the rotation prefix",
    );

    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "2";

    const ring = getKeyRing();

    assert.equal(ring.keys.size, 1);
    assert.deepEqual([...ring.keys.keys()], [2]);
  });
});

// ---------------------------------------------------------------------------
// Fail closed
// ---------------------------------------------------------------------------

describe("getKeyRing — fail closed", () => {
  it("throws when the master key is not set", () => {
    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: new RegExp(`${CURRENT} is not set`),
    });
  });

  it("throws when the master key is empty", () => {
    process.env[CURRENT] = "";

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: new RegExp(`${CURRENT} is empty`),
    });
  });

  it("throws for a 31-byte key", () => {
    process.env[CURRENT] = KEY_31.toString("base64");

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /must decode to exactly 32 bytes; got 31/,
    });
  });

  it("throws for a 33-byte key", () => {
    process.env[CURRENT] = KEY_33.toString("base64");

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /must decode to exactly 32 bytes; got 33/,
    });
  });

  it("throws for a value that is not base64 at all", () => {
    process.env[CURRENT] = "this is not a key!";

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /is not valid standard base64/,
    });
  });

  it("throws for base64url, rather than silently decoding different bytes", () => {
    // base64url is a plausible way to generate 32 bytes (`-`/`_` instead of
    // `+`/`/`). `Buffer.from` skips those characters, so accepting the value
    // would yield a shorter, *different* key while the config looked correct.
    process.env[CURRENT] = `${"-".repeat(43)}=`;

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /is not valid standard base64/,
    });
  });

  it("throws for a garbage version", () => {
    process.env[CURRENT] = B64_A;

    for (const version of [
      "abc",
      "1.5",
      "0",
      "-1",
      "1e3",
      "2.0",
      "2 2",
      "+2",
      "0x10",
      "２",
    ]) {
      process.env[VERSION] = version;
      assert.throws(
        () => getKeyRing(),
        { name: "MasterKeyConfigError", message: /must be a positive integer/ },
        `version ${JSON.stringify(version)} should be refused`,
      );
    }
  });

  it("throws for a version larger than a safe integer", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "9".repeat(30);

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /out of range/,
    });
  });

  it("throws for a version above the signed INT column maximum", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "2147483648";

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /out of range/,
    });
  });

  it("throws when a historical slot's version is out of range", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}2147483648`] = B64_B;

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /out of range/,
    });
  });

  it("treats a blank version as unset rather than as version zero", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "   ";

    assert.equal(currentKeyVersion(), 1);
  });

  it("throws when a historical key is malformed", () => {
    // Failing at parse time, not at decrypt time: a broken rotation slot means
    // every row at that version is unreadable, and finding that out during an
    // AI request is strictly worse than finding it out at boot.
    process.env[CURRENT] = B64_B;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}1`] = KEY_31.toString("base64");

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: new RegExp(
        `${AI_KEYS_HISTORICAL_PREFIX}1 must decode to exactly 32 bytes; got 31`,
      ),
    });
  });

  it("throws when a historical key claims the current version", () => {
    process.env[CURRENT] = B64_B;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}2`] = B64_A;

    assert.throws(() => getKeyRing(), {
      name: "MasterKeyConfigError",
      message: /duplicates the current version/,
    });
  });

  it("names the version when getKeyForVersion cannot resolve one", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}1`] = B64_B;

    assert.throws(() => getKeyForVersion(3), {
      name: "MasterKeyConfigError",
      message: new RegExp(
        `No master key is configured for version 3\\. Set ${AI_KEYS_HISTORICAL_PREFIX}3`,
      ),
    });
  });

  it("refuses a version argument that is not a positive integer", () => {
    process.env[CURRENT] = B64_A;

    for (const version of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => getKeyForVersion(version),
        {
          name: "MasterKeyConfigError",
          message: /Key version must be a positive integer/,
        },
        `getKeyForVersion(${String(version)}) should be refused`,
      );
    }
  });

  it("reports every failure as a MasterKeyConfigError with a message", () => {
    // Call sites discriminate on this class to return a 503; a plain Error would
    // surface as a 500 with no operator hint.
    const failures: Array<() => unknown> = [
      () => getKeyRing(),
      () => currentKeyVersion(),
      () => getKeyForVersion(1),
    ];

    for (const failure of failures) {
      try {
        failure();
        assert.fail("expected a MasterKeyConfigError");
      } catch (error: unknown) {
        assert.ok(
          error instanceof MasterKeyConfigError,
          `expected MasterKeyConfigError, got ${String(error)}`,
        );
        assert.equal(error.name, "MasterKeyConfigError");
        assert.ok(error.message.length > 0);
      }
    }
  });

  it("names the variable and the expected size when the key is missing", () => {
    const message = captureMessage(() => getKeyRing());

    assert.match(message, new RegExp(`${CURRENT} is not set`));
    assert.match(message, /exactly 32 bytes/);
    assert.match(message, /base64/);
    assert.match(
      message,
      /randomBytes\(32\)/,
      "the message should tell an operator how to make one",
    );
  });
});

// ---------------------------------------------------------------------------
// No key material in messages
// ---------------------------------------------------------------------------

describe("error messages", () => {
  it("never repeat the key, its base64, its hex or its bytes", () => {
    process.env[CURRENT] = KEY_31.toString("base64");

    const message = captureMessage(() => getKeyRing());

    for (const probe of leakProbes(KEY_31)) {
      assert.ok(
        !message.includes(probe),
        `error message leaked key material: ${JSON.stringify(probe)}`,
      );
    }
    // The length is not material, and it is what makes the message actionable.
    assert.match(message, /got 31/);
  });

  it("never repeat a value pasted into the version variable by mistake", () => {
    // The plausible accident: a key lands in AI_KEYS_MASTER_KEY_VERSION. The
    // version error is built while the key is in scope, so it must not echo the
    // value it was given.
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = B64_B;

    const message = captureMessage(() => getKeyRing());

    for (const probe of leakProbes(KEY_B)) {
      assert.ok(
        !message.includes(probe),
        `error message leaked key material: ${JSON.stringify(probe)}`,
      );
    }
    assert.match(message, new RegExp(`${VERSION} must be a positive integer`));
  });

  it("never repeat a malformed historical key", () => {
    process.env[CURRENT] = B64_B;
    process.env[VERSION] = "2";
    process.env[`${AI_KEYS_HISTORICAL_PREFIX}1`] = KEY_31.toString("base64");

    const message = captureMessage(() => getKeyRing());

    for (const probe of leakProbes(KEY_31)) {
      assert.ok(
        !message.includes(probe),
        `error message leaked key material: ${JSON.stringify(probe)}`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Laziness (D7)
// ---------------------------------------------------------------------------

describe("laziness (D7)", () => {
  it("does not throw when imported with no key configured", async () => {
    delete process.env[CURRENT];

    const fresh = await importFreshKeys();

    // Reaching this line is the assertion: the import resolved. The key is only
    // demanded on the first call.
    assert.throws(() => fresh.getKeyRing(), fresh.MasterKeyConfigError);
  });

  it("does not throw when imported with a malformed key configured", async () => {
    process.env[CURRENT] = KEY_31.toString("base64");

    const fresh = await importFreshKeys();

    assert.throws(() => fresh.getKeyRing(), fresh.MasterKeyConfigError);
  });

  it("exposes its constants and functions without reading the environment", () => {
    delete process.env[CURRENT];

    // Pinned literally: these names are deployed configuration. Renaming one
    // silently orphans every existing deployment's variable.
    assert.equal(CURRENT, "AI_KEYS_MASTER_KEY");
    assert.equal(VERSION, "AI_KEYS_MASTER_KEY_VERSION");
    assert.equal(AI_KEYS_HISTORICAL_PREFIX, "AI_KEYS_MASTER_KEY_V");
    assert.equal(MASTER_KEY_BYTES, 32);
    assert.equal(typeof getKeyRing, "function");
    assert.equal(typeof getKeyForVersion, "function");
    assert.equal(typeof currentKeyVersion, "function");
    assert.equal(typeof resetKeyRingCache, "function");
  });
});

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

describe("cache", () => {
  it("ignores an environment change until the cache is reset", () => {
    process.env[CURRENT] = B64_A;
    assert.deepEqual(getKeyForVersion(1), KEY_A);

    process.env[CURRENT] = B64_B;
    assert.deepEqual(
      getKeyForVersion(1),
      KEY_A,
      "the cached ring must not re-read the environment",
    );

    resetKeyRingCache();
    assert.deepEqual(getKeyForVersion(1), KEY_B);
  });

  it("clears the cached version as well as the keys", () => {
    process.env[CURRENT] = B64_A;
    process.env[VERSION] = "7";
    assert.equal(currentKeyVersion(), 7);

    delete process.env[VERSION];
    assert.equal(currentKeyVersion(), 7, "the cached ring keeps its version");

    resetKeyRingCache();
    assert.equal(currentKeyVersion(), 1);
  });

  it("does not cache a failed parse", () => {
    // Only success is cached, so correcting the environment is enough — a test
    // or a restarted process must not need the test hook to recover.
    process.env[CURRENT] = KEY_31.toString("base64");
    assert.throws(() => getKeyRing(), MasterKeyConfigError);

    process.env[CURRENT] = B64_A;
    assert.deepEqual(getKeyForVersion(1), KEY_A);
  });
});
