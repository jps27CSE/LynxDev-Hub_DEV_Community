# LynxDEV 3.0 — DSA Release Marketing Surfaces

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the LynxDEV 3.0 release announcement across the app's marketing surfaces (home page, login page, What's New page) and bump the app version to 3.0.

**Architecture:** Content/copy release that mirrors the v2.5 release pattern (commit `2a77d8c feat(release): v2.5 — announce Developer Roadmaps across the app`): version bump in `package.json` → rewrite `WHATS_NEW` → update Hero/Features/Footer on the home page + sign-in platform points → README badge.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Tailwind v4, lucide-react icons, `config/whats-new.ts` as the single source of release copy.

**Spec:** Design approved 2026-12-06 in conversation ("update home page and login page with DSA information, bump version up 3.0 and update whats new page"). Short design: v3.0 announces the completed DSA module — 18 modules, 59 deep-dive lessons, 6 build tasks — plus step-through visuals, folding in the v2.5 framing ("Plus everything from 2.5…").

## Global Constraints

- App version lives in `package.json`; `lib/app-version.ts` re-exports it as `APP_VERSION`. Bump to `3.0.0` in `package.json` + `package-lock.json` + `README.md` badge.
- `WHATS_NEW.version` is `APP_VERSION` (auto); `highlight` must be the major.minor substring of the `headline` or the page's split-render drops text (`headline.split(highlight)`).
- DSA copy moves from the stale "220+ problems" bank framing to learning-path framing: 18 modules, 59 deep-dive lessons, 6 build tasks (verified via `lib/dsa/view-model.ts` → `dsaTotals`).
- No new components; extend existing card/bullet shapes. No agent commits (human verification gate).

## Review Focus

1. Copy accuracy: every number on the new surfaces must match the real DSA totals (18 / 59 / 6) and not drift from `lib/dsa/view-model.ts`.
2. Whats New headline rendering: after setting `highlight: "3.0"`, the headline must still split into the correct before/after text.
3. Version consistency: `package.json` + lockfile + README badge must agree, or the update toast / badge show mismatched versions.

---

### Task 1: Bump app version to 3.0.0

**Files:**
- Modify: `package.json:3`
- Modify: `package-lock.json`
- Modify: `README.md:23`

**Interfaces:** Produces: `APP_VERSION = "3.0.0"` consumed by `components/VersionBadge.tsx`, `components/VersionUpdateNotification.tsx`, `config/whats-new.ts`.

- [ ] **Step 1: Bump `package.json` version to `3.0.0`**
- [ ] **Step 2: Sync version fields in `package-lock.json`**
- [ ] **Step 3: Update README badge to `Version-3.0.0`**
- [ ] **Step 4: Verify** `APP_VERSION` resolves to `3.0.0` (typecheck or scratch read)

### Task 2: Rewrite What's New for v3.0

**Files:**
- Modify: `config/whats-new.ts:23-104`

**Interfaces:** Produces: `WHATS_NEW` consumed by `app/whats-new/page.tsx` (version, highlight, headline, summary, features, fixesSummary).

- [ ] **Step 1: Set v3.0 release fields** — `version: APP_VERSION`, `highlight: "3.0"`, `headline: "LynxDEV 3.0 is here"`.
- [ ] **Step 2: Rewrite `summary`** — lead with the DSA deep-dive release; keep "Plus everything from 2.5 …" framing.
- [ ] **Step 3: Add DSA feature cards** — Deep-Dive Lessons, Step-Through Visuals, Build Tasks (place ahead of existing carry-over cards).
- [ ] **Step 4: Prepend fixes entries** for the new content gates/visuals.

### Task 3: Update home page surfaces with DSA info

**Files:**
- Modify: `app/_components/Hero.tsx`
- Modify: `app/_components/Features.tsx`
- Modify: `app/_components/Footer.tsx`

**Interfaces:** Consumes: `stats` / `TerminalLines` / `features` / `footerLinks` local data. Produces: DSA info present on `/` for signed-out visitors.

- [ ] **Step 1: Hero** — update intro paragraph + terminal DSA line to the 18-module / 59-lesson framing.
- [ ] **Step 2: Features** — upgrade DSA card description to the deep-dive story.
- [ ] **Step 3: Footer** — add DSA link to `/dsa`.

### Task 4: Update login page DSA info

**Files:**
- Modify: `app/(auth)/sign-in/[[...sign-in]]/page.tsx`

**Interfaces:** Consumes: `platformPoints` array. Produces: refreshed DSA bullet + intro paragraph on `/sign-in`.

- [ ] **Step 1: Update DSA platform bullet** — "18-module DSA path — deep-dive lessons, step-through animations, build tasks".
- [ ] **Step 2: Refresh intro paragraph** DSA phrasing.

### Task 5: Verify

- [ ] **Step 1:** `npx prettier --check` on touched files; `npx tsc --noEmit`.
- [ ] **Step 2:** `npm test` (no new logic — copy only; ensure existing suite stays green).
- [ ] **Step 3:** `npm run build` (green required before commit).
- [ ] **Step 4:** Manual `npm run dev` pass — `/`, `/sign-in`, `/whats-new` (dark mode, responsive).

---

Self-review: covered copy-accuracy, headline split, version consistency. No test additions warranted (pure copy; existing gates cover regressions).

Plan complete and saved to `docs/superpowers/plans/2026-12-06-dsa-release-v3.md`. Please review the plan. Does it capture what you want?

Which execution approach should we use?

- **Subagent-driven** — a fresh subagent implements each task and a fresh reviewer checks it before the next one starts, then a whole-branch review at the end. Most thorough; costs a fresh context per task and per review.
- **Native** — I implement every task myself in this session, then one fresh reviewer on the most capable model checks the whole branch. Cheapest and fastest; no independent review until the end.

For this plan I recommend **native**, because the tasks are small, sequential, copy-only edits whose interfaces are decided up front and which depend on each other only through content (no code interfaces).

Does the plan capture what you want, and which approach should we use?
