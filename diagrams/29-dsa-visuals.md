### DSA Step-Through Visuals — hand-authored frame playback

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Learner
  participant NX as Next.js App Router
  participant REG as config/dsa registry
  participant VP as VisualPlayer client
  participant R as Visual renderer

  Note over U,VP: Phase 1 Lesson render — content carries the animation
  U->>NX: GET /dsa/:module/lesson/:slug
  NX->>REG: getLesson module slug
  REG-->>NX: sections incl visual frames and code
  NX-->>U: HTML prose column, contents rail, prev/next, frames
  U->>VP: click Play Next Prev or press arrows space
  VP->>VP: advance frame index client only no network
  VP-->>U: render frame N via frame state kind
  U->>R: renderer draws current frame
  R-->>U: frame pixels (array/tree/graph/linkedlist/stack/queue/heap)
  VP->>VP: pause play speed change
  VP-->>U: re-render same frame

  Note over U,VP: Phase 2 Content authoring — frames are data
  C->>REG: mutate module content visual frames
  REG-->>C: module content holds frames
  C->>REG: re-validate via check-dsa
  REG-->>C: green
```

**Key files**: `config/dsa/types.ts` (`DsaFrame`, `DsaVisualKind`, section contract), `config/dsa/modules/*.ts` (hand-authored `frames` arrays), `components/dsa/VisualPlayer.tsx` (index state, Prev/Next/Play/Pause, speed, timeline, keyboard), `components/dsa/visualizers/*Visualizer.tsx` (array, tree, graph, linkedlist, stack, queue, heap), `components/dsa/DsaLessonView.tsx` (section switch), `lib/dsa/content-rules.ts` + `scripts/check-dsa.ts` (the authoring gates).

**Step-by-step actions**:

1. **Author** — a content author writes a `visual` section: `title`, `frames[]` with stable `id`, `kind` and a renderer-shaped `state` (array values/pointers/range; tree nodes/root/highlight; graph nodes/edges/highlight; linkedlist head/next/pointers; stack values/highlight; queue values/highlight; heap values/highlight). Caption is one beginner-language sentence.
2. **Validate** — `npm run check:dsa` runs slug integrity, content model, depth, sources, sections and route checks; the content gate holds every lesson to the depth/scope/recap rules and the visual is excluded from prose word count.
3. **Render** — the lesson Server Component emits the visual section into the HTML; the client `VisualPlayer` receives frames as props and keeps the frame index in local state (no server round-trip, no network for frame changes).
4. **Play** — Prev/Next/Play/Pause, playback speed, per-frame timeline scrubber, keyboard (left/right/space). The frame's `state.kind` selects the renderer.
5. **Draw** — each renderer converts frame state to DOM/SVG and highlights (emerald accent) per `highlight`/`highlightNodes`/`highlightEdges`. Pure render, no side effects.
6. **Play again** — the player is index-based over `frames[]`; going forward/backward reuses the same renderers, so the animation is fully hand-authored content.

**Data flow**:

- Content → registry (`config/dsa/modules/*.ts`) → Server Components → HTML (prose + visual frame payloads).
- Frames → `VisualPlayer` props → frame index state → renderer input; no DB, no API, no server round-trip during playback.

**Assumptions**:

- Learner-facing animation is hand-authored frames, not computed — the content owns the story.
- Visuals are excluded from prose word count, so authoring frames does not affect depth metrics.
- The signed-in lesson render could not be browser-render-checked from the authoring session (auth redirect); that check belongs to the user.

---

### DSA Step-Through Visuals — quality checklist

- [x] Every authored lesson renders its visual section through the shared player
- [x] Chronological frame order authored to match the concept's trace
- [x] Labels/captions beginner-language, one sentence
- [x] Dark theme + autonumber in the diagram
- [x] Frames advance client-side without network
