# 33 — Profile skill suggestions + skill-aware mentor

Members build a modern skill profile with a curated combobox in `/profile`, and
`/mentor` turns those saved skills plus the goal in the latest message into
grounded next-step recommendations. One dependency-free catalog
(`config/skills.ts`) powers both sides, so the profile suggestions and the
mentor's reference data cannot disagree.

Three properties shape every flow below:

- **Curated, deterministic, offline.** Skills are suggested by pure functions
  in `config/skills.ts` — no AI call, no network, works without a BYOK key, and
  each rule is pinned by a unit test. Members can still type custom skills not
  in the catalog (D2, D4).
- **No new schema or API shape.** Skills remain a JSON array in `users.skills`
  saved through the existing `PATCH /api/user/profile`; the list cap is still
  50 and each skill is still 255 chars (D3). The mentor request/response and
  streaming path are unchanged (D7).
- **Grounded and honest.** The mentor prompt gets the catalog, a lightweight
  LynxDEV learning manifest, matched skill areas, and an explicit rule: use only
  listed courses, roadmaps, and paths; never invent a course, module, or URL;
  if the best next step is not on LynxDEV, say so plainly and still name what to
  learn (D5). The goal is read from the latest message and bio — no new goal
  field (D6).

---

## 1. Profile skill input to saved `users.skills`

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant P as ProfileForm - client
  participant S as SkillInput - client
  participant CAT as config/skills.ts - pure
  participant API as PATCH /api/user/profile
  participant RL as rate_limits table
  participant DB as users table

  Note over U,P: Phase 1 - load profile
  U->>P: GET /profile
  P->>API: GET /api/user/profile
  API->>API: auth - Clerk userId - return 401 when missing
  API->>DB: SELECT user row WHERE clerk_id
  DB-->>API: row with skills JSON or none
  API-->>P: 200 user row - Cache-Control private max-age 30
  P->>P: setSkills Array.isArray skills else empty array
  P->>S: render SkillInput with skills and onChange setSkills

  Note over U,CAT: Phase 2 - focus and filter suggestions
  U->>S: focus skill input
  S->>CAT: suggestSkills empty query selected skills limit 8
  CAT->>CAT: drop canonical and alias matches case-insensitively
  CAT->>CAT: featured first then catalog order
  CAT-->>S: at most 8 suggestions
  S-->>U: listbox opens with name and category label
  U->>S: type rea
  S->>S: setQuery - open true - activeIndex minus 1
  S->>CAT: suggestSkills query selected limit 8
  CAT->>CAT: normalize trim lowercase collapse spaces
  CAT->>CAT: rank name startsWith - alias startsWith - name includes - alias includes
  CAT-->>S: React first
  S-->>U: option React with category Frontend

  Note over U,S: Phase 3 - keyboard, click, custom, guards
  alt ArrowDown or ArrowUp
    U->>S: key press
    S->>S: move activeIndex wrapping - open list
  else Enter
    U->>S: key press - prevent default
    alt active option exists
      S->>S: addSkill active suggestion canonical name
    else no active option
      S->>S: addSkill trimmed typed text as custom skill
    end
  else Escape or Tab
    U->>S: key press
    S->>S: close list - clear activeIndex
  else option click
    U->>S: click suggestion
    S->>S: onMouseDown preventDefault - blur does not close early
    S->>S: addSkill suggestion canonical name
  end
  S->>S: addSkill guards - blank returns - cap at 50 returns - duplicate by isSameSkill returns
  S->>S: onChange new array - clear query - activeIndex minus 1
  P->>P: setSkills new array
  S-->>U: chips render with remove button per skill
  opt query non-empty and no suggestions
    S-->>U: helper says Press Enter to add as custom skill
  end
  opt 50 skills reached
    S-->>U: input visible - Add button disabled - cap helper text shown
  end
  U->>S: click chip remove button
  S->>S: onChange skills without exact stored value

  Note over U,DB: Phase 4 - explicit Save
  U->>P: click Save Changes
  P->>API: PATCH name bio skills
  API->>API: withRequestLog - auth - 401 when missing
  API->>RL: enforceDbRateLimit profile-update - PATCH 10 per min
  alt over limit
    RL-->>P: 429 rate limited
  else allowed
    API->>API: parse JSON - badJson 400 when invalid
    API->>API: Zod name trim 1 to 255 bio max 2000 skills array max 50 item max 255
    alt validation fails
      API-->>P: 400 validation error
    else valid
      API->>API: dedupe skills with Set - empty update returns 400
      API->>DB: UPDATE users SET updates WHERE clerk_id
      API->>DB: SELECT updated user row WHERE clerk_id
      DB-->>API: updated row
      API-->>P: 200 updated user row
      P-->>U: Saved indicator for 2 seconds
    end
  end
```

**Key files**: `app/(routes)/profile/_components/SkillInput.tsx`,
`app/(routes)/profile/_components/ProfileForm.tsx`, `config/skills.ts`,
`app/api/user/profile/route.ts`, `config/rate-limits.ts`,
`tests/skills-catalog.test.ts`, `tests/profile-skills-ui.test.ts`.

**Step-by-step actions**

**Phase 1 — load and hydration**

1. `GET /profile` is an authenticated page (`proxy.ts`). `ProfileForm` mounts
   and fetches `GET /api/user/profile` together with `GET /api/enroll`.
2. `GET /api/user/profile` wraps the handler in
   `withRequestLog("GET /api/user/profile")`, calls Clerk `auth()` (no userId →
   `401`), selects the `users` row by `clerk_id` (no row → `404`), and returns
   `200` with `Cache-Control: private, max-age=30`.
3. `ProfileForm` sets `skills` to `Array.isArray(profile.skills) ? profile.skills
: []`, so older rows with `null` or malformed values start as an empty list.
   It renders `<SkillInput skills={skills} onChange={setSkills} />`; there is no
   other skill state or markup left in `ProfileForm` (plan Task 2).

**Phase 2 — suggestion computation**

4. `SkillInput` holds `query`, `open`, `activeIndex` and a wrapper ref. The
   suggestion list is derived with `useMemo(() => suggestSkills(query, skills,
8), [query, skills])` — no fetch, no server call per keystroke.
5. `suggestSkills(query, selected, limit)`:
   - `limit <= 0` → `[]`.
   - Filters `SKILL_CATALOG` through `isSkillSelected`, which treats a skill as
     already selected when any canonical name **or alias** matches any stored
     value via `isSameSkill` (trim, lowercase, collapse whitespace). Selecting
     `React.js` therefore hides `React`, and selecting `react` hides `React`.
   - Empty/whitespace query → remaining entries sorted featured-first, then
     catalog index order, sliced to `limit`.
   - Non-empty query → normalized with `normalizeSkillQuery`; each remaining
     entry is ranked name `startsWith` (0), alias `startsWith` (1), name
     `includes` (2), alias `includes` (3), unmatched filtered out; ties break by
     featured-first then catalog index; sliced to `limit`.
6. `SKILL_CATALOG` is a static list of 74 skills in 9 categories, with 8
   featured entries in this order: React, Next.js, TypeScript, Node.js, Python,
   PostgreSQL, Docker, AWS. `SKILL_CATEGORIES` labels are Languages, Frontend,
   Backend, Databases & Data, AI & ML, DevOps & Cloud, Testing, Modern Stacks,
   CS Fundamentals.

**Phase 3 — interaction and guards**

7. Focus opens the listbox (`setOpen(true)`). Typing sets `query`, opens the
   list and resets `activeIndex` to `-1`.
8. Key handling on the combobox input (`role="combobox"`,
   `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, and
   `aria-activedescendant` when an option is active):
   - `ArrowDown` / `ArrowUp` call `preventDefault`, open the list, and wrap
     `activeIndex` through the current suggestions.
   - `Enter` calls `preventDefault`: with an open list and an active option it
     adds that suggestion's canonical name; otherwise it adds the trimmed query
     as a custom skill.
   - `Escape` and `Tab` close the list and clear `activeIndex`.
9. Option buttons have `role="option"`, `aria-selected`, and
   `onMouseDown={(event) => event.preventDefault()}` so selecting an option does
   not blur the input and close the menu before `onClick` fires.
10. `handleBlur` on the wrapper closes the list only when `relatedTarget` leaves
    the wrapper; focus moving between the input and an option keeps it open.
11. `addSkill(rawName)` applies every guard before mutating state:
    trimmed name empty → return; `skills.length >= MAX_PROFILE_SKILLS` (50) →
    return; any existing skill matching via `isSameSkill` → return (duplicates
    differing only by case or whitespace are blocked); otherwise `onChange([...skills,
trimmed])`, clear `query`, reset `activeIndex`. No API call is made here —
    the parent only updates local state.
12. The input is `maxLength={255}`. At 50 skills `atCapacity` is true: the Add
    button is disabled, Enter/click adds are rejected by the guard, and the
    helper "You can add up to 50 skills." renders. The input stays visible.
13. When the query is non-empty and `suggestSkills` returns no entries, the
    listbox shows "Press Enter to add “query” as a custom skill." Options and
    chips render text only — no `dangerouslySetInnerHTML`.
14. Chips render each stored skill with an `X` button
    (`aria-label="Remove <skill>"`); removal filters by exact stored value.
    Empty state shows "No skills added yet. Add your technical skills above."
15. `SkillInput` imports only from `@/config/skills`, React, Lucide and
    `components/ui/button`. `config/skills.ts` has zero imports, so the client
    bundle never reaches `config/db` (I.9, D8).

**Phase 4 — save**

16. Only an explicit Save Changes click calls `PATCH /api/user/profile` with
    `{ name, bio, skills }` (existing contract).
17. The route: `withRequestLog`; `auth()` no userId → `401`;
    `enforceDbRateLimit(userId, "profile-update", "/api/user/profile", "PATCH")`
    — 10/min → `429`; malformed JSON → `400`; `UpdateProfileSchema.safeParse`
    validates name (trimmed 1–255, optional), bio (max 2000, optional), skills
    (array of strings each max 255, array max `MAX_PROFILE_SKILLS` = 50,
    optional); failure → `400`. Exact-duplicate skills are collapsed with a
    `Set`, an empty update body returns `400`, then
    `UPDATE users SET updates WHERE clerk_id` writes the JSON column and a
    follow-up `SELECT` returns the updated row as `200`. The client shows the
    Saved indicator for 2 s or a toast on failure.

---

## 2. Mentor GET context and POST prompt assembly

The mentor route is unchanged below the prompt: auth, rate limits, BYOK
credential resolution, context-ref attachment, streaming and errors follow
`diagrams/32-mentor-context.md`. The parts that changed are `GET`'s context
payload (it already carried `skills`) and `buildSystemPrompt`, shown here.

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant C as MentorChat - client
  participant G as GET /api/mentor/chat
  participant L as lib/mentor.ts
  participant SG as lib/mentor-guidance.ts
  participant CAT as config/skills.ts
  participant P as POST /api/mentor/chat
  participant DB as users enrollments courses
  participant PR as Member AI provider

  Note over U,C: Phase 1 - mount and context load
  C->>G: GET /api/mentor/chat
  G->>G: MENTOR_ENABLED - auth - rate limit 10 per min
  G->>L: getUserContext clerk userId
  L->>DB: SELECT user row by clerk_id
  L->>DB: SELECT enrollments - SELECT courses for enrolled ids
  DB-->>L: rows - skills JSON included
  L-->>G: context with id name bio skills points courses or null
  alt user missing
    G-->>C: 404 not found
  else user exists
    G->>DB: getCredentialMetadata - secret never selected
    G-->>C: 200 context history empty hasAiCredential boolean
  end
  C->>C: store context - render profile sidebar and skill chips
  opt no AI credential
    C-->>U: setup card linking /profile#ai-key - composer hidden
  end

  Note over U,P: Phase 2 - ask for a suggestion
  U->>C: click quick action What should I learn next
  C->>P: POST message and optional context ref
  P->>P: flag check - auth - rate limit 5 per min - JSON parse - Zod
  P->>L: getUserContext clerk userId
  L->>DB: load user skills points bio and enrollments
  L-->>P: ctx with skills
  P->>P: loadCredential openSecret resolveCredential or 412 ai_key_required
  P->>L: buildSystemPrompt ctx
  L->>CAT: summarizeSkillCategories ctx.skills
  CAT-->>L: matched categories in catalog order or none
  L->>SG: buildSkillCatalogSection
  SG->>CAT: read SKILL_CATALOG and SKILL_CATEGORIES
  SG-->>L: one line per category with catalog names
  L->>SG: buildLearningSection
  SG-->>L: courses list - roadmap links - platform areas
  L-->>P: system prompt with profile skill areas catalog manifest and 7 rules
  opt context ref valid and resolved
    P->>P: append section Current Context with capped text
  end
  P->>PR: stream chat completions - system prompt and latest user message only
  PR-->>P: SSE token stream
  P-->>C: mentor token events and done
  C-->>U: rendered personalised suggestion
```

**Key files**: `app/(routes)/mentor/_components/MentorChat.tsx`,
`app/api/mentor/chat/route.ts`, `lib/mentor.ts`, `lib/mentor-guidance.ts`,
`config/skills.ts`, `tests/mentor-guidance.test.ts`,
`tests/mentor-prompt.test.ts`.

**Step-by-step actions**

**GET — profile context for the mentor page**

1. `MentorChat` mounts and calls `GET /api/mentor/chat`. The route checks
   `MENTOR_ENABLED` (`503` when false), `auth()` (`401` when signed out), and
   `enforceDbRateLimit(userId, "mentor-chat-context", "/api/mentor/chat", "GET")`
   — 10/min, `429` over limit.
2. `getUserContext(userId)` selects the `users` row by `clerk_id`, selects the
   member's `enrollments`, then `courses` for the enrolled ids. It returns
   `{ id, name, bio, skills, points, courses }` where `skills` is
   `(user.skills as string[]) || []`; a missing user returns `null` → `404`.
3. `getCredentialMetadata(ctx.id)` checks for a saved, non-cleared key without
   selecting `secret`. Response:
   `200 { context: ctx, history: [], hasAiCredential }`. The client stores
   `context` and renders the sidebar name/bio/skills; each skill chip calls
   `sendMessage("Tell me about <skill>")`. When `hasAiCredential === false` the
   setup card replaces the composer (BYOK unchanged, plan 32).

**POST — skill-aware prompt construction**

4. `sendMessage(msg)` ignores empty input, an in-flight stream or
   `hasAiCredential === false`; it appends the user message and sends
   `POST /api/mentor/chat` with `{ message, context? }` (ref only, same as plan
   33).
5. The route: `MENTOR_ENABLED` `503`; `auth()` `401`;
   `enforceDbRateLimit(userId, "mentor-chat", "/api/mentor/chat", "POST")` —
   5/min `429`; bad JSON `400`; `MessageSchema` requires `message` 1–10000
   chars and optional `context` ≤ 200 chars (`400`); `getUserContext` missing
   user `404`.
6. BYOK credential handling is unchanged: `loadCredential`, `openSecret`,
   best-effort `resealCredentialIfStale`, `resolveCredential`; no usable key →
   `412 { error, code: "ai_key_required" }` before prompt assembly.
7. `buildSystemPrompt(ctx)` is pure and deterministic (no I/O, no time, no
   randomness):
   - `- Skills:` joins each skill after collapsing whitespace runs/newlines to
     one space and trimming, so user-entered skill text stays on that single
     line and cannot start a new prompt section; empty list renders
     "No skills added yet".
   - `- Skill Areas:` calls `summarizeSkillCategories(user.skills)` — unique
     categories matched by canonical name or alias, in `SKILL_CATEGORIES` order
     — and joins labels with `", "`; no match renders "None yet". The line sits
     directly after `- Skills:` and before `- Points:`.
   - `## Skill Catalog` is `buildSkillCatalogSection()` from
     `lib/mentor-guidance.ts`: 9 lines, one per category, formatted
     `<label>: <comma-separated catalog names>`.
   - `## Available on LynxDEV` is `buildLearningSection()`: three bullets —
     `- Courses:` (9 current course titles joined with `; `),
     `- Roadmaps:` (5 titles with `/roadmaps/<slug>`), and
     `- Also available:` (`DSA (/dsa)`, `System Design (/system-design)`,
     `Interview Prep (/interview)`, `Coding Problems (/problems)`,
     `CV Builder (/cv-builder)`).
   - `## Your Role` keeps 7 instructions: (1) assess level from skills and
     course progress (Beginner 0–2, Intermediate 3–5, Advanced 6+); (2) use the
     goal in the user's latest message plus bio, and ask one short clarifying
     question when there is no clear goal and no skills; (3) suggest 2–3
     specific skills or stacks from the Skill Catalog that build on current
     skills, skip skills already listed, explain why each is next; (4) ground
     recommendations in `Available on LynxDEV`, use only listed courses,
     roadmaps and paths, never invent a course, module, or URL, and if the best
     next step is not covered say so plainly and still name what to learn;
     (5) answer coding questions with explanations, examples and analogies;
     (6) keep responses concise (3–5 paragraphs unless depth is requested);
     (7) be encouraging. The off-topic steer and "Never give generic advice —
     always tie it to their specific profile above." sentence remain.
8. `lib/mentor-guidance.ts` imports only `@/config/skills` — never
   `config/db`, `config/courses/*`, `config/roadmaps/*` or React — so the route
   stays small and cold-start friendly (D9). Drift between the manifest and the
   real course/roadmap configs or route directories is caught by
   `tests/mentor-guidance.test.ts`.
9. Optional attached context resolution is unchanged: a valid ref resolves
   server-side and appends `\n\n## Current Context\n<text>` (capped at 4,000
   chars) to the system prompt; malformed, stale or absent refs leave the base
   prompt untouched.
10. `apiMessages` is still `[{ role: "system", content: systemPrompt },
{ role: "user", content: message }]` — the latest message is the only user
    turn sent (no chat history, D7). `streamChatWithRetry` calls the member's
    provider with their decrypted key and configured model, and the SSE loop
    encodes `token` / `done` / `error` events with `feedSse` and
    `encodeMentorEvent`.

---

## 3. How a recommendation is chosen (including the honesty branch)

A friendlier view of what the model receives and the decision the prompt
instructs. The model performs the reasoning; the boxes show what the prompt
supplies and the branches the prompt mandates.

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart TD
  A["1. Saved profile: skills from users.skills, bio, points, course progress"] --> B["2. Latest chat message is the goal: target role, stack, or project"]
  B --> C{"3. Are there saved skills or a clear goal"}
  C -- no skills and vague message --> D["4. Ask one short clarifying question instead of guessing"]
  C -- yes --> E["5. Summarize Skill Areas from catalog name and alias matches"]
  E --> F["6. Build Skill Catalog: 9 categories with curated skill names"]
  F --> G["7. Build Available on LynxDEV: 9 courses, 5 roadmaps, 5 platform paths"]
  G --> H["8. Prompt rules: assess level, use latest message and bio, suggest 2 to 3 catalog skills, skip listed skills"]
  H --> I{"9. Is the best next step covered by the Available manifest"}
  I -- yes --> J["10. Recommend listed skills plus matching course or roadmap or platform path with brief why"]
  I -- no --> K["11. Say plainly LynxDEV does not cover it, still name what to learn, no invented course or module or URL"]
  J --> L["12. Streamed answer grounded in the member profile and real platform paths"]
  K --> L
  D --> L
  L --> M["13. Never generic: every suggestion ties back to the profile above"]
```

**Step-by-step actions**

1. The profile inputs are the member's saved `users.skills` (written by section
   1), `bio`, `points`, and enrolled courses with progress — the same
   `getUserContext` used by the chat.
2. The goal is not a stored field: the model is told to read it from the
   member's latest chat message (for example the quick action "What should I
   learn next?" or a typed target role/stack).
3. If there is no clear goal and no saved skills, instruction 2 requires one
   short clarifying question rather than a guessed roadmap. An empty `- Skills:`
   renders "No skills added yet" and `- Skill Areas:` renders "None yet", never
   an empty line or broken prompt.
4. Matched catalog skills are condensed into `- Skill Areas:` labels. Custom
   skills not in the catalog are still listed on `- Skills:` and stay visible to
   the model; they simply contribute no category label.
5. The full `## Skill Catalog` gives the model the vocabulary of modern skills
   and stacks it may recommend.
6. `## Available on LynxDEV` lists only what actually exists: the 9 configured
   courses, the 5 configured roadmaps with links, and 5 platform areas whose
   hrefs are checked against `app/(routes)` in tests.
7. Instruction 3 asks for 2–3 specific skills/stacks that build on current
   skills, skips skills the member already lists (case/alias aware via the
   saved list, though the model applies its own reading), and says briefly why
   each is the next step.
8. The grounding branch: if the best next step is a course, roadmap, or path in
   the manifest, the answer may point to it. If the best next step is outside
   the manifest (a stack LynxDEV does not teach), instruction 4 requires the
   model to say so plainly and still name what to learn — and forbids inventing
   a course, module, or URL. The phrase "never invent a course, module, or URL"
   and "say so plainly" are pinned by `tests/mentor-prompt.test.ts`.
9. User-controlled text stays data: skill names with quotes, Unicode, or
   prompt-like wording are trimmed/collapsed onto the `- Skills:` line during
   prompt insertion and the stored value is untouched; React renders them as
   text in the profile. The prompt test covers a skill containing a newline plus
   `## Injected Section`.
10. The response is streamed through the existing BYOK path; the prompt stays
    identical across repeated calls for the same context, which
    `tests/mentor-prompt.test.ts` asserts.

---

## Data flow

- **Profile input** — `SkillInput` derives suggestions from
  `config/skills.ts` (`suggestSkills`), mutates only local `skills` state via
  `onChange`, and enforces the 50-skill / 255-char / duplicate guards before
  any network call; Save sends the list through the unchanged
  `PATCH /api/user/profile` to `users.skills`.
- **Shared catalog** — the zero-import `config/skills.ts` is the single source
  for the featured order, aliases, category labels, and category summaries used
  by both the profile combobox (client) and `lib/mentor.ts` (server).
- **Mentor context** — `GET /api/mentor/chat` returns the member profile
  including saved skills; the client uses it for the sidebar and quick skill
  chips, and `GET` keeps the existing `hasAiCredential` gate.
- **Prompt grounding** — on `POST`, `buildSystemPrompt` injects normalized
  skills, matched skill areas, the full catalog, and a hand-checked learning
  manifest (`lib/mentor-guidance.ts`), then instructs the model to ground
  suggestions in the manifest or honestly say a stack is not covered.
- **No persistence change** — no schema, migration, chat history or goal field
  was added; the latest message remains the only user turn sent to the
  provider.

## Assumptions

- Derived from the shipped code in Tasks 1–3 and the unit/structural tests.
  Rendering, keyboard, focus/blur, dark mode, and 375 px overflow of the
  combobox, plus live model behaviour on `/mentor` with a real BYOK key, are
  manual verification owed to the human — structural tests in
  `tests/profile-skills-ui.test.ts` and prompt tests in
  `tests/mentor-prompt.test.ts` do not claim those green.
- The "not on LynxDEV" honesty branch is prompt-enforced and pinned by wording
  assertions, not by a server-side guard: the model can still choose its own
  wording, so the manual check with a real provider key is required.
