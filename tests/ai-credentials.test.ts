/**
 * @file
 *
 * Pins the **pure** part of `lib/ai/credentials.ts` — input normalisation and
 * key fingerprinting (plan `31-user-ai-keys.md` §8 Task 4).
 *
 * ## What a green tick here does NOT mean
 *
 * **This suite covers input normalisation and fingerprinting. The Drizzle calls
 * in this module are not unit-tested, and a green tick here does not mean the
 * upsert works.** Nothing below opens a connection or executes a statement:
 * `loadCredential`, `saveCredential`, `clearCredential`,
 * `resealCredentialIfStale` and `getCredentialMetadata` are proven by manual
 * verification against the dev database (§10 of the plan), not by this file —
 * only the re-seal predicate and the source shape of its guard are asserted.
 * `.agent/ENGINEERING.md` keeps
 * `tests/` off a live database so the suite runs before `Build` and fails in
 * seconds, which is exactly why the assertions here are shaped around pure
 * functions.
 *
 * Honest accounting of the boundary: this file does import
 * `lib/ai/credentials.ts`, whose module graph reaches `config/db`. mysql2 is
 * therefore parsed (measured: ~0.35 s for the import, on one line of `npm test`'s
 * output), but **no pool connection is opened** — mysql2 creates the pool
 * lazily and nothing here calls a query. The alternative was a fifth file
 * (`lib/ai/credential-input.ts`) to hold these three helpers, which plan 31
 * Task 4 does not own. Recorded in the module's header; the split is the clean
 * fix if the import cost ever matters.
 *
 * ## The two failures that would not show up any other way
 *
 * 1. **`Bearer ` stripping.** Providers' consoles show keys with a `Bearer `
 *    prefix, users paste it, and the key is then stored with it — every request
 *    fails at the provider with a 401 that looks like a bad key. Nothing in a
 *    type or a build notices. §10 row 6 of the plan is this test.
 * 2. **Interior control characters in `model`.** That value travels in a request
 *    body and is interpolated into an upstream JSON payload; an interior CR/LF is
 *    a header-splicing shape, not a typo, and `trim()` alone does not remove it.
 *
 * The boundary that actually protects the member — that `secret` never leaves
 * the server — is asserted structurally below (the UI-facing query must not
 * mention `secret` at all) and by the API routes' response shape, not by a
 * runtime assertion in this file.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { AI_PROVIDERS } from "../config/ai/providers";
import { SEALED_SECRET_MAX_PLAINTEXT_CHARS } from "../lib/crypto/seal";
import {
  AI_KEY_MAX_CHARS,
  AI_MODEL_MAX_CHARS,
  CredentialInputError,
  last4Of,
  normaliseKeyInput,
  normaliseModelInput,
  shouldResealCredential,
} from "../lib/ai/credentials";

/** The module's source, with comments stripped — for the structural checks. */
function readCredentialsSource(): string {
  const source = readFileSync(
    new URL("../lib/ai/credentials.ts", import.meta.url),
    "utf8",
  );
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");
}

// ---------------------------------------------------------------------------
// normaliseKeyInput
// ---------------------------------------------------------------------------

describe("normaliseKeyInput — paste hygiene", () => {
  it("trims surrounding whitespace", () => {
    assert.equal(normaliseKeyInput("  sk-live-1234  "), "sk-live-1234");
    assert.equal(normaliseKeyInput("\n\tsk-live-1234\t\n"), "sk-live-1234");
  });

  it("strips a leading `Bearer ` in any casing", () => {
    for (const prefix of ["Bearer ", "bearer ", "BEARER ", "BeArEr "]) {
      assert.equal(
        normaliseKeyInput(`${prefix}sk-live-1234`),
        "sk-live-1234",
        `prefix ${JSON.stringify(prefix)} should be stripped`,
      );
    }
  });

  it("strips `Bearer` when it is separated by a tab or a newline, and when the whole value is wrapped", () => {
    // `\t` between the word and the key: pasted out of a docs page or a curl
    // example. `\s+` covers it, a literal " " would not.
    assert.equal(normaliseKeyInput("Bearer\tsk-live-1234"), "sk-live-1234");
    assert.equal(normaliseKeyInput("Bearer\nsk-live-1234"), "sk-live-1234");
    // Trailing newline from a copy-paste, around the whole value.
    assert.equal(
      normaliseKeyInput("\t\nBearer sk-live-1234\r\n"),
      "sk-live-1234",
    );
    // Run of spaces.
    assert.equal(normaliseKeyInput("Bearer   sk-live-1234"), "sk-live-1234");
  });

  it("leaves an interior space alone, and does not touch the rest of the value", () => {
    assert.equal(normaliseKeyInput("sk-live 1234"), "sk-live 1234");
    assert.equal(normaliseKeyInput("Bearer sk-live 1234"), "sk-live 1234");
    // A key that merely *contains* the word is untouched — the word is not at
    // the start, so stripping it would corrupt a real key.
    assert.equal(normaliseKeyInput("sk-bearer-1234"), "sk-bearer-1234");
    // A bare prefix with no key is the opposite case: a user who pasted the
    // label and nothing else. Stripping to "" lets saveCredential refuse it as
    // "missing key" rather than storing the literal word "Bearer" as a secret
    // that 401s forever. This is the D2-adjacent paste trap noted in the impl.
    assert.equal(normaliseKeyInput("bearer"), "");
    assert.equal(normaliseKeyInput("Bearer"), "");
    assert.equal(normaliseKeyInput("  BEARER   "), "");
  });

  it("is idempotent", () => {
    const fixtures = [
      "",
      "   ",
      "sk-live-1234",
      "Bearer sk-live-1234",
      "  BEARER\tsk-live-1234\n",
      "sk-live 1234",
      "bearer",
    ];
    for (const raw of fixtures) {
      const once = normaliseKeyInput(raw);
      assert.equal(
        normaliseKeyInput(once),
        once,
        `second pass changed ${JSON.stringify(raw)}`,
      );
    }
  });

  it("normalises but does not enforce length — that is saveCredential's job", () => {
    const long = "k".repeat(AI_KEY_MAX_CHARS + 50);
    assert.equal(normaliseKeyInput(long).length, AI_KEY_MAX_CHARS + 50);
  });
});

// ---------------------------------------------------------------------------
// normaliseModelInput
// ---------------------------------------------------------------------------

describe("normaliseModelInput — header-injection guard", () => {
  it("trims a pasted value", () => {
    assert.equal(normaliseModelInput("  gpt-4o-mini\n"), "gpt-4o-mini");
    assert.equal(
      normaliseModelInput("\tanthropic/claude-sonnet-5.5\r\n"),
      "anthropic/claude-sonnet-5.5",
    );
  });

  it("rejects an interior newline (LF and CRLF)", () => {
    for (const bad of [
      "gpt-4o\nX-Injected: 1",
      "gpt-4o\r\nX-Injected: 1",
      "gpt\r4o",
    ]) {
      assert.throws(
        () => normaliseModelInput(bad),
        CredentialInputError,
        `should reject ${JSON.stringify(bad)}`,
      );
    }
  });

  it("rejects an interior control character (NUL, C0, DEL, C1/NEL)", () => {
    for (const bad of [
      "gpt-4o\u0000",
      "gpt\u00014o",
      "gpt-4o\u007f",
      "gpt-4o\u0085mini",
      "gpt-4o\u001fmini",
    ]) {
      assert.throws(
        () => normaliseModelInput(bad),
        CredentialInputError,
        `should reject ${JSON.stringify(bad)}`,
      );
    }
  });

  it("the refusal message quotes neither the value nor the character", () => {
    const bad = "gpt-4o\nX-Injected: 1";
    assert.throws(
      () => normaliseModelInput(bad),
      (error: unknown) => {
        assert.ok(error instanceof CredentialInputError);
        assert.equal(error.name, "CredentialInputError");
        assert.equal(error.message.includes("gpt-4o"), false);
        assert.equal(error.message.includes("X-Injected"), false);
        assert.equal(error.message.includes("\n"), false);
        return true;
      },
    );
  });

  it("leaves an empty value empty, so 'blank' and 'malformed' stay different errors", () => {
    assert.equal(normaliseModelInput(""), "");
    assert.equal(normaliseModelInput("   "), "");
  });
});

// ---------------------------------------------------------------------------
// last4Of
// ---------------------------------------------------------------------------

describe("last4Of — the recognisable fingerprint", () => {
  it("returns null for anything shorter than 8 characters", () => {
    for (const short of ["", "s", "sk-x", "sk-1234", "1234567"]) {
      assert.equal(last4Of(short), null, `should be null: ${short}`);
    }
  });

  it("returns the true last four at the 8-character boundary", () => {
    assert.equal(last4Of("12345678"), "5678");
    assert.equal(last4Of("abcdefgh"), "efgh");
  });

  it("returns the last four, not the first four, of a realistic key", () => {
    assert.equal(last4Of("sk-live-9f8e7d6c4b2a"), "4b2a");
    // A run of identical characters is the case that catches an off-by-one:
    // the last four here are "AZz9", not "Zz9" and not "AAAA".
    assert.equal(last4Of("gsk_" + "A".repeat(48) + "Zz9"), "AZz9");
  });

  it("never returns more than four characters", () => {
    const fingerprint = last4Of("x".repeat(200) + "WXYZ");
    assert.equal(fingerprint, "WXYZ");
    assert.equal(fingerprint?.length, 4);
  });
});

// ---------------------------------------------------------------------------
// Limits — measured against the schema and the cipher
// ---------------------------------------------------------------------------

describe("input limits are consistent with the column and the cipher", () => {
  /** The `ai_credentials` block of `config/schema.tsx`, comments stripped. */
  function readSchemaTableBlock(): string {
    const source = readFileSync(
      new URL("../config/schema.tsx", import.meta.url),
      "utf8",
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^[ \t]*\/\/.*$/gm, "");
    const start = source.indexOf('mysqlTable(\n  "ai_credentials"');
    assert.notEqual(start, -1, "ai_credentials table not found in the schema");
    return source.slice(start);
  }

  it("AI_MODEL_MAX_CHARS equals the varchar length of ai_credentials.model", () => {
    const match = readSchemaTableBlock().match(
      /varchar\(\s*"model"\s*,\s*\{\s*length:\s*(\d+)\s*\}\s*\)/,
    );
    assert.ok(match, "model column declaration not found");
    assert.equal(
      AI_MODEL_MAX_CHARS,
      Number(match[1]),
      "AI_MODEL_MAX_CHARS and the model column disagree",
    );
  });

  it("every provider's defaultModel fits the column", () => {
    for (const provider of AI_PROVIDERS) {
      assert.ok(
        provider.defaultModel.length <= AI_MODEL_MAX_CHARS,
        `${provider.id}.defaultModel is ${provider.defaultModel.length} chars`,
      );
    }
  });

  it("AI_KEY_MAX_CHARS stays below the cipher's seal cap", () => {
    // Above the cap, `sealSecret` throws SecretSealError — a 500 from the cipher
    // instead of a 400 from validation. The guard must be the tighter one.
    assert.ok(
      AI_KEY_MAX_CHARS <= SEALED_SECRET_MAX_PLAINTEXT_CHARS,
      `AI_KEY_MAX_CHARS (${AI_KEY_MAX_CHARS}) exceeds the seal cap (${SEALED_SECRET_MAX_PLAINTEXT_CHARS})`,
    );
    assert.ok(AI_KEY_MAX_CHARS > 200, "real provider keys run 40-200 chars");
    assert.ok(Number.isSafeInteger(AI_KEY_MAX_CHARS));
    assert.ok(Number.isSafeInteger(AI_MODEL_MAX_CHARS));
  });

  it("the secret column is nullable text, not a varchar that would truncate", () => {
    // A truncated ciphertext is undecryptable *and* undetectable as truncated —
    // the GCM tag check reports "corrupt", never "too long for the column".
    assert.match(readSchemaTableBlock(), /secret:\s*text\(\s*"secret"\s*\)/);
  });
});

// ---------------------------------------------------------------------------
// shouldResealCredential — rotation after a master-key bump (§5.5 step 3)
// ---------------------------------------------------------------------------

describe("shouldResealCredential — only rotate forwards", () => {
  it("re-seals a row sealed by an older version", () => {
    assert.equal(shouldResealCredential(1, 2), true);
    assert.equal(shouldResealCredential(1, 3), true);
  });

  it("does not re-seal a row already on the current version", () => {
    // Must not be `<=`: that would re-seal (and rewrite) every credential row
    // on every request after rotation completed.
    assert.equal(shouldResealCredential(2, 2), false);
  });

  it("never rotates backwards onto an older deployment", () => {
    // A rollback instance reading a row sealed by a newer version must leave it
    // alone; re-sealing it with the older key would break the newer deploy.
    assert.equal(shouldResealCredential(3, 2), false);
  });
});

// ---------------------------------------------------------------------------
// Composition — the two helpers as they are actually used together
// ---------------------------------------------------------------------------

describe("normalisation then fingerprint", () => {
  it("a pasted `Bearer <key>` yields the last four of the bare key", () => {
    assert.equal(
      last4Of(normaliseKeyInput("Bearer sk-live-9f8e7d6c4b2a")),
      "4b2a",
    );
    assert.equal(
      last4Of(normaliseKeyInput("  bearer\tsk-live-9f8e7d6c4b2a\n")),
      "4b2a",
    );
  });

  it("the plan's `sk-x` example is pinned as null, because it is under 8 characters", () => {
    // §8 Task 4's illustration was `normaliseKeyInput("Bearer sk-x")` then
    // `last4Of`, which cannot both hold: `last4Of` returns null below 8
    // characters by design. Asserted explicitly so the interaction is pinned
    // rather than quietly dropped, and so a future change to either floor or
    // threshold shows up here.
    const normalised = normaliseKeyInput("Bearer sk-x");
    assert.equal(normalised, "sk-x");
    assert.equal(last4Of(normalised), null);
  });
});

// ---------------------------------------------------------------------------
// Structural gates — the habits D1 depends on
// ---------------------------------------------------------------------------

describe("module shape", () => {
  it("no query uses a bare db.select() — every one names its columns (D1)", () => {
    const code = readCredentialsSource();
    assert.equal(
      /\.select\(\s*\)/.test(code),
      false,
      "a bare select() would return every column, including `secret`",
    );
    // Guards against the assertion above becoming vacuous if the named-column
    // selects are ever rewritten into something the regex cannot see.
    assert.equal(
      /\.select\(\{\s*\n?\s*provider_id:/.test(code),
      true,
      "no named-column select found — did the queries change shape?",
    );
  });

  it("getCredentialMetadata selects only metadata and excludes cleared rows (D4, plan 32)", () => {
    const code = readCredentialsSource();
    const start = code.indexOf("export async function getCredentialMetadata");
    assert.notEqual(start, -1, "getCredentialMetadata not found");
    const body = code.slice(start);

    // It needs to filter `secret IS NOT NULL` because a deleted key keeps the
    // row with `secret = NULL` (D13) — without the filter, reload after delete
    // reports a credential that cannot be used.
    assert.match(
      body,
      /isNotNull\(\s*aiCredentials\.secret\s*\)/,
      "metadata query must exclude rows whose secret was cleared",
    );

    // The select itself still names only metadata columns; ciphertext never
    // crosses to the UI.
    const selectMatch = body.match(/\.select\(\{([\s\S]*?)\}\)/);
    assert.notEqual(selectMatch, null, "named-column select not found");
    assert.equal(
      /\bsecret\s*:/.test(selectMatch?.[1] ?? ""),
      false,
      "the metadata select must not include the ciphertext column",
    );
  });

  it("no copy in credentials.ts promises a platform default", () => {
    const code = readCredentialsSource();
    assert.equal(
      /platform default/i.test(code),
      false,
      "there is no platform AI key anymore (plan 32)",
    );
  });

  it("rotation re-seal: the WHERE matches the opened ciphertext, not just user_id", () => {
    // A delete between the read and the re-seal leaves a row with secret = NULL
    // and the old key_version; matching on user_id alone would write the cleared
    // secret back. Pinned because the guard is invisible without a database.
    const code = readCredentialsSource();
    const start = code.indexOf("export async function resealCredentialIfStale");
    assert.notEqual(start, -1, "resealCredentialIfStale not found");
    const body = code.slice(start, start + 2000);
    assert.match(
      body,
      /eq\(\s*aiCredentials\.secret\s*,\s*opened\.secret\s*\)/,
      "re-seal must match the ciphertext it opened",
    );
  });

  it("rotation re-seal: both routes that decrypt a stored key call it", () => {
    // The helper existing proves nothing if no route calls it — that was the
    // exact gap when this was added (§5.5 step 3 promised re-seal, no call site
    // existed). Structural because the wiring lives in route handlers that need
    // Clerk and a database to execute.
    for (const relativePath of [
      "../app/api/mentor/chat/route.ts",
      "../app/api/ai/test/route.ts",
    ]) {
      const source = readFileSync(
        new URL(relativePath, import.meta.url),
        "utf8",
      );
      assert.match(
        source,
        /await resealCredentialIfStale\(/,
        `${relativePath} does not re-seal a stale-version credential`,
      );
    }
  });

  it("nothing in the module logs a raw error object under a credential-shaped name", () => {
    // Cheap tripwire for the one mistake that would leak a ciphertext into a
    // drain: logging the whole row or the sealed value. Every log line in the
    // module carries `userId` at most.
    const code = readCredentialsSource();
    for (const banned of ["log.info", "log.error"]) {
      assert.equal(
        code.includes(banned),
        false,
        `${banned} added — check it cannot receive the sealed secret`,
      );
    }
  });
});
