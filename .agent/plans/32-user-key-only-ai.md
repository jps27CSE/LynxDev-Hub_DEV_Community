# User-key-only AI (no platform AI key) Implementation Plan

> **For agentic workers:** execute task-by-task, leaving all changes
> **uncommitted** for the human verification gate (repo rule overrides any
> skill step that says to commit). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Remove the platform `MISTRAL_API_KEY` fallback so every AI feature
uses only the member's own saved provider key, and a member without one gets a
clear "add your key in Profile" state instead of a silent platform-charged
request.

**Architecture:** The credential resolver becomes user-only (`ResolvedCredential
| null`), the mentor route rejects a request without a resolved credential
before opening the SSE stream, and the mentor page reads a `hasAiCredential`
flag from its existing GET endpoint to show a setup card. All "platform default"
copy, the unused `callMistral`, and env references are removed. Deleting a key
also now genuinely reports "no credential" on reload (metadata query filters
`secret IS NOT NULL`).

**Tech Stack:** Next.js 16 route handler, React 19 client component, Drizzle +
TiDB, node:test via tsx.

**Spec:** the design below (approved 2026-12-16), amending
`.agent/plans/31-user-ai-keys.md` D8.

## Design (approved)

Your `MISTRAL_API_KEY` is going away; no code path may read it or fall back to
it. A member's saved key is the only credential AI calls use. If none is saved,
the mentor endpoint returns a non-OK JSON error with code `ai_key_required`
(status 412) and the mentor page shows a setup card linking to `/profile#ai-key`
instead of the composer. Removing a saved key pauses AI features until another
key is added. The log/UI never echoes key material.

**Approaches considered:** (1) keep a platform fallback behind a flag — rejected,
the user is deleting the key and wants no platform spend; (2) resolve to null
and let each route handle it — chosen, pure and keeps route policy local;
(3) throw a custom error from the resolver — rejected, exceptions as control
flow obscure the normal "no key yet" state. Small change: one plan, no separate
spec file.

## Global Constraints

- No `MISTRAL_API_KEY` read anywhere in runtime code (`app/`, `lib/`, `config/`
  excluding seed lesson prose).
- Plaintext keys never leave the server; no key material in logs or responses.
- `tests/` stays database-free; source-shape assertions are allowed where the
  behaviour lives in route handlers.
- Do not resolve an unknown provider to the default provider with a user key
  (would send a secret to the wrong vendor).
- Leave changes uncommitted; report manual verification steps.

## Review Focus

- Deleting a key then reloading must show "no saved key" (the row stays with
  `secret = NULL`; metadata must not treat it as active).
- Mentor page with no saved key must not let quick-action chips send a request
  or bypass the setup card.
- A member with a saved key must still stream normally, including the existing
  invalid-key message now free of "platform default" wording.
- Non-OK mentor responses must show the server's message, not raw JSON.
- `callMistral` removal must not leave unused imports or break
  `streamChatWithRetry` exports.

---

### Task 1: User-only resolver, remove dead platform helper and `callMistral`

**Files:**
- Modify: `lib/ai/resolve.ts`
- Modify: `lib/mentor.ts`
- Test: `tests/ai-resolve.test.ts`

**Interfaces:**
- Produces: `resolveCredential(user: UserCredentialInput | null): ResolvedCredential | null`
- `ResolvedCredential` drops `source`; keeps `provider`, `providerId`, `model`,
  `apiKey`.
- Removes `platformCredential`.

- [x] **Step 1: Rewrite `tests/ai-resolve.test.ts`** to assert:
  - usable user credential returns `{ provider, providerId, model, apiKey }`
    (no `source` property), trims model/key outer whitespace, preserves interior
    key chars;
  - `resolveCredential(null)` → `null`; blank/whitespace key → `null`; blank
    model → `null`; unknown provider id cast as id → `null` (never returns the
    default provider);
  - source gate: `lib/ai/resolve.ts`, `lib/mentor.ts`, and
    `app/api/mentor/chat/route.ts` contain neither `MISTRAL_API_KEY` nor
    `platformCredential`, and `lib/mentor.ts` does not export `callMistral`.
- [x] **Step 2: Run `node --import tsx --test tests/ai-resolve.test.ts`** — fails
  against the old signature/fallback.
- [x] **Step 3: Implement** user-only resolver; delete `platformCredential`,
  `DEFAULT_PLATFORM_MODEL`, the platform param, and the `source` field. Delete
  `callMistral` and now-unused imports in `lib/mentor.ts` (`getAiProvider`,
  `DEFAULT_MAX_TOKENS`, `DEFAULT_TEMPERATURE` if unused).
- [x] **Step 4: Run test** → pass.

### Task 2: Credential metadata excludes cleared rows + copy fixes

**Files:**
- Modify: `lib/ai/credentials.ts`
- Modify: `lib/ai/openai-compatible.ts`
- Test: `tests/ai-credentials.test.ts` (source gate + copy assertions if
  appropriate)

**Interfaces:**
- `getCredentialMetadata(userId)` returns `null` when the row's `secret` is
  `NULL` (filter `isNotNull(aiCredentials.secret)` in the WHERE).
- `saveCredential` blank-key error: `"Enter an API key. To stop using AI
  features, remove the saved key instead."`
- `aiErrorMessage("invalid-key")`: `"Your AI provider rejected the API key.
  Replace it in your profile with a valid key."`

- [x] **Step 1:** Add failing source-gate assertion that
  `getCredentialMetadata`'s query filters `isNotNull(aiCredentials.secret)`, and
  assert `aiErrorMessage("invalid-key")` does not mention "platform default".
- [x] **Step 2:** Run the targeted tests → fail.
- [x] **Step 3:** Implement the filter and copy updates; update stale comments
  mentioning platform fallback/D8.
- [x] **Step 4:** Run `tests/ai-credentials.test.ts` and
  `tests/ai-openai-compatible.test.ts` → pass.

### Task 3: Mentor route enforces a saved key and reports status

**Files:**
- Modify: `app/api/mentor/chat/route.ts`

**Interfaces:**
- `GET` response adds `hasAiCredential: boolean` (from
  `getCredentialMetadata(ctx.id) !== null`).
- `POST`: after loading/opening credential, `resolveCredential(userCredential)`;
  `null` → `NextResponse.json({ error: "Add your own AI key in Profile to use
  the AI mentor.", code: "ai_key_required" }, { status: 412 })` before building
  the stream. Remove `MISTRAL_API_KEY`; invalid-key branch uses
  `aiErrorMessage(err.code)`; stream failure log carries `providerId`, `code`
  (no `source`).

- [x] **Step 1:** Add route source-gate assertions in `tests/ai-resolve.test.ts`
  (or credential route tests): route never reads `MISTRAL_API_KEY`, returns
  status `412`, includes `code: "ai_key_required"`, and GET includes
  `hasAiCredential`.
- [x] **Step 2:** Run targeted test → fail.
- [x] **Step 3:** Implement route changes.
- [x] **Step 4:** Run targeted test + `npm run typecheck` → pass.

### Task 4: Mentor + profile UI for key-required state and copy

**Files:**
- Modify: `app/(routes)/mentor/_components/MentorChat.tsx`
- Modify: `app/(routes)/mentor/page.tsx`
- Modify: `app/(routes)/profile/_components/AiKeySection.tsx`

**Interfaces / behaviour:**
- `MentorChat` tracks `hasAiCredential` from GET (`null` until loaded; treat
  `false` as no key). If `false`: render a setup card ("Add your AI key to start
  chatting" + explanation + link to `/profile#ai-key`) in place of the composer
  and prevent `sendMessage` from firing (including quick-action chips/Enter).
- Non-OK POST parses JSON and displays `error` text directly (no `"Failed:
  {json}"`); if `code === "ai_key_required"`, set `hasAiCredential(false)`.
- Top bar copy: "Powered by your configured AI model". `mentor/page.tsx`
  description/drop Mistral mention.
- `AiKeySection`: add `id="ai-key"` on `<section>`; copy changes: header says a
  key is required for AI features; no-saved state says no key saved / add one to
  use AI features; delete confirm and success say AI features stop until a new
  key is added.

- [x] **Step 1:** Apply UI changes; run `npm run typecheck` and `npm run build`
  (client/server boundary + JSX).
- [x] **Step 2:** Confirm no remaining "platform default" string in `app/` or
  `lib/`.

### Task 5: Docs, env example, diagram, tracker

**Files:**
- Modify: `.env.example`
- Modify: `.agent/plans/31-user-ai-keys.md` (note D8 superseded by plan 32)
- Modify: `diagrams/31-user-ai-keys.md` (no platform fallback; no-key error and
  mentor setup state)
- Modify: `.agent/feature-tracker.md` (record plan 32 outcome)

- [x] **Step 1:** Update `.env.example` comments (master key required for AI
  features; no platform AI key fallback).
- [x] **Step 2:** Update plan 31 D8/acceptance note + diagram flows + tracker.
- [x] **Step 3:** Run full gates: `npm test`, `npm run typecheck`,
  `npm run check:migrations`, `npm run build` without `AI_KEYS_MASTER_KEY` and
  without `MISTRAL_API_KEY`. Record counts in tracker.

## Self-review notes

- Plan 31 Task 10 changes (re-seal, diagram, tracker) remain uncommitted from
  the prior step; this plan's changes join them for the same manual test.
- Manual browser check still needed for signed-in mentor with and without a
  saved key, profile delete + reload, and dark/responsive.

## Verification record (2026-12-16)

All changes uncommitted on `feature/user-ai-keys`, joining the Task 10 re-seal
work for the same manual test.

- `npm test`: **1310 pass / 0 fail / 202 suites** (was 1302; +8: `ai-resolve`
  12 → 14, `ai-credentials` +1 net, `ai-openai-compatible` +1,
  `tests/user-key-only-ui.test.ts` +6 source gates).
- `npm run typecheck`: clean.
- `npm run check:migrations`: `OK — schema matches drizzle/`.
- `npm run format:check`: clean (prettier applied to plan/diagram/README).
- `npm run build` with `AI_KEYS_MASTER_KEY=` and `MISTRAL_API_KEY=` empty:
  exit 0; route table unchanged; `grep -r MISTRAL_API_KEY .next/server` empty.
- Mutations observed red and restored byte-identically with `cmp`:
  mentor route `status: 412` → `400` (1 failure in `ai-resolve`); removing
  `isNotNull(aiCredentials.secret)` from `getCredentialMetadata` (1 failure in
  `ai-credentials`).
- Source gates: `lib/ai/resolve.ts`, `lib/mentor.ts`, and
  `app/api/mentor/chat/route.ts` contain no `MISTRAL_API_KEY` or
  `platformCredential`; `callMistral` no longer exported; no "platform default"
  in runtime UI copy.
- Not covered by tests: signed-in browser behaviour (setup card render, composer
  hidden, quick-action chips inert, profile anchor scroll, dark/responsive).
