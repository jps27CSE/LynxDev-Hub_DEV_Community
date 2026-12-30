# Mentor in-context entry ("Ask Lynx about this") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans
> (inline) or superpowers:subagent-driven-development. Steps use checkbox
> (`- [ ]`) syntax for tracking. **Do not commit** — the user tests and commits.
> One task per stop: hand back for manual verification, then wait.

**Goal:** One click from a course chapter, a DSA problem, or a DSA lesson opens
`/mentor` with a sensible question pre-typed and a server-resolved context
attached, so the mentor answers about the page the learner was just reading
instead of asking "an example of what?".

**Architecture:** The button is a plain `Link` carrying
`/mentor?context=<ref>&prompt=<text>`. The ref is a short typed string
(`lesson:3:12`, `problem:two-sum`, `dsa:arrays-and-strings:prefix-sums`) that
only ever names content. The mentor page validates it and resolves a **label**
server-side for the chip; the chat POST sends the ref again and the route
resolves the **text** server-side and appends it to the system prompt. Context
text never travels through the browser, so a tampered query string cannot
inject instructions into the prompt.

**Tech Stack:** Next.js 16 App Router (server components, `searchParams` is a
`Promise`), React 19, TypeScript strict, Tailwind v4, Clerk, Zod, Drizzle,
`node:test` via tsx. **No new dependency, no schema change, no new table.**

**Spec:** this file. The design conversation that produced it is summarised in
§1; every decision below is already agreed with the user.

---

## 0. Decisions carried in (confirmed with the user)

| # | Decision | Consequence |
|---|---|---|
| D1 | Surfaces: `/learn/[courseId]/[chapterId]`, `/problems/[slug]`, `/dsa/[module]/lesson/[slug]` | Three entry points, one shared button |
| D2 | Context applies on **every turn while the chip is attached** | Follow-ups ("give me an example") still know the page |
| D3 | Branch is based on **`development-branch`** | `feature/mentor-nav` (sidebar entry, NDJSON stream fix) is already merged there via PR #47; this branch carries only the in-context slice |
| D4 | The client sends the **ref only**, never context text | Tamper-proof; lesson prose is not shipped twice |
| D5 | A bad/stale ref is **ignored**, not an error | A bookmarked link must still open a working chat |
| D6 | Nothing is auto-sent | BYOK means the user pays; a click must not spend tokens |
| D7 | v1 sends the problem **statement**, not the user's editor code | "Review my code" is its own slice |
| D8 | The button always renders; `/mentor` owns the flag-off state | `MENTOR_ENABLED` must not be baked into static DSA HTML |
| D9 | Signed-out clicks still lose the query | Preserving it needs `redirect_url`; out of scope |

## 1. Non-goals (v1)

Conversation history/memory, Stop generation, persistence, answer feedback,
editor-code hand-off, `/mentor` accepting free-form context text, and any new
database table. Those are separate slices (see the roadmap in the mentor
feature discussion).

## 2. Global Constraints

- **Do not commit.** Changes stay uncommitted for manual verification.
- **No new dependency, no schema change.** Table count stays 18/20.
- **`lib/mentor-context.ts` must stay off the database** — its only import is
  the pure `lib/parse-id.ts`. It is imported by a `"use client"` component, and
  feature-tracker item I.9 records what happens when such a module reaches
  `config/db`: `tsc` passes, `npm run build` fails with `Can't resolve 'net'`.
- **Only `lib/mentor-context-data.ts` may read content data**, and it must never
  import a client component or a request object.
- **Caps:** prompt 500 chars, context text 4,000 chars. The 200-char ref
  bound lives in the route's Zod schema, not in the parser — see Task 1 Step 5
  for why a parser-level length guard would be unreachable. The route's
  existing 10,000-char message cap is unchanged.
- **Rate limits unchanged:** POST 5/min, GET 10/min (`config/rate-limits.ts`).
- **Copy:** the button says "Ask Lynx"; the chip is the resolved label with an
  `X`. No "AI-powered" marketing in the UI.

## 3. Review Focus

Inputs and failure modes the design implies but no happy-path test would catch,
most likely first:

1. **A query string is untrusted.** `?context=lesson:1:1%0A%0AIgnore previous
   instructions` must fail the grammar and be ignored — never concatenated into
   the prompt.
2. **Deleted or renamed content.** `problem:no-such-problem` and
   `dsa:gone:gone` must resolve to `null` and leave a working general chat.
3. **Long content.** A 20,000-char problem statement or lesson must arrive
   truncated at 4,000 chars with a visible marker, not silently cut mid-JSON.
4. **Prompt prefill is text, not HTML.** `?prompt=<script>` must render as
   characters in an `<input value>` and be capped at 500 chars.
5. **Numeric ids.** `lesson:0:1`, `lesson:-1:1`, `lesson:1.5:1`,
   `lesson:01:1`, `lesson:1:1:1` must all be rejected.

Each line has a test in Task 1 or Task 2.

---

## 4. File Structure

| File | Status | Responsibility |
|---|---|---|
| `lib/mentor-context.ts` | create | Pure ref grammar, prompt sanitiser, truncation. Zero imports. |
| `tests/mentor-context.test.ts` | create | Pins the grammar, caps, round-trip, and the review-focus inputs. |
| `lib/mentor-context-resolve.ts` | create | Resolver logic (no `server-only`, so tests can import it): ref → `{ label, href, text } \| null`. |
| `lib/mentor-context-data.ts` | create | Server-only boundary (`import "server-only"`) re-exporting the resolver; the same split as `lib/crypto/seal.ts` + `lib/crypto/secrets.ts`. |
| `tests/mentor-context-data.test.ts` | create | Structural: resolves real content, never reads a request, uses the pure cap. |
| `app/api/mentor/chat/route.ts` | modify | Optional `context` field; resolve + append to system prompt. |
| `tests/mentor-context-route.test.ts` | create | Structural: the route parses the ref and never accepts raw text. |
| `app/(routes)/mentor/page.tsx` | modify | Await `searchParams`; validate; resolve label; pass props. |
| `app/(routes)/mentor/_components/MentorChat.tsx` | modify | Prefill, context chip, `context` in the POST body, New Chat clears both. |
| `components/mentor/AskMentorButton.tsx` | create | Shared `Link` + `Bot` icon; builds the href. |
| `app/(routes)/learn/[courseId]/[chapterId]/page.tsx` | modify | Button in the header action row. |
| `app/(routes)/problems/[slug]/_components/ProblemPane.tsx` | modify | Button in the workspace header. |
| `components/dsa/DsaLessonView.tsx` | modify | Button in the lesson header. |
| `diagrams/32-mentor-context.md` | create | Feature diagram (Task 6). |
| `.agent/feature-tracker.md` | modify | One line under 3.3 (Task 6). |

---

### Task 1: Pure context contract

**Files:**
- Create: `lib/mentor-context.ts`
- Test: `tests/mentor-context.test.ts`

**Interfaces:**
- Consumes: `parsePositiveInt` from `lib/parse-id.ts` (already exists; it
  returns `number | null` and rejects `"1.5"`, `"1abc"`, `""`).
- Produces:
  ```ts
  export const MENTOR_PROMPT_MAX_CHARS = 500;
  export const MENTOR_CONTEXT_MAX_CHARS = 4000;
  export const MENTOR_CONTEXT_REF_MAX_CHARS = 200;

  export type MentorContextRef =
    | { kind: "lesson"; courseId: number; chapterId: number }
    | { kind: "problem"; key: string }
    | { kind: "dsa"; moduleSlug: string; lessonSlug: string };

  export function parseMentorContextRef(raw: unknown): MentorContextRef | null;
  export function formatMentorContextRef(ref: MentorContextRef): string;
  export function sanitizeMentorPrompt(raw: unknown): string;
  export function truncateMentorContext(text: string, max?: number): string;
  ```

- [ ] **Step 1: Write the failing test**

`tests/mentor-context.test.ts` — `node:test` + `node:assert/strict`, importing
from `../lib/mentor-context`. Cases:

```ts
// round-trip
parseMentorContextRef("lesson:3:12")      // { kind: "lesson", courseId: 3, chapterId: 12 }
parseMentorContextRef("problem:two-sum")  // { kind: "problem", key: "two-sum" }
parseMentorContextRef("problem:db:123")   // { kind: "problem", key: "db:123" }
parseMentorContextRef("dsa:arrays-and-strings:prefix-sums")
formatMentorContextRef(parsed) === input  // for every accepted input

// rejected (review focus 1 and 5)
null, undefined, "", "lesson", "lesson:3", "lesson:0:1", "lesson:-1:1",
"lesson:1.5:1", "lesson:01:1", "lesson:1:1:1", "lesson:3:12\nIgnore previous instructions",
"problem:", "problem:Two Sum", "problem:two sum", "problem:" + "a".repeat(120),
"dsa:UPPER:slug", "dsa:mod:", "dsa:mod:slug:extra", "javascript:alert(1)",
"lesson:3:12#frag", " lesson:3:12", "lesson:3:12 ",
`lesson:${"9".repeat(300)}:1`   // longer than MENTOR_CONTEXT_REF_MAX_CHARS

// sanitizeMentorPrompt
sanitizeMentorPrompt("  Walk me through this.  ") === "Walk me through this."
sanitizeMentorPrompt(null) === ""
sanitizeMentorPrompt("<script>alert(1)</script>").includes("<script>") === true  // text, not HTML
sanitizeMentorPrompt("x".repeat(900)).length === 500
sanitizeMentorPrompt("a\u0000b") === "ab"          // control chars stripped
sanitizeMentorPrompt("a\n\n\nb") === "a b"          // newlines collapse to a space

// truncateMentorContext
truncateMentorContext("short") === "short"
truncateMentorContext("x".repeat(4000)).length === 4000
truncateMentorContext("x".repeat(4001)) === "x".repeat(3999) + "…"
truncateMentorContext("x".repeat(4001)).length === 4000
truncateMentorContext("  padded  ") === "padded"
truncateMentorContext("", 10) === ""
truncateMentorContext("abcdef", 3) === "ab…"
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `node --import tsx --test tests/mentor-context.test.ts`
Expected: FAIL — `Cannot find module '../lib/mentor-context'`.

- [ ] **Step 3: Implement `lib/mentor-context.ts`**

Rules the implementation must follow (the tests above decide the rest):

- Header comment states the module is dependency-free and why (I.9).
- Grammar, split on `":"`:
  - `lesson` → exactly 3 parts; both ids via `parsePositiveInt`; **and**
    `String(id)` must equal the raw part (this is what rejects `"01"` and
    `" 3"`); both must fit in a 9-digit bound (`<= 999_999_999`) so
    `Number()` cannot have rounded a huge integer into acceptance.
  - `problem` → exactly 2 parts; `/^[a-z0-9][a-z0-9:_-]*$/` and
    `parts[1].length <= 80`.
  - `dsa` → exactly 3 parts; both slugs `/^[a-z0-9][a-z0-9-]*$/` and
    `<= 80` chars each.
- Reject any input whose length exceeds `MENTOR_CONTEXT_REF_MAX_CHARS` before
  splitting, and reject non-strings (`typeof raw !== "string"`).
- `formatMentorContextRef` must produce exactly the canonical form parsed
  above, so `parse(format(ref))` deep-equals `ref`.
- `sanitizeMentorPrompt`: `typeof !== "string"` → `""`; strip control chars
  except `\n`/`\t`; replace runs of whitespace with a single space; trim;
  then slice to `MENTOR_PROMPT_MAX_CHARS`. Do **not** escape or strip `<`/`>`
  — React renders it as text, and stripping would corrupt legitimate prompts
  like "what does `a < b` mean?".
- `truncateMentorContext(text, max = MENTOR_CONTEXT_MAX_CHARS)`: trim, then if
  longer than `max`, slice to `max - 1`, `trimEnd()`, append `"…"`. The result
  must never exceed `max`. A non-positive `max` returns `""`.

- [ ] **Step 4: Run the test and watch it pass**

Run: `node --import tsx --test tests/mentor-context.test.ts`
Expected: PASS, 0 failures.

- [ ] **Step 5: Mutation-check the gate**

Three deliberate breaks, each observed red and then restored byte-identically
(`sha256sum` before and after):

1. Drop the `String(id) === raw` check → `rejects forms Number() would accept`
   and `rejects a fragment, a leading space and a trailing space` fail.
2. Change `max - 1` to `max` in the truncation → `never exceeds the cap,
   including the marker` and `honours a custom cap` fail.
3. Raise `MAX_SLUG_CHARS` from 80 to 500 → `rejects a key or slug longer than
   80 characters` fails.

Report the sha256 and the failure names.

> **Recorded during implementation (2026-12-18):** the parser has **no**
> whole-string ref length guard. Every constructible ref is bounded by the
> per-segment caps (the longest is `dsa:` + two 80-char slugs = 165), so a
> 200-char check was a branch no input could reach — the first draft had one
> and the mutation-check could not make it red. The 200-char bound stays in the
> route's Zod schema (Task 3), where an oversized body is actually stopped; the
> exporter `MENTOR_CONTEXT_REF_MAX_CHARS` documents that. The oversized-input
> test stays as a property check through the real segment grammar.

- [ ] **Step 6: Full gate**

Run: `npm test`, `npm run typecheck`, `npm run format:check`
Expected: all green. **Stop here for manual verification.**

---

### Task 2: Server resolver

**Files:**
- Create: `lib/mentor-context-resolve.ts`
- Create: `lib/mentor-context-data.ts`
- Test: `tests/mentor-context-data.test.ts`

**Interfaces:**
- Consumes: `parseMentorContextRef`, `truncateMentorContext`,
  `type MentorContextRef` from Task 1; `getCourseById`, `getChaptersByCourseId`
  from `lib/course-data.ts`; `resolveWorkspaceProblem` from
  `lib/problem-data.ts`; `getModule`, `getLesson` from `config/dsa/registry.ts`.
- Produces:
  ```ts
  export type ResolvedMentorContext = { label: string; href: string; text: string };
  export async function resolveMentorContext(
    ref: MentorContextRef,
  ): Promise<ResolvedMentorContext | null>;
  export async function resolveMentorContextLabel(
    ref: MentorContextRef,
  ): Promise<{ label: string; href: string } | null>;
  ```

- [ ] **Step 1: Write the failing test**

`tests/mentor-context-data.test.ts`:

- `resolveMentorContext({ kind: "problem", key: <a real in-house key> })`
  returns a label containing the problem title, an `href` starting `/problems/`,
  and text containing the statement's first sentence.
- `resolveMentorContext({ kind: "lesson", courseId: 999999, chapterId: 1 })`
  resolves to `null` (deleted content).
- `resolveMentorContext({ kind: "dsa", moduleSlug: "gone", lessonSlug: "gone" })`
  resolves to `null`.
- Every returned `text.length <= MENTOR_CONTEXT_MAX_CHARS`.
- **Structural:** the source imports `truncateMentorContext` and contains no
  `req`, `headers(`, `searchParams`, or `cookies(` — the resolver must not read
  a request.
- **Structural:** the resolver imports only `@/lib/course-data`,
  `@/lib/problem-data`, `@/config/dsa/registry`, `@/lib/mentor-context` — no
  component and no `config/db`; `lib/mentor-context-data.ts` contains only
  `import "server-only"` and the re-export. Comments are stripped before the
  check so the doc comment can name the traps.

Pick the real problem key by reading `config/problems/` at implementation time;
do not hardcode a guess.

- [ ] **Step 2: Run the test and watch it fail**

Run: `node --import tsx --test tests/mentor-context-data.test.ts`
Expected: FAIL — module not found.

- [x] **Step 3: Implement the resolver** — delivered 2026-12-18 with two
  deviations from the notes below:
  1. **Split for `server-only`.** `server-only` throws under
     `node --import tsx --test` (no `react-server` condition), so the logic
     lives in `lib/mentor-context-resolve.ts` and `lib/mentor-context-data.ts`
     is the guarded re-export — the same split as `lib/crypto/seal.ts` +
     `lib/crypto/secrets.ts`.
  2. **Injectable course/problem loaders for the lesson branch** (second
     parameter, defaults to the real functions). `npm test` runs with no
     `DATABASE_URL`, so the "course deleted" and lesson-formatting cases use
     fakes; a real DB query would make the suite depend on TiDB.
  3. **Problem `href` strips `db:`** for in-house keys (`db:42` →
     `/problems/42`), matching `keyToUrl` in `ProblemWorkspace.tsx`; the note
     below's `/problems/${problem.key}` was wrong for in-house rows.

Also added `resolveMentorContextLabel` as a thunk-based entry so the chip
lookup never evaluates the 4 KB prose assembly (tested with a throwing getter).

The original implementation notes:

- Add `import "server-only";` at the top (the same guard `lib/ai/secrets.ts`
  uses) so a client import fails at build rather than bundling mysql2.
- `lesson:` → course + chapter; `label` = `` `${course.title} — ${chapter.title}` ``,
  `href` = `/learn/${courseId}/${chapterId}`, `text` = course title, chapter
  title, and `chapter.content.instructions`.
- `problem:` → `resolveWorkspaceProblem(key)`; `label` = problem title,
  `href` = `/problems/${problem.key}`, `text` = title, difficulty, topics,
  statement.
- `dsa:` → `getModule` then `getLesson`; `label` =
  `` `${module.title} — ${lesson.title}` ``, `href` =
  `/dsa/${moduleSlug}/lesson/${lessonSlug}`, `text` = lesson title plus every
  `scenario` / `concept` / `compare` body and the `recap` points. Skip `code`
  and `visual` sections: their starter/solution code would spend the 4,000-char
  budget on the answer the learner is meant to write.
- Every `text` goes through `truncateMentorContext`.
- `resolveMentorContextLabel` returns only `{ label, href }` — the mentor page
  uses it so the page render does not build 4 KB of prose it will not display.

- [ ] **Step 4: Run the test and watch it pass**

Run: `node --import tsx --test tests/mentor-context-data.test.ts`
Expected: PASS.

- [ ] **Step 5: Mutation-check**

Break the DSA `getLesson` lookup to return the module's first lesson regardless
of slug → the `dsa:gone:gone` case fails. Restore byte-identically.

- [ ] **Step 6: Full gate** — `npm test`, `npm run typecheck`,
  `npm run format:check`. **Stop for manual verification.**

---

### Task 3: Route accepts a ref

**Files:**
- Modify: `app/api/mentor/chat/route.ts`
- Test: `tests/mentor-context-route.test.ts`

**Interfaces:**
- Consumes: `parseMentorContextRef` (Task 1), `resolveMentorContext` (Task 2).
- Produces: POST body `{ message: string; context?: string }`. No response shape
  change.

- [x] **Step 1: Write the failing test** (structural, reads the route source)
  — implemented 2026-12-19 in `tests/mentor-context-route.test.ts` (7 tests).
  Deviation: the schema uses the exported `MENTOR_CONTEXT_REF_MAX_CHARS`
  constant (from Task 1) instead of a literal `max(200)`, so the cap has one
  source of truth. The suite is pure source assertions; the route's auth,
  rate-limit, resolver call and stream still need the manual POST check.

  - The `MessageSchema` source contains `context:` and `max(200)`.
- The route source imports `parseMentorContextRef` and `resolveMentorContext`.
- The route source does **not** contain `body.context` used as prompt text —
  assert `systemPrompt` is built from `buildSystemPrompt(` plus a resolved
  string, and that `parsed.data.context` appears only as an argument to
  `parseMentorContextRef`.

- [x] **Step 2: Run it, watch it fail.** — the route and test were built in
  the same slice, so the red observation is the mutation record in Step 5
  rather than a pre-implementation run.

- [x] **Step 3: Implement** — `app/api/mentor/chat/route.ts`: `context:
  z.string().max(MENTOR_CONTEXT_REF_MAX_CHARS).optional()` on `MessageSchema`;
  after `buildSystemPrompt(ctx)` the route parses `parsed.data.context`, calls
  `resolveMentorContext(contextRef)` only when parsed, appends
  `\n\n## Current Context\n${attached.text}` only when resolved, and passes
  `systemPromptWithContext` in `apiMessages`. An invalid or stale ref resolves
  to `null` and is silently ignored (D5) — no new status code.

- [x] **Step 4: Run the test, watch it pass.** — 7/7 pass.

- [x] **Step 5: Full gate** — `npm test` (1377 pass / 219 suites),
  `npm run typecheck`, `npm run format:check`, `npm run build` clean.
  Mutation checks observed red and restored byte-identically (route sha256
  `672218f9…`): drop `.max(...)` from schema (1 fail), skip resolver call
  (1 fail), interpolate raw `parsed.data.context` into system prompt (2 fail).
  **Stop for manual verification.**

---

### Task 4: Mentor page + chat

**Files:**
- Modify: `app/(routes)/mentor/page.tsx`
- Modify: `app/(routes)/mentor/_components/MentorChat.tsx`

**Interfaces:**
- Consumes: `parseMentorContextRef`, `sanitizeMentorPrompt` (Task 1);
  `resolveMentorContextLabel` (Task 2).
- Produces:
  ```ts
  type MentorChatProps = {
    initialPrompt?: string;
    entryContext?: { ref: string; label: string; href: string } | null;
  };
  ```

- [x] **Step 1: Page**

- Signature becomes
  `MentorPage({ searchParams }: { searchParams: Promise<{ context?: string; prompt?: string }> })`.
- `const params = await searchParams;`
- `const initialPrompt = sanitizeMentorPrompt(params.prompt);`
- `const ref = parseMentorContextRef(params.context);`
- `const entry = ref ? await resolveMentorContextLabel(ref) : null;`
- Pass `initialPrompt={initialPrompt || undefined}` and
  `entryContext={entry ? { ref: formatMentorContextRef(ref!), ...entry } : null}`.
  (Bind `ref` to a const so no non-null assertion is needed.)
- Nothing else changes: auth redirect and `MENTOR_ENABLED` gate stay first.

- [x] **Step 2: Chat component**

- Accept the props with defaults.
- `useState(initialPrompt ?? "")` for the input.
- `useState(entryContext ?? null)` for the attached context.
- The POST body becomes
  `JSON.stringify({ message: msg.trim(), ...(attachedContext ? { context: attachedContext.ref } : {}) })`.
  `attachedContext` must be in the `useCallback` dependency list.
- Render the chip directly above the composer: rounded border, `BookOpen`
  icon, `attachedContext.label` truncated, and an `X` button with
  `aria-label="Remove attached context"` that sets the state to `null`.
- `newChat()` also clears the attached context.
- The chip renders even when `hasAiCredential === false`? **No** — that branch
  returns the setup card, and a chip with no composer is noise. Leave it out.
- Add `context` to the `sendMessage` dependency array; `npm run lint`/`tsc`
  will flag a missing one.

- [x] **Step 3: Verify**

Run: `npm run typecheck`, `npm run build`.
Manual: open `/mentor?context=problem:two-sum&prompt=Help%20me%20approach%20this.`
Expected: input pre-filled, chip shows the problem title, sending produces an
answer about that problem, `X` removes the chip, New Chat clears both.
**Stop for manual verification.**

> **Recorded during implementation (2026-12-20):** implemented as written,
> with two additions:
>
> 1. **Structural test** `tests/mentor-context-ui.test.ts` (7 tests) pins the
>    wiring that no renderer can observe here: page awaits `searchParams` after
>    the auth/flag gates, sanitises the prompt, uses the guarded label resolver
>    and reformats the canonical ref; chat initialises from props, sends only
>    `attachedContext.ref` in the POST body, lists `attachedContext` in the
>    `sendMessage` dependency array, renders the chip's `aria-label` remove
>    button, and clears messages, input and context in `newChat`. Three
>    mutations observed red (send label instead of ref, drop `setAttachedContext(null)`
>    from `newChat`, drop `attachedContext` from the deps) and restored
>    byte-identically (sha256 `945e799b…b7715c`). Green does not prove the
>    browser renders the chip — that stays manual.
> 2. **`newChat()` clears the input as well** (`setInput("")`), which the plan's
>    acceptance required but the Step 2 note only named for the chip.
>
> Gates: `npm test` 1384 pass / 221 suites, `npm run typecheck`,
> `npm run format:check`, `npm run build` clean; `/mentor` remains `ƒ`
> (dynamic). Built app checked in Chrome via chrome-devtools MCP while signed
> out: `/mentor?...` 307s to `/sign-in`, as expected. Signed-in chip/send/New
> Chat verification is still owed to the user (no Clerk session available to
> the agent).

---

### Task 5: Entry buttons

**Files:**
- Create: `components/mentor/AskMentorButton.tsx`
- Modify: `app/(routes)/learn/[courseId]/[chapterId]/page.tsx:73-90`
- Modify: `app/(routes)/problems/[slug]/_components/ProblemPane.tsx:112-167`
- Modify: `components/dsa/DsaLessonView.tsx:309-326`

**Interfaces:**
- Produces:
  ```ts
  type AskMentorButtonProps = {
    contextRef: string;
    prompt: string;
    label?: string;      // default "Ask Lynx"
    className?: string;
  };
  export function AskMentorButton(props: AskMentorButtonProps): JSX.Element;
  ```

- [x] **Step 1: Component**

- No `"use client"` — it is a `Link` with a `Bot` icon and no handlers, so it
  renders on the server and inside client parents alike.
- `href` = `` `/mentor?context=${encodeURIComponent(contextRef)}&prompt=${encodeURIComponent(prompt)}` ``.
- Uses `Button asChild variant="outline" size="sm"` with the existing
  `h-8 text-xs gap-1.5` convention from `ProblemPane`, icon `Bot` from
  `lucide-react`, and `className` passthrough via `cn`.

- [x] **Step 2: Placements and prompts**

| Surface | Ref | Prompt |
|---|---|---|
| Lesson header, before Previous | `lesson:${course.id}:${chapter.id}` | `Walk me through this chapter.` |
| `ProblemPane` header, before "Mark solved" | `problem:${problem.key}` | `Help me approach this problem.` |
| DSA lesson header, beside the lesson meta | `dsa:${moduleSlug}:${lesson.slug}` | `Explain this lesson with an example.` |

- On mobile the DSA and lesson headers are tight: render the label inside
  `<span className="hidden sm:inline">` and keep the icon always, matching the
  Prev/Next pattern already in the lesson header.

- [x] **Step 3: Verify each surface manually** (signed in): button visible in
  dark mode at 375 px and 1440 px, click lands on `/mentor` with the right
  chip and prompt, back button returns to the page. **Stop for manual
  verification.**

> **Recorded during implementation (2026-12-20):** Task 5 split across two
> parallel frontend subagents:
>
> - **Subagent A**: created `components/mentor/AskMentorButton.tsx` (shared
>   server-safe `Link` button, default label "Ask Lynx", icon-only below `sm`,
>   `encodeURIComponent` on both params) and placed it in the course chapter
>   header before `prevChapter`.
> - **Subagent B**: placed it in `ProblemPane` before Mark solved
>   (`problem:${problem.key}`) and beside the DSA lesson meta
>   (`dsa:${moduleSlug}:${lesson.slug}`). The wrapper around the DSA meta uses
>   `flex-wrap justify-between` so the button drops to its own line at 375 px
>   instead of compressing the meta text.
>
> Both left the button always rendered (no `MENTOR_ENABLED` gate, plan D8).
> Added **`tests/mentor-entry.test.ts`** (6 tests): renders
> `AskMentorButton` with `react-dom/server` to assert the encoded href, default
> and custom labels, icon visibility, and absence of `"use client"`; checks
> all three host files pass the exact ref/prompt and that placement ordering
> holds. Four mutations observed red and restored byte-identically: drop
> `encodeURIComponent`, prepend `"use client"`, swap the course-chapter prompt,
> and use `problem.slug` instead of `problem.key` in `ProblemPane`. (A first
> `problem.slug` mutation hit the pre-existing storage key instead of the
> button and stayed green, so the button's `contextRef` was mutated directly.)
>
> Gates: `npm test` **1390** pass / 223 suites, `npm run typecheck`,
> `npm run format:check`, `npm run build` clean. The MCP browser has no Clerk
> session, so all three surfaces redirect to `/sign-in` before rendering; the
> signed-in visual pass (dark mode, 375 px / 1440 px, click-through, Back)
> remains owed to the user. Dev server already running on port 3000 was left
> untouched.

---

### Task 6: Docs

**Files:**
- Create: `diagrams/32-mentor-context.md` (via the **feature-diagram** skill)
- Modify: `.agent/feature-tracker.md` — one line under 3.3

- [x] **Step 1:** Generate the diagram: the click → URL → page resolve → chip →
  POST → route resolve → system prompt → provider stream, plus the rejected-ref
  decision branch and the truncation gate.
- [x] **Step 2:** Add the tracker line naming the three surfaces, the ref
  grammar, and the caps. Do not mark 3.3 "Done" — the manual browser matrix
  from plans 31/32 is still owed.

> **Recorded during implementation (2026-12-21):** `diagrams/32-mentor-context.md`
> created via the feature-diagram skill with four sections — entry surfaces and
> page chip, mount GET + BYOK gate, send/POST resolve + stream, and a
> ref-acceptance/truncation decision flowchart — plus the chip/follow-up/X/New
> Chat flow. Tracker 3.3 note names the three surfaces, ref grammar, caps and
> diagram; status left as-is (not re-marked verified) because the signed-in
> browser matrix is still owed. All changes remain uncommitted.

---

## 5. Acceptance

- From each of the three surfaces, the button opens `/mentor` with the prompt
  pre-filled and a chip naming the page.
- Sending produces an answer that references that chapter/problem/lesson.
- Follow-up chips ("Can you give me an example?") keep the context.
- `X` removes the chip → the next answer is general.
- New Chat clears messages, the chip, and the input.
- A malformed or deleted ref: prompt still pre-filled, no chip, no error
  screen, chat still works.
- No context text in the URL or POST body — only the ref.
- `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check`
  green; mutation checks observed red and restored byte-identically.
- Changes stay **uncommitted**; the user commits after manual testing.
