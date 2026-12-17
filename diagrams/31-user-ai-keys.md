# 31 — User AI keys (BYOK)

Members store their own AI provider key in `/profile`. There is no platform AI
key: every AI call uses a member's saved credential or is refused with an
actionable setup message. The key is sealed with AES-256-GCM before it touches
TiDB, decrypted only inside the server request that is about to spend it, and
never returned to a browser in any form.

Three properties shape every flow below:

- **Plaintext exists for one request.** It enters on `PUT /api/user/ai-credentials`,
  is sealed immediately, and dies with that request. Metadata reads
  (`getCredentialMetadata`) never select `secret`; the one query that does
  (`loadCredential`) is consumed only by routes that decrypt for use.
- **Failures are classified, never collapsed.** "Deployment has no usable master
  key" (503) is a different problem from "this row's `key_version` is gone from
  the ring" (500 + `version_missing`) and from "the ciphertext failed its tag or
  AAD check" (500 + `decrypt_failed`). A corrupt row is not a broken deployment.
- **No platform key (plan 32 amendment).** When no credential is stored (or a
  deleted one left `secret` NULL), mentor returns `412 { code:
"ai_key_required" }` and the page shows a setup card linking to
  `/profile#ai-key`. A stored key rejected at call time gets an actionable error
  — never a fallback.

---

## 1. Settings — load, test, save, delete

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant S as AiKeySection - client
  participant API as ai-credentials route
  participant T as ai test route
  participant RL as rate_limits table
  participant DB as ai_credentials table
  participant MK as config/ai/keys.ts
  participant SEAL as lib/crypto/seal.ts
  participant P as Provider API

  Note over U,DB: Phase 1 - page load
  U->>S: opens /profile
  S->>API: GET /api/user/ai-credentials - no-store
  API->>API: auth - Clerk userId
  API->>RL: enforceDbRateLimit GET ai-credentials-get 30 per min
  API->>DB: SELECT provider_id, model, last4, key_version, updated_at WHERE user_id AND secret IS NOT NULL
  DB-->>API: row or none - secret never selected, cleared rows excluded
  API-->>S: 200 credential metadata or null
  S->>U: renders saved summary or provider defaults

  Note over U,P: Phase 2 - test draft or saved key
  U->>S: clicks Test
  S->>T: POST /api/ai/test with draft providerId model key or useSaved true
  T->>T: auth then rate limit ai-test 10 per min then Zod per mode
  alt draft key supplied
    T->>T: normalizeDraftTestInput - provider in registry, no control chars, Bearer stripped
  else saved key requested
    T->>DB: SELECT provider_id, model, secret, key_version, last4 WHERE user_id
    DB-->>T: row
    T->>MK: getKeyRing and getKeyForVersion
    MK-->>T: versioned 32-byte key or MasterKeyConfigError
    T->>SEAL: openSecret secret keyVersion userId
    SEAL-->>T: plaintext key or SecretDecryptError throws
    T->>DB: best-effort UPDATE reseal if key_version is stale
  end
  T->>P: POST baseUrl plus /v1/chat/completions - max_tokens 1 - 15s timeout
  alt HTTP 2xx
    P-->>T: response - body cancelled unread
    T-->>S: 200 ok true
  else HTTP 4xx or 5xx
    P-->>T: response - body cancelled unread
    T-->>S: mapped failure code and message - no upstream text
  else network or timeout
    T-->>S: failure body code network
  end
  S->>U: status line - passed or readable error

  Note over U,DB: Phase 3 - save or replace
  U->>S: pastes key and clicks Save
  S->>API: PUT providerId model key
  API->>API: auth then rate limit ai-credentials-put 10 per min then Zod strict body
  API->>DB: SELECT id FROM users WHERE clerk_id
  API->>SEAL: sealSecret key userId - AES-256-GCM random IV AAD userId
  SEAL->>MK: current key bytes for current version
  SEAL-->>API: base64 iv dot tag dot ciphertext plus keyVersion
  API->>DB: INSERT row ON DUPLICATE KEY UPDATE by unique user_id
  DB-->>API: written
  API-->>S: 200 metadata only - providerId model last4 keyVersion updatedAt
  S->>S: applyMeta clears draftKey and hides reveal
  S->>U: Saved toast and status line

  Note over U,DB: Phase 4 - delete
  U->>S: clicks Delete then confirms
  S->>API: DELETE /api/user/ai-credentials
  API->>API: auth then rate limit ai-credentials-delete 10 per min
  API->>DB: UPDATE SET secret NULL last4 NULL updated_at WHERE user_id
  API-->>S: 200 ok true
  S->>S: applyMeta null - provider defaults restored
  S->>U: removed status - AI features paused until a new key is added
```

**Key files**
`app/api/user/ai-credentials/route.ts` · `app/api/ai/test/route.ts` ·
`lib/ai/credentials.ts` · `lib/ai/test-key.ts` · `lib/crypto/seal.ts` ·
`config/ai/keys.ts` · `config/ai/providers.ts` · `config/rate-limits.ts` ·
`lib/db-rate-limit.ts` · `app/(routes)/profile/_components/AiKeySection.tsx`

**Step-by-step actions**

**Phase 1 — load**

1. `GET /profile` — server component `app/(routes)/profile/page.tsx` (a wrapper
   around `ProfileForm` plus `AiKeySection`); `proxy.ts` requires auth for the
   route. The client component mounts and calls `loadCredential()` in an effect.
2. Client → `GET /api/user/ai-credentials` with `cache: "no-store"`.
3. Route wrapper `withRequestLog("GET /api/user/ai-credentials")`; `auth()` from
   Clerk; no `userId` → `401` (`unauthorized()`).
4. `enforceDbRateLimit(userId, "ai-credentials-get", "/api/user/ai-credentials",
"GET")` — 30/min in `config/rate-limits.ts`; over limit → `429`.
5. `getDbUserIdByClerkId(userId)` → `SELECT id FROM users WHERE clerk_id = ?`;
   no row → `404` (`notFound("User")`).
6. `getCredentialMetadata(dbUserId)` → `SELECT provider_id, model, last4,
key_version, updated_at FROM ai_credentials WHERE user_id = ? LIMIT 1`. It
   never selects `secret`. An unknown stored provider id is logged and treated
   as no row.
7. Response `200 { credential: { providerId, model, last4, keyVersion,
updatedAt } | null }` — the browser never receives the key or ciphertext.
8. UI `applyMeta(meta)`: with a row, fields show the saved provider and model;
   `draftKey` is cleared and the reveal toggle hidden. With `null`, fields reset
   to `DEFAULT_AI_PROVIDER_ID` (Mistral) and its `defaultModel`, and the delete
   action is not shown. Failed response sets `loadError` and renders the message;
   network throw sets "Network error while loading AI key settings."

**Phase 2 — test**

1. Client `handleTest()` checks: non-empty model, and either a draft key or a
   saved credential. Sends `POST /api/ai/test` with `{ providerId, model, key,
useSaved: false }` when a draft key is present, else `{ useSaved: true }`
   (no key in the body).
2. Server: `auth()` → `401`; `enforceDbRateLimit(userId, "ai-test",
"/api/ai/test", "POST")` — 10/min → `429`; JSON parse failure → `400`
   (`badJson()`); non-object body → `400`.
3. `useSaved === true` → `SavedTestBodySchema.safeParse` (strict) → invalid `400`.
   Otherwise `DraftTestBodySchema.safeParse` → invalid `400` (`validationError`).
4. Draft path: `normalizeDraftTestInput` — provider must be in the registry
   (unknown is refused, not defaulted), model normalised (control characters
   rejected, ≤80 chars), key normalised (trim, strip leading `Bearer`, ≤400
   chars). Refusal → `400 { error }`. No database read on this path beyond the
   rate-limit counter.
5. Saved path: `getDbUserIdByClerkId` → `404` if no user; `loadCredential` →
   `SELECT provider_id, model, secret, key_version, last4 WHERE user_id LIMIT 1`;
   missing row or `secret === null` → `400` "No saved AI key was found…".
6. Saved path decrypt: `openSecret(secret, keyVersion, dbUserId)`.
   - `SecretDecryptError` → `log.warn` with `{ userId, keyVersion }` (no key
     material) → `500` "Stored key could not be read…".
   - `MasterKeyConfigError` → probe `getKeyRing()`: ring unset/malformed →
     `log.warn` → `503` "AI key storage is not configured on this server.";
     ring configured but version absent → `log.warn("ai.credential.version_missing",
{ keyVersion })` → `500` unreadable message.
   - Any other error → `log.error` with `{ userId, providerId, code }` → `500`.
   - Success → best-effort `resealCredentialIfStale` (failure logged as
     `ai.credential.reseal_failed`, never fails the test) → `getAiProvider(row.providerId)`.
7. `runProviderTest` → `buildTestChatRequest({ baseUrl, apiKey, model })`:
   `POST {baseUrl}/v1/chat/completions`, `Authorization: Bearer <key>`, body
   with `max_tokens: 1` and the single test message "Reply with the word ok.",
   `AbortSignal.timeout(15000)`. Exactly one attempt — no retry.
8. `fetch` throws → `log.warn` `{ providerId, source, reason: timeout | network }`
   → `aiTestFailureBody("network")` with `statusForAiTestError("network")`.
9. Non-2xx → `res.body.cancel()` (upstream text discarded, never logged or
   returned) → `mapUpstreamError(status)` (401 → `invalid-key`, 402 →
   `billing-required`, 403 → `access-denied`, 429 → `rate-limited`, other →
   `upstream-error`) → `log.warn` `{ providerId, source, status, code }` →
   failure body with the mapped status.
10. 2xx → body cancelled → `200 { ok: true }`.
11. UI: `ok === true` renders "Test passed…"; otherwise the mapped `error`
    message; `busy` cleared in `finally`.

**Phase 3 — save / replace**

1. Client `handleSave()` requires a non-empty model and a non-empty draft key
   (a saved key cannot be reused as the draft — the user must paste it again).
   Sends `PUT /api/user/ai-credentials` with `{ providerId, model, key }`.
2. Server: `auth()` → `401`; rate limit `ai-credentials-put` 10/min → `429`;
   JSON parse → `400`; `PutBodySchema` (strict object; `providerId` trimmed
   1–64, `model` trimmed 1–80, `key` 1–400) → `400`.
3. `getDbUserIdByClerkId` → `404` if no user row.
4. `saveCredential(dbUserId, data)` — validation order, all before any seal:
   provider must satisfy `isAiProviderId` (else `CredentialInputError`); model
   normalised and length-checked (control chars include CRLF → refused); key
   normalised (`normaliseKeyInput`: trim, strip leading `Bearer` in any casing
   with whitespace or end, trim again) and length-checked (≤400).
5. `sealSecret(key, userId)`: AES-256-GCM with a fresh 12-byte random IV, the
   master key for `currentKeyVersion()`, and the user's database id as AAD;
   output is `base64(iv).base64(tag).base64(ciphertext)` plus the `keyVersion`
   that sealed it. Missing/malformed master key throws `MasterKeyConfigError`
   (never plaintext storage).
6. `last4Of(key)` — last four characters if the key is ≥8 chars, else `null`.
7. One statement: `INSERT INTO ai_credentials (...) VALUES (...) ON DUPLICATE
KEY UPDATE ...` resolved by the unique index on `user_id` — atomic upsert,
   never read-then-branch. Writes `provider_id`, `model`, `secret`,
   `key_version`, `last4`, `updated_at`. `model_last_verified_at` is not written
   by save ("saved" and "tested" are different claims). Plaintext dies with the
   request.
8. Route maps errors: `CredentialInputError` → `400 { error }`;
   `MasterKeyConfigError` → `log.warn` → `503` storage-not-configured; anything
   else → `log.error` `{ userId, providerId, code }` → `500` generic.
9. Response `200 { credential: { providerId, model, last4, keyVersion,
updatedAt } }`.
10. UI: `applyMeta(meta)` clears the draft and hides the key; status line
    "Saved. The key is stored encrypted…" plus a toast. Non-2xx shows the error
    message (503 gets its own fallback copy). Never keeps the plaintext in state
    after success.

**Phase 4 — delete**

1. Client `handleDelete()` requires a saved credential, shows
   `window.confirm` explaining AI features stop working until another key is
   added, then calls `DELETE /api/user/ai-credentials`.
2. Server: `auth()` → `401`; rate limit `ai-credentials-delete` 10/min → `429`;
   `getDbUserIdByClerkId` → `404`.
3. `clearCredential(dbUserId)` → `UPDATE ai_credentials SET secret = NULL,
last4 = NULL, updated_at = ? WHERE user_id = ?`. The row is kept as a marker
   (D13); the operation is idempotent and a no-op for a user with no row.
4. Response `200 { ok: true }`; UI `applyMeta(null)` and a toast. `GET
/api/user/ai-credentials` now returns `credential: null` because the metadata
   query filters `secret IS NOT NULL`; the next mentor request sees
   `secret === null` and returns `412 ai_key_required`.

**Data flow**

- Browser → route handler: the plaintext key travels once on `PUT` or in a
  draft `POST /api/ai/test`, over the app's own origin; no key in any GET or in
  saved-test requests.
- Route handler → cipher: `sealSecret(key, userId)` is the only path to the
  database, so `secret` is always ciphertext; `keyVersion` is recorded per row.
- Route handler → browser: metadata only (`providerId`, `model`, `last4`,
  `keyVersion`, `updatedAt`), produced by a query that does not select `secret`.
- Provider calls (test): one `max_tokens: 1` request to the registry's fixed
  `baseUrl`; failures crossing back are closed codes/messages.

**Assumptions**

- Rotation step 3 (§5.5 of plan 31) was wired during Task 10 verification: the
  re-seal on decrypt is best-effort and only when `keyVersion < currentKeyVersion()`.
  The manual test-matrix row for rotation (row 10) still needs a browser run.

---

## 2. Mentor chat — saved key required, no platform fallback

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant M as Mentor client
  participant API as mentor chat route
  participant DB as users and ai_credentials
  participant MK as config/ai/keys.ts
  participant SEAL as lib/crypto/seal.ts
  participant R as lib/ai/resolve.ts
  participant AD as lib/ai/openai-compatible.ts
  participant P as Provider API

  Note over U,DB: Phase 1 - page status, auth, limit, context
  U->>M: opens /mentor
  M->>API: GET /api/mentor/chat
  API->>DB: getUserContext plus getCredentialMetadata - secret IS NOT NULL
  DB-->>API: context plus hasAiCredential boolean
  API-->>M: 200 context history and hasAiCredential
  alt hasAiCredential false
    M->>U: setup card linking to /profile#ai-key - composer hidden
  else hasAiCredential true
    U->>M: sends a message
    M->>API: POST /api/mentor/chat - message up to 10000 chars
    API->>API: MENTOR_ENABLED then Clerk auth then rate limit 5 per min then Zod
    API->>DB: getUserContext - users row plus enrollments plus courses
    DB-->>API: context with id name bio skills points courses

    Note over API,SEAL: Phase 2 - load and open credential
    API->>DB: loadCredential ctx.id - named columns including secret
    DB-->>API: row or null
    alt row with non-null secret
      API->>SEAL: openSecret secret keyVersion ctx.id
      SEAL->>MK: getKeyForVersion keyVersion
      MK-->>SEAL: 32-byte key or MasterKeyConfigError
      alt opens
        SEAL-->>API: plaintext key
        API->>DB: best-effort reseal if key_version older than current
        API->>R: resolveCredential userCredential
      else SecretDecryptError
        SEAL-->>API: tampered or wrong AAD or malformed
        API-->>M: 500 stored key could not be read - log has no key material
      else MasterKeyConfigError
        SEAL-->>API: version not in ring or ring unusable
        API->>MK: probe getKeyRing
        alt ring unusable
          API-->>M: 503 storage not configured
        else ring usable version missing
          API-->>M: 500 unreadable plus log version_missing
        end
      end
    else no row or cleared secret
      API->>R: resolveCredential null
    end
    R-->>API: resolved provider model key or null

    alt resolved null
      API-->>M: 412 ai_key_required - add key in Profile
      M->>U: shows server message and switches to setup card
    else resolved credential
      Note over API,P: Phase 3 - stream
      API-->>M: 200 text event stream - response headers returned first
      API->>AD: streamChatWithRetry request with resolved baseUrl key model
      loop up to 3 attempts before first byte
        AD->>P: POST /v1/chat/completions stream true
        alt 2xx response body
          P-->>AD: SSE response stream
          AD-->>API: upstream reader
        else retryable status or network
          AD-->>AD: backoff or Retry-After then retry
        else 401 or other non-retryable
          AD-->>API: AiUpstreamError with closed code
        end
      end
      loop chunks
        P-->>AD: SSE chunk
        AD-->>API: reader read bytes
        API->>AD: feedSse buffer and decoded chunk
        AD-->>API: deltas plus carry-over rest
        API-->>M: JSON token frames
      end
      API-->>M: JSON done true and close

      Note over M,U: Phase 4 - failure frame
      API-->>M: JSON error frame with fixed sanitised text
      M->>U: renders message - rejected key directs user to replace key in Profile
    end
  end
```

**Key files**
`app/api/mentor/chat/route.ts` · `lib/mentor.ts` · `lib/ai/resolve.ts` ·
`lib/ai/credentials.ts` · `lib/ai/openai-compatible.ts` · `lib/crypto/seal.ts` ·
`config/ai/keys.ts` · `config/ai/providers.ts`

**Step-by-step actions**

**Phase 1 — page status, auth, limit, context**

0. `GET /api/mentor/chat` returns `{ context, history: [], hasAiCredential }`,
   where `hasAiCredential` is `getCredentialMetadata(ctx.id) !== null` (cleared
   rows excluded). When `false`, `MentorChat` renders the setup card linking to
   `/profile#ai-key` instead of the messages/composer.
1. Client → `POST /api/mentor/chat` with `{ message }`.
2. Route wrapper `withRequestLog("POST /api/mentor/chat")`; `MENTOR_ENABLED`
   false → `503`; `auth()` → `401`; `enforceDbRateLimit(userId, "mentor-chat",
"/api/mentor/chat", "POST")` — 5/min → `429`; JSON parse → `400`; Zod
   `MessageSchema` (`message` 1–10000) → `400`.
3. `getUserContext(userId)` (React `cache`, one lookup per request):
   `SELECT * FROM users WHERE clerk_id = ? LIMIT 1`, then enrollments by
   `user_id`, then `courses` by `inArray(id, courseIds)`. Returns `{ id, name,
bio, skills, points, courses }`; no row → `404`. (`id` is the database user
   id, reused so the credential query does not repeat the users lookup.)

**Phase 2 — load and open credential**

4. `loadCredential(ctx.id)` → `SELECT provider_id, model, secret, key_version,
last4 FROM ai_credentials WHERE user_id = ? LIMIT 1` (the one query in the
   module that selects the ciphertext).
5. Branch:
   - **No row, or row with `secret === null` (deleted):** `userCredential = null`.
   - **Row with a secret:** `openSecret(secret, keyVersion, ctx.id)`. - Success → `userCredential = { providerId, model, key }`, then best-effort
     `resealCredentialIfStale(ctx.id, { secret, keyVersion, key })`: if
     `keyVersion < currentKeyVersion()` the row is re-sealed with the current
     key and updated only where `user_id = ? AND secret = ?` (the exact
     ciphertext it opened). Failure is logged as `ai.credential.reseal_failed`
     and does not fail the chat. - `SecretDecryptError` (tampered, truncated, malformed, wrong AAD) →
     `log.warn("ai.credential.decrypt_failed", { userId, keyVersion })` → `500`
     "Your saved AI key could not be read. Delete it in Profile and save it
     again." - `MasterKeyConfigError` → `isMasterKeyConfigured()` probes `getKeyRing()`:
     unusable ring → `log.warn("ai.credential.ring_unavailable", { userId })` →
     `503` "AI key storage is not configured on this server."; usable ring
     but the row's version is absent → `log.warn("ai.credential.version_missing",
{ userId, keyVersion })` → `500` unreadable message. - Other errors → `log.error("ai.credential.open_failed", error, { userId })`
     → `500` generic message.
6. `resolveCredential(userCredential)` returns `{ provider, providerId, model,
apiKey }` when provider/model/key are usable, or `null`. `null` → `412
{ error: "Add your own AI key in Profile to use the AI mentor.", code:
"ai_key_required" }` before the stream starts. No platform key or env read.
7. `buildSystemPrompt(ctx)`; messages = `[system, user]`.

**Phase 3 — stream**

8. Route returns `new Response(stream, { "Content-Type": "text/event-stream",
"Cache-Control": "no-cache", "Connection": "keep-alive" })`; the provider
   call runs inside the `ReadableStream.start`.
9. `streamChatWithRetry(request)` from `lib/mentor.ts`: up to 3 attempts of
   `streamChat`; retries only `AiUpstreamError` with `code === "network"` or a
   status in 408/429/500/502/503/504; abort is never retried; sleep is
   `backoffMs(attempt, retryAfter)` honouring `Retry-After` (adapter's
   `retryAfterMs` converted back to whole seconds). Retries happen only before
   the upstream response body is handed back, so no partial output is replayed.
10. `streamChat` issues exactly one `POST {baseUrl}/v1/chat/completions` with
    `stream: true`, `max_tokens: 2048`, `temperature: 0.7`. Non-2xx cancels the
    upstream body unread and throws `AiUpstreamError` with a closed `code`;
    network failures throw `code: "network"`.
11. On a 2xx body: loop `reader.read()` → `feedSse(buffer, decoder.decode(value,
{ stream: true }))` → `{ deltas, rest }`; buffer = rest; each delta is
    enqueued as `{"token": "..."}`. At EOF the remaining buffer is flushed with
    one `\n`; then `{"done": true}` and `controller.close()`.

**Phase 4 — failure**

12. Stream catch: `AiUpstreamError` → `aiErrorMessage(code)` (closed sanitised
    messages; `invalid-key` directs the user to replace the key in Profile,
    `billing-required` points at the provider's billing, `access-denied` points
    at plan/model access), generic message otherwise.
    `log.warn("ai.chat.stream_failed", { providerId, code })`. Enqueue
    `{"error": safeMessage}` and close. `err.message` is never forwarded.

**GET /api/mentor/chat** — `MENTOR_ENABLED` → `auth()` → `enforceDbRateLimit`
(`mentor-chat-context`, 10/min) → `getUserContext` → `getCredentialMetadata(ctx.id)`
→ `200 { context, history: [], hasAiCredential }`; no user → `404`.

**Data flow**

- Clerk session → `users.id` → `ai_credentials.user_id` (unique, cascade on
  delete). One credential per account.
- Ciphertext → server decrypt with `keyVersion` from the row and `userId` as
  AAD → plaintext key lives only in the request's memory until the provider call.
- `resolveCredential` returns the member's credential or `null`; there is no
  platform key to fall back to, and a rejected key is never retried elsewhere.
- Every upstream failure crosses to the client as a closed code's message, and
  the upstream body is cancelled rather than read.
- Logs carry metadata only: `userId`, `keyVersion`, `providerId`, `code`. No key
  material, no upstream text.

**Assumptions**

- The mentor route's retry/backoff behaviour lives in `streamChatWithRetry`
  (3 attempts, Retry-After aware, retry only before the upstream body);
  `callMistral` was removed in plan 32 along with the platform key.
- `GET /api/mentor/chat` was rate-limited (`mentor-chat-context`, 10/min) in
  response to the QA review; previously auth-only.

---

## 3. Open-secret taxonomy and rotation

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart TD
  A["Stored row: secret plus key_version"] --> B{"secret is null"}
  B -->|"yes - deleted or cleared"| C["No credential - mentor 412 ai_key_required"]
  B -->|"no"| D["openSecret secret, key_version, userId"]
  D -->|"ring unset or malformed"| E["MasterKeyConfigError"]
  D -->|"version missing from ring"| E
  D -->|"tag or AAD or shape fails"| F["SecretDecryptError"]
  D -->|"ok"| G["Plaintext key in memory"]
  E --> H{"getKeyRing probe succeeds"}
  H -->|"no"| I["503 storage not configured - warn ring_unavailable"]
  H -->|"yes"| J["500 unreadable - warn version_missing"]
  F --> K["500 unreadable - warn decrypt_failed"]
  G --> L{"key_version older than current"}
  L -->|"yes"| M["Best-effort reseal - new ciphertext and current version WHERE user_id AND old secret"]
  L -->|"no"| N["Use key as is"]
  M --> O["Continue to provider - reseal failure only warns"]
  N --> O
```

**Key files**
`lib/ai/credentials.ts` (`shouldResealCredential`, `resealCredentialIfStale`) ·
`lib/crypto/seal.ts` · `config/ai/keys.ts` ·
`app/api/mentor/chat/route.ts` · `app/api/ai/test/route.ts`

**Step-by-step actions**

1. `getKeyRing()` parses `AI_KEYS_MASTER_KEY` (base64, exactly 32 bytes) and
   optional `AI_KEYS_MASTER_KEY_V<n>` historical keys, plus
   `AI_KEYS_MASTER_KEY_VERSION` (default 1). Parsing happens on first call, not
   at import, so `next build` and tests work without the variable; a successful
   parse is cached, a failure is not.
2. `sealSecret(plaintext, userId)` → `{ secret, keyVersion }`; `openSecret(secret,
keyVersion, userId)` throws `MasterKeyConfigError` when the ring or the
   version cannot be resolved, and `SecretDecryptError` with a fixed message when
   the ciphertext fails (tag, AAD, malformed three-part shape). Neither error
   contains key material.
3. Both decrypting routes classify the two errors the same way: ring unusable →
   503; version missing → 500 + `version_missing` log; decrypt failure → 500 +
   `decrypt_failed` log.
4. `shouldResealCredential(storedVersion, currentVersion)` is strictly `<`, so a
   rollback instance reading a newer row does not rotate it backwards and a
   completed rotation does not rewrite rows on every request.
5. `resealCredentialIfStale(userId, { secret, keyVersion, key })`: seals with
   the current version, then `UPDATE ai_credentials SET secret, key_version,
updated_at WHERE user_id = ? AND secret = ?` (old ciphertext). The ciphertext
   match prevents writing a deleted (secret NULL) row back and makes concurrent
   re-seals or a replaced key no-ops.

**Data flow**

- Environment → key ring (lazy, cached on success) → `sealSecret` /
  `openSecret`. The master key never leaves the server and is never logged.
- Row → open → classify failure (503 vs 500 + specific warn) → either a stream
  / test request or an actionable error.
- Row with stale `key_version` → re-seal at current version on successful
  decrypt, guarded by the old ciphertext.

**Assumptions**

- Rotation's manual check (manual matrix row 10: seal with v1, restart with v1
  and v2 current v2, expect re-seal) needs one run against the dev database; the
  predicate, the guard shape and the call sites are unit-checked, the UPDATE
  itself is not (tests stay database-free).

---

## 4. Schema and environment

`ai_credentials` (18th of 20 tables, `drizzle/0014_amused_charles_xavier.sql`):

| Column                      | Type                   | Notes                                                                  |
| --------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `id`                        | int PK autoincrement   |                                                                        |
| `user_id`                   | int NOT NULL           | FK → `users.id` ON DELETE CASCADE; `UNIQUE` (`ai_credentials_user_uq`) |
| `provider_id`               | varchar(32) NOT NULL   | closed registry id                                                     |
| `model`                     | varchar(80) NOT NULL   | free-text model id, normalised                                         |
| `secret`                    | text NULL              | `base64(iv).base64(tag).base64(ct)`; NULL after delete                 |
| `key_version`               | int NOT NULL DEFAULT 1 | which master key sealed it                                             |
| `last4`                     | varchar(4) NULL        | display fingerprint; NULL after delete                                 |
| `model_last_verified_at`    | timestamp NULL         | reserved; save does not write it                                       |
| `created_at` / `updated_at` | timestamp              | updated_on change, also set explicitly                                 |

Environment (`.env.example`):

- `AI_KEYS_MASTER_KEY` — base64 of 32 random bytes
  (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
- `AI_KEYS_MASTER_KEY_VERSION` — current version number, default 1.
- `AI_KEYS_MASTER_KEY_V<n>` — old keys kept during rotation.
- No platform AI key is read: `MISTRAL_API_KEY` and the platform fallback were
  removed by plan 32.

## 5. Known limits recorded during verification

- `lib/ai/credentials.ts` imports `lib/crypto/seal.ts` rather than the guarded
  `lib/crypto/secrets.ts` so the pure helpers are importable by `node --test`;
  the client-import barrier is the `config/db` import (I.9 trap) instead of
  `server-only`. Clean fix recorded: split pure helpers into a DB-free module.
- `/api/mentor/chat` has no explicit `maxDuration`; added DB work is bounded to
  the credential read (plus a re-seal only after a rotation).
- Save does not set `model_last_verified_at`; the UI distinguishes "saved" from
  "tested".
- Schema headroom is 2 tables (18/20 used).
