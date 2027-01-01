# Profile Skill Suggestions + Skill-Aware Mentor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use `superpowers:executing-plans`
> (inline) or `superpowers:subagent-driven-development`. Steps use checkbox
> (`- [ ]`) syntax for tracking. **Do not commit** — the user tests and commits.
> One task per stop: hand back for manual verification, then wait.

**Goal:** Help members build a modern skill profile through curated suggestions,
and make Lynx use those saved skills plus the goal in the current message to
recommend concrete next steps grounded in what LynxDEV actually offers.

**Architecture:** A dependency-free skill catalog in `config/skills.ts` powers
both the profile skill combobox (`SkillInput.tsx`) and the mentor's reference
data. Skills continue to save to `users.skills` through the existing
`PATCH /api/user/profile`; no schema, API shape, or AI-model change. The mentor
system prompt gains the catalog, a lightweight manifest of LynxDEV learning
paths, matched skill areas, and explicit guidance to use the user's latest
message as their goal. No goal field, no chat-history change.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4,
shadcn/ui primitives, Clerk, Zod, Drizzle, `node:test` via tsx. **No new
dependency, no schema change.**

**Spec:** this file. Design assumptions are recorded in §0; review them before
implementation.

---

## 0. Decisions carried in

| # | Decision | Consequence |
|---|---|---|
| D1 | Branch is `feature/profile-skills-mentor`, created from `development-branch` | Already switched; keep changes uncommitted |
| D2 | Skill input suggestions are **curated**, not AI-generated | Instant, free, work without an AI key, deterministic, testable |
| D3 | Skills stay in `users.skills` JSON through the existing profile PATCH | No migration, no new table, no API contract change |
| D4 | Users can still add custom skills not in the catalog | Catalog is a helper, not a restriction |
| D5 | Mentor recommendations are **hybrid**: use the catalog and saved skills, ground platform suggestions in the real LynxDEV manifest, and honestly mention outside stacks when the platform does not cover the best next step | No invented courses/links, no pretending LynxDEV teaches everything |
| D6 | "What the user wants" comes from the latest chat message + bio | No new goal field in profile |
| D7 | No conversation-history or persistence change | Separate slice; current POST still sends system + latest user message |
| D8 | `config/skills.ts` has **zero imports** | Safe to import from the `"use client"` `SkillInput.tsx` (see I.9) |
| D9 | `lib/mentor-guidance.ts` contains only small static manifests/builders, not full course/roadmap prose | Keeps `/api/mentor/chat` cold-start payload small; drift is caught by tests |

## 1. Non-goals (v1)

- AI-generated skill suggestions inside the profile input.
- Persisting a career goal or skill-level field.
- Sending chat history to the model, remembering conversations across reloads,
  or saving mentor messages.
- Auto-adding suggested skills without user action.
- Changing the mentor model, BYOK flow, rate limits, or `/api/mentor/chat`
  response shape.
- A new onboarding wizard or profile redesign.

## 2. Global Constraints

- **Do not commit.** All changes stay uncommitted for manual verification.
- **No new dependency, no schema change, no migration.** Table count stays
  18/20. `npm run check:migrations` must remain clean.
- **No API shape change.** `PATCH /api/user/profile` keeps accepting
  `{ name?, bio?, skills? }`; `skills` max stays 50, each skill max 255 chars.
- **Client-safe catalog:** `config/skills.ts` must not import `config/db`, React,
  or server-only modules. Only `SkillInput.tsx` and server/test code import it.
- **Lightweight mentor guidance:** `lib/mentor-guidance.ts` must not import
  `config/courses/*` or `config/roadmaps/*` (those files are hundreds of KB of
  lesson/roadmap prose). Tests may import them to check drift.
- **Keep `buildSystemPrompt` pure and deterministic.** No I/O, no `Date.now()`,
  no random values.
- **Database-free tests.** `npm test` must pass with `DATABASE_URL` blank.
- **Copy:** plain developer language. No "AI-powered" marketing. Suggestions
  region label: "Suggested skills". Helper text can say "Pick a modern skill or
  stack, or type your own."
- **Caps:** one skill = 255 chars, list = 50; suggestion dropdown = 8 items.
- **Branch:** `feature/profile-skills-mentor` (already created from
  `development-branch`).

## 3. Review Focus

Inputs/failure modes the design implies but happy-path tests would miss, most
likely first:

1. **A skill matching the catalog by alias must not be suggested again.**
   Selecting "React.js" must exclude "React"; selecting "react" must not offer
   "React" or "React.js".
2. **Suggestion keyboard flow must not double-add.** Enter on a highlighted
   suggestion adds that suggestion once; Enter with no highlight adds the typed
   custom skill once; whitespace-only input adds nothing; Escape closes the list.
3. **The 50-skill cap and 255-char cap are reachable from the UI.** At 50 skills
   the input/add action must not send a 51st skill to the API (which would 400).
4. **The catalog and prompt must not drift or bloat.** The lightweight learning
   manifest must cover every current course and roadmap title, in both
   directions, without importing full content into `lib/mentor-guidance.ts`.
5. **The mentor must not invent platform resources.** When the best next step is
   not covered on LynxDEV, the prompt must tell it to say so plainly; it must
   never invent a course, module, or URL.
6. **User-controlled skill text stays data.** A skill name containing quote
   characters, Unicode, or prompt-like wording renders escaped in the profile
   and stays on the `- Skills:` line in the prompt; it is not treated as a
   second instruction block.
7. **Empty profile state still works.** No saved skills + `What should I learn
   next?` must produce a useful goal-clarifying or foundational suggestion, not
   an empty "Skills:" line or a broken popover.
8. **Client bundle stays clean.** `config/skills.ts` has no DB import; build must
   not fail with `Can't resolve 'net'`.

Each line has a test in Tasks 1–3 or a manual check in Task 4.

---

## 4. File Structure

| File | Status | Responsibility |
|---|---|---|
| `config/skills.ts` | create | Zero-import skill categories, curated catalog, alias-aware filtering, selection checks, category summary, `MAX_PROFILE_SKILLS` |
| `tests/skills-catalog.test.ts` | create | Pins catalog integrity, suggestion ranking/filtering, alias exclusion, summary, limits |
| `app/(routes)/profile/_components/SkillInput.tsx` | create | Client combobox: suggestion list, keyboard navigation, custom entry, chips, cap/duplicate guards |
| `app/(routes)/profile/_components/ProfileForm.tsx` | modify | Render `<SkillInput>`; remove inline skill input state/markup |
| `app/api/user/profile/route.ts` | modify | Import `MAX_PROFILE_SKILLS` for the Zod max (no contract change) |
| `tests/profile-skills-ui.test.ts` | create | Structural gate for combobox wiring, keyboard roles, client-safe import, cap usage |
| `lib/mentor-guidance.ts` | create | Lightweight course/roadmap/platform manifests and prompt section builders |
| `tests/mentor-guidance.test.ts` | create | Manifest drift checks against real course/roadmap configs, route paths, catalog section output |
| `lib/mentor.ts` | modify | `buildSystemPrompt`: add skill areas, catalog, available paths, skill-aware instructions |
| `tests/mentor-prompt.test.ts` | modify | Update role/formatting expectations; cover skill areas, catalog, platform grounding, no-invention rules |
| `diagrams/33-profile-skills-mentor.md` | create | Feature diagram (Task 4) |
| `.agent/feature-tracker.md` | modify | Note feature status and verification (Task 4) |

---

### Task 1: Skill catalog and suggestion rules

**Files:**
- Create: `config/skills.ts`
- Test: `tests/skills-catalog.test.ts`
- Modify: `app/api/user/profile/route.ts`

**Interfaces:**
- Consumes: nothing (pure config; zero imports).
- Produces:
  ```ts
  export const MAX_PROFILE_SKILLS = 50;

  export type SkillCategoryId =
    | "languages"
    | "frontend"
    | "backend"
    | "data"
    | "ai"
    | "devops"
    | "testing"
    | "stacks"
    | "fundamentals";

  export type SkillCategory = { id: SkillCategoryId; label: string };

  export type SkillSuggestion = {
    name: string;
    category: SkillCategoryId;
    aliases?: readonly string[];
    featured?: boolean;
  };

  export const SKILL_CATEGORIES: readonly SkillCategory[];
  export const SKILL_CATALOG: readonly SkillSuggestion[];

  export function normalizeSkillQuery(raw: string): string;
  export function isSameSkill(a: string, b: string): boolean;
  export function isSkillSelected(
    skill: SkillSuggestion,
    selected: readonly string[],
  ): boolean;
  export function suggestSkills(
    query: string,
    selected: readonly string[],
    limit?: number,
  ): SkillSuggestion[];
  export function summarizeSkillCategories(
    skills: readonly string[],
  ): SkillCategory[];
  ```

**Catalog content:** nine categories with labels `Languages`, `Frontend`,
`Backend`, `Databases & Data`, `AI & ML`, `DevOps & Cloud`, `Testing`,
`Modern Stacks`, `CS Fundamentals`. Seed with modern and foundational entries:

- **Languages:** TypeScript, JavaScript, Python, Java, C#, C++, Go, Rust, SQL, Bash
- **Frontend:** HTML, CSS, React, Next.js, Vue.js, Angular, SvelteKit, Tailwind CSS, React Native, Redux Toolkit
- **Backend:** Node.js, Express, NestJS, FastAPI, Django, Spring Boot, ASP.NET Core, GraphQL, REST APIs, tRPC
- **Databases & Data:** PostgreSQL, MySQL, MongoDB, Redis, Prisma, Drizzle ORM, Elasticsearch, Kafka
- **AI & ML:** Machine Learning, PyTorch, TensorFlow, LangChain, RAG, Vector Databases, Prompt Engineering, MLOps
- **DevOps & Cloud:** Docker, Kubernetes, AWS, Azure, Google Cloud, CI/CD, GitHub Actions, Terraform, Linux, Nginx
- **Testing:** Jest, Vitest, Playwright, Cypress, Testing Library
- **Modern Stacks:** MERN Stack, MEAN Stack, T3 Stack, Full-Stack TypeScript, Serverless, Microservices, Monorepo (Turborepo), Edge Functions
- **CS Fundamentals:** Data Structures & Algorithms, System Design, Operating Systems, Computer Networks, Database Design

**Rules:**
- Catalog order is deterministic. Mark featured entries (at least React,
  Next.js, TypeScript, Node.js, Python, PostgreSQL, Docker, AWS) so an empty
  query returns those first, in that order.
- Aliases include at least: JS → JavaScript, TS → TypeScript, React.js → React,
  NextJS → Next.js, Node → Node.js, Postgres → PostgreSQL, Tailwind → Tailwind
  CSS, K8s → Kubernetes, ML → Machine Learning, DSA → Data Structures &
  Algorithms.
- `normalizeSkillQuery`: trim, lowercase, collapse internal whitespace.
- `isSameSkill`: trimmed/collapsed case-insensitive equality.
- `isSkillSelected`: true if selected contains the canonical name or any alias,
  case-insensitively.
- `suggestSkills`: filter out selected skills first. Empty/whitespace query
  returns remaining entries with featured entries first, then catalog order,
  limited to `limit` (default 8). Non-empty query matches name/aliases
  case-insensitively with rank: name startsWith, alias startsWith, name
  includes, alias includes; ties keep featured-first then catalog order.
  `limit <= 0` returns `[]`.
- `summarizeSkillCategories`: unique categories matched by canonical name or
  alias, returned in `SKILL_CATEGORIES` order. Custom/unmatched skills contribute
  nothing.
- In `app/api/user/profile/route.ts`, replace the literal `max(50)` in
  `UpdateProfileSchema.skills` with `.max(MAX_PROFILE_SKILLS)` and import the
  constant. No other route change.

- [ ] **Step 1: Write the failing tests** in `tests/skills-catalog.test.ts`:

  ```ts
  // integrity
  SKILL_CATALOG names unique case-insensitively; aliases unique and none equal
  another canonical name; every suggestion's category exists in SKILL_CATEGORIES;
  every category has at least one suggestion; MAX_PROFILE_SKILLS === 50.

  // suggestion filtering and ranking
  suggestSkills("", [], 8) has length 8 and begins with "React", "Next.js";
  suggestSkills("rea", [], 8)[0].name === "React";
  suggestSkills("js", [], 8)[0].name === "JavaScript"; // alias "js" startsWith
  suggestSkills("  TAILWIND  ", [], 8)[0].name === "Tailwind CSS";
  suggestSkills("zzz-no-match", [], 8) deep-equals [];
  suggestSkills("react", [], 0) deep-equals [];
  suggestSkills("", ["React"], 8) contains no React;
  suggestSkills("react", ["react"], 8) contains no React;
  suggestSkills("react", ["React.js"], 8) contains no React; // alias exclusion
  suggestSkills("", [...all catalog names], 8) deep-equals [];
  suggestSkills("", ["React"], 3) has length 3 and all distinct;

  // category summary
  summarizeSkillCategories(["React", "PostgreSQL", "Docker"]).map(c => c.id)
    deep-equals ["frontend", "data", "devops"];
  summarizeSkillCategories(["React", "react.js", "REACT"]) returns one "frontend";
  summarizeSkillCategories(["CustomMade"]) deep-equals [];
  summarizeSkillCategories([]) deep-equals [];
  ```

- [ ] **Step 2: Run the new test to verify it fails**

  Run: `node --import tsx --test tests/skills-catalog.test.ts`
  Expected: FAIL — module `../config/skills` cannot be resolved.

- [ ] **Step 3: Implement `config/skills.ts`** with the types, catalog, and pure
  functions above. Keep the file dependency-free. Update the profile route import
  and `.max(MAX_PROFILE_SKILLS)`.

- [ ] **Step 4: Run the test and typecheck**

  Run: `node --import tsx --test tests/skills-catalog.test.ts`
  Expected: PASS.
  Run: `npm run typecheck`
  Expected: exit 0.

- [ ] **Step 5: Mutation check one security/behaviour boundary**

  Temporarily remove the alias branch from `isSkillSelected` (canonical-only
  check), run `node --import tsx --test tests/skills-catalog.test.ts`, confirm the
  alias-exclusion test goes red, then restore the file byte-identically and
  rerun green.

- [ ] **Step 6: Stop for manual review.** Report files changed, test output, and
  confirm the catalog values/order are what the user wants before moving to Task 2.

---

### Task 2: Profile skill combobox

**Files:**
- Create: `app/(routes)/profile/_components/SkillInput.tsx`
- Modify: `app/(routes)/profile/_components/ProfileForm.tsx`
- Test: `tests/profile-skills-ui.test.ts`

**Interfaces:**
- Consumes from Task 1:
  `SKILL_CATEGORIES`, `MAX_PROFILE_SKILLS`, `suggestSkills`, `isSameSkill`,
  `type SkillSuggestion`.
- Produces:
  ```ts
  type SkillInputProps = {
    skills: string[];
    onChange: (skills: string[]) => void;
  };
  export default function SkillInput({ skills, onChange }: SkillInputProps): React.ReactNode;
  ```

**Behaviour:**
- Replace the inline skills input/chips in `ProfileForm.tsx` with:
  ```tsx
  <SkillInput skills={skills} onChange={setSkills} />
  ```
  Remove `skillInput` state, `addSkill`, `removeSkill`, and now-unused imports
  (`Plus`, `X`) from `ProfileForm.tsx`. Keep the existing "Skills" heading and
  section layout.
- The input is an accessible combobox (`role="combobox"`, `aria-autocomplete="list"`,
  `aria-expanded`, `aria-controls`, `aria-activedescendant` when an option is
  active). The dropdown is a `role="listbox"` with `role="option"` buttons
  showing the skill name and its category label.
- Focus/empty query shows up to 8 featured suggestions (excluding selected).
  Typing filters via `suggestSkills(query, skills, 8)`. When query is non-empty
  and no suggestion matches, show a helper line: `Press Enter to add “<query>”
  as a custom skill.` Clicking a suggestion adds its canonical name.
- Keyboard:
  - `ArrowDown` / `ArrowUp` moves the active option, wrapping, and opens the
    list if closed.
  - `Enter` with an active suggestion adds that suggestion; otherwise adds the
    trimmed typed text as a custom skill. Prevent default inside the combobox.
  - `Escape` closes the list and clears the active option; `Tab` closes.
- Add guards:
  - trim typed input; empty/whitespace does nothing;
  - duplicate check uses `isSameSkill` against existing skills (case-insensitive);
  - if `skills.length >= MAX_PROFILE_SKILLS`, disable add/typing? Keep input
    visible but disable the Add button and do not add; show inline text
    `You can add up to 50 skills.`
  - input `maxLength={255}`.
- Preserve existing chip rendering and remove button; the X button remains
  visible and removes the exact stored skill. No `dangerouslySetInnerHTML`.
- Blur handling: close the dropdown when focus leaves the component wrapper
  (`relatedTarget` outside), but keep option clicks working via `onMouseDown`
  prevention or equivalent. Reopen on input focus.
- Styling: dropdown relative to the field wrapper, full width, `z-20`, max
  height with scroll, uses existing card/border/popover tokens, works in dark
  mode and at 375px. Do not use a modal/popover portal.

**Tests (`tests/profile-skills-ui.test.ts`)** — structural source assertions in
the style of `tests/mentor-context-ui.test.ts`, stripping comments first:
- `SkillInput.tsx` imports `suggestSkills` and `MAX_PROFILE_SKILLS` from
  `@/config/skills`; contains no `config/db` import and no
  `dangerouslySetInnerHTML`.
- Contains `role="combobox"`, `aria-expanded`, `role="listbox"`,
  `role="option"`, `aria-activedescendant`, and key handlers for `ArrowDown`,
  `ArrowUp`, `Enter`, and `Escape`.
- Contains `maxLength={255}` and the `skills.length >= MAX_PROFILE_SKILLS` guard.
- `ProfileForm.tsx` renders `<SkillInput`, passes `skills={skills}` and
  `onChange={setSkills}`, and no longer contains the old inline
  `placeholder="Type a skill and press Enter..."` input.
- State in the test file's header comment that rendering/keyboard behaviour is
  manual verification, not proven by these structural checks.

- [ ] **Step 1: Write the failing structural test** in
  `tests/profile-skills-ui.test.ts` with the assertions above.
- [ ] **Step 2: Run it to confirm failure**

  Run: `node --import tsx --test tests/profile-skills-ui.test.ts`
  Expected: FAIL — `SkillInput.tsx` does not exist / imports missing.

- [ ] **Step 3: Implement `SkillInput.tsx`** and wire it into `ProfileForm.tsx`.
  Keep `ProfileForm.tsx` responsible for loading/saving only; do not add new
  fetches or API fields.
- [ ] **Step 4: Run tests and typecheck**

  Run: `node --import tsx --test tests/profile-skills-ui.test.ts tests/skills-catalog.test.ts`
  Expected: PASS.
  Run: `npm run typecheck`
  Expected: exit 0.

- [ ] **Step 5: Mutation check the combobox contract**

  Temporarily remove the `maxLength={255}` attribute or the cap guard from
  `SkillInput.tsx`, rerun the structural test to see red, restore
  byte-identically, rerun green.

- [ ] **Step 6: Stop for manual review.** Report changed files and ask the user
  to verify the profile page in the browser (typing, keyboard, custom skill,
  duplicate, cap, dark mode, mobile).

---

### Task 3: Skill-aware mentor prompt and learning manifest

**Files:**
- Create: `lib/mentor-guidance.ts`
- Test: `tests/mentor-guidance.test.ts`
- Modify: `lib/mentor.ts`
- Modify: `tests/mentor-prompt.test.ts`

**Interfaces:**
- Consumes from Task 1: `SKILL_CATALOG`, `SKILL_CATEGORIES`,
  `summarizeSkillCategories`, `type SkillCategory`.
- Produces in `lib/mentor-guidance.ts`:
  ```ts
  export type MentorTrack = { title: string; slug?: string };
  export type MentorPlatformArea = { label: string; href: string };

  export const MENTOR_COURSE_TRACKS: readonly MentorTrack[];
  export const MENTOR_ROADMAP_TRACKS: readonly MentorTrack[];
  export const MENTOR_PLATFORM_AREAS: readonly MentorPlatformArea[];

  export function buildSkillCatalogSection(): string;
  export function buildLearningSection(): string;
  ```
- Consumed by `buildSystemPrompt(user)` in `lib/mentor.ts`; the user context
  type and `/api/mentor/chat` request/response stay unchanged.

**Manifest content:**
- `MENTOR_COURSE_TRACKS` contains the current 9 course titles exactly:
  `Learn HTML — Build Websites From Scratch`, `CSS Essentials — Style the Web`,
  `JavaScript Fundamentals — Code It Yourself`, `TypeScript — Type-Safe
  JavaScript`, `React — Build Interactive UIs`, `Node.js & Express — Backend from
  Scratch`, `Learn SQL — Query Databases From Scratch`, `Git & GitHub — Version
  Control from Scratch`, `Linux Commands — The Terminal from Scratch`.
- `MENTOR_ROADMAP_TRACKS` contains the current 5 roadmap titles + slugs:
  `Frontend Developer` (`frontend`), `Backend Developer` (`backend`),
  `Full Stack Developer` (`full-stack`), `AI Engineer` (`ai-engineer`),
  `System Design` (`system-design`).
- `MENTOR_PLATFORM_AREAS` contains `DSA` (`/dsa`), `System Design`
  (`/system-design`), `Interview Prep` (`/interview`), `Coding Problems`
  (`/problems`), `CV Builder` (`/cv-builder`).
- `buildSkillCatalogSection()` returns one line per category:
  `<Category label>: <comma-separated catalog names>`.
- `buildLearningSection()` returns three bullet lines:
  `- Courses: <course titles joined with "; ">`
  `- Roadmaps: <Title (/roadmaps/slug); ...>`
  `- Also available: <label (href); ...>`

**Prompt changes (`buildSystemPrompt` in `lib/mentor.ts`):**
- Keep the existing user profile lines `Name`, `Bio`, `Skills`, `Points`,
  `Enrolled Courses` and course progress format. Normalize whitespace in each
  skill only for prompt insertion (collapse line breaks/runs of spaces, trim) so
  user-entered text remains on the `- Skills:` line.
- Add `- Skill Areas: <labels from summarizeSkillCategories>` after `- Skills:`;
  show `None yet` when no catalog skill matches.
- Add sections after the profile:
  ```md
  ## Skill Catalog
  <buildSkillCatalogSection()>

  ## Available on LynxDEV
  <buildLearningSection()>
  ```
- Replace the role instructions with these behaviours (numbered 1–7):
  1. Assess level from listed skills and course progress (existing Beginner/
     Intermediate/Advanced criteria preserved).
  2. Use the goal in the user's latest message (target role, stack, project) and
     their bio to decide what is relevant; if there is no clear goal and no
     skills, ask one short clarifying question instead of guessing.
  3. Suggest what to learn next: choose 2–3 specific skills or stacks from the
     Skill Catalog that build on their current skills; skip skills they already
     list; say briefly why each is the next step.
  4. Ground recommendations in `Available on LynxDEV`: use only the listed
     courses, roadmaps, and paths; never invent a course, module, or URL. If the
     best next step is not covered on LynxDEV, say so plainly and still name what
     to learn.
  5. Answer coding questions with clear explanations, code examples, and real-life
     analogies (existing).
  6. Keep responses concise — 3–5 paragraphs max unless they ask for depth
     (existing).
  7. Be encouraging — celebrate progress and make recommendations feel achievable
     (existing).
- Keep the final off-topic steer and "Never give generic advice — always tie it
  to their specific profile above." sentence.

**Tests:**
- `tests/mentor-guidance.test.ts`:
  - Drift: import `allCourses` from `config/courses` and `getAllRoadmaps` from
    `config/roadmaps`; assert `MENTOR_COURSE_TRACKS` titles deep-equal all course
    titles (sorted or in order), `MENTOR_ROADMAP_TRACKS` titles deep-equal all
    roadmap titles + slugs. Adding a course or roadmap without updating the
    manifest must fail.
  - Assert every `MENTOR_PLATFORM_AREAS.href` resolves to an existing route
    directory under `app/(routes)` (`fs.existsSync`), so removed modules fail.
  - `buildSkillCatalogSection()` includes every category label and every
    catalog skill name, separated by newlines.
  - `buildLearningSection()` includes every course title, roadmap title, and
    platform href.
  - Source guard: `lib/mentor-guidance.ts` imports only `@/config/skills` (and
    types), never `config/db`, `config/courses/*`, `config/roadmaps/*`, or React.
- Update `tests/mentor-prompt.test.ts`:
  - Keep existing name/bio/skills/points/course progress/unicode/dangerous
    character tests.
  - Update count/numbering expectations from 5 to 7 instructions and replace the
    stale course-list regex with assertions for the new headers and behaviours.
  - Add: Skill Areas line appears with `Frontend`, `Databases & Data`,
    `DevOps & Cloud` for `React, PostgreSQL, Docker`; `None yet` for unknown
    skills; catalog includes `Next.js`, `MERN Stack`, `System Design`;
    available section includes all 9 current course titles, all 5 roadmap titles,
    `/dsa`, `/cv-builder`; prompt matches `/latest message/`, `/never invent a
    course, module, or URL/`, `/say so plainly/`, `/2–3 specific skills or
    stacks/`, `/skip skills they already list/`; prompt is identical across two
    calls; newline-containing skill renders with whitespace collapsed and does
    not create a new prompt section.
  - Keep "structure verification" ordering Name < Bio < Skills < Points <
    Enrolled Courses; add Skill Areas between Skills and Points.

- [ ] **Step 1: Write the failing tests** in `tests/mentor-guidance.test.ts` and
  update `tests/mentor-prompt.test.ts` with the assertions above.
- [ ] **Step 2: Run the tests to verify failure**

  Run: `node --import tsx --test tests/mentor-guidance.test.ts tests/mentor-prompt.test.ts`
  Expected: FAIL — `lib/mentor-guidance` missing / prompt lacks new sections.

- [ ] **Step 3: Implement `lib/mentor-guidance.ts`, update `lib/mentor.ts`** with
  the new sections and instructions. Keep `buildSystemPrompt` pure.
- [ ] **Step 4: Run the tests and typecheck**

  Run: `node --import tsx --test tests/mentor-guidance.test.ts tests/mentor-prompt.test.ts`
  Expected: PASS.
  Run: `npm run typecheck`
  Expected: exit 0.

- [ ] **Step 5: Mutation checks**

  1. Remove one skill from `MENTOR_COURSE_TRACKS`, run
     `tests/mentor-guidance.test.ts`, confirm drift test red, restore.
  2. Change `say so plainly` to a meaningless phrase in `lib/mentor.ts`, run
     `tests/mentor-prompt.test.ts`, confirm red, restore.
  Restore byte-identically and rerun green.

- [ ] **Step 6: Stop for manual review.** Report prompt size (characters before
  and after), test output, and ask the user to test `/mentor` with their saved
  key on two profiles (one with skills, one empty).

---

### Task 4: Docs, diagram, and final verification

**Files:**
- Create: `diagrams/33-profile-skills-mentor.md`
- Modify: `.agent/feature-tracker.md` (add a row under Phase 3, e.g. 3.6, or
  update the 3.3 note as appropriate)

- [ ] **Step 1: Invoke the `feature-diagram` skill** and create
  `diagrams/33-profile-skills-mentor.md` covering:
  - profile skill input → `suggestSkills` → `onChange` → PATCH → `users.skills`;
  - `/mentor` GET context and POST system prompt assembly;
  - friendlier flow showing saved skills + latest message → skill areas/catalog/
    platform manifest → personalised suggestion, including "not on LynxDEV"
    honesty branch.
- [ ] **Step 2: Update `.agent/feature-tracker.md`** with the feature summary,
  branch/test counts/verification notes (do not mark Done until the user has
  manually tested and committed).
- [ ] **Step 3: Run the full local gates**

  ```bash
  npm test
  npm run typecheck
  npm run format:check
  npm run check:migrations
  npm run build
  ```
  Expected: all pass. If `npm run build` needs `DATABASE_URL` in this
  environment, use the existing configured dev environment or report that gate
  as pending rather than claiming it passed.
- [ ] **Step 4: Manual verification checklist for the user** (do not claim these
  green):
  - `/profile`: focus skill input → featured modern skills appear; type `rea` →
    React appears; select by mouse and by Arrow/Enter; add custom skill; add
    duplicate differing case → blocked; remove chip; add when near/at 50 cap;
    Save → reload → skills persist in DB; dark mode and 375px show no overflow.
  - `/mentor`: with saved skills (e.g. HTML, CSS, JavaScript) ask "What should I
    learn next?" → mentions relevant next skills/stack and existing skills are
    not repeated; ask about a stack LynxDEV does not teach → honest outside
    suggestion, no invented course/link; empty skills + vague question → asks a
    short clarifying question; quick action still works. BYOK required as before.
  - Signed-out profile/mentor behavior unchanged.
- [ ] **Step 5: Stop.** Do not commit. Hand back the full diff and verification
  summary for the user's manual test and commit.

---

## 5. Self-review notes

- **Spec coverage:** Skill suggestions in profile (Tasks 1–2), skills saved to
  DB unchanged (Task 1 constraint + existing route), mentor uses skills + latest
  message + wants to suggest next steps with platform grounding/honesty (Task 3),
  docs/diagram/manual checklist (Task 4).
- **Uncovered risk addressed:** catalog/learning manifest drift, alias duplicate
  exclusion, 50/255 caps, keyboard handling, prompt grounding, prompt injection
  via user skill text, client bundle safety.
- **Proportion:** three code tasks + one docs/verification task; no API route
  rewrite, no schema/migration, no chat persistence.
