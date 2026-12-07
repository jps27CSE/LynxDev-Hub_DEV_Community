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
| `lib/cv/serialize.ts` (new) | Zod schema (untrusted-input gate), `parseCvPayload`, `migrateCvPayload`, `createEmptyCv`, JSON import/export shape |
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
