# 32 — Mentor in-context entry ("Ask Lynx")

From a course chapter, a practice problem, or a DSA lesson, one click opens
`/mentor` with a sensible question pre-typed and the page's content attached as
context. The button only carries a short **ref** naming the content — never the
content itself — so a tampered URL or request body can choose _which_ content
is attached but cannot add instructions to the prompt.

Three properties shape every flow below:

- **Ref-only transport.** The URL carries `context=<ref>` and `prompt=<text>`;
  the chat POST carries `context=<ref>` again. The label shown in the chip and
  the text appended to the system prompt are both resolved on the server.
- **Degrade, never block.** A malformed, stale, or deleted ref resolves to
  `null` (plan D5): the prompt still pre-fills and the member lands in a working
  general chat. `MENTOR_ENABLED` is checked by the page, not baked into the
  entry button (D8).
- **Nothing auto-sends (D6).** BYOK means the member pays per request, so a
  click pre-fills the input and attaches the chip; only an explicit Send spends
  tokens.

---

## 1. Entry surfaces — click, URL, page resolve, chip

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant B as AskMentorButton - server safe Link
  participant P as Mentor page - server component
  participant A as Clerk auth
  participant M as lib/mentor-context.ts - pure
  participant R as resolveMentorContextLabel - server only
  participant C as MentorChat - client component

  Note over U,B: Three hosts share one button
  Note over U,B: Lesson header - ref kind lesson with courseId and chapterId - prompt Walk me through this chapter
  Note over U,B: Problem header - ref kind problem with key - prompt Help me approach this problem
  Note over U,B: DSA lesson header - ref kind dsa with moduleSlug and lessonSlug - prompt Explain this lesson with an example
  U->>B: click Ask Lynx
  B-->>U: Link navigates to /mentor with encoded context ref and prompt
  U->>P: GET /mentor?context=ref&prompt=text
  P->>A: auth - Clerk
  alt signed out
    A-->>P: userId null
    P-->>U: redirect /sign-in - query is dropped (plan D9)
  else signed in but MENTOR_ENABLED false
    P-->>U: coming-soon card - no chat mounted
  else signed in and enabled
    P->>P: await searchParams
    P->>M: sanitizeMentorPrompt(prompt) - strip controls - collapse whitespace - trim - cap 500
    M-->>P: prefilled prompt or empty
    P->>M: parseMentorContextRef(context)
    alt ref malformed, missing or over grammar caps
      M-->>P: null
      P->>C: initialPrompt only - entryContext null - no chip - no error
    else ref valid
      M-->>P: typed MentorContextRef
      P->>R: resolveMentorContextLabel(ref)
      alt content missing or renamed
        R-->>P: null
        P->>C: initialPrompt only - entryContext null - no chip - no error
      else content exists
        R-->>P: label and href
        P->>M: formatMentorContextRef(ref) - canonical ref
        M-->>P: canonical ref string
        P->>C: initialPrompt - entryContext ref label href
      end
    end
  end
  C->>C: input = initialPrompt - attachedContext = entryContext
  C-->>U: composer pre-filled - chip with resolved label - nothing sent
```

**Key files**: `components/mentor/AskMentorButton.tsx`,
`app/(routes)/learn/[courseId]/[chapterId]/page.tsx`,
`app/(routes)/problems/[slug]/_components/ProblemPane.tsx`,
`components/dsa/DsaLessonView.tsx`, `app/(routes)/mentor/page.tsx`,
`lib/mentor-context.ts`, `lib/mentor-context-data.ts`,
`lib/mentor-context-resolve.ts`.

**Step-by-step actions**

1. `AskMentorButton` renders a server-safe `Link` (no `"use client"`; it works
   inside both server and client parents) using `Button asChild`
   (`variant="outline"`, `size="sm"`, `h-8 text-xs gap-1.5`), a `Bot` icon and
   the label `"Ask Lynx"` hidden below `sm`. It builds
   `/mentor?context=${encodeURIComponent(contextRef)}&prompt=${encodeURIComponent(prompt)}`.
2. The three host surfaces pass these exact ref/prompt pairs:
   - Course chapter: `/learn/[courseId]/[chapterId]` header, before Previous —
     `lesson:${course.id}:${chapter.id}` / `"Walk me through this chapter."`
   - Problem workspace: `ProblemPane` header, before Mark solved —
     `problem:${problem.key}` / `"Help me approach this problem."`
   - DSA lesson: `DsaLessonView` header, beside the lesson meta —
     `dsa:${moduleSlug}:${lesson.slug}` / `"Explain this lesson with an example."`
3. Navigation reaches `app/(routes)/mentor/page.tsx`. `proxy.ts` requires auth
   for `/mentor`; the page calls `auth()` again and redirects signed-out
   visitors to `/sign-in` (the query string is lost — plan D9). If
   `MENTOR_ENABLED` is false, the page returns the coming-soon card before any
   chat or context resolution.
4. `await searchParams` gives `context` and `prompt`. `sanitizeMentorPrompt`:
   non-string → `""`; strips control characters except newline/tab; collapses
   whitespace runs to one space; trims; slices to `MENTOR_PROMPT_MAX_CHARS`
   (500). Angle brackets are kept — React renders the value as input text.
5. `parseMentorContextRef(context)` validates the ref grammar:
   - `lesson:<courseId>:<chapterId>` — exactly 3 parts; both positive canonical
     decimal ids (`String(id) === raw`, ≤ 9 digits). Rejects `0`, negative,
     `1.5`, `01`, `0x10`, extra parts.
   - `problem:<key>` — key is everything after the first colon joined back
     (so `problem:db:123` works); matches `/^[a-z0-9][a-z0-9:_-]*$/` and is
     ≤ 80 chars.
   - `dsa:<moduleSlug>:<lessonSlug>` — exactly 3 parts; both lowercase kebab
     slugs, ≤ 80 chars each.
   - Any newline or suffix fails the segment grammar instead of reaching the
     prompt. Invalid/empty → `null`.
6. With a valid ref, `resolveMentorContextLabel(ref)` (server-only via
   `lib/mentor-context-data.ts`) resolves the display label and page href without
   assembling prose:
   - `lesson` → `getCourseById` then `getChaptersByCourseId`; label
     `${course.title} — ${chapter.title}`, href `/learn/${courseId}/${chapterId}`.
   - `problem` → `resolveWorkspaceProblem(key)`; label `problem.title`, href
     `/problems/<id>` for `db:<id>` keys else `/problems/<key>`.
   - `dsa` → `getModule` + `getLesson` from the in-process DSA registry; label
     `${module.title} — ${lesson.title}`, href
     `/dsa/${moduleSlug}/lesson/${lessonSlug}`.
   - Missing course/chapter/problem/lesson/module → `null`.
7. The page recomputes the canonical ref with `formatMentorContextRef(ref)` and
   passes `initialPrompt={initialPrompt || undefined}` plus
   `entryContext={{ ref, label, href } | null}` to `MentorChat`.
8. `MentorChat` initializes `input` from `initialPrompt` and `attachedContext`
   from `entryContext`. It does **not** call `sendMessage` — prefill only.
9. If a ref was rejected or stale, the page passes `entryContext={null}`; the
   chat renders with the prompt pre-filled and no chip, no error screen, and no
   context attached.

---

## 2. Chat mount — GET context and BYOK gate

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  participant C as MentorChat - client
  participant G as GET /api/mentor/chat
  participant A as Clerk auth
  participant RL as rate_limits table
  participant U as users and enrollments
  participant DB as ai_credentials table

  C->>C: loading = true - spinner until GET settles
  C->>G: GET /api/mentor/chat
  G->>G: MENTOR_ENABLED check - false returns 503
  G->>A: auth
  alt signed out
    A-->>G: userId null
    G-->>C: 401 unauthorized
  else signed in
    G->>RL: enforceDbRateLimit mentor-chat-context - GET 10 per min
    alt over limit
      RL-->>C: 429 rate limited
    else allowed
      G->>U: getUserContext - SELECT user then enrollments and progress
      U-->>G: profile context or null
      alt user row missing
        G-->>C: 404 not found
      else user exists
        G->>DB: getCredentialMetadata - secret column never selected
        DB-->>G: credential metadata or null
        G-->>C: 200 context and empty history and hasAiCredential boolean
      end
    end
  end
  C->>C: store context and hasAiCredential - loading false
  alt hasAiCredential false
    C-->>C: render setup card linking /profile#ai-key - composer and chip hidden
  else hasAiCredential true or unknown
    C-->>C: render messages, composer and chip when attachedContext exists
  end
```

**Key files**: `app/(routes)/mentor/_components/MentorChat.tsx`,
`app/api/mentor/chat/route.ts`, `lib/mentor.ts`, `lib/ai/credentials.ts`,
`config/rate-limits.ts`, `lib/db-rate-limit.ts`.

**Step-by-step actions**

1. `MentorChat` mounts with `loading = true` and calls `GET /api/mentor/chat`
   (no-store style fetch). Until it settles the component shows a spinner.
2. Route wrapper `withRequestLog("GET /api/mentor/chat")`. If
   `MENTOR_ENABLED` is false → `503 { error: "Mentor is currently unavailable" }`.
3. `auth()` → no Clerk userId → `401` (`unauthorized()`).
4. `enforceDbRateLimit(userId, "mentor-chat-context", "/api/mentor/chat", "GET")`
   reads the `/api/mentor/chat` GET config (10/min) — over limit → `429`.
5. `getUserContext(userId)` loads the user, enrollments and course progress →
   no user row → `404` (`notFound("User")`).
6. `getCredentialMetadata(ctx.id)` checks for a stored key without selecting
   `secret`; a cleared row counts as no credential.
7. Response `200 { context, history: [], hasAiCredential }`. The client stores
   the profile context and boolean; a failed GET is swallowed so the chat still
   renders with defaults.
8. If `hasAiCredential === false`, the component renders the setup card linking
   `/profile#ai-key` instead of the composer; the context chip is intentionally
   not shown there. Otherwise the composer, quick actions, messages and chip (if
   attached) render.

---

## 3. Send — ref-only POST, server resolve, system prompt, stream

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant C as MentorChat - client
  participant P as POST /api/mentor/chat
  participant A as Clerk auth
  participant RL as rate_limits table
  participant DB as users and ai_credentials
  participant MK as master key ring and AES seal
  participant M as lib/mentor-context.ts - pure
  participant R as resolveMentorContext - server only
  participant L as lib/mentor.ts
  participant PR as Member AI provider

  U->>C: Send message or quick action or follow-up chip
  C->>C: append user message - clear input - streaming true
  C->>P: POST message and optional context ref only
  P->>P: MENTOR_ENABLED check - false returns 503
  P->>A: auth
  alt signed out
    A-->>P: userId null
    P-->>C: 401
  else signed in
    P->>RL: enforceDbRateLimit mentor-chat - POST 5 per min
    alt over limit
      RL-->>C: 429
    else allowed
      P->>P: parse JSON - bad JSON 400 - Zod MessageSchema
      Note over P: message 1 to 10000 chars - context optional max 200 chars
      P->>P: getUserContext - missing user 404
      P->>DB: loadCredential - select secret provider model key_version
      alt credential secret present
        P->>MK: openSecret secret keyVersion userId
        alt decrypt ok
          MK-->>P: plaintext key for this request only
          P->>DB: best-effort resealCredentialIfStale - failure only logged
        else ring unconfigured
          MK-->>P: MasterKeyConfigError - ring unusable
          P-->>C: 503 key storage not configured
        else version missing or decrypt failed
          MK-->>P: MasterKeyConfigError or SecretDecryptError
          P-->>C: 500 key unreadable - never leaks detail
        end
      end
      P->>P: resolveCredential user credential - no platform fallback
      alt no usable credential
        P-->>C: 412 error and code ai_key_required
        C->>C: hasAiCredential false - setup card shown
      else credential resolved
        P->>L: buildSystemPrompt user context
        L-->>P: base system prompt
        P->>M: parseMentorContextRef(body.context)
        alt ref valid
          M-->>P: typed ref
          P->>R: resolveMentorContext(ref)
          R->>R: load lesson or problem or DSA lesson
          R->>M: truncateMentorContext text - trim - cap 4000 with ellipsis
          M-->>R: capped text at most 4000 chars
          R-->>P: label href capped text or null
          alt resolved
            P->>P: systemPrompt + section Current Context + capped text
          else missing content
            P->>P: base system prompt unchanged - ref ignored
          end
        else invalid or absent ref
          M-->>P: null
          P->>P: base system prompt unchanged
        end
        P->>L: streamChatWithRetry provider baseUrl apiKey model messages
        L->>PR: POST chat completions - stream true - retry transient only
        PR-->>L: SSE token stream
        L-->>P: upstream reader
        loop each upstream chunk
          P->>P: feedSse decode deltas - encode mentor stream events
          P-->>C: token event via ReadableStream
          C->>C: append token to last assistant message
        end
        alt stream completes
          P-->>C: done event - close stream
        else upstream or transport error
          P->>P: map error to safe message - log warn
          P-->>C: error event then close
          C->>C: show error banner
        end
        C->>C: streaming false
      end
    end
  end
```

**Key files**: `app/(routes)/mentor/_components/MentorChat.tsx`,
`app/api/mentor/chat/route.ts`, `lib/mentor-context.ts`,
`lib/mentor-context-data.ts`, `lib/mentor-context-resolve.ts`,
`lib/mentor.ts`, `lib/ai/resolve.ts`, `lib/ai/openai-compatible.ts`,
`lib/ai/credentials.ts`, `lib/crypto/seal.ts`, `config/ai/keys.ts`,
`lib/mentor-stream.ts`.

**Step-by-step actions**

1. `sendMessage(msg)` ignores empty messages, an in-flight stream, or
   `hasAiCredential === false`. It appends the trimmed user message, clears the
   input, sets `streaming = true` and creates an `AbortController` for the fetch.
2. Body is `JSON.stringify({ message: msg.trim(), ...(attachedContext ? { context: attachedContext.ref } : {}) })`.
   Only the ref travels — never the label, href, or context text. A quick action
   or follow-up chip uses the same POST path and therefore keeps the attached
   ref until the member removes it or starts a new chat (plan D2).
3. Server `POST /api/mentor/chat`: `MENTOR_ENABLED` false → `503`; `auth()` no
   userId → `401`; `enforceDbRateLimit(userId, "mentor-chat", "/api/mentor/chat", "POST")`
   — 5/min → `429`.
4. Parse JSON — parse failure → `400` (`badJson()`). `MessageSchema.safeParse`
   requires `message` 1–10000 chars and optional `context` ≤ 200 chars
   (`MENTOR_CONTEXT_REF_MAX_CHARS`); failure → `400` (`validationError`).
5. `getUserContext(userId)` → missing user row → `404`.
6. `loadCredential(ctx.id)` selects the stored credential. If a `secret`
   exists, `openSecret(secret, keyVersion, ctx.id)` decrypts it with AES-256-GCM
   (userId as AAD) and builds the in-request credential. A stale master-key
   version triggers best-effort `resealCredentialIfStale`; re-seal failure only
   logs a warning. A missing roster/ring returns `503`; a version missing from a
   configured ring or a tag/AAD failure returns `500` with the actionable
   "delete and save again" message. No platform fallback exists (plan 32).
7. `resolveCredential(userCredential)` → no usable credential →
   `412 { error, code: "ai_key_required" }` before any context resolution or
   provider call. The client sets `hasAiCredential = false`, shows the error,
   and renders the setup card.
8. `buildSystemPrompt(ctx)` builds the base mentor prompt from the member's
   profile, skills, points and course progress. Then the route parses
   `parsed.data.context`:
   - Invalid or absent ref → `parseMentorContextRef` returns `null`; the base
     prompt is unchanged.
   - Valid ref → `resolveMentorContext(ref)` loads the content and builds its
     prose:
     - `lesson`: `Course: title`, `Chapter: title`, and
       `chapter.content.instructions`.
     - `problem`: `Problem: title`, `Difficulty: ...`, optional `Topics: ...`,
       and the statement (not editor code — plan D7).
     - `dsa`: lesson title plus every prose section (`scenario`, `concept`,
       `compare`, `recap` bullets); `code` and `visual` sections are skipped so
       starter/solution code cannot eat the budget.
   - `truncateMentorContext(text)` trims, and if over `MENTOR_CONTEXT_MAX_CHARS`
     (4,000) slices to `max - 1`, trims trailing space, and appends `…` — the
     result never exceeds 4,000 chars.
   - Stale/deleted content returns `null`; the base prompt is unchanged.
   - When resolved, the route appends `\n\n## Current Context\n<text>` to the
     system prompt. Only the server-resolved text enters the prompt.
9. The route builds `[{ role: "system", content: systemPromptWithContext }, { role: "user", content: message }]`
   and starts a `ReadableStream`. Inside it, `streamChatWithRetry` calls the
   member's provider via the OpenAI-compatible adapter with their decrypted key
   and configured model; transient transport/status failures retry inside the
   helper, deterministic ones fail on the first attempt.
10. The stream loop decodes upstream SSE chunks with `feedSse`, encodes each
    token as a mentor stream event (`encodeMentorEvent({ token })`), and sends
    `done: true` at completion. On error, it maps `AiUpstreamError` to a safe
    message, logs `{ providerId, code }`, and emits an `error` event before
    closing. Response headers: `Content-Type: text/event-stream`,
    `Cache-Control: no-cache`, `Connection: keep-alive`.
11. Client reads the stream via `ReadableStreamDefaultReader`, appends tokens
    to the last assistant message, shows an error banner when an `error` event
    or non-OK JSON error arrives, and clears `streaming` in `finally`. A
    `412 ai_key_required` response flips `hasAiCredential` to false.

---

## 4. Ref acceptance and truncation decision branch

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart TD
  A["1. Raw context param or POST field"] --> B{"2. Is it a string within the 200 char ref cap"}
  B -- no --> X["3. Reject and return null"]
  B -- yes --> C{"4. Split on colon and inspect kind"}
  C -- lesson --> D["5. Exactly 3 parts and both ids are canonical positive integers up to 9 digits"]
  C -- problem --> E["6. Key joins tail parts - lowercase key grammar - max 80 chars"]
  C -- dsa --> F["7. Exactly 3 parts - both lowercase kebab slugs - max 80 chars each"]
  C -- other --> X
  D -- no --> X
  E -- no --> X
  F -- no --> X
  D -- yes --> G["8. Valid typed ref"]
  E -- yes --> G
  F -- yes --> G
  G --> H{"9. Does the content still exist on the server"}
  H -- no --> Y["10. Stale ref resolves to null - ignored - no error screen"]
  H -- yes --> I["11. Build context text - lesson instructions or problem statement or DSA prose sections"]
  I --> J{"12. Is text longer than 4000 chars"}
  J -- no --> K["13. Trimmed text at most 4000 chars"]
  J -- yes --> L["14. Slice to 3999 - trim end - append ellipsis marker"]
  L --> K
  K --> M["15. Append section Current Context to base system prompt"]
  X --> N["16. Prompt only - general chat - no chip"]
  Y --> N
```

**Key files**: `lib/mentor-context.ts`, `lib/mentor-context-resolve.ts`,
`tests/mentor-context.test.ts`, `tests/mentor-context-data.test.ts`,
`tests/mentor-context-route.test.ts`.

**Step-by-step actions**

1. The ref cap is enforced in the route's Zod schema (`context` max 200 chars,
   in addition to the parser's per-segment caps); the parser itself rejects
   non-strings and empty strings, then splits on `":"`.
2. `lesson` requires exactly 3 parts. Each id goes through `parsePositiveInt`
   plus a 9-digit upper bound and the canonical round-trip check
   (`String(id) === raw`), rejecting leading zeros, whitespace, scientific
   notation, hex, zero and negatives.
3. `problem` joins all parts after the first colon back into one key, then
   checks `/^[a-z0-9][a-z0-9:_-]*$/` and ≤ 80 chars (this is what allows
   `problem:db:123`).
4. `dsa` requires exactly 3 parts; module and lesson slugs each match
   `/^[a-z0-9][a-z0-9-]*$/` and ≤ 80 chars.
5. Any rejected ref returns `null`; callers treat that as "no context" — the
   prompt still pre-fills, the page passes `entryContext={null}`, the route
   keeps the base prompt and the chat works normally.
6. A valid ref is resolved against real data server-side. Missing content also
   returns `null` and is ignored (plan D5).
7. The text is trimmed and capped at 4,000 chars via `truncateMentorContext`
   (marker included in the cap). The resolver never returns uncapped prose; a
   label-only caller (`resolveMentorContextLabel`) skips prose assembly entirely.
8. When resolved, the route appends `## Current Context` plus the capped text to
   the system prompt; otherwise the system prompt is unchanged.

---

## 5. Chip, follow-ups, removal, and new chat

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant C as MentorChat - client
  participant P as POST /api/mentor/chat

  Note over U,C: attachedContext starts from the page resolved entryContext
  C-->>U: chip above composer - BookOpen icon - label - X button
  U->>C: click X remove attached context
  C->>C: attachedContext = null
  C-->>U: chip disappears - next send sends no context field
  U->>C: send follow-up follow-up chip
  C->>P: POST message and context ref while attachedContext exists
  P-->>C: streamed answer using the same attached context
  U->>C: click New Chat
  C->>C: messages empty - error clear - input empty - attachedContext null
  C-->>U: fresh chat with no chip
```

**Key files**: `app/(routes)/mentor/_components/MentorChat.tsx`,
`tests/mentor-context-ui.test.ts`.

**Step-by-step actions**

1. When `entryContext` was resolved, `MentorChat` shows a chip directly above
   the composer: rounded border, `BookOpen` icon, truncated resolved label, and
   an `X` button with `aria-label="Remove attached context"`.
2. Clicking `X` sets `attachedContext` to `null`; the next send omits the
   `context` field and the answer is general.
3. Follow-up chips (`"Can you give me an example?"`, `"Tell me more about this"`,
   `"What should I practice?"`) call `sendMessage` with no argument override for
   context; the existing `attachedContext` stays in the POST body, so the ref is
   sent on every turn while the chip is attached (plan D2). The same applies to
   quick actions and typed messages.
4. `sendMessage` has `attachedContext` in its `useCallback` dependencies, so
   attaching/removing context updates the request body.
5. `newChat()` clears `messages`, `error`, `input` and `attachedContext`, then
   focuses the input. The chip disappears; subsequent turns are general.
6. If the GET returned `hasAiCredential === false`, the setup card replaces the
   composer and the chip is not rendered.

---

## Data flow

- **Entry** — `AskMentorButton` encodes a ref and prompt into `/mentor` query
  params; the mentor page validates the ref, sanitizes the prompt, resolves only
  the display label server-side, and mounts `MentorChat` with pre-filled input
  and chip state (no auto-send).
- **Mount** — `GET /api/mentor/chat` authenticates, rate-limits, loads the
  member profile context and credential metadata (never `secret`), and tells the
  client whether to show the setup card or the composer.
- **Send** — `POST /api/mentor/chat` accepts `message` plus an optional ref,
  decrypts the member's AI key for that request, resolves the ref to capped
  context text server-side, and appends `## Current Context` to the system
  prompt.
- **Stream** — the route streams tokens from the member's provider through its
  own SSE event encoder; the client appends tokens, shows mapped errors, and
  keeps the chip attached across follow-up turns until removed or cleared.
- **Failure degradation** — bad/stale refs, missing content and oversized text
  never fail the request: the ref is ignored or truncated and the chat remains
  usable; auth, flag, rate-limit, credential and provider failures use explicit
  status codes.

## Assumptions

- Derived from the shipped code and the task's unit/structural tests. The
  signed-in browser matrix (chip visibility, click-through, Back, send against
  a real saved provider key, X removal, New Chat, dark mode and 375/1440 px) is
  still owed to a human; this diagram does not claim that manual pass.
