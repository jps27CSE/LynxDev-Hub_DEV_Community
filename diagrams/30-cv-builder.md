# 30 — CV builder

A member-only, ATS-safe resume builder at `/cv-builder`. Everything lives in the
browser: there is no `cv` table, no API route, and no server-side state. The
document is rendered as real text by one renderer, printed with a print
stylesheet, and moved on or off the machine as a JSON file.

Two properties shape every flow below:

- **The CV never leaves the browser** except by an explicit download. That is a
  privacy decision (a CV is dense PII) and a free-tier decision (0 RU).
- **Two storage keys, not one.** `lynxdev:cv:v1` holds the document;
  `lynxdev:cv:paper:v1` holds a printing preference. A page size must never be
  able to make a CV unreadable, and an export made on Letter must not impose a
  page size on its reader.

---

## 1. Session lifecycle

The whole feature is one client component over two pure libraries. There is no
network call after the page loads.

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant P as page.tsx - Server Component
  participant B as CvBuilder - client
  participant S as lib/cv/storage.ts
  participant G as lib/cv/serialize.ts
  participant R as lib/cv/review.ts
  participant LS as localStorage
  participant D as CvDocument

  Note over U,D: Phase 1 - route and auth boundary
  U->>P: GET /cv-builder
  P->>P: proxy.ts auth.protect - not in the public list
  P-->>U: shell, metadata, og and twitter, noindex, BuilderSkeleton

  Note over U,LS: Phase 2 - hydration and load
  B->>S: loadCv - mount effect only, never during render
  S->>LS: getItem lynxdev:cv:v1 - after a probe write
  LS-->>S: raw string or null
  S->>G: parseCvPayload raw
  G-->>S: ok with data, or a documented failure reason
  S-->>B: data plus status - empty, loaded, migrated, recovered, unsupported
  B->>S: loadPaperSize
  S->>LS: getItem lynxdev:cv:paper:v1
  S-->>B: a4 or letter, default a4
  B->>B: setData, setHydrated true, setPaperSize

  Note over U,R: Phase 3 - edit and review
  U->>B: types in a field
  B->>B: handleChange - dataRef, dirtyRef, setData
  B->>R: reviewCv data and estimatedPages if measured
  R-->>B: findings with stable ids
  B->>U: review panel updates, counts and severity

  Note over B,LS: Phase 4 - autosave
  B->>B: 500 ms debounce
  B->>B: persist - isCvSavable and no storage conflict
  B->>S: saveCv data
  S->>G: serializeCv data - fresh updatedAt
  S->>LS: setItem lynxdev:cv:v1
  B->>U: SaveIndicator saving then saved

  Note over U,D: Phase 5 - print
  U->>B: Print or Save as PDF
  B->>D: PrintPortal renders a second copy on body
  B->>B: inject page rule and add cv-printing to html
  B->>U: browser print dialog
  B->>B: remove class and node on print end or unmount
```

**Key files**
`app/(routes)/cv-builder/page.tsx` · `_components/CvBuilder.tsx` ·
`_components/CvToolbar.tsx` · `_components/CvEditor.tsx` ·
`_components/CvPreview.tsx` · `_components/CvReviewPanel.tsx` ·
`_components/PrintPortal.tsx` · `components/cv/CvDocument.tsx` ·
`lib/cv/storage.ts` · `lib/cv/serialize.ts` · `lib/cv/review.ts` ·
`lib/cv/edit.ts` · `lib/cv/pages.ts` · `lib/cv/focus.ts` · `lib/cv/dates.ts` ·
`config/cv/types.ts` · `config/cv/templates.ts` · `config/cv/example.ts`

---

## 2. Load: five outcomes from one stored string

`loadCv` is the only reader of the CV key. Its outcomes are deliberately not
interchangeable — two of them keep the stored value precisely because deleting
it would be data loss.

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart TD
  A[getItem lynxdev:cv:v1] --> B{storage available}
  B -- no, SSR or private mode --> C[empty, nothing written]
  B -- yes --> D{key present}
  D -- no --> C
  D -- yes --> E{raw length over 256 KB}
  E -- yes --> F[too-large]
  E -- no --> G{raw trims to empty}
  G -- yes --> H[empty, key KEPT, no toast]
  G -- no --> I{JSON.parse}
  I -- throws --> J[corrupt]
  I -- ok --> K{is a versioned envelope}
  K -- no --> L{bare CvData validates}
  L -- no --> M[invalid]
  L -- yes --> N[migrated, envelope written back]
  K -- yes --> O{version is 1}
  O -- no --> P[unsupported-version]
  O -- yes --> Q{data validates}
  Q -- no --> M[invalid]
  Q -- yes --> R[loaded, updatedAt normalised to null if malformed]

  F --> S[recovered - key CLEARED - error toast]
  J --> S
  M --> S
  P --> T[unsupported - key KEPT - info toast - writes paused]
  N --> U[editor opens with the CV]
  R --> U
  H --> U
  C --> U
```

Notes that are easy to get wrong:

- The length check runs **before** `trim()`. Trimming copies the string; a file
  the user picked should be refused for the price of one comparison.
- `updatedAt` is **normalised, never rejected**. Validating a timestamp in the
  schema would turn a good CV into `recovered`, i.e. delete it, over a field no
  screen displays.
- `unsupported` keeps the key. If a v2 deploy is rolled back, the v1 build must
  not erase the user's CV — and it must also stop writing, or the first
  keystroke would overwrite it anyway. The amber notice above the editor and the
  save indicator both say so.

---

## 3. Import: an untrusted file, three gates before it applies

```mermaid
%%{init: {'theme':'dark'}}%%
sequenceDiagram
  autonumber
  actor U as Member
  participant T as CvToolbar
  participant B as CvBuilder
  participant S as lib/cv/storage.ts
  participant G as lib/cv/serialize.ts

  U->>T: picks a file in the hidden input
  T->>T: reset input value so the same file can be picked again
  T->>B: onImportFile file
  B->>B: gate 1 - file.size over 256 KB
  alt file too large
    B-->>U: toast, nothing read
  else size ok
    B->>B: gate 2 - await file.text
    alt read fails
      B-->>U: toast, current CV untouched
    else read ok
      B->>S: importCvJson text
      S->>G: parseCvPayload - gate 3, no storage write
      alt invalid, corrupt, too large, unsupported version
        G-->>S: failure with path and expectation, capped at 3 plus a count
        S-->>B: ok false
        B-->>U: toast naming the fields, current CV untouched
      else valid
        S-->>B: ok true with data
        B->>U: confirm dialog naming the file
        alt user cancels or presses Escape
          B->>B: drop the pending import
        else user confirms
          B->>B: handleChange pending data
          B->>B: autosave writes it 500 ms later
          B-->>U: toast naming the file that won
        end
      end
    end
  end
```

The byte pre-check is an **early refusal, not the security gate**: UTF-8 never
uses fewer bytes than code units, so it cannot let an over-limit payload
through, but it can refuse a multi-byte file the parser would accept.
`importCvJson` remains the boundary and never writes storage.

---

## 4. Export, print, clear

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart LR
  subgraph Export
    E1[exportCvJson data] --> E2[Blob application-json]
    E2 --> E3[object URL]
    E3 --> E4[anchor download name]
    E4 --> E5[click]
    E5 --> E6[revoke after 1 s]
  end

  subgraph Print
    P1[Print button] --> P2[second CvDocument into print root on body]
    P2 --> P3[inject page rule A4 or letter]
    P3 --> P4[html cv-printing]
    P4 --> P5[window.print]
    P5 --> P6[cleanup on afterprint or unmount]
  end

  subgraph Clear
    C1[Clear, confirm dialog] --> C2[cancel pending autosave timer]
    C2 --> C3[empty CvData in memory]
    C3 --> C4[removeItem lynxdev:cv:v1]
    C4 --> C5[lift the conflict pause]
  end
```

- The file name is `cv-jane-doe-2026-12-10.json`, dated in the **local**
  calendar. `toISOString.slice` is the UTC date and names the file tomorrow for
  evening edits in any negative-offset zone.
- The object URL is revoked **one second later**, not in the same task: Firefox
  can drop a blob download whose URL is gone before it resolved.
- Print isolation is scoped to `html.cv-printing`, so Ctrl+P on every other
  route is untouched. `@page` cannot be class-scoped, so it is injected as a
  `<style>` element per print job.
- Clear is the only path that deletes a newer-version CV, and it is confirmed.

---

## 5. Step-by-step actions

**Phase 1 — Request and auth boundary**

1. Member clicks **CV Builder** in the sidebar (`app/(routes)/_components/Sidebar.tsx`)
   → client-side navigation to `/cv-builder`.
2. `proxy.ts` runs `auth.protect()`. `/cv-builder` is not in `isPublicRoute`, so
   an unauthenticated request is redirected to `/sign-in` before the page runs.
3. `app/(routes)/cv-builder/page.tsx` (Server Component) renders the heading,
   declares its own `metadata`, `openGraph` and `twitter` blocks plus
   `robots: noindex`, and renders `<CvBuilder />` inside `AppShell`.

**Phase 2 — Hydration and load**

4. The server render and the first client render both show `BuilderSkeleton`
   (`hydrated === false`). No storage is read during render — reading it then
   would make the server and client markup disagree.
5. A mount-only effect calls `loadCv()`:
   `getStorage()` returns `null` under SSR or a throwing host, otherwise probes
   with `__cv_storage_probe__` and returns the store; `getItem` is wrapped.
6. `parseCvPayload(raw)` classifies the value (see §2) and returns either
   `{ ok: true, data, migrated, updatedAt }` or a documented failure reason.
7. `loadCv` maps that to a status: `recovered` clears the key (genuinely
   unusable data), `unsupported` keeps it (valid data this build cannot read),
   `empty` keeps a blank string because blank is not damage.
8. `CvBuilder` sets `data`, `dataRef`, `hydrated`, then `setPaperSize(loadPaperSize())`.
   Paper is restored after hydration, never during render.
9. On `recovered` the user gets one error toast. On `unsupported` they get an
   info toast, the amber conflict notice, a paused save indicator, disabled
   import, and `persist()` refuses every write until Clear.

**Phase 3 — Edit and review**

10. Every field edit goes through `lib/cv/edit.ts` helpers and lands in
    `handleChange(next)`: `dataRef.current = next`,
    `dirtyRef.current = true`, `setData(next)`.
11. `CvPreview` re-renders `CvDocument` and reports its measured page estimate
    upward (`onPageEstimate`), guarded against redundant updates.
12. `reviewCv(data, { estimatedPages })` runs as a `useMemo` — findings are
    derived, never stored. Clicking a finding maps it to a DOM id through
    `findingFocusId` (`lib/cv/focus.ts`), focuses that element, and falls back
    to `#cv-preview` for layout findings.

**Phase 4 — Autosave**

13. A 500 ms debounce effect calls `persist(data)`, which refuses when
    `isCvSavable(data)` is false (it is the same gate `loadCv` applies) or when a
    version conflict is active.
14. `saveCv` serialises with a fresh `updatedAt` and writes
    `lynxdev:cv:v1`; failures (quota, private mode) are swallowed by design, and
    the indicator only claims what it can observe.
15. `pagehide`, a hidden `visibilitychange`, and unmount flush the pending
    write. Nothing is written before hydration, and arriving at the page is not
    an edit.

**Phase 5 — Export**

16. **Download JSON** calls `handleExport`: `exportCvJson(data)` →
    `Blob("application/json")` → `URL.createObjectURL` → an anchor with
    `download=buildCvFileName(data)` → `click()` → revoke after 1 s.

**Phase 6 — Import**

17. **Import JSON** opens the hidden file input. `onChange` reads the first
    file, resets `event.target.value`, then hands the `File` to `CvBuilder`.
18. `handleImportFile` refuses `file.size > 256 KB` without reading, reads with
    `await file.text()`, and passes the text to `importCvJson`.
19. A refusal toasts the capped message and leaves the current CV
    byte-identical — nothing was applied.
20. A valid file becomes `pendingImport` state. The toolbar's controlled dialog
    names the file; Cancel and Escape drop it; Replace calls `handleChange`, so
    the import takes the same writer, gate and debounce as typing.

**Phase 7 — Print**

21. **Print / Save as PDF** calls `window.print()`. `PrintPortal` keeps a second
    `CvDocument` in `#cv-print-root` on `document.body`, adds `cv-printing` to
    `<html>`, and injects the `@page` size, so print output contains the
    document and nothing else.

**Phase 8 — Clear and example**

22. **Clear** (confirmed) cancels the pending timer, empties memory, removes the
    key, lifts any conflict pause, and resets the indicator.
23. **Load example** replaces the CV after a confirmation when the current CV
    has content; the example is `structuredClone`d so the shared module constant
    never becomes editor state.

---

## 6. Data flow

- **Down:** storage (`loadCv`, `loadPaperSize`) → `CvBuilder` state → `CvEditor`
  (forms), `CvPreview` (rendered document), `CvReviewPanel` (derived findings),
  `PrintPortal` (second document).
- **Up:** field edits and toolbar actions → `CvBuilder` handlers → one `setData`
  → the 500 ms autosave → `saveCv` → `lynxdev:cv:v1`.
- **Sideways:** `CvPreview` measures the DOM and lifts a page estimate, which is
  the only input the review engine cannot compute itself.
- **Out:** `exportCvJson` → Blob → file. **In:** `file.text()` → `importCvJson` →
  confirm → `handleChange` → autosave.
- **Never:** no fetch, no route handler, no Drizzle query, no Clerk call inside
  the feature. `proxy.ts` is the entire server-side surface.

---

## 7. Security notes

- Imported and stored JSON is untrusted; `lib/cv/serialize.ts` is the only
  module allowed to `JSON.parse` it, and it enforces size, version, shape and
  length limits.
- Error messages carry a field path and an expectation, never the offending
  value, and are capped at three fields — findings and messages can reach a
  toast or a log, and a CV is PII.
- Rendering is text-only (React escapes); links pass an `http`/`https` whitelist;
  there is no `dangerouslySetInnerHTML` and no canvas.
- The page is `noindex` and absent from the sitemap; the tool is member-only.

**Assumptions**

- Clipboard, `afterprint` timing and the actual print dialog are browser
  behaviours verified manually in Chrome, not asserted by `node:test`; there is
  no DOM renderer in this repo.
- `updatedAt` is write-only today (the parser returns it, nothing consumes it),
  which is why it is normalised rather than validated.
