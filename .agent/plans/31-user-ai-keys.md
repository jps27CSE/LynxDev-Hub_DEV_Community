# User AI keys (BYOK) — encrypted at rest in TiDB

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking. **Do not commit** — the user tests and commits. One task per stop: hand back for manual verification, then wait.

**Status:** Planning — revised 2026-12-15 after a user decision to store keys in the database, encrypted. No code written.

> **Superseded in part (2026-12-16):** plan `32-user-key-only-ai.md` removes the
> platform `MISTRAL_API_KEY` fallback entirely. D8 below is historical: the
> resolver returns the member's credential or `null`, a member with no key gets
> `412 { code: "ai_key_required" }` and a setup card in `/mentor`, and deleting a
> key pauses AI features until another key is added. Acceptance items 6, 7 and 9
> and manual matrix rows 1, 5, 8 and 9 are replaced by plan 32's checks.

**Goal:** A signed-in member adds their own AI provider key and picks a model in profile settings. The key is stored **encrypted in TiDB**, decrypted only server-side at call time, and never returned to any browser. Every AI feature — mentor today, resume review and mock interview later — uses that key when present, falling back to the platform Mistral key when absent. Because the credential lives server-side, it follows the user across devices.

**Non-goals (v1):** cross-provider usage metering, billing or spend caps, org/team keys, key export, Anthropic/Gemini native wire formats, arbitrary user-supplied base URLs, local-model support (Ollama), KMS-backed envelope encryption (§13).

**Tech stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Clerk, Zod, Drizzle, `node:crypto` (already used at `lib/request-log.ts:2`), `node:test` via tsx. **No new dependency.** One new table, one migration.

---

## 0. Decision record — this plan was reversed once

| Date | Decision | Why |
|---|---|---|
| 2026-12-15 (v1 of this plan) | **Browser storage only.** Key in `localStorage`, per Clerk user, never in the DB | User's original constraint: "this will not save the api into database" |
| 2026-12-15 (v2, current) | **Encrypted in TiDB.** AES-256-GCM, master key in a Vercel env var, plaintext never leaves the server | User asked "if save api to database but encrypted? possible?" — and the analysis below says it is the better trade *for this app's actual threat surface* |

What changed in the reasoning: the browser design's fatal weakness is XSS, and this app currently has `script-src 'unsafe-inline' 'unsafe-eval'` (`next.config.ts:32`) plus four `dangerouslySetInnerHTML` sinks fed by database content. Encryption moves the secret out of reach of JavaScript entirely. The cost it introduces — the server can decrypt — was **already true** in the browser design, because architecture A proxies every call through our route anyway. So v2 does not add a new trust dependency; it removes the one attack that could silently steal keys.

The v1 design is preserved in §13 rather than deleted, so if the master key's home ever changes, the alternative is documented.

---

## 1. Context

Members pay for an AI subscription, or want a model they already trust, and the mentor is locked to `mistral-large-latest` on the platform key (`lib/mentor.ts:170-186`). BYOK lets the platform grow AI features without the free tier paying for every token.

| # | Decision (confirmed with the user) | Consequence |
|---|---|---|
| D0 | **Encrypted at rest in TiDB**, never plaintext, never returned to a client | One new table (18/20), one migration, plaintext exists only inside a request |
| D0b | Master key in a **Vercel env var**, per environment | $0, no new vendor; trust boundary = Vercel project access (§5.4) |
| D0c | **Profile settings** is the home for the UI | Extends `/profile`; no new route, no sidebar change |
| D0d | **One credential, many call sites** | The adapter seam matters more than the mentor screen |
| D0e | **BYOK overrides, never replaces** the platform key | No flag day; existing users see no change |

---

## 2. Threat model

| Threat | Browser storage (v1) | **Encrypted in TiDB (v2)** |
|---|---|---|
| DB dump / backup leak | safe (not stored) | **safe** — ciphertext only |
| Leaked `DATABASE_URL`, SQL injection reading the table | safe | **safe** |
| Database operator / support console | safe | **safe** |
| **XSS on `lynxdev.io`** | **key stolen** | **not stolen** — JS can at most issue requests *as that user* |
| Shared browser, second account | risky — needs manual scoping (the CV S-1 defect) | **not applicable** — the credential is bound to the account |
| Lost device / new laptop | key lost | **key present** |
| Function RCE, leaked env var, malicious dependency at boot | safe (key not on the server) | **exposed** — master key + ciphertext = plaintext |
| Someone with deploy access to the Vercel project | safe | **exposed** — they can read the env var |
| Silent reuse of a stolen key by us | n/a | **mitigated by disclosure**, see §5.6 |

**Read the last three rows as the price.** You are trading an attack that is likely (XSS, given the current CSP) for one that requires either code execution on the host or a compromised deploy account. That is the right trade for this app, and it must be stated to the user in the UI rather than buried: *"Stored encrypted on our servers. We can read it to make requests on your behalf."*

Sanitised: no key material, no provider response body, and no ciphertext ever reaches a log, an error message, an API response, or `lib/logger.ts` output.

---

## 3. Options considered

| | A. Browser storage | B. Browser → provider direct | **C. Encrypted in TiDB** |
|---|---|---|---|
| XSS risk | unchanged | unchanged | **removed** |
| Server-breach risk | none | none | **new** (§2) |
| Cross-device | no | no | **yes** |
| Rate limits / abuse control | yes | **none possible** | yes |
| Server-side system prompt | yes | no — prompt moves to client | yes |
| Provider adapters in one place | yes | no | yes |
| New table | no | no | **yes** (18/20) |
| New secret to operate | no | no | **master key** |

**Measured (2026-12-15)** — `OPTIONS` preflight with `Origin: https://lynxdev.io`:

| Provider | Preflight | `access-control-allow-origin` |
|---|---|---|
| `api.mistral.ai` | 200 | `*` |
| `api.openai.com` | 200 | reflects the origin |
| `api.groq.com` | 204 | `*` |
| `api.anthropic.com` | 400 | headers allowed; needs the `dangerous-direct-browser-access` flag |

B is technically possible and still rejected: it deletes rate limiting with no replacement, and it forces the mentor's system prompt (`buildSystemPrompt`, `lib/mentor.ts:102`) into the browser, where it becomes client-controlled — a free prompt-injection lever. **C chosen.**

---

## 4. Design decisions

**D1 — The secret gets its own table. It must never be a column on `users`.**
Measured, not assumed: `app/api/user/route.ts:62` returns `NextResponse.json({ ...user, clerk_id })` — the **whole row** is spread into the response on every sign-in sync, and `:77` returns `created[0]` raw. Ten call sites do `db.select()` from `usersTable` with no field list, so an `ai_secret` column would be dragged into memory everywhere and shipped to the browser from two of them. A separate table means a `select()` on `users` structurally cannot return it.

**D2 — A fixed provider registry, free-text **model** only. No arbitrary base URL.**
Our route is a server-side `fetch` to a user-influenced URL. A free-text `baseUrl` would make it an **SSRF proxy**: `http://169.254.169.254/latest/meta-data/`, `http://localhost:6379`, any internal address — with the response streamed back. Blocking private ranges is a denylist arms race; a closed registry is a closed set. Consequence: "use my own Ollama" is **unsupported in v1**, and the UI says so rather than showing a disabled field with no explanation.

**D3 — One OpenAI-compatible adapter, not N client libraries.**
`/v1/chat/completions` + `Authorization: Bearer` + `choices[0].delta.content` covers Mistral, OpenAI, Groq, DeepSeek, OpenRouter and Together. The mentor route already parses exactly that shape (`app/api/mentor/chat/route.ts:107`), so the adapter generalises shipping code. Anthropic (`/v1/messages`, `content[0].delta.text`) and Gemini differ genuinely; deferred with the reason recorded.

**D4 — The plaintext key never returns to a browser, in any response, ever.**
The settings UI receives `{ providerId, model, last4, updatedAt, keyVersion }` — never the key, not even masked with a reversible transform. Consequences, stated in the UI: it cannot be revealed, copied, or exported; changing providers requires pasting a new key. `last4` is stored in plaintext because four characters of a 40+ character secret carry negligible entropy and it is what makes "· · · · 4f2a" recognisable. This is the same shape Stripe and GitHub use.

**D5 — AES-256-GCM with a fresh random IV and the user id as AAD.** Full specification in §5. GCM rather than CBC because it is authenticated: a tampered ciphertext throws instead of decrypting to garbage that we then send to a provider. AAD binds the ciphertext to the user so a row cannot be moved onto another account even by someone with write access to the table.

**D6 — `key_version` is mandatory, not decoration.** Without it, rotating the master key makes every stored credential permanently undecryptable. With it, rotation is operational (§5.5) instead of a migration that loses everyone's key.

**D7 — Fail closed when the master key is missing or malformed, but lazily.**
If `AI_KEYS_MASTER_KEY` is absent or not 32 bytes, the first **use** throws a `MasterKeyConfigError` and every BYOK path returns a clear 503. Deliberately not at module import: `next build` prerenders routes that transitively import this module, so an import-time throw makes the build fail on any machine without the key — including CI, which has no business holding it. The parsed ring is cached after the first successful read, with `resetKeyRingCache()` as the test hook.
It must **never** fall back to storing plaintext, and it must not silently fall back to the platform key — that would spend our tokens while appearing to work with theirs.

**D8 — The platform key stays the default.** `resolveCredential()` returns `{ source: "user" | "platform" }`; call sites do not branch. If a stored key is rejected at call time, the user gets an actionable error ("your key was rejected — replace it in Settings"), **not** a silent fallback (D7).

> **Superseded by plan 32 (2026-12-16).** There is no platform key or fallback:
> `resolveCredential(user)` returns `{ provider, providerId, model, apiKey }` or
> `null`; `MISTRAL_API_KEY` is not read anywhere. A stored key rejected at call
> time still gets the actionable `invalid-key` error (now without "platform
> default" wording), and a missing/cleared credential returns
> `412 { code: "ai_key_required" }`.

**D9 — Errors crossing the stream are sanitised.** `app/api/mentor/chat/route.ts:123-124` forwards `err.message` verbatim today. `lib/ai/openai-compatible.ts` maps status → a closed set of codes (`invalid-key`, `rate-limited`, `upstream-error`, `network`) and the route sends the code's message, never `err.message`.

**D10 — "Test" is a first-class action, and it works two ways.** Test-before-save posts the draft key once (it is in the browser anyway, at that moment); test-after-save uses the stored credential and takes no key in the body. Both issue one `max_tokens: 1` request. Without this, "saved" and "works" are the same claim, which they are not.

**D11 — Rate limits stay on.** The tokens are the user's, but the function execution, the user-context query, and the stream are ours. This also protects the user's credit from a runaway client loop.

**D12 — `config/ai/providers.ts` imports nothing.** Same rule as `config/site-notice.ts` (I.9): a `"use client"` component importing a value from a module that reaches `config/db` drags mysql2 into the browser bundle and fails the build while `tsc` passes. The registry is data only. The crypto module is the opposite: `import "server-only"` so the mistake is a build error.

**D13 — Deleting a key clears the columns, and the row stays.** The repo's soft-delete rule exists to avoid cascade pain; for a secret, a "soft-deleted" row that still holds ciphertext is a retention claim we would have to defend. Clearing `secret`/`iv`/`tag`/`last4` to `NULL` is a hard delete of the secret while the row remains as a marker of the last provider used. `is_deleted` is deliberately not added to this table.

---

## 5. Cryptography specification (`lib/crypto/secrets.ts`)

```ts
import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;   // GCM standard nonce length
const TAG_BYTES = 16;

export type SealedSecret = {
  secret: string;    // base64(iv | tag | ciphertext)
  keyVersion: number;
};

export function sealSecret(plaintext: string, userId: number): SealedSecret;
export function openSecret(sealed: string, keyVersion: number, userId: number): string;
```

### 5.1 Rules that must hold

| Rule | Why | How it is asserted |
|---|---|---|
| Fresh `randomBytes(12)` IV per seal | GCM nonce reuse with the same key is catastrophic — it leaks the XOR of plaintexts and the auth key | Test: sealing the same key twice produces different `secret` |
| `userId` as AAD | A ciphertext moved to another user's row fails to open | Test: open with a different `userId` throws |
| GCM tag verified | A tampered ciphertext must throw, not decrypt to garbage | Test: flip one byte → throws |
| `keyVersion` stored with every row | Rotation, §5.5 | Test: a v1 row opens while v2 is current |
| Ciphertext ≠ plaintext, and neither is in an error | No accidental leak through logs | Test: `expect(!err.message.includes(plaintext))` |
| Fail closed on a bad master key | D7 | Test: 31-byte key throws at module init |

`sealSecret` output is a single `secret` column: `base64(iv) + "." + base64(tag) + "." + base64(ciphertext)`. One column, self-describing, no length arithmetic in SQL, and a human can see the three parts.

### 5.2 Master key

```
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

- Env var: `AI_KEYS_MASTER_KEY` (current) and optionally `AI_KEYS_MASTER_KEY_V1`, `_V2`… during rotation.
- 32 bytes after base64 decode. Anything else → a `MasterKeyConfigError` on first **use**, naming the variable and the expected length, and **never** echoing the value. Lazy, not at import (D7).
- Per environment: local, preview and production get **different** keys. If previews share the production database but not the key, every preview breaks (§5.4).
- `.env.example` gets a comment, never a key.

### 5.3 What is *not* encrypted

`provider_id`, `model`, `last4`, timestamps. They are not secrets, and keeping them plaintext means the settings page and the "which provider is this user on" query never touch the cipher. Only the key is sealed.

### 5.4 The master key's trust boundary (must be in the plan, and in the UI copy)

A 32-byte key in a Vercel env var is encrypted at rest by Vercel, decrypted into the function process at boot. The boundary is therefore **"anyone with access to this Vercel project"** — not "nobody". That is acceptable for this project and must not be described as more than it is. KMS would move the boundary to a separate account; it is recorded in §13 as the upgrade path.

### 5.5 Rotation runbook

1. Generate a new key; set it as `AI_KEYS_MASTER_KEY` and move the previous value to `AI_KEYS_MASTER_KEY_V1` (the current key always lives in the unsuffixed variable; a suffixed variable is a historical slot).
2. Deploy with `AI_KEYS_MASTER_KEY_VERSION=2`. New writes seal with v2.
3. Reads accept every historical version present in env. On a successful decrypt with `keyVersion < current`, re-seal and `UPDATE` that row (lazy, one row per AI call, no batch job).
4. Retire v1 only when `SELECT COUNT(*) FROM ai_credentials WHERE key_version = 1 AND secret IS NOT NULL` returns **0**. Cleared credentials keep their `key_version` with `secret = NULL`, so counting them would block retirement forever.
5. Delete `_V1` from env.

Skipping step 3 leaves rows that break the moment step 5 runs. That is the whole reason `key_version` exists.

### 5.6 The honesty requirement

The UI must say, next to the field: **"Stored encrypted on our servers. We decrypt it only to make requests on your behalf."** Saying "encrypted" alone invites the user to believe we cannot read it. Our server holds the key; we can. Saying so is not a legal nicety — it is the difference between a trust statement and a lie.

---

## 6. Data model

```ts
// config/schema.tsx  (18th table)
export const aiCredentials = mysqlTable(
  "ai_credentials",
  {
    id: serial("id").primaryKey(),
    user_id: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    provider_id: varchar("provider_id", { length: 32 }).notNull(),
    model: varchar("model", { length: 80 }).notNull(),
    secret: text("secret"),        // base64(iv).base64(tag).base64(ct) — NULL after delete
    key_version: int("key_version").notNull().default(1),
    last4: varchar("last4", { length: 4 }),
    model_last_verified_at: timestamp("model_last_verified_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [uniqueIndex("ai_credentials_user_uq").on(t.user_id)],
);
```

One row per user (`uniqueIndex` on `user_id`), not one per provider — v1 supports exactly one active credential per account. Migration via `npx drizzle-kit generate`; the existing `npm run check:migrations` gate (I.15) enforces that the SQL is committed.

Query shape: resolved with one `select()` limited to `{ provider_id, model, secret, key_version, last4 }` in `lib/ai/credentials.ts`. It runs **after** `getUserContext` already resolves the user id, so it is one extra round trip per AI request (~100 RU by this repo's calibration) — acceptable at 5 req/min/user and recorded in §12.

---

## 7. Architecture

```
app/(routes)/profile/
├── page.tsx                        # EDIT  extract the existing form, then mount the new section
└── _components/
    ├── ProfileForm.tsx             # NEW   pure move of the current name/bio/skills block
    └── AiKeySection.tsx            # NEW   "use client" — provider, model, key, test, replace, delete

config/ai/providers.ts              # NEW   registry, zero imports (D12)
config/ai/keys.ts                   # NEW   master-key parsing + version resolution (no crypto here)
lib/crypto/secrets.ts               # NEW   sealSecret / openSecret, import "server-only"
lib/ai/credentials.ts               # NEW   DB data layer: load/save/clear, returns no secret to callers outside lib/ai
lib/ai/openai-compatible.ts         # NEW   request builder, SSE parser, error mapping
lib/ai/resolve.ts                   # NEW   credential selection + platform fallback (pure given a row)

app/api/user/ai-credentials/route.ts  # NEW  GET (metadata) · PUT (save) · DELETE (clear)
app/api/ai/test/route.ts              # NEW  POST — test draft or stored key
app/api/mentor/chat/route.ts          # EDIT resolve from DB, sanitise stream errors
lib/mentor.ts                         # EDIT callMistral delegates to the adapter

config/schema.tsx                   # EDIT ai_credentials table
drizzle/0014_*.sql                  # NEW  migration (generated)
config/rate-limits.ts               # EDIT two rows

tests/ai-providers.test.ts          # NEW
tests/crypto-secrets.test.ts        # NEW
tests/ai-openai-compatible.test.ts  # NEW
```

`page.tsx` is 357 lines today and the AI section would push it past the 300-line guidance in `.agent/ENGINEERING.md`. Extracting the existing form is a prerequisite, and it must be a **pure move** — same markup, same handlers, verified visually before anything is added.

### 7.1 Request flow — writing a key

```
AiKeySection (form, key held in component state only)
  │ PUT /api/user/ai-credentials   body: { providerId, model, key }
  ▼
auth() → enforceDbRateLimit → Zod → registry check → provider reachability (D10 test, optional)
  ▼
sealSecret(key, userId)  →  INSERT/UPDATE ai_credentials   (plaintext dies with the request)
  ▼
204 No Content — response carries { providerId, model, last4, keyVersion } only (D4)
```

### 7.2 Request flow — using a key

```
POST /api/mentor/chat
  ▼ auth() → rate limit → Zod
  ▼ getUserContext(clerkId) → users.id
  ▼ loadCredential(userId)
       ├─ row with secret → openSecret(...) → { source:"user", provider, model, key }
       │     └─ decrypt fails → 500 + log.warn("ai.credential.decrypt_failed", { userId, keyVersion })
       └─ no row           → { source:"platform" }   (MISTRAL_API_KEY)
  ▼ buildSystemPrompt(ctx)                    # unchanged, stays server-side
  ▼ lib/ai/openai-compatible.ts → POST {baseUrl}/v1/chat/completions, stream:true
  ▼ SSE → { token } deltas → ReadableStream
```

There is **no key header any more.** That is a simplification worth noting: the browser never handles the key after save, so there is no header to leak, no CORS surface, and no client-side copy to lose.

---

## 8. Task breakdown

One task per stop.

- [x] **Task 1 — Crypto core.** `lib/crypto/secrets.ts` (`sealSecret`/`openSecret`, `import "server-only"`), `tests/crypto-secrets.test.ts` covering all six rules in §5.1 plus: a v1 secret opens while v2 is current; a 31/33-byte master key throws at init; the error text contains neither the plaintext nor the ciphertext. **Mutation checks:** fixed IV → the "two seals differ" test fails; AAD removed → the cross-user test fails; tag ignored → the tamper test fails. Restore byte-identically after each.
- [x] **Task 2 — Master key config + docs.** `config/ai/keys.ts` (parse, version map, `CURRENT_KEY_VERSION`, fail-closed per D7), `.env.example` placeholder + the generation command, and the rotation runbook (§5.5) copied into the plan's record. No crypto in this file, so it stays importable by a build-time check.
- [x] **Task 3 — Provider registry.** `config/ai/providers.ts`, `getAiProvider()` normalising unknown → default, `AI_PROVIDER_IDS` order. `tests/ai-providers.test.ts`: every id resolves, unknown falls back, every `baseUrl` is `https:` with no trailing slash, ids unique, `keysUrl`/`docsUrl` https. Mutation: drop one provider → the manifest test fails.
- [x] **Task 4 — Schema + data layer.** `ai_credentials` in `config/schema.tsx`, `npx drizzle-kit generate`, review the SQL, apply in dev, `npm run check:migrations` clean. `lib/ai/credentials.ts`: `loadCredential` (one query, named columns — never `select()`), `saveCredential`, `clearCredential` (NULLs the secret columns, D13), `getCredentialMetadata` (no secret). Honest note in the test file: the Drizzle layer is **not** unit-tested, because `tests/` must stay database-free (`.agent/ENGINEERING.md`); what is testable is the row→resolved-credential mapping, which gets extracted as a pure function and tested.
- [x] **Task 5 — API routes.** `GET/PUT/DELETE /api/user/ai-credentials` and `POST /api/ai/test`, each with `auth()` → `enforceDbRateLimit` → Zod → handler. Two new rows in `config/rate-limits.ts` (PUT 10/min, test 10/min). Responses never include `secret`. Verify every error path in `NODE_ENV=production` so `lib/logger.ts` serialisation is exercised, not dev's raw printer.
- [x] **Task 6 — Adapter.** `lib/ai/openai-compatible.ts`: `buildChatRequest`, `parseSseDelta` (tolerates a chunk split mid-line), `mapUpstreamError` (401→`invalid-key`, 429→`rate-limited`, 5xx→`upstream-error`, network→`network`). Refactor `callMistral` to delegate while keeping its retry/backoff (`lib/mentor.ts:138-215`) unchanged. Test asserts no mapped message contains the key.
- [x] **Task 7 — Resolver.** `lib/ai/resolve.ts`: pure `resolveCredential(row | null, platformKey)` → `{ source, provider, model, key }`; DB-free tests for every branch. Wire `loadCredential` behind it in the route only.
- [x] **Task 8 — Settings UI.** Extract `ProfileForm.tsx` (pure move, verify first), add `AiKeySection.tsx`: provider select, model input prefilled from `defaultModel`, password input with reveal, Test-before-save, Save, **Replace**, Delete with confirmation, and a status line distinguishing *saved* from *tested*. Never renders a stored key. Includes the §5.6 disclosure line and the "one provider at a time" note.
- [x] **Task 9 — Wire the mentor.** Route loads from DB, resolves, passes to the adapter; sanitises the stream error at `route.ts:124`; emits `log.warn` on a failed decrypt with no key material. Absent credential behaves exactly as today.
  **Known taxonomy trap, found while building Task 1 and deliberately left for here:** `openSecret` lets `MasterKeyConfigError` propagate for an unknown `key_version` (config problem = `MasterKeyConfigError`, data problem = `SecretDecryptError`). A row whose version is no longer in the ring is *corrupt data*, not a deployment that cannot do BYOK. The route must therefore distinguish three cases — ring unset → 503 (D7); version missing from the ring → 500 + `log.warn("ai.credential.version_missing", { keyVersion })`; tag/AAD failure → 500 + `log.warn("ai.credential.decrypt_failed")`. Collapsing them would tell a user "BYOK is unavailable" when the truth is "your row is unreadable".
- [x] **Task 10 — Verification + diagram.** `npm test`, `npm run typecheck`, `npm run build`, `npm run check:migrations`; route table gains `/api/user/ai-credentials` and `/api/ai/test` as `ƒ` and changes nothing else; `diagrams/31-user-ai-keys.md`; tracker row updated.

---

## 9. Acceptance criteria

> **Amended by plan 32 (2026-12-16):** items 6, 7 and 9 no longer describe the
> system. With no saved key, mentor returns `412 ai_key_required` and shows a
> setup card linking to `/profile#ai-key`; deleting a key pauses AI features
> until another key is added; removing `AI_KEYS_MASTER_KEY` makes all AI
> features unavailable (503 / setup state), not "mentor works on the platform".

1. Saving a key and reloading `/profile` shows `OpenAI · gpt-4o-mini · ····4f2a` — and the browser has never received the key.
2. `SELECT * FROM ai_credentials` contains no readable key: no `sk-`, no provider prefix, no plaintext substring.
3. Signing in as a second account on the same browser shows that account's own credential state (or none), never the first account's.
4. Signing in on a different device shows the same credential — the cross-device win that the browser design could not offer.
5. Mentor chat uses the user's provider and model: a Mistral key with provider set to OpenAI fails with an **OpenAI** error, proving the request went where the settings said.
6. With no credential, mentor behaves exactly as today on the platform key.
7. Delete → the mentor falls back to the platform key on the next message, with no reload, and `secret` is `NULL` in the row.
8. `grep -rn "sk-" .next/server` finds no stored key; no `console.log` of a credential anywhere.
9. Removing `AI_KEYS_MASTER_KEY` and restarting makes BYOK return a clear 503; the mentor on the platform key still works.
10. The pre-existing name/bio/skills form is byte-identical in behaviour after extraction.

## 10. Manual test matrix

> **Amended by plan 32 (2026-12-16):** rows 1, 5, 8 and 9 are replaced by plan
> 32's manual checks: row 1 → setup card + `412 ai_key_required`; row 5 → error
> says replace the key in Profile (no "platform default"); row 8 → delete pauses
> AI features and the row keeps `secret IS NULL`; row 9 → no master key means AI
> features unavailable (503 / no usable key).

| # | State | Expected |
|---|---|---|
| 1 | No credential | Platform model line; mentor works |
| 2 | Saved key, reload | Metadata shown, key never rendered |
| 3 | Second account, same browser | Independent state |
| 4 | Same account, second browser | Credential present (D0 win) |
| 5 | Bad key saved | Test reports "rejected"; mentor errors actionably, **no** silent platform fallback |
| 6 | Key with `Bearer ` prefix / trailing newline | Normalised on save |
| 7 | Provider OpenAI + `gpt-4o-mini` | Works; Mistral endpoint not called |
| 8 | Delete → next message | Platform key; `secret IS NULL` |
| 9 | `AI_KEYS_MASTER_KEY` unset | BYOK 503 with a clear message; platform path unaffected |
| 10 | Rotation: seal with v1, restart with v1+v2 current=v2 | Row opens, is re-sealed as v2 |
| 11 | Row tampered in SQL (`secret` edited) | Decrypt fails, 500, log has no key material |
| 12 | Mobile 375 px, dark mode | Section readable, no overflow |

## 11. Risks

| Risk | Mitigation |
|---|---|
| Master key committed to git | `.env.example` holds a placeholder only; the key is a Vercel env var; rotation runbook available if it leaks |
| Master key lost | Every user re-enters their key. Stated in the UI. Mitigated by keeping the env var in Vercel's encrypted store, not a laptop |
| Preview/prod env drift | Per-environment keys; the failure mode is "cannot decrypt in preview", which is obvious and safe (D7) |
| Master key rotation half-applied | `key_version` + the §5.5 runbook; retire an old key only when the count is zero |
| Ciphertext leaked via an over-broad `select()` | Own table (D1), named columns only, `getCredentialMetadata` for the UI |
| Ciphertext in a log | `lib/logger.ts` already redacts Drizzle bound params (I.8); the crypto tests assert no key material in error messages; verify in `NODE_ENV=production` |
| Free-text `baseUrl` → SSRF | Removed by D2 |
| We can read user keys | Disclosed (§5.6), not hidden |
| A stolen session can spend the victim's credit | Rate limits (D11); the user can delete the credential |
| +1 DB round trip per AI call | ~100 RU by this repo's calibration; measured against the 5 req/min limit before claiming it is fine |

## 12. Open questions for the user

1. **Provider list for v1** — the six OpenAI-compatible ones, or a shorter start (Mistral + OpenAI + Groq)?
2. **Keep one credential per account, or one per provider?** One is simpler and covers the stated use; per-provider would need a different unique index and a default-selection rule.
3. **Should the platform key remain as the default forever, or become an admin toggle later?** My recommendation: keep it, it costs nothing and it is the fallback when a key breaks.

## 13. Recorded, deliberately not in scope

1. **KMS-backed envelope encryption.** Would move the trust boundary from "Vercel project access" to "a separate cloud account". Not free-tier friendly (account, SDK, latency, bill). Revisit if keys become a paid feature or if the project ever handles anyone else's customers' secrets.
2. **Browser-storage variant (v1 of this plan).** Rejected for the XSS reason in §0, preserved here: `localStorage` per Clerk user, `x-lynx-ai-key` header, no table. It is the correct design if the master key ever cannot be trusted — which is a different project, not a smaller version of this one.
3. **Anthropic / Gemini adapters** — different wire formats; additive to `lib/ai/`, no changes above.
4. **Custom base URLs / local models** — blocked on SSRF design (allowlist, private-range denial, no redirects).
5. **CSP nonces (known debt S-2).** No longer a prerequisite for this feature's safety, but still the right fix: with keys out of the browser, an XSS can no longer steal them — it can only act as the signed-in user, which is the same damage as a stolen session.
6. **Spend caps / usage metering** — the user's own bill; out of scope.

## 14. What this unlocks

The credential is resolved once (`lib/ai/resolve.ts`) and consumed by a provider-agnostic adapter, so the next features are call-site work, not infrastructure — and now they work on a new device too:

- **Resume review (4.4)** — the CV JSON is browser-local (`lib/cv/`); only the text needs to travel for a review, and the key is already server-side.
- **Mock interview (5.3–5.5)** — streaming turns, per-question feedback.
- **Question generation** — currently template-based (`POST /api/interview/generate`).

## 15. Verification record (Task 10)

- **Completed in commit `1cbcafd`** (amended from `38887d1` to drop a co-author
  line): `lib/crypto/{seal,secrets}.ts`, `config/ai/{keys,providers}.ts`,
  `ai_credentials` table + `drizzle/0014_amused_charles_xavier.sql`,
  `lib/ai/{credentials,resolve,openai-compatible,test-key}.ts`, the three API
  routes, `ProfileForm` extraction + `AiKeySection`, mentor wiring, 7 new test
  files.
- **QA + production review findings folded in before the commit:** mentor
  transient retry/backoff restored as `streamChatWithRetry` (retry only before
  the upstream body; `Retry-After`/abort preserved); `GET /api/mentor/chat`
  rate limit added (`mentor-chat-context`, 10/min); `/api/ai/test` saved-path
  `MasterKeyConfigError` now distinguishes ring-unusable (503) from
  version-missing (500 + `ai.credential.version_missing`), matching the mentor
  route; `getUserContext` returns `id` so mentor POST no longer queries `users`
  twice.
- **Task 10 gates (2026-12-16):** `npm test` 1297 pass / 0 fail / 200 suites;
  `npm run typecheck` clean; `npm run check:migrations` `OK`; `next build`
  passes with no `AI_KEYS_MASTER_KEY` set (lazy ring init).
- **Route table measured, not assumed:** built `785578a` (baseline) and
  `18065a6` (feature) and diffed the printed route tables — 95 → 97 rows, the
  only additions being `ƒ /api/ai/test` and `ƒ /api/user/ai-credentials`.
- **Gap found during verification and fixed:** §5.5 step 3 and the header of
  `config/ai/keys.ts` promised a lazy re-seal on decrypt after a master-key
  rotation, but no call site existed — `openSecret` succeeded and the row kept
  its old `key_version` forever. Added `shouldResealCredential` (strictly `<`,
  so a rollback instance cannot rotate a newer row backwards) and
  `resealCredentialIfStale` (UPDATE guarded by `user_id` **and** the exact old
  ciphertext, so a concurrent delete that left `secret = NULL` cannot be written
  back and a replaced key is not overwritten), called best-effort from both
  routes that decrypt for use (mentor POST, `/api/ai/test` saved mode); failure
  logs `ai.credential.reseal_failed` and never fails the request. +5 tests
  (`tests/ai-credentials.test.ts`), suite now **1302** pass / 0 fail. Three
  mutations — `<` → `<=`, dropping the ciphertext match from the WHERE, removing
  the mentor call site — each observed red (1301 pass / 1 fail) and restored
  byte-identically (sha256 verified).
- **Still owed (manual, signed-in browser):** the §10 matrix above, especially
  rows 2, 4, 5, 7, 8, 10, 11, 12 — the re-seal UPDATE itself is not unit-tested
  because `tests/` stays database-free.
