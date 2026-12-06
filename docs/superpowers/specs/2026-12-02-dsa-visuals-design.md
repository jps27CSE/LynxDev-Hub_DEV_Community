# DSA Visuals — Design

**Date:** 2026-12-02
**Topic:** Add step-through visuals to DSA lessons that need them

## Intent and why

The DSA content-depth pass (plan `29-dsa-content-depth.md`) ended with all 59
lessons deep in prose — scenario, worked trace, invariant/proof, derived cost,
failure modes, runnable code, recap. Depth went from ~60 words to 650–1,435 words
per lesson.

What did not come along: animation. The platform already ships a visual layer
that almost nobody uses — a `visual` lesson section carrying hand-authored
`DsaFrame[]` step-throughs, seven renderer kinds (`array`, `tree`, `graph`,
`linkedlist`, `stack`, `queue`, `heap`), a `VisualPlayer`, and content-gate
checks (`visual-no-frames`, `visual-kind-mismatch`). But only **7 of 59 lessons**
have a visual section; the other ~52 are prose + source links (frequently
VisuAlgo) and never *show* the mechanism.

The user's directive: **add a visual in every chapter where visual needed**.

## Goals / non-goals / anti-goals

- **Goals**
  - Every lesson where a mechanism/trace genuinely warrants an animation gets a
    `visual` section whose frames pass the content gate.
  - The visual layer stays honest: frames are authored, validated, and rendered.
- **Non-goals**
  - New renderer kinds. The seven existing are the contract; adding an eighth is a
    separate decision.
  - Computed frames (derive frames from code at runtime). The type contract says
    frames are authored, not computed.
  - Video sections. The `video` section kind already exists and is untouched.
- **Anti-goals**
  - Forcing animations into lessons that are pure definitions (e.g. "what is
    DSA?") where a frame sequence would be theatre.
  - Weakening the content gate to make adding visuals easier.

## Constraints

- Frame shape: `{ id, kind, caption, state }`; `state.kind` must equal `kind`;
  captions are one sentence in beginner language.
- Renderer-specific state payloads are discriminated unions — a missed field is a
  compile error, so frames are type-safe by construction.
- Visual sections are excluded from prose word count (`PROSE_KINDS`), so the
  depth gate is unaffected by adding visuals.
- Sources remain capped at 2–3 per lesson (gate-enforced).

## Approaches

1. **Author frames into every lesson missing a visual, mechanism-first.**
   Recommended lean. Biggest content slice; risk of thin frames; natural slice
   order follows the existing epic pattern (module clusters).
2. Curated subset — hand-pick lessons where a visual clearly helps.
3. Skip lessons without a frame sequence.

## Decisions

- Adopt **approach 1**, ordered by module cluster mirroring the content-depth
  epic: foundations → complexity → arrays+searching → trees+lists → sorting+hashing
  → stacks+queues+two-pointer+recursion → BSTs+heaps → greedy+graphs → DP+tries+advanced.
- Within each cluster, author frames for lessons whose deep-dive now contains a
  worked trace or invariant that a frame sequence can carry; skip lessons that are
  definition-only.

## What's left

- Author frames per lesson (content), verify gates, render-check, plan + tracker
  records, follow the human-verification gate (manual test, then user commits).
