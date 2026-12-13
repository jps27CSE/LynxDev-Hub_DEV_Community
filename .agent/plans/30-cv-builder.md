# CV Builder — ATS-safe resume builder for CS roles

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking. Do not commit — the user tests and commits.

**Status:** Planning — awaiting user approval. No code written.

**Goal:** Let a signed-in member build a CV for software-engineering roles from structured data, preview it as a real document, export a **text-based, ATS-parseable PDF**, and keep editing it later from the same browser.

**Non-goals (v1):** server storage, multiple named CVs, DOCX export, AI rewriting/scoring, cover letters, LinkedIn import, photo, multi-column or sidebar layouts, cross-device sync.

**Tech stack (all already in the repo):** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Clerk (route gating only), Zod (import validation), `node:test` via tsx, Prettier. **No new dependency.**

---

## 1. Context

The user asked for a CV module: templates "accepted by Google/Netflix", easy customisation, save-as-PDF, and localStorage persistence. Four decisions were taken in conversation (2026-12-07):

| # | Decision | Consequence |
|---|---|---|
| D0 | **Members-only** — lives inside `app/(routes)`, Clerk-protected | Sidebar entry; no `proxy.ts` change; no sitemap entry |
| D0b | **Browser print-to-PDF** | Print stylesheet, no PDF library, no server render |
| D0c | **3–4 ATS-safe single-column presets** | No multi-column "designy" layouts in v1 |
| D0d | **Editor + live preview + integrity checks** | Deterministic review panel, no AI cost |

### 1.1 The correction that shapes the module

There is **no official Google or Netflix CV template** — neither company publishes one. Google publishes *guidance* (one page, reverse-chronological, "Accomplished [X] as measured by [Y] by doing [Z]"); Netflix publishes nothing. What "Google-accepted" actually means is **a resume the ATS can parse** — Workday, Greenhouse, Lever, iCIMS:

- one column, no tables, no text boxes, no sidebars (parsers read these out of order)
- no photo, icons, skill bars, graphics (dropped; can scramble what survives)
- standard headings — `Experience`, `Projects`, `Skills`, `Education` (not "Where I've worked")
- contact details in the body, not the page header/footer
- **text-based PDF**: selectable text with embedded fonts. A rasterised/screenshot PDF parses as nothing.

So the UI says **"ATS-safe"** and explains what that guarantees. It never implies a company endorsement we cannot defend. That is D1 below and the one substantive disagreement with the brief.

---

## 2. Design decisions and trade-offs

**D1a — The Zod schema lives in `lib/cv/serialize.ts`, not `config/cv/types.ts`.** The repo rule is that `config/*/types.ts` is dependency-free so both Server and Client Components can import it without dragging a runtime into the bundle (`config/roadmaps/types.ts` opens with exactly that note). Zod is a runtime dependency. Consequence: `config/cv/types.ts` holds types, limits and the section union only; the untrusted-input gate sits one layer down, where it is actually called.

**D1 — Sell ATS safety, not brand names.** Every template is single-column, text-only, standard headings. Rejected: decorative two-column templates, because the bad parse is *silent* — the user would only find out after an auto-rejection.

**D2 — localStorage is the only data store.** No `cv` table, no API route.
*Why:* a CV is dense PII. Not writing it to TiDB keeps the free tier free (~0 RU) and removes a whole retention/deletion surface. The repo already ships this pattern: `lib/roadmap-progress.ts` (SSR guards, versioned payload, read-time migration, silent failure in private mode, autosave flush on `pagehide`/`visibilitychange` in `TaskWorkspace.tsx`).
*Cost, stated in the UI:* same browser only, cleared with site data, no cross-device. **JSON export is the backup**, so it is part of v1, not a nice-to-have.

**D3 — Print-to-PDF via a print stylesheet, not a PDF library.** `window.print()` + `@page` + break rules produces real selectable text at zero bytes and zero CPU.
*Rejected:* `html2canvas` + `jsPDF` (rasterises the page — the PDF is an image, which is *the* ATS failure mode); `@react-pdf/renderer` (a second layout implementation, ~150–250 KB, guaranteed to drift from the preview).

**D4 — One renderer, template tokens.** A single `CvDocument` driven by a token object (font stack, type scale, spacing, heading treatment, section order) rather than four hand-written components.
*Why:* one data→markup mapping means a field cannot render in three templates and silently vanish in the fourth. A future bespoke layout (sidebar) would need its own component; that is fine and out of scope.

**D5 — Print isolation through a portal.** Print output is rendered into `#cv-print-root` on `document.body`, hidden on screen, and every other body child is hidden in `@media print`. The on-screen preview stays in the normal layout.
*Why not print the visible preview:* it is nested inside `AppShell`; CSS can hide chrome by `visibility`, but invisible siblings still occupy space and produce blank pages. `display: none` on ancestors would hide the document too. *Fallback if Chrome misbehaves:* clone the node into a hidden iframe — recorded as a risk, task 5 verifies first.

**D6 — Pure logic lives in `lib/cv/`, DOM/localStorage in a thin wrapper.** `parseCvPayload`, `migrateCvPayload`, `reviewCv`, `formatMonthRange`, `estimatePages` are pure; the storage module is ~30 lines calling them.
*Why:* the repo has no DOM renderer in tests (`node:test` only), so anything touching `window` is untestable. This split is what makes review rules — the actual product value — covered.

**D7 — Dates are `YYYY-MM` strings, compared as strings.** `new Date("2024-01")` is parsed as **UTC midnight**, which renders as `Dec 2023` in negative-offset timezones. Formatting is a month-name table lookup; ordering is lexicographic comparison. No `Date` object touches a CV date.

**D8 — Bullets are a newline-separated textarea per entry**, not a mini rich-text list.
*Why:* KISS; adding/removing/reordering lines is native. Review findings address `entryIndex + lineIndex` so a bullet can still be pointed at.

**D9 — Imported JSON is untrusted input.** Validated by a Zod schema (`config/cv/types.ts`) before it can reach storage or React. Render paths are text-only (React escapes); we never build HTML strings, which is the other reason D3 is not an iframe-string renderer.

**D10 — Page count is labelled "estimated".** CSS cannot count pages; we measure the rendered document height at fixed A4 width (794 px @ 96 dpi) and divide. Advisory only, never presented as fact. The browser's print preview remains the authority.

**D11 — The document is always white paper, regardless of app theme.** Preview surface and print output are `#ffffff` / near-black ink. Dark mode styles the app chrome around it, not the CV. (App-wide light-mode debt is pre-existing and out of scope.)

### Data model

```ts
type CvData = {
  contact: { fullName: string; headline: string; email: string; phone: string;
             location: string; website: string; linkedin: string; github: string };
  summary: string;
  skills: { group: string; items: string[] }[];            // Languages / Frameworks / Tools
  experience: CvEntry[];                                    // company, role, location, start, end|null, current, bullets[]
  projects: CvProject[];                                    // name, link, tech[], start|null, end|null, current, bullets[]
  education: CvEducation[];                                 // institution, degree, location, start|null, end|null, details
  extras: { label: string; items: string[] }[];             // awards, certifications, publications, open source
};
```

**`""` means "absent"** for every optional text field — not `undefined`, not `null`. Imported and edited JSON must round-trip to an identical shape, and no renderer should branch on `undefined` vs `""`. `end` is `null` exactly when `current` is true (enforced by the schema for experience and projects; **not** applied to education, where `null` just means no end date).

Stored envelope: `{ version: 1, updatedAt: string, data: CvData }` under `lynxdev:cv:v1`. Versioned so a future multi-CV change migrates instead of discarding. `lib/cv/serialize.ts` is the only module allowed to `JSON.parse` CV data; it rejects a payload over `MAX_PAYLOAD_CHARS` (256 KB) **before** parsing.

### Review rules (deterministic, `lib/cv/review.ts`)

| Rule | Severity | Rationale |
|---|---|---|
| Missing name / email / phone | error | Recruiter cannot reply |
| Experience entry with no start date, or `end` earlier than `start` | error | Reads as sloppy at a glance |
| Bullet longer than ~160 chars | warning | Wraps past two lines at 10.5 pt |
| Bullet with no digit | warning | Unquantified impact; Google's XYZ formula |
| Bullet opening with a weak verb (`responsible for`, `worked on`, `helped`, `assisted`) | warning | Passive framing |
| Zero skills or fewer than 5 | warning | Keyword matching is how ATS ranks |
| Zero projects | warning | For juniors this is the strongest section |
| Summary longer than 3 lines | tip | Recruiters skim |
| Estimated pages > 1 | tip | Advisory; legitimate for 10+ yrs |
| Duplicate bullet text across entries | warning | Copy-paste residue |

Findings carry `{ id, severity, section, entryIndex?, lineIndex?, message }`; clicking one focuses that field.

The table is grouped by *intent*, but a finding needs a stable machine id per
condition — the UI filters and tests assert on it. So the ten rows expand to
fourteen ids, and that expansion is the contract, not an implementation detail:

| id | severity | condition |
|---|---|---|
| `contact.missing-name` | error | `fullName` blank after trim |
| `contact.missing-email` | error | `email` blank after trim |
| `contact.missing-phone` | error | `phone` blank after trim |
| `experience.missing-start` | error | `start` is not `YYYY-MM` |
| `experience.missing-end` | error | `current` is false and `end` is null/invalid |
| `experience.reversed-dates` | error | both valid and `end < start` |
| `bullet.too-long` | warning | `length > 160`, one finding per bullet |
| `bullet.no-metric` | warning | no `/\d/`, one finding per bullet |
| `bullet.weak-opener` | warning | opens with a weak verb, one finding per bullet |
| `bullet.duplicate` | warning | same normalised text later in experience **or** projects |
| `skills.too-few` | warning | fewer than 5 items across all groups |
| `projects.none` | warning | `projects.length === 0` |
| `summary.too-long` | tip | `ceil(length / 95) > 3` |
| `pages.too-many` | tip | `estimatedPages > 1`, only when the caller measured it |

`message` names the location by index and section, never by echoing the
company name or bullet text — findings can reach a tooltip or a log, and a CV
is PII.

### Templates

| id | Look | Section order |
|---|---|---|
| `standard` | Georgia serif, large name, thin rule, small-caps headings | Experience → Projects → Skills → Education |
| `modern` | Helvetica/Arial sans, bold name, accent rule, tracking-wide uppercase headings | Experience → Projects → Skills → Education |
| `compact` | Sans, smaller scale and tighter rhythm, aimed at fitting one page | Experience → Projects → Skills → Education |
| `academic` | Serif, education-first, includes Publications & Coursework | Education → Research/Publications → Experience → Skills |

All four: body 10–11 pt, 12–15 mm margins, no colour except a single accent rule, no icons, single column.

---

## 3. File structure

| File | Responsibility |
|---|---|
| `config/cv/types.ts` (new) | `CvData` + limits + section union. **Dependency-free** — no Zod import (see §1.2) |
| `config/cv/templates.ts` (new) | template registry: id, label, description, token object, section order |
| `config/cv/example.ts` (new) | one coherent CS example CV ("load example") — also the review engine's clean fixture |
| `lib/cv/serialize.ts` (new) | Zod schema (untrusted-input gate), `parseCvPayload` (returns `migrated` for the pre-versioning bare-object shape), `createEmptyCv`, `serializeCv`, JSON import/export shape |
| `lib/cv/storage.ts` (new) | SSR-safe localStorage wrapper over serialize (roadmap-progress pattern) |
| `lib/cv/dates.ts` (new) | `formatMonth`, `formatRange`, `compareMonths`, `isValidMonth` |
| `lib/cv/review.ts` (new) | pure findings engine |
| `lib/cv/pages.ts` (new) | `estimatePages(contentHeightPx, template)` pure |
| `app/(routes)/cv-builder/page.tsx` (new) | server shell: metadata, heading, renders `<CvBuilder />` |
| `app/(routes)/cv-builder/_components/CvBuilder.tsx` (new) | client owner of state, autosave, toolbar |
| `app/(routes)/cv-builder/_components/CvEditor.tsx` (new) | section forms (contact, summary, skills, experience, projects, education, extras) |
| `app/(routes)/cv-builder/_components/CvPreview.tsx` (new) | on-screen A4 page + template picker + page estimate |
| `app/(routes)/cv-builder/_components/CvReviewPanel.tsx` (new) | findings list, severity, jump-to-field |
| `app/(routes)/cv-builder/_components/CvToolbar.tsx` (new) | print, template, JSON export/import, reset, load example |
| `app/(routes)/cv-builder/_components/PrintPortal.tsx` (new) | portalled print copy + per-job `@page` size style |
| `components/cv/CvDocument.tsx` (new) | the single renderer, token-driven |
| `app/globals.css` (modify) | `@media print` isolation + `.cv-*` tokens and break rules |
| `app/(routes)/_components/Sidebar.tsx` (modify) | nav entry with `FileUser` icon |
| `tests/cv-serialize.test.ts` (new) | envelope parsing, migration, corruption, untrusted JSON |
| `tests/cv-review.test.ts` (new) | every rule fires and does not fire; example CV is clean |
| `tests/cv-dates.test.ts` (new) | month formatting across timezones, range ordering |
| `tests/cv-templates.test.ts` (new) | manifest gate both directions: template ids ↔ tokens ↔ section order |

Route: `/cv-builder`, dynamic (Clerk-gated), no sitemap/prefetch change. Metadata declares its own `openGraph`/`twitter` block (root-layout objects do not deep-merge — Known Debt).

---

## 4. Tasks

Sequential; each ends with a manual-test handoff. **No agent commits.**

- [ ] **Task 1 — Data model, dates, serialization (pure).**
  `config/cv/types.ts`, `lib/cv/dates.ts`, `lib/cv/serialize.ts` + `tests/cv-dates.test.ts`, `tests/cv-serialize.test.ts`.
  *Accept:* empty/corrupt/future-version/legacy payloads produce documented results; unknown fields dropped; import rejects a non-object, a wrong version and a missing `contact`; month formatting never shifts month under `TZ=America/Los_Angeles`. *Mutation check:* delete the version guard, confirm red, restore.

- [ ] **Task 2 — Review engine (pure).**
  `lib/cv/review.ts`, `config/cv/example.ts` + `tests/cv-review.test.ts`.
  *Accept:* a firing and a non-firing case per rule; empty CV yields the documented minimum set; the shipped example yields zero errors. *Mutation check:* weaken the digit rule, confirm red, restore.

- [ ] **Task 3 — Template registry + renderer + route shell.**
  `config/cv/templates.ts`, `components/cv/CvDocument.tsx`, `page.tsx`, `CvBuilder` skeleton rendering the example CV; `tests/cv-templates.test.ts`.
  *Accept:* four presets render every section; changing preset re-renders; unknown template id falls back to `standard`; template manifest has no orphan tokens or unlisted sections.

- [ ] **Task 4 — Editor + live wiring + autosave.**
  `CvEditor`, toolbar, storage wiring, debounce 500 ms + flush on `pagehide`/`visibilitychange`/unmount; skeleton until `useEffect` has read storage (SSR renders the empty state, so no hydration mismatch).
  *Accept:* edits appear in the preview immediately; reload restores; corrupted storage falls back to empty with a toast, not a crash; adding/removing/reordering entries works; tabs never trap focus.

- [ ] **Task 5 — Print pipeline.**
  `PrintPortal`, `@media print` isolation in `globals.css`, `@page` size injection (A4 default, Letter toggle), `break-inside: avoid` on entries and headings, page estimate.
  *Accept (measured in Chrome, not reasoned):* printed output contains the document only — no sidebar, header, banner or toast; no blank pages; a long CV breaks between entries, never between a job title and its first bullet; A4 and Letter both fill the page correctly; estimated page count within ±1 of the print dialog.

- [ ] **Task 6 — Review panel.**
  Findings list with severity colouring, counts, click-to-focus, empty state ("no issues"), advisory labelling for the page-count tip.
  *Accept:* each finding navigates to its field; the panel updates as you type; zero findings renders a success state, not a blank box.

- [ ] **Task 7 — JSON export/import, reset, load example.**
  Download `.json` via Blob; import via file input → Zod → replace with confirm; reset via `AlertDialog`; load example.
  *Accept:* round-trip export→import is lossless; a hand-edited file with a bad field is rejected with a readable message and leaves current data untouched; oversized file rejected before parse.

- [ ] **Task 8 — Navigation, metadata, records.**
  Sidebar entry, own `openGraph`/`twitter`, plan status + `.agent/feature-tracker.md` row, feature diagram via the **feature-diagram** skill (`diagrams/NN-cv-builder.md`).

---

## 5. Verification (manual, signed in)

1. `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check`.
2. `/cv-builder` from the sidebar; reload after typing — data survives.
3. Each of the four templates: screen preview and printed output match.
4. Print on a CV long enough to be 2 pages — check breaks, margins, no chrome.
5. Import the exported JSON after clearing site data — CV returns.
6. Dark mode and light mode: app chrome follows theme, **document stays white paper**.
7. Mobile 375 px: editor usable, preview scrolls horizontally inside its own container only.
8. Signed out: `/cv-builder` redirects to sign-in.

## 6. Risks

- **Print CSS is the highest-risk part.** Chrome is the reference; Firefox/Safari dialogs differ. Fallback documented in D5.
- Printing from inside `AppShell` depends on the portal rule `body > *:not(#cv-print-root) { display: none }`. Open Next dev overlays (`nextjs-portal`) must be excluded explicitly.
- `@page` size cannot be switched by a class; it is injected per print job as a `<style>` element (verified in task 5).
- Judge-quality of ATS parsing is **not** verifiable in this repo. The plan claims "text-based, single-column, standard headings" — a measured property — not "passes Workday".
- No renderer in the test harness: `CvDocument` markup is unasserted (the iframe/sandbox situation in `tests/editor.test.ts` is the precedent — say so in-file).

## 7. Open questions

None blocking. Deferred to a later plan if wanted: multiple named CVs (envelope already versioned for it), one-click PDF (`@react-pdf`), DOCX, and an AI rewrite pass that reuses the existing Mistral route pattern.

---

## 8. Task 1 record (implemented 2026-12-07)

**Shipped, uncommitted:** `config/cv/types.ts` (136), `lib/cv/dates.ts` (114), `lib/cv/serialize.ts` (313), `tests/cv-dates.test.ts` (252), `tests/cv-serialize.test.ts` (638).

**Deviations from §2, each now the record:**
1. **Zod lives in `lib/cv/serialize.ts`, not `config/cv/types.ts`** (D1a). Reason: `config/*/types.ts` is dependency-free in this repo; Zod is a runtime. §2 and §3 updated.
2. **Optional text is required-empty-string, not optional** — `""` means absent. One shape for imported and edited data; no `undefined` branch in any renderer.
3. **`CV_LIMITS` exists** (not in the original plan): one `as const` table of max lengths and array sizes, shared by the schema and (later) the editor. `maxSkillGroups` / `maxExtraGroups` were added after the first pass, which bounded items *within* a group but not the number of groups.
4. **`MAX_PAYLOAD_CHARS = 256 * 1024` gated before `JSON.parse`.** Not just for memory: an oversized string should not be parsed to discover it is oversized.
5. **Any numeric `version` that is not the current one is refused**, including older numbers. There is no v0 envelope to migrate — the only older shape is the bare `CvData` object, which is accepted and flagged `migrated: true`. Inventing a migration for a version that never shipped would be guessing.

**Measured:** full suite **752 → 810** (127 suites, 6.8 s), `tsc --noEmit` exit 0, Prettier clean on all five files. Dates suite green under `TZ=America/Los_Angeles` and `TZ=Asia/Kolkata` (the in-process test documents intent; the `TZ=` run is the actual assertion).

**Mutations observed red, restored byte-identically:**
- remove the future-version refusal → `a future envelope version is refused…` fails (`true !== false`)
- remove `current → end: null` → `current experience normalises a stale end date…` fails (`'2023-05' !== null`)
- replace the month `refine` with `z.string()` (lead agent) → 2 failures, sha256 restored to the pre-mutation value

**Removed by the lead agent during review:** an unused `parseCvData` helper in `serialize.ts` — dead code, and the repo standard is none.

**Not proven by this task:** the document renderer and the print pipeline (Tasks 3 and 5); `parseCvPayload` validates shape, not whether an ATS can read the output. No `npm run build` was run — Task 1 changes no route or client import, so the build exercises nothing new; that gate belongs to Task 3.

---

## 9. Task 2 record (implemented 2026-12-07)

**Shipped, uncommitted:** `config/cv/example.ts` (146), `lib/cv/review.ts` (415), `tests/cv-review.test.ts` (569).

**The finding ids are the contract**, and they are now written down in §2 rather than implied by a grouped table. Fourteen ids, each stable, because the review panel (Task 6) filters on them and the tests assert on them.

**The cross-file invariant no single agent could check, and it holds.** `config/cv/example.ts` and `lib/cv/review.ts` were written concurrently without either importing the other. The example is also the engine's clean fixture, so `reviewCv(EXAMPLE_CV)` must return `[]`. Measured: **0 findings**, summary `{errors:0, warnings:0, tips:0, total:0}`, and still 0 with `estimatedPages: 1`. This is the check that would catch a rule that is too aggressive or an example that quietly violates the advice it teaches. It is not in `tests/` — the two files are in separate modules by design, so the assertion lives in review rather than in a unit test. **Task 3 should promote it to a test once `example.ts` and `review.ts` both exist and a test may import either.**

**Ordering, and the one place it reads oddly.** Findings sort by `CV_SECTIONS` order → `entryIndex` → `lineIndex` → `id`. The id tiebreak is the final one on purpose: it makes display order independent of the order findings are pushed, so a refactor that adds a rule cannot silently reorder the panel. The visible consequence is that an empty CV lists `contact.missing-email` before `contact.missing-name` (alphabetical, not document order). Kept, pinned in the test with the reason, and left for Task 6 to present in field order if it cares.

**Interface note for Task 6 — `pages.too-many` has no section of its own.** `CvSection` has no `layouts` member, so the page-count tip is emitted with `section: "summary"`, `field: "layout"`. A focus handler that looks up `field` inside `section` will find nothing under `summary`. Task 6 must special-case `field === "layout"` (scroll to the page control) — do not infer focus targets from `section` alone.

**Decisions the sub-agents made that the spec left open:**
- The example applies the "no real names" rule to universities too, not only employers — a real institution plus a real-shaped name implies a real person just as strongly.
- One project carries `current: true, end: null` **and** `link: ""`, so the "current project" and "absent link" paths are exercised by the same fixture.
- Bullet locations skip empty/whitespace-only lines entirely: an empty line being typed is not a defect.

**Measured:** `tests/cv-review.test.ts` 24/24. Full suite **810 → 834** (127 suites, 11.0 s), `tsc --noEmit` exit 0, Prettier clean on all three files.

**Mutations observed red, restored byte-identically** (`lib/cv/review.ts` sha256 `18c0adbf…86be6df6` before and after each):
- `bullet.too-long` threshold `160 → 1600` → `bullet.too-long fires per offending bullet…` fails (`0 !== 1`)
- `WEAK_OPENERS` emptied → `bullet.weak-opener fires for passive openers…` fails (`[]` vs `[0,1,2,3,4,5]`)
- `MIN_SKILL_ITEMS` `5 → 0` (lead agent) → 3 failures (empty-CV set, the skills rule, and the ordering test)

**A mutation that proved nothing, recorded because it nearly passed as evidence.** The lead agent's first attempt replaced `totalSkillItems < 5`, which is not the code — the constant is `MIN_SKILL_ITEMS`. The replace silently found nothing, the suite ran green, and green looked like a passing mutation. The anchor check (`if (s === b) throw`) is what caught it. **A mutation whose anchor does not match is a no-op, and a no-op that reports green is worse than no check at all.**

**Not proven by this task:** the review panel UI (Task 6) and the DOM page measurement (Task 5). `summary.too-long` uses a 95-char-per-line heuristic and `pages.too-many` only fires when a caller supplies `estimatedPages` — neither is a measurement of the rendered page. The engine also cannot tell whether an ATS can parse the PDF; it checks the advice, not the output.

---

## 10. Task 7 record (implemented 2026-12-10, committed `359bf9e`)

**Shipped:** JSON export/import (`Download JSON`, `Import JSON` + hidden file input), import confirm dialog, paper-size persistence, and three library invariants. Task 4 had already shipped reset (Clear) and load-example behind `AlertDialog`, so Task 7 did not rebuild them.

**Files:** `lib/cv/storage.ts` (`buildCvFileName`, `CV_PAPER_KEY`, `loadPaperSize`, `savePaperSize`, `writeRaw` → `writeAt`), `lib/cv/serialize.ts` (`updatedAt` normalisation, issue cap, readable size message), `CvBuilder.tsx` (export/import handlers, pending-import state, paper persistence), `CvToolbar.tsx` (two buttons, hidden input, controlled dialog), `page.tsx` (one sentence), plus 16 new tests.

**Decisions, each a deviation worth reviewing:**

1. **`updatedAt` is normalised, not validated (the S3 finding, resolved differently).** Validating it in the schema would turn a valid CV into `recovered` — i.e. delete it — over a field no screen displays. `parseCvPayload` now returns the timestamp when it matches an ISO shape and `null` when it does not. Two tests pin it; adding `.datetime()` to `envelopeSchema` fails them, which is the intended red.
2. **Issue messages are capped at three, then "(+N more)".** `{"contact":{}}` fails 14 checks and the import path shows this string in a toast; the uncapped version was a wall of text on a phone. Pinned by a test that asserts exactly three clauses.
3. **Paper size lives under `lynxdev:cv:paper:v1`, outside the envelope.** Inside it, saving a printing preference would need a version bump (re-arming the `unsupported` conflict path) and an export made on Letter would impose a page size on its reader. An unrecognised stored value falls back to A4 *without* rewriting the key, so an older build reading a newer value destroys nothing.
4. **Import is validated before it is applied, applied through `handleChange`, and confirmed in a dialog.** One writer, one gate, one debounce — an import behaves exactly like typing. A rejected file never touches the current CV (asserted: the stored value is byte-identical after a failed import).
5. **The byte pre-check is an early refusal, not the gate.** `file.size` is bytes and UTF-8 never uses fewer bytes than code units, so it can never let an over-limit payload through; `importCvJson` remains the gate. Documented in-code because the two limits look interchangeable.
6. **Object URL revoked after 1 s, not synchronously.** Firefox can drop a blob download whose URL is gone before it resolved; the same-task revoke worked in Chrome and was invisible in review.
7. **The paused-import reason is visible text, not a `title`.** Browsers do not dispatch hover to a disabled control, so a tooltip on the disabled Import button is text nobody can read. The conflict notice carries the explanation.

**Measured:** full suite **1002 → 1018** (154 suites, 7.2 s), `tsc --noEmit` exit 0, Prettier clean on all seven files, build clean with **`/cv-builder` still prerendered (`○`)**. `tests/cv-storage.test.ts` 39, `tests/cv-serialize.test.ts` 36.

**Mutations observed red, restored byte-identically** (`serialize.ts` `c7d42616…53752b`, `storage.ts` `d2caa39c…b0d860` before and after each):
- `isIsoTimestamp` → `return true` → *a malformed updatedAt is normalised to null…* fails
- paper written into `CV_STORAGE_KEY` → *paper size round-trips through its own key…* fails (this also records a defect introduced and caught during the task: `writeRaw` took its key implicitly)
- `buildCvFileName` dated with `toISOString().slice(0, 10)` → *dates the file in the local calendar…* fails **under `TZ=America/Los_Angeles` and stays green under `TZ=UTC`**, measured both ways. The assertion only bites in a negative-offset zone, which is exactly the bug it describes.
- `MAX_REPORTED_ISSUES` `3 → 100` → *a payload failing many fields names three…* fails

**Not proven here (manual, in Chrome):** the download actually firing and landing with the `.json` name; the file picker, `accept` filtering, same-file re-selection (`event.target.value = ""` is written but unexercised); the confirm dialog's focus trap, Escape, and its "Download current CV" escape hatch; an import surviving reload through autosave; the paper choice surviving reload; the now-four-button row at 375 px and in dark mode. `node:test` cannot click — there is no DOM renderer in this repo.

---

## 11. Task 8 record (implemented 2026-12-10, committed `359bf9e`)

**Shipped:** the sidebar entry, the plan/tracker record, and `diagrams/30-cv-builder.md`.

**Files:** `app/(routes)/_components/Sidebar.tsx` (one import, one entry), `diagrams/30-cv-builder.md` (new), this record.

**Decisions:**

1. **The entry sits with `Editor`, not with the learning modules.** `CV Builder` is a tool that produces a document, not a course; the list now reads Dashboard → Courses → Interview → Problems → DSA → System Design → Roadmaps → Editor → CV Builder → Blog. Icon `FileUser`. Active state comes free from the shared `href` prefix check.
2. **"Own `openGraph`/`twitter`" was already satisfied in Task 3.** `page.tsx` has declared its own `metadata`, `openGraph`, `twitter` and `robots: noindex` since the shell was built (the root-layout objects do not deep-merge — Known Debt), so Task 8 verified it rather than restating it. Nothing to change; saying so here so a future reader does not assume the block was added late.
3. **Not added: a public link, a sitemap entry, or a dashboard card.** The tool is member-only and `noindex`; the sitemap deliberately omits it.

**Measured:** `tsc --noEmit` exit 0, Prettier clean, `npm run build` clean with 251 static pages and `/cv-builder` still prerendered (`○`), full suite unchanged at **1018 / 154**.

**Gap, recorded rather than fixed:** the sidebar's `links` array is hand-maintained and **nothing asserts that each `href` resolves** — a typo renders a working-looking link that 404s, and neither `tsc` nor the build notices. This is the same drift class as the blog TOC gate (`npm run check:blog-toc`) and the template manifest test, but it would need `links` extracted to a testable module and a both-directions check against `app/**/page.tsx`. Deliberately out of scope for this task; `/cv-builder` was verified by clicking it.

**Not proven here:** the Mermaid sources are not rendered by any gate in this repo — no Mermaid CLI is installed. They are hand-checked for render-safe labels; the first person to open the file in a renderer is the first verification.

## 12. Fix round A–H (implemented 2026-12-10, uncommitted pending manual test)

**Trigger:** security + QA review of `1b95982..359bf9e` (both PASS WITH ISSUES, no critical). The lead reproduced both headline defects before fixing.

**Findings fixed (A–H):**
- **A — draft start month is valid state.** `monthString` now accepts `""` (via `superRefine`) while keeping the exact malformed-month message (`must be a YYYY-MM month (e.g. 2024-03)`). `""` means "not chosen yet"; the review engine already reports `experience.missing-start` and `formatRange` renders nothing for it. This removed two measured costs of the old design: a single blank start froze autosave for the whole CV, and `exportCvJson` produced a file `importCvJson` rejected.
- **B — write gate reports a reason.** Added `inspectCvSavability` (`{ ok: true } | { ok: false, reason: "invalid" | "too-large", message }`); `isCvSavable` delegates to it. The "too large" message carries the measured KB size and the 256 KB cap.
- **C — export refuses non-round-trippable drafts.** `handleExport` gates on `inspectCvSavability` and toasts an error (no download) instead of producing a backup this build cannot import.
- **D — conflict state is honest.** Download is disabled while `savingPaused` (`!hydrated || savingPaused`), the conflict notice explains that the screen is empty so there is nothing to export, and the Clear dialog copy is conditional (`savingPaused` → "this build cannot read or export it").
- **E — any `version` key means "envelope".** `parseCvPayload` now treats an object with an own `version` property as an envelope; a non-numeric version returns `unsupported-version` (keeps the CV) instead of falling into the legacy branch that would be rejected and deleted by `loadCv`.
- **F — migration write-back is size-guarded.** A legacy payload that fits the cap can grow past it once wrapped in an envelope; the migrated value is returned for the session but only written back when `migrated.length <= MAX_PAYLOAD_CHARS`. Skipping the write costs one repeated migration; writing it cost the CV.
- **G — "Download current CV" in the import dialog no longer cancels the import.** It now exports and leaves the dialog open so the picked file can still be applied.
- **H — import toast no longer promises a save.** The toast says "now in the editor"; the save indicator owns the persistence claim (the write is debounced 500 ms).

**Files:** `lib/cv/serialize.ts`, `lib/cv/edit.ts`, `lib/cv/storage.ts`, `app/(routes)/cv-builder/_components/CvBuilder.tsx`, `app/(routes)/cv-builder/_components/CvToolbar.tsx`, `tests/cv-serialize.test.ts`, `tests/cv-edit.test.ts`, `tests/cv-storage.test.ts`.

**Measured:** `npx tsc --noEmit` exit 0. Full suite **1028 pass / 154 suites / 0 fail** (baseline 1018). Prettier clean. `npm run build` clean with `/cv-builder` still prerendered (`○`).

**Mutations observed red, restored byte-identically** (`serialize.ts` `847a923b…71d278b`, `storage.ts` `9454a64a…c1dbf75`, `edit.ts` `9916885b…c6bd743`, `CvBuilder.tsx` `954be067…5930dc2` before/after each):
- `monthString` reverted to reject `""` → 4 failures (edit write-gate, serialize draft-accept, storage load-draft, storage import-draft).
- `version` detection reverted to numeric-only → 3 failures (two serialize non-numeric-version cases, storage unsupported-kept case).
- migration length guard removed → 1 failure (`loadCv migrates a legacy CV but does not write back when the envelope would exceed the cap`).
- `inspectCvSavability` forced to `{ ok: true }` → 2 failures (malformed-start still refused, too-large reports size/not-date).
- export gate removed in `CvBuilder.tsx` → **no node:test caught it** (expected: download firing / toast is not renderable under `node:test`; no DOM renderer in this repo). Restored; covered by manual check below.

**Not proven here (manual, in Chrome):** download actually fires and is named; file picker / accept / same-file re-selection; dialog focus trap, Escape, and "Download current CV" leaving the import pending; an imported CV surviving reload through autosave; a too-large CV showing the "Too large to save" indicator (and refusing export) in the real UI; `version:"2"` stored value producing the paused/conflict state; dark mode; 375 px layout.

**Manual test checklist (for the user):**
1. Add an experience row, leave start month blank, type a company name → reload: the draft survives (no "could not read your saved CV" toast) and the review panel shows the missing-start finding.
2. With that draft, click Download JSON → export is refused with a clear toast (no file downloaded). Fill the start month → export succeeds.
3. Import the exported file back → confirm dialog shows; click "Download current CV" inside the dialog → a file downloads and the dialog stays open; then "Replace with import" applies it. Toast says "now in the editor" (no save promise).
4. Simulate conflict: in DevTools set `localStorage["lynxdev:cv:v1"]` to `{"version":"2","data":{}}`, reload → banner shows "saving paused", Download JSON and Import JSON are disabled with reasons, Clear dialog warns there is no readable copy to download.
5. Oversized-state indicator is not reachable through normal typing (schema limits sit under the cap after A), but the unit tests pin the reason/copy; confirm no regression on normal save indicator ("Saved in this browser" after an edit).

## 13. Post-review fix T1 — truthful writes + quarantine (committed `d4c01d6`)

Source: `docs/production-review-cv-builder.md` (committed `037d1f3`), findings **L-1** and **R-2**.

**L-1 — the indicator could claim a write that never happened.** `writeAt` caught every
`setItem` error and returned `void`, `saveCv` returned `void`, and `persist` returned
`"ok"` unconditionally, so quota-full / blocked / private-mode storage still showed
"Saved in this browser" over a CV that was never written.

- `writeAt` → `boolean`; `saveCv` → `CvSaveResult` (`{ ok: true }` |
  `{ ok: false; reason: "unavailable" | "write-failed" }`), still never throwing.
- `persist` maps a refusal to a new `"storage-failed"` indicator state and toasts
  **once per session** on the autosave path only; `flush` (pagehide/hidden/unmount)
  updates the indicator where a toast could not be seen.
- Download stays enabled: a CV that cannot be written is still valid, and export is
  the escape hatch.

**R-2 — a corrupt payload was deleted, not quarantined.** The `recovered` branch now
copies the raw value to `lynxdev:cv:recovered:v1` before clearing the CV key, guarded by
the existing `MAX_PAYLOAD_CHARS` (an over-cap value may be what filled the quota). The
returned status, the one-time toast and the `unsupported`/whitespace-`empty`/migration
guarantees are unchanged.

**Files:** `lib/cv/storage.ts`, `app/(routes)/cv-builder/_components/CvBuilder.tsx`,
`app/(routes)/cv-builder/_components/CvToolbar.tsx`, `tests/cv-storage.test.ts`.

**Measured:** `npx tsc --noEmit` exit 0; `npm test` **1034 pass / 154 suites / 0 fail**
(baseline 1028); Prettier clean; `npm run build` clean with `/cv-builder` still `○`.
Two mutations observed red and restored byte-identically (`storage.ts`
`46460252…`): the quarantine cap guard removed → over-cap test red; `saveCv` returning
`{ ok: true }` unconditionally → `write-failed` test red. Both re-verified by the lead.

**Not proven here:** the amber indicator and the once-per-session toast are `.tsx` with
no renderer in this repo. Manual: override `Storage.prototype.setItem` to throw for
`lynxdev:cv:v1`, type, confirm one toast + amber copy + working Download; restore and
confirm "Saved in this browser" returns. Also: corrupt value → one-time recovery toast,
raw string present at the quarantine key, second reload clean.

**Decision recorded, not implemented here:** `clearCv` does not yet remove the quarantine
key. It is being closed with the per-user scoping work (T2), where clearing also has to
be scoped — a shared device must not keep a copy after "Clear".

## 14. Post-review fix T2 — per-user storage keys (implemented 2026-12-11, uncommitted)

Source: `docs/production-review-cv-builder.md`, finding **S-1**. The CV used one
origin-wide key (`lynxdev:cv:v1`), so on a shared browser user B loaded user A's CV after
A signed out — name, email, phone, employers — and B's first edit overwrote it.

**API change (required, not optional):** `loadCv(userId)`, `saveCv(userId, data)` and
`clearCv(userId)`. `CV_STORAGE_KEY`/`CV_RECOVERED_KEY` became `CV_STORAGE_PREFIX`,
`cvStorageKey(userId)` (`lynxdev:cv:v1:<id>`) and `cvRecoveredKey(userId)`. An optional
scope would invite a future caller to fall back to the shared key, which is the defect.

**One-time legacy adoption.** When the scoped key is `null` (not `""` — a blank value is
the user's) and the legacy value is within `MAX_PAYLOAD_CHARS` *and* parses, the raw
string is copied to the scoped key (preserving `version`/`updatedAt`), the legacy key is
removed only after that write succeeded, and the normal parse flow continues (so
migration still writes back). Invalid/oversized/newer-version legacy values are left
untouched and the user starts `empty`: this build cannot know whose CV it is, so deleting
or quarantining it under the current user would destroy someone else's data. Accepted
consequence, recorded in code: the first user to load after deploy claims the pre-existing
CV, then the legacy key is gone.

**Quarantine is per user** (`lynxdev:cv:recovered:v1:<id>`) — a quarantined CV is still a
CV. `clearCv` now removes the scoped CV **and** the scoped quarantine, leaving `paper` and
other users alone. Paper size stays global: a device printing preference, not PII.

**`CvBuilder.tsx`** uses `useUser()` client-side — **not** server `auth()` — so
`/cv-builder` stays prerendered (`○`); reading the id on the server would make it a
function-per-request and invalidate the review's cost model (§1). The load effect is gated
on `isUserLoaded && userId`; the id is mirrored into `userIdRef` so `persist` stays a
stable `[]`-dep callback that refuses to write while the id is unknown (no shared-key
fallback). `loadedUserId` makes `ready = hydrated && loadedUserId === userId`, so the frame
between a same-tab account switch and the load renders the skeleton instead of the previous
user's document. A signed-out state (unreachable behind `proxy.ts`) renders an honest
`Alert` rather than a skeleton that never resolves.

**Files:** `lib/cv/storage.ts`, `app/(routes)/cv-builder/_components/CvBuilder.tsx`,
`tests/cv-storage.test.ts`.

**Measured:** `npx tsc --noEmit` exit 0; `npm test` **1045 pass / 154 suites / 0 fail**
(1034 → +11; storage suite 60); Prettier clean; `npm run build` clean with `/cv-builder`
still `○`. Mutations re-run by the lead and restored byte-identically (`storage.ts`
`6399c9c9…fd09c9`): `cvStorageKey` ignoring the id → 10 failures; quarantine delete
removed from `clearCv` → 1 failure.

**Not reachable by `node:test` (manual):** the `useUser` gate, the same-tab account-switch
reset (no stale document, no write to the new user's key), the signed-out `Alert`, and the
skeleton → builder transition.

**Manual test checklist:**
1. Signed in as A, edit a CV with a distinctive name; after the indicator says "Saved in
   this browser", DevTools shows `lynxdev:cv:v1:<A id>` (`await window.Clerk.user.id`).
2. Sign out, sign in as B in the same browser → the builder is empty, no A data anywhere
   on screen; `lynxdev:cv:v1:<B id>` is absent.
3. B types → B's key appears; sign back in as A → A's CV is intact and B's key is untouched.
4. Adoption: remove the scoped key, copy its value into `lynxdev:cv:v1`, reload as A →
   the CV reappears, the legacy key is gone, the scoped key is rewritten.
5. Clear as A → both `lynxdev:cv:v1:<A id>` and `lynxdev:cv:recovered:v1:<A id>` are gone;
   `lynxdev:cv:paper:v1` and B's keys remain.

## 15. Post-review fix T3 — keystroke cost (implemented 2026-12-11, uncommitted)

Source: `docs/production-review-cv-builder.md`, findings **P-1** (every keystroke re-rendered
every section/row: 25 ms at 3 jobs, 122 ms at 24 entries, 466 ms at the schema maximum),
**P-2** (the hidden print copy re-rendered per keystroke) and **P-3** (`CvPreview` rebuilt
its `ResizeObserver` and re-subscribed `fonts.ready` per keystroke).

**The hazard that shaped the design.** Every row handler closed over `data`
(`onChange(updateExperience(data, index, …))`). Memoizing a row under that pattern is a
silent data-loss bug: an untouched row keeps the old root in its closures, so editing
section B after typing in section A applies B's patch to a stale document and discards
A's edit. A `memo` comparator that ignores function props would hide the same bug. So the
editor moved to a **stable `dispatch(updater)`** in `CvBuilder` (`useCallback([])` reading
`dataRef.current`, the same reasoning as a functional `setState` updater); every handler is
`dispatch((current) => updateX(current, …))`. `handleChange` remains for absolute writes
(import, load example, clear).

**Component boundaries.** `CvEditor` takes `{ data, dispatch }` and passes **slices**:
`contact`+`summary`, `skills`, `experience`, `projects`, `education`, `extras`. Sections and
their rows (`SkillGroupRow`, `ExperienceRow`, `ProjectRow`, `EducationRow`,
`ExtraGroupRow`) are `memo` with default shallow compare, resting on the identity guarantee
`lib/cv/edit.ts` already provides and `tests/cv-edit.test.ts` pins ("unchanged branches keep
identity"). No custom comparator, no `data` closure left in the tree (69 updater call
sites, zero value-passing).

**Cost split.** The editor reads live `data` (deferring the input would make typing lag).
`CvPreview` and the review panel (with `findings`/`summary`) read
`useDeferredValue(data)`. `PrintPortal` stays on live `data`: it costs 1–15 ms, and a
deferred value could print a stale CV if the user hits Ctrl+P immediately after typing —
correctness wins. `onPageEstimate` is now a stable `useCallback`.

**`CvPreview`.** `measure` is a `useCallback` over template/paper/callback (not `data`); the
`ResizeObserver` and the `fonts.ready` subscription are mounted once per template/paper
choice; re-measurement is a `useLayoutEffect` keyed on `data`, so the page-count tip lands
in the same paint as the text without rebuilding an observer graph.

**Files:** `CvBuilder.tsx`, `CvEditor.tsx`, `CvPreview.tsx`, the six section files, and
`tests/cv-editor-ids.test.ts` (only the props: `onChange` → `dispatch`; assertions untouched).

**Measured:** `npx tsc --noEmit` exit 0; `npm test` **1045 pass / 154 suites / 0 fail**;
Prettier clean; `npm run build` clean with `/cv-builder` still `○`. DOM shape unchanged:
`EXAMPLE_CV` renders 1,148 elements and 107 ids / 107 unique; the empty CV 86 elements and
23 ids — the membership gate in `tests/cv-editor-ids.test.ts` still passes.

**Not provable here.** `react-dom/server` ignores `memo` and this repo has no DOM renderer,
so **no perf number is claimed**. The change is structural (untouched slices/rows now
receive `===`-equal props) and its acceptance is a Chrome trace: 8-job CV, 4× CPU throttle,
type continuously in one Company field — no long task > 50 ms, React DevTools "highlight
updates" lights only the edited row, and the stale-clobber regression check (type "ABC" in
job 1, immediately "XYZ" in job 2, job 1 still reads "ABC") passes.

## 16. Post-review fix T4 — cross-tab guard, saved-at, backup nudge (implemented 2026-12-11, uncommitted)

Source: `docs/production-review-cv-builder.md`, findings **R-1** (silent eviction + no save timestamp) and **R-3** (two tabs overwrite each other silently).

**Design decisions.** The cross-tab pause is deliberately separate from the version-conflict pause: there the screen holds no readable CV (Download disabled), here the screen holds the readable one (Download stays available; only Import is disabled). `isCvStorageEvent(key, userId)` matches only this user's CV key and `localStorage.clear()` (`key === null`); paper preference and the export marker are not this document. Backup nudge uses a pure `shouldSuggestBackup` with injected `nowMs` (24 h gate, export-at-or-after-edit silences it, unparseable dates never nag). `navigator.storage.persist()` is fire-and-forget, best-effort, no UI promise. Reload is the only resolution for the cross-tab guard; no auto-merge.

**Lead fix after the agent returned:** `handleClear` lifted the version-conflict pause but not the cross-tab one. After a tab blocks and the user clicks the confirmed **Clear**, the other tab's copy is deleted from storage, so the guard should lift like the version-conflict one — otherwise the fresh CV after Clear could never autosave and would be lost on the reload the notice prescribed. `handleClear` now resets `writesBlockedRef` and `setWritesBlocked(false)`.

**Component boundaries.** `CvLoadResult.updatedAt` added (envelope tag for `loaded`/`migrated`, null otherwise). Storage gains `cvExportedKey`/`loadCvExportMarker`/`markCvExported`/`isCvStorageEvent`; the marker is not a CV and `clearCv` leaves it. `CvBuilder` gains `savedAt`, `exportedAt`, `nowMs` (sampled in the load effect), a `storage` listener that drops the debounce, pauses writes via `persist` → `"paused"`, and sets `writesBlocked`; the nudge renders above the grid as `BackupNudge` (session-only dismissal, Download reuses `handleExport`, which stamps the marker). `CvToolbar`'s `SaveIndicator` shows the saved time: `Saved in this browser · 11 Dec 2026, 14:03`; the cross-tab branch outranks the per-write states.

**Files:** `lib/cv/backup.ts`, `lib/cv/storage.ts`, `app/(routes)/cv-builder/_components/CvBuilder.tsx`, `CvToolbar.tsx`, new `_components/BackupNudge.tsx`, `tests/cv-backup.test.ts`, `tests/cv-storage.test.ts` (14 added) — 7 files.

**Verified:** `npx tsc --noEmit` exit 0; `npm test` 1072 pass / 0 fail / 154 suites; Prettier clean on all touched files; `npm run build` clean, `/cv-builder` still `○`. Mutation checks re-run by the lead: `isCvStorageEvent` → `return false` produced 2 failures; removing the 24 h gate in `shouldSuggestBackup` produced 3 failures; both files restored byte-identically (sha256 match).

**Not provable here:** the `storage` listener, the Reload button, nudge rendering/dismissal, `navigator.storage.persist()`, and the indicator branch order are React/DOM behaviour with no renderer in this repo.

## 17. Post-review fix T5 — payload cap above the schema, template persistence (implemented 2026-12-12, uncommitted)

Source: `docs/production-review-cv-builder.md` findings **P-4** (the schema allows a CV that
cannot be saved) and #13 (paper persists, template does not).

**P-4 — cap raised 256 KB → 1 MB.** The review measured 654.6 KB from a fixture that filled
only experience and projects. The honest maximum fills *every* section to its `CV_LIMITS`
bound (contact, summary, 10 skill groups × 30 items, 30 + 30 entries × 20 × 500-char bullets,
30 education, 10 extra groups × 20 items): **804,409 chars / 785.6 KB**, measured with a
scratch `tsx` script rather than extrapolated. 1 MB covers that with ~244 KB headroom and
still fits a typical ~5 MB origin quota next to the quarantine copy. The cap is a
"refuse absurd paste/drag" guard, not a CPU guard — measured parse is 0.34 ms at 183 KB.

**Why raise, not tighten `CV_LIMITS`.** Tightening would make already-stored CVs fail
validation, take the `recovered` branch and be deleted — the exact data-loss class T1 and
fix round A closed. Raising costs one constant and one test.

**Three consequences, all recorded rather than left implicit.**
1. `tests/cv-storage.test.ts` gains `schemaMaxCv()` and a save → load round-trip. It also
   asserts the fixture is **larger than the old 256 KB cap**, so a future `CV_LIMITS` trim
   cannot quietly stop it exercising the bug; lowering the cap below the schema fails
   loudly.
2. `too-large` is no longer reachable from editor data. The `cv-edit` test that pinned the
   message was rebuilt on a CV *beyond* the schema (30 × 20 × 2,500-char bullets ≈ 1.5 MB),
   so the branch and its size-before-validation ordering stay covered. The message now
   derives the KB figure from `MAX_PAYLOAD_CHARS` instead of hardcoding 256.
3. The legacy-migration write-back guard (`bare fits, envelope does not`) became unreachable
   for schema-valid data, because the envelope cannot push a valid payload over the cap.
   The guard stays as defence in depth for a future limits/cap change; its unit test was
   **deleted** rather than rewritten to construct an invalid CV, and the storage comment
   now says the window is unreachable and names the round-trip test that keeps the
   invariant honest.

**Template persistence.** `CV_TEMPLATE_KEY = "lynxdev:cv:template:v1"` mirrors the paper
key exactly: outside the CV envelope (a layout preference is not document content, and an
export must not impose one device's template on its reader), **not per user**, untouched by
`clearCv`. `loadTemplateId()` normalises through the registry (`getCvTemplate(raw).id`) so a
stored id for a removed preset cannot reach the picker as an option that renders nothing;
an unreadable/absent value returns the default **without writing back** (a read must not
create or destroy the key). `saveTemplateId()` normalises before writing, so a future call
site cannot persist a value the next load has to correct. It is deliberately **not** part of
`isCvStorageEvent`: another tab switching template is not this document changing, so it must
not pause writes. `CvBuilder` restores both preferences in the existing mount effect — not in
`useState` initialisers — because server and first client render must agree (hydration), and
writes changes immediately via `handleTemplateChange` (a one-value preference, not the
debounced document).

**Files:** `lib/cv/serialize.ts` (constant + rationale), `lib/cv/storage.ts` (key, load/save,
`clearCv` doc, migration-guard comment), `app/(routes)/cv-builder/_components/CvBuilder.tsx`
(imports, restore, handler), `tests/cv-storage.test.ts` (+6 incl. the round-trip),
`tests/cv-edit.test.ts` (rebuilt too-large fixture) — 5 files.

**Verified:** `npx tsc --noEmit` exit 0; `npm test` **1078 pass / 154 suites / 0 fail**;
Prettier clean on all touched files; `npm run build` clean with `/cv-builder` still `○`.
Five mutations observed red and restored byte-identically (sha256): cap → 256 KB
(schema-max round-trip fails); `loadTemplateId` stops normalising (unknown-id fallback
fails); `saveTemplateId` stops normalising (normalisation test fails); `clearCv` also
removes the template key (clear test fails); `isCvStorageEvent` matches the template key
(cross-tab ignores test fails).

**Not provable here:** restoring the template after a real reload, the picker's active
state, and hydration ordering are browser behaviour; `node:test` stubs storage and this repo
has no DOM renderer.

## 18. Post-review fix T6 — failure telemetry, route error boundary (implemented 2026-12-12, uncommitted)

Source: `docs/production-review-cv-builder.md` findings **M-1** (operationally
invisible) and **M-2** (no route error boundary).

**The review's recommended carrier does not exist on this plan.** M-1 proposed
`track()` from `@vercel/analytics`. Checked against Vercel's pricing table on
2026-12-12: **custom events are Pro/Enterprise only**; the Hobby column reads
*Custom Events: “-”*, and the 50,000 included events are page views. `track()`
on this deployment is inert, so shipping it would have added a call site that
reports nothing — the same failure the repo already records for
`check:system-design` (named, never written) and the unwired blog TOC gate.

**Carrier: one authenticated log line.** `POST /api/cv/telemetry` —
Clerk `auth()`, per-instance 20/min (`lib/memory-rate-limit`, not the TiDB
counter: spending two statements to guard a log line about the database not
being involved would cost more than the failures it reports), Zod-validated,
`log.warn("cv.failure", { event, reason })`, 204. `lib/logger` already drains
`error`/`warn` to `LOG_DRAIN_URL`, so the durability story is a config value
that existed before this task, not a new vendor.

**Payload is a closed set, and that is the whole security design.**
`lib/cv/telemetry.ts` declares a discriminated union
(`cv.load` → recovered|unsupported; `cv.save` → invalid|too-large|storage-failed;
`cv.import` → `CvParseFailure`; `cv.render` → crash) plus
`CV_FAILURE_REASONS`, the runtime mirror the route validates with
`superRefine`. No free-form field: not a name, not a file name, not a field
value, not the user id, not the error message. `error.message` in particular is
never rendered or reported — a thrown parser message quotes the offending
shape, and this component both renders and reports. The route records no user
id: counts are the question ("how many people hit `recovered`"), and a Clerk id
is an identifier the log does not need.

**Two decisions worth their reasons.**
1. *Dedupe is in memory, not `sessionStorage`.* The subsystem under report is
   often the one that is broken — quota full, storage blocked, private mode —
   so a diagnostic must not depend on it. `sessionStorage` would throw or
   no-op in exactly the case this exists to capture. The cost stated plainly:
   a full page reload is a new "session" here, so one user who reloads three
   times counts three times.
2. *`keepalive: true`.* One call site is `flush`, which runs on `pagehide`; an
   ordinary fetch is cancelled by the unload it is reporting on. Same reason
   `lib/logger`'s drain uses it.

**Single write path, not per-toast.** `cv.save` is reported inside `persist`,
not beside each toast, so autosave, `flush`, and any future caller are covered
by one call. `cv.import` reasons come from `CvImportResult`, which gained
`reason: CvParseFailure` — carried through from `parseCvPayload` rather than
re-derived, so the parser and the log cannot disagree. `handleImportFile`
reports the early `file.size` refusal separately, but as the same pair.

**M-2.** `app/(routes)/cv-builder/error.tsx` — own copy (the app-level
`PageError` says "We couldn't load this page", which is false for a
client-only tool that never loaded anything from the server), **Reload** as the
primary action (a deterministic crash re-throws through `reset()`), `reset()` as
a secondary for a transient one, and one `cv.render/crash` report. It states
that the saved CV is still in this browser because that is true: a render
exception does not touch `localStorage`, and only autosave is ever at risk.

**Files:** `lib/cv/telemetry.ts` (new), `app/api/cv/telemetry/route.ts` (new),
`app/(routes)/cv-builder/error.tsx` (new), `lib/cv/storage.ts` (`CvImportResult`
reason), `app/(routes)/cv-builder/_components/CvBuilder.tsx` (four call sites),
`config/rate-limits.ts` (explicit entry), `tests/cv-telemetry.test.ts` (new, 11),
`tests/cv-storage.test.ts` (4 import-reason assertions) — 8 files.

**Verified:** `npx tsc --noEmit` exit 0; `npm test` **1089 pass / 154 suites /
0 fail**; Prettier clean; `npm run build` clean, `/cv-builder` still `○`, new
route `ƒ /api/cv/telemetry`. Mutations observed red and restored
byte-identically: `Object.hasOwn` → `in` (prototype-key test); dedupe removed
(2 tests); validator → `return true` (2 tests); `importCvJson` reason
hardcoded (3 storage tests).

**The table-drift gate was measured in both directions, and the first comment
was wrong.** The initial comment claimed a missing reason fails `tsc`. It does
not: `satisfies` rejects a reason the union forbids (adding `"bogus"` → TS2322)
but does not require exhaustiveness, so deleting `"corrupt"` compiles. The
manifest test catches that narrower case by feeding the parser one real input per
reason; `tsc` catches the wider one. The comment now says exactly that. This is
the same lesson as `DEEPENED_LESSONS` in the DSA module — a ratchet is only a
gate if you have seen it fail.

**Not provable here:** the route handler (auth, rate limit, log emission) has no
test — this repo has no API-route integration harness, and saying "the handler
looks right" is not coverage; the error boundary's render and its Reload button
are DOM behaviour with no renderer; and every report after the first per page
load is dropped by design, which a manual check must not read as "broken".
Without `LOG_DRAIN_URL` configured, Hobby runtime logs are short-lived, so the
drain is what makes this durable — it is a deployment decision, not a code one.

## 19. Post-review fix P-5 — memoise the storage probe (implemented 2026-12-13, uncommitted)

Source: `docs/production-review-cv-builder.md` finding **P-5**.

**What was wrong.** `getStorage()` ran on *every* storage operation, and each
call wrote and then deleted `__cv_storage_probe__` to prove the origin is
usable. Measured call sites: one per 500 ms autosave, plus every load/save of
the paper size and template id. So typing cost two synchronous `Storage`
operations and a transient key per save, on the same main thread that P-1 already
measured at 25–466 ms per keystroke. Two ops is not the dominant cost — P-1 is —
but it is the only part of that path that does work no user asked for.

**What changed.** One module-level `probedStorage: StorageLike | null` holding
the object whose probe succeeded.

- **Identity, not a boolean.** A module-level `let probed = false` would have
  been smaller and wrong here in two directions: the test harness swaps
  `globalThis.localStorage` between cases (so case *N* would hand its handle to
  case *N+1*), and a future call site that reads a second `Storage` object
  (sessionStorage diagnostics, a migration path) would be served the first one.
  Comparing the object means each new object proves itself exactly once.
- **Only success is cached.** Caching the failure would strand any user who
  unblocks storage mid-session — dismisses a permission prompt, frees quota —
  until they reload, and the failure path is not the hot one. The cost is that
  the probe still runs on every call while storage is refusing writes; that is
  the correct trade because those calls are already failing and reported.
- **No test-only reset export.** The identity comparison is its own seam: the
  harness gets a fresh probe for free by installing a fresh object, and a
  production caller cannot reach a "pretend you haven't probed" switch.

**Tests** — `tests/cv-storage.test.ts`, three cases (+3, 1089 → 1092):
`CountingStorage` counts `setItem("__cv_storage_probe__")` and a full
save/save/load/prefs/prefs sequence must probe **once**; two different installed
objects must probe **once each**; an `IntermittentStorage` whose probe throws
must be retried once unblocked and then save and load successfully.

The counting class duplicates the probe key literal on purpose: renaming the
constant in the module without updating the test drives the count to 0 and the
assertion fails, instead of the test silently asserting nothing.

**Verified:** `npx tsc --noEmit` exit 0; `npm test` **1092 pass / 154 suites /
0 fail**; Prettier clean; `npm run build` clean and `/cv-builder` still `○`.
Three mutations observed red and restored byte-identically
(sha256 `cdb9401d…bb922ce`): dropping the identity short-circuit (2 tests red),
substituting a module-level boolean (3 red, including the failed-probe case),
and assigning `probedStorage` *before* the probe so failures are cached (1 red).

**Not provable here:** that the probe now runs once per *page load* in a real
browser. The unit proves once per storage object per module instance; the page
lifetime claim rests on the browser handing back one `Storage` object per
origin, which is spec, not measurement. The visible gain on the autosave path
needs the same Chrome trace that T3/P-1 still owes.
