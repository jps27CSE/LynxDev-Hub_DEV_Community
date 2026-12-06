# DSA Visuals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every DSA lesson that needs a visual gets one — a hand-authored `visual` section with frames that pass the content gate — so the deep-dive lessons stop being prose-only.

**Architecture:** Content-only feature. Frames are authored into existing lesson sections in `config/dsa/modules/*.ts` using the already-shipped `DsaFrame` contract and renderers; no new component, renderer, or API surface.

**Tech Stack:** Next.js 16 App Router, TypeScript strict, Drizzle-free content layer, `node:test` via `tsx`, post-build runner `scripts/check-dsa.ts`, Tailwind/shadcn visual components under `components/dsa/`.

**Spec:** `docs/superpowers/specs/2026-12-02-dsa-visuals-design.md`

## Global Constraints

- Frames are authored, not computed (spec decision; `DsaFrame` contract).
- Renderer kinds fixed to: `array`, `tree`, `graph`, `linkedlist`, `stack`, `queue`, `heap`.
- Frame validity (gate): `state.kind === frame.kind`, at least one frame per visual.
- Captions: one sentence, beginner language.
- Sources: 2–3 per lesson (gate-enforced); content-depth floor untouched by visuals.
- `lib/dsa/content-rules.ts` stays dependency-free apart from the type import (I.9).
- Tests stay database-free; no new dependencies.

## Review Focus

- Frame kind/state mismatch — must stay green via the existing gate (`visual-kind-mismatch`, `visual-no-frames`).
- Frames must actually trace the lesson's mechanism (content correctness) — manual/render verification.
- Caption quality — one sentence, beginner language; not machine-checkable, manual pass.
- Coverage judgment — lessons skipped as definition-only must be the right ones.
- Rendered behaviour — no overflow, visuals render at 375 px and 1600 px, dark mode.

---

## Tasks

**Coverage rule (from the spec):** author frames for lessons whose deep-dive
contains a worked trace or invariant that a frame sequence can carry; skip
definition-only lessons. Each task below lists its target lessons explicitly,
so the skip judgment is made per cluster during authoring, not silently applied.

### Task 1: Author visuals for the arrays + searching cluster

**Files:**
- Modify: `config/dsa/modules/arrays-and-strings.ts` (array-basics, prefix-sums)
- Modify: `config/dsa/modules/searching.ts` (linear-search, search-on-answer)

**Interfaces:**
- Consumes: existing `DsaLessonSection` visual variant `{ kind: "visual"; title; frames: DsaFrame[] }`.
- Produces: authored visual frames in the two module files, mirroring the shape of `arrays-and-strings/two-pointers`.

- [ ] **Step 1: Author the frames**
  - For each listed lesson, add a `visual` section with 2–6 frames using the `array` renderer where the mechanism is array-shaped (prefix sums, linear scan, binary-search-style scan).
- [ ] **Step 2: Run the content checks**
  - `npx tsc --noEmit`
  - `npm test` (content rules: `visual-no-frames`, `visual-kind-mismatch`)
- [ ] **Step 3: Build + check**
  - `npm run build`, then `npm run check:dsa`

### Task 2: Author visuals for the trees + linked-lists cluster

**Files:**
- Modify: `config/dsa/modules/binary-trees.ts` (representation, height-and-diameter)
- Modify: `config/dsa/modules/linked-lists.ts` (basics, operations, cycle-detection, merge-lists)

**Interfaces:** same as Task 1, with `tree` and `linkedlist` renderers respectively.

- [ ] **Step 1: Author the frames**
  - Tree-shaped lessons use `tree` frames (nodes/children/highlight); linked-list lessons use `linkedlist` frames (nodes + `next` + head/highlight).
- [ ] **Step 2: Run the content checks** (as Task 1)
- [ ] **Step 3: Build + check** (as Task 1)

### Task 3: Author visuals for the sorting + hashing cluster

**Files:**
- Modify: `config/dsa/modules/sorting.ts` (elementary-sorts, merge-sort, quick-sort, linear-sorts)
- Modify: `config/dsa/modules/hashing.ts` (hash-functions, collisions, maps-and-sets, frequency-patterns)

**Interfaces:** `array` renderer for sorts; `array` renderer for frequency patterns / hashing counters.

- [ ] **Step 1: Author the frames**
- [ ] **Step 2: Run the content checks**
- [ ] **Step 3: Build + check**

### Task 4: Author visuals for the stacks/queues/two-pointer/recursion + BST + heaps cluster

**Files:**
- Modify: `config/dsa/modules/stacks-and-queues.ts` (monotonic-stack, lru-cache)
- Modify: `config/dsa/modules/two-pointers-and-sliding-window.ts` (two-pointers, advanced-windows)
- Modify: `config/dsa/modules/recursion-and-backtracking.ts` (recursion-patterns, subsets-and-permutations, backtracking)
- Modify: `config/dsa/modules/binary-search-trees.ts` (bst-property, operations, bst-problems)
- Modify: `config/dsa/modules/heaps.ts` (heap-basics, heap-operations, top-k)

**Interfaces:** `stack`, `queue`, `array`, `tree`, `heap` renderers as appropriate.

- [ ] **Step 1: Author the frames**
- [ ] **Step 2: Run the content checks**
- [ ] **Step 3: Build + check**

### Task 5: Author visuals for the greedy + graphs cluster

**Files:**
- Modify: `config/dsa/modules/greedy.ts` (greedy-basics, interval-scheduling, classic-greedy)
- Modify: `config/dsa/modules/graphs.ts` (traversals, shortest-paths, mst-and-union-find)

**Interfaces:** `graph` renderer for graphs; greedy may map to `array`/`graph`.

- [ ] **Step 1: Author the frames**
- [ ] **Step 2: Run the content checks**
- [ ] **Step 3: Build + check**

### Task 6: Author visuals for the DP + tries + advanced-topics cluster

**Files:**
- Modify: `config/dsa/modules/dynamic-programming.ts` (dp-basics, one-d-dp, two-d-dp, knapsack)
- Modify: `config/dsa/modules/tries.ts` (trie-basics, trie-problems)
- Modify: `config/dsa/modules/advanced-topics.ts` (bit-manipulation, segment-tree, string-algorithms)

**Interfaces:** `array`/`tree` renderers (DP table → array-like; trie → tree; segment-tree → tree).

- [ ] **Step 1: Author the frames**
- [ ] **Step 2: Run the content checks**
- [ ] **Step 3: Build + check**

### Task 7: Verification sweep + handoff

**Files:**
- Modify: `.agent/plans/29-dsa-content-depth.md` (slice log entry)
- Modify: `.agent/feature-tracker.md` (row 7.1)

- [x] **Step 1: Full gate run** — `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run check:dsa`, `npm run format:check`
- [ ] **Step 2: Render-check authored lessons** via the CDP harness at 375 px and 1600 px (no overflow, frames advance, TOC fine) — attempted via in-app browser against `npm run dev`; `/dsa/*` lesson routes redirect to `/sign-in` without an authenticated session, so the signed-in render check could not run from this session and remains with the user
- [ ] **Step 3: Update plan + tracker**

### Task 7 status — 2026-12-05

Full gate run on the final Task 6 tree: `tsc --noEmit` clean, `npm test` 752 pass, `npm run build` clean, `npm run check:dsa` all passed (59/59 depth), `npm run format:check` green. Render check via in-app browser attempted; blocked at auth. Plan + tracker updates in flight.

---

## Execution

After self-review of this plan, hand off to the human partner:

> Plan complete and saved to `docs/superpowers/plans/2026-12-02-dsa-visuals.md`. Please review the plan. Does it capture what you want?

Then choose an execution method:

- **Subagent-driven** — fresh subagent per task, fresh reviewer per task, whole-branch review at end. Recommended here: content tasks are highly context-heavy (frame-by-frame authoring), and a fresh reviewer catching a bad frame sequence is worth it.
- **Native** — I implement each task in this session, then one fresh reviewer on the branch.

Which would you prefer, and does the plan capture what you want? If you have already supplied an execution method, say so.
