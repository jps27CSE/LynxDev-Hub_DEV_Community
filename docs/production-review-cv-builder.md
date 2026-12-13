# Production Review — CV Builder (500 users)

> **Date:** 2026-12-11
> **Scope:** `/cv-builder` at `776b672` (fix round A–H) — `app/(routes)/cv-builder/**`, `components/cv/**`, `lib/cv/**`, `config/cv/**`
> **Question:** what happens when this runs for 500 users?
> **Verdict:** server-side, 500 users is a non-event — the page is static, touches no API and no database. The real risks are client-side (render cost on every keystroke), trust (the save indicator can claim a write that never happened), and data lifetime (storage is origin-wide, not user-scoped, and can be evicted without warning). None are security-critical in the "server compromise" sense; two are high because they lose user data or expose it to the wrong user on a shared device.

---

## 0. Method

- Read every file in the module (4,522 lines) and traced the request path.
- Measured serialization, parsing, review and render work in Node 24 with `react-dom/server`, using fixtures at four sizes up to the schema maximum. Numbers are medians of 20–200 runs after warmup.
- Measured the shipped JS from the prerendered HTML (`script` tags in `.next/server/app/cv-builder.html`, gzip level 9).
- Verified claims against the code rather than the comments: user scoping, storage listeners, memoization, probe writes, template persistence.
- **Caveat that bounds every performance number below:** `renderToStaticMarkup` is the server renderer. It measures *render work*, not React DOM reconciliation or paint. The browser profile is the acceptance test (P-1), not this table.

---

## 1. Request path at 500 users

```
GET /cv-builder
  → Vercel CDN (static, ○)          — no function, no DB
  → Clerk middleware (auth.protect) — per navigation, Edge
  → HTML (8.3 KB gzip) + JS (336.4 KB gzip total, 61.0 KB gzip CV-specific)
  → browser: loadCv() from localStorage → editor + preview + print copy
```

There is **no API route** for this feature (`grep app/api cv` → nothing) and **no TiDB query** in the page. The only per-request server cost is Clerk's middleware session check.

| Resource | 500 users (10 visits/user/month) | Free-tier limit | Headroom |
|---|---|---|---|
| Requests / middleware invocations | ~5,000 | 1,000,000 (Vercel) | ~0.5% |
| Bandwidth (first load 350 KB × 500 + 8.3 KB × 4,500) | ~0.2 GB/month | 100 GB | ~0.2% |
| TiDB RUs from this feature | **0** | 50M/month | — |
| Clerk MRU | 500 | 50,000 | 1% |
| Client CPU / RAM | **the actual constraint** | user's device | — |

**Conclusion:** no server-side scaling work is needed for 500 users. The page's 1h ISR window is inherited from the root layout's site-notice cache (Known Debt §16.1), not from this module.

---

## 2. Performance

### Measured

| Fixture | Serialized | Inputs | DOM elements | Editor render* | Document render* | `reviewCv` |
|---|---|---|---|---|---|---|
| Typical — 3 jobs × 5 bullets, 2 projects × 4 | 3.8 KB | 98 | 1,474 | **25.2 ms** | 1.1 ms | 0.07 ms |
| Heavy — 8 jobs × 8 bullets, 4 projects × 6 | 11.0 KB | 237 | 3,671 | **51.1 ms** | 2.1 ms | 0.17 ms |
| Large — 12+12 entries × 10 bullets | 40.4 KB | 522 | 8,208 | **122.1 ms** | 4.3 ms | 0.52 ms |
| Schema max — 30+30 entries × 20 bullets | 182.8 KB | 1,852 | 30,800 | **465.8 ms** | 15.6 ms | 2.30 ms |
| Schema max with 500-char bullets | 654.6 KB | — | — | — | — | 7.73 ms (experience + projects only — see P-4) |

Both "schema max" rows fill only experience and projects. With **every** section at its
`CV_LIMITS` bound (skills, education, extras, contact, summary too) the envelope measures
**804,409 chars / 785.6 KB** — the number the 1 MB cap in T5 was chosen against.

\* `renderToStaticMarkup`. See §0 caveat.

Costs that are *not* a problem:

- `serializeCv` — 0.02 ms (3.8 KB), 0.26 ms (183 KB). The 500 ms autosave writes are cheap.
- `parseCvPayload` — 0.06 ms (3.8 KB), 0.34 ms (183 KB). Linear and bounded by the payload cap (1 MB since T5; ~1.5 ms at the 786 KB schema maximum).
- `reviewCv` — 0.07 ms typical, 2.3 ms at the maximum element count. Fine.
- Bundle — 61.0 KB gzip of CV-specific JS (4 chunks) on top of the app baseline; 336.4 KB gzip total for the route. Acceptable for a client-only tool; Zod is the largest single contributor and is deliberately client-side because the write gate *is* the parser.

### Findings

**P-1 (High) — every keystroke re-renders the entire editor tree.**
`handleChange` replaces the root `data` value; `CvEditor` passes all of `CvData` to all seven sections, which render every row. There is no `React.memo`, no `useDeferredValue`, no `startTransition` anywhere in the module (verified by grep). Controlled inputs mean each character is a full-tree render: **25 ms at a 3-job CV, 51 ms at 8 jobs, 122 ms at 24 entries, 466 ms at the schema maximum** (render-work proxy). On a mid-range Android at 4× throttle this is visible lag from the third job onward.

The fix is cheap *because the update layer already preserves identity*: `updateExperience` maps and returns the original `item` for every untouched index (`lib/cv/edit.ts:474`), and `tests/cv-edit.test.ts:673` already asserts "unchanged branches keep identity". So:

1. Wrap each entry row and each section in `memo`, passing only its slice plus stable callbacks (the helpers are module-level, so callbacks can be derived from `index` without `useCallback` churn).
2. Feed the preview and the review panel from `useDeferredValue(data)` — the form stays at keystroke latency while the document catches up.
3. Acceptance: Chrome Performance, 4× CPU throttle, 8-job CV → typing produces no long task over 50 ms and the input's self time stays under a frame.

**P-2 (Medium) — the preview and the hidden print copy both re-render on every keystroke.**
`CvDocument` is rendered twice (on-screen preview and `#cv-print-root`) and both receive the new `data` immediately. Measured document render: 1.1 ms typical, 15.6 ms at the maximum, so the pair roughly doubles the preview cost. Because `#cv-print-root` is `display: none` on screen, that work produces no pixels — every keystroke pays for a copy nobody is looking at.

Fix: render the print copy from a debounced snapshot (e.g. 300–500 ms, reusing the autosave tick) or update it on `beforeprint`. Trade-off: printing within the debounce window could print a slightly stale document. At typical sizes the cost is small; at the maximum it is 15.6 ms per keystroke for nothing. Given P-4 (cap) and P-1, this may be optional — measure after memoization before adding staleness.

**P-3 (Low/Medium, already known) — `CvPreview` rebuilds its `ResizeObserver` and re-subscribes `fonts.ready` on every keystroke** (`CvPreview.tsx:50-95`, dependencies include `data`). Each keystroke does observer teardown/creation plus a layout read (`getBoundingClientRect`). Fix: mount the observer once (`[templateId, paperSize]`) and measure in a `useLayoutEffect` keyed on `data`. Cheap, removes a per-keystroke layout read.

**P-4 (Medium) — the schema allows a CV that cannot be saved.**
`CV_LIMITS` permits 30 entries × 20 bullets × 500 chars; measured serialized size at those limits is **654.6 KB**, against `MAX_PAYLOAD_CHARS = 256 KB`. Fix round A made the UI honest about this ("Too large to save", export refused), but the product still lets a user type into a hole: the indicator says the CV is too large and there is nothing to fix except deleting work.

Recommendation: **raise `MAX_PAYLOAD_CHARS` to 1 MB** rather than tighten `CV_LIMITS`. Measured parse cost at 183 KB is 0.34 ms, so ~1.5 ms at 786 KB (linear extrapolation) — the cap is not protecting CPU. Tightening limits would make existing stored CVs fail validation and be deleted as `recovered`, which is the data-loss class this module has already fixed twice. Add a test that a schema-maximum CV round-trips (serialize → parse → save → load), which would have caught the mismatch originally.

**Resolved in T5.** Cap is now `1024 * 1024`. The measured maximum with *every* section at its limit is 804,409 chars (not 654.6 KB — that fixture filled only experience and projects), so 1 MB covers the schema with ~244 KB headroom and still fits a ~5 MB origin quota alongside the quarantine copy. `tests/cv-storage.test.ts` builds that schema-maximum CV, asserts it exceeds the *old* 256 KB cap (so the fixture cannot quietly stop exercising the bug), asserts it fits the new cap, and round-trips it through `saveCv` → `loadCv`. Lowering the cap below the schema now fails a test. Two consequences recorded in the plan: `too-large` is unreachable from editor data (the `cv-edit` test now uses a payload beyond the schema to keep the branch covered), and the legacy-migration write-back guard became unreachable for schema-valid data (kept as defence in depth; its old window test was deleted because the window cannot be constructed from a valid CV).

**P-5 (Low) — `getStorage()` writes and removes a probe key on every save.**
`saveCv` → `getStorage` → `setItem("__cv_storage_probe__")` + `removeItem` every 500 ms while typing. Two synchronous storage operations and a transient key per save. Memoize the storage handle after the first successful probe for the page lifetime. (Also see L-1: the probe is the mechanism that turns "quota full" into a silent no-op.)

**Resolved in P-5.** The handle is cached **by object identity**, not with a module-level boolean: the test harness swaps `globalThis.localStorage` between cases (a boolean would serve the previous case's storage to the next) and a future second `Storage` object would be handed the first one. Only *success* is cached, so a user who unblocks storage mid-session is retried rather than stranded until reload. Three tests count probe writes: one probe per storage object across save/save/load/prefs, one each for two different objects, and a failed probe retried once unblocked. Three mutations observed red. The probe now runs once per page load instead of twice per save — small next to P-1's 25–466 ms per keystroke, which is why it ranked last.

---

## 3. Scaling

**Server-side: none required.** See §1. There is no shared mutable state, so there is no contention to reason about at 500 users.

**Per-user constraints:**

| Constraint | Reality | Risk |
|---|---|---|
| localStorage quota (~5 MB/origin) | CV ≤ 654 KB + a few KB of app keys | Low; comfortably inside |
| Mobile Safari storage | ITP deletes script-writable storage after ~7 days without interaction | **High** — see R-1 |
| Device CPU | P-1: 25–466 ms per keystroke | High on low-end devices for large CVs |
| Device RAM | 30,800 DOM elements at the maximum, 6.8 MB of HTML | Medium at the extreme |
| Multi-device | No sync by design; export/import is the bridge | Medium — users will expect sync |

The multi-device point deserves a product decision: there is no merge, only overwrite. Two devices editing the same CV will silently diverge, and importing one overwrites the other. The current UI says "here or on another device" (page copy), which is accurate about transport but not about concurrency. At minimum, the import confirm dialog should say *replace*, which it does.

---

## 4. Monitoring

**M-1 (High) — the module is operationally invisible.**
`@vercel/analytics` is mounted in the root layout, so page views and Web Vitals are collected. Nothing else is. You cannot answer the four questions that matter for this feature:

- How many users hit `recovered` (a stored CV was deleted)?
- How many hit `unsupported` (a newer build's CV blocked saving)?
- How many saves failed (quota/blocked storage)?
- How many imports were rejected, and with which field?

Those all exist as branches with user-facing toasts, and none of them is recorded anywhere. At 500 users, a parser regression that sends everyone down `recovered` would look like "users are quiet".

Cheapest fix: `track()` from `@vercel/analytics` (already a dependency) with **no PII** — event name + reason enum only, sampled (e.g. first occurrence per session). Verify the Hobby event quota before relying on it, and keep payloads to `{ reason }`.

**Resolved in T6 — and this recommendation was wrong.** The gate it asked to verify fails: Vercel custom events are **Pro/Enterprise only** (the pricing table lists *Custom Events: “-”* on Hobby; 50,000 included events there are page views). `track()` on Hobby is inert, so shipping it would have produced a diagnostic nobody would ever read — the "gate named but never wired" failure this repo already records twice. Replaced with a first-party carrier: `POST /api/cv/telemetry` (Clerk-authenticated, per-instance 20/min, `lib/memory-rate-limit`) writing one `log.warn("cv.failure", { event, reason })` through `lib/logger`, whose existing `LOG_DRAIN_URL` path is the durability story. The payload is a closed set of event/reason pairs (`lib/cv/telemetry.ts`), deduplicated per page load **in memory** — deliberately, because the subsystem under report is often the one that is broken. No user id, no file name, no field value. Cost: one function invocation per distinct failure per page load, zero DB statements.

**M-2 (Medium) — no error boundary for this route.**
A render exception (unexpected shape from a migrated payload, a future bug) unmounts the builder into the app error boundary and the in-memory CV is gone. Add a route-level `error.tsx` that says the CV is still in this browser and offers a reload, plus an error report via M-1.

**Resolved in T6.** `app/(routes)/cv-builder/error.tsx` states that the saved CV is still in this browser (true: it is in `localStorage`, untouched by a render crash), offers **Reload** as the primary action and `reset()` as a secondary, and reports `cv.render/crash` once. The app-level `PageError` copy ("We couldn't load this page") was the wrong claim for a client-only tool, which is why this does not reuse it. `error.message` is deliberately not rendered or reported: a thrown parser message can quote CV content.

---

## 5. Logging

**L-1 (High) — the save indicator can claim a write that never happened.**
`writeAt` catches every `setItem` error and returns `void` (`lib/cv/storage.ts:105`); `saveCv` returns `void`; `persist` returns `"ok"` unconditionally after calling it (`CvBuilder.tsx:171`). So when storage is full, blocked, or in a privacy mode that throws, the toolbar shows **"Saved in this browser"** and the user closes the tab. This is the one lie left after fix round A–H, and it is the most damaging one because the failure is invisible until reload.

Fix: `writeAt` → `boolean`; `saveCv` → `{ ok: true } | { ok: false; reason: "unavailable" | "write-failed" }`; `persist` returns `"storage-failed"`; `SaveIndicator` shows *"Not saved — this browser refused to store the CV (storage full or blocked). Download a backup."* and a toast suggests export. This also resolves the known-debt entry that `getStorage` conflates "no storage" with "unreadable storage".

**L-2 (Medium) — client errors are not logged at all.**
There is no `window.onerror`/`unhandledrejection` reporter and no client logger. Server-side `lib/logger` is irrelevant here. Covered by M-1/M-2; recorded separately because "no logs" and "no metrics" are different failures to operate with.

---

## 6. Security

**S-1 (High on shared devices) — storage is not scoped to the signed-in user.**
`CV_STORAGE_KEY = "lynxdev:cv:v1"` is origin-wide. The route is members-only, but localStorage is not: on a shared laptop, user A signs out and user B signs in, and B's builder loads A's CV — name, email, phone, location, employment history. B's first edit overwrites it. No `auth()`/`userId` appears anywhere in `app/(routes)/cv-builder` or `lib/cv` (verified by grep).

Fix: key by Clerk user id — `lynxdev:cv:v1:<userId>` — passed from the server page (`await auth()`), with a one-time adopt of the legacy key. Trade-off: the first user to load after deploy claims the existing CV; that is the correct default, since the alternative is showing it to everyone. If the product wants shared-device hygiene, also clear scoped keys on sign-out (Clerk hook) — but that deletes the CV for that device, so pair it with the backup nudge (R-1).

**S-2 (Medium) — the CSP does not meaningfully mitigate script injection, and the CV's confidentiality rests entirely on origin isolation.**
`next.config.ts` ships `script-src 'self' 'unsafe-inline' https: blob:`. `https:` permits any HTTPS origin as a script source and `'unsafe-inline'` permits inline script, so an injected script would run and could read localStorage. This is pre-existing and platform-wide (gap report §4.1), not introduced here — but it is worth stating in this review because the CV is the most concentrated PII in the app (name, email, phone, address, employers). Recommendation: tighten `script-src` (nonce or hash, drop `https:` and `unsafe-inline`) as its own project, then re-verify Clerk and Vercel Analytics.

**S-3 (Good) — import is a real gate.** Size pre-check before reading (`file.size > MAX_PAYLOAD_CHARS`), Zod validation, unknown keys stripped, no `eval`, and a rejected file never touches the current CV (asserted in `tests/cv-storage.test.ts`).

**S-4 (Good) — no HTML injection surface.** `CvDocument` renders real text only; no `dangerouslySetInnerHTML`, no canvas, links restricted to `http`/`https`. The print `@page` rule is built from a typed enum, not user input.

**S-5 (Low) — exports are cleartext PII, named after the user.**
Inherent to the feature; the filename is NFKD-folded and capped. Ensure no analytics event ever includes names or the filename.

**S-6 (Good) — `noindex`, absent from the sitemap, auth-protected by `proxy.ts`.** Verified: `/cv-builder` is not in the public list.

---

## 7. Failure recovery

**R-1 (High) — silent eviction reads as "I never saved it".**
Safari's ITP deletes script-written storage after ~7 days without interaction; users also clear site data, and browsers evict under pressure. On the next visit `loadCv` sees no key and returns `empty` with no toast by design ("blank is not damage"). The user concludes the app lost their CV, and they are right — but nothing warned them, and the CV was never anywhere else.

Fix, in order of cost:
1. `navigator.storage.persist()` once on load (best-effort; Chrome may grant, Safari may ignore).
2. Show `updatedAt` in the indicator ("Saved in this browser · 12 Dec") so staleness is visible.
3. A backup nudge: when `updatedAt` is older than N days, or when the user has content and has never exported, show a one-line prompt with the Download button.
4. The page copy already says "Everything stays in this browser"; add the consequence — browsers can clear it, so download a JSON backup.

**R-2 (Medium) — a corrupt payload is deleted, not quarantined.**
`loadCv` calls `removeRaw` for any invalid value (`storage.ts:157`). This is deliberate (one-time toast, no recovery loop), but it means a parser regression destroys a CV that a future build could have read. Fix: copy the raw string to `lynxdev:cv:recovered:v1` before removing (bounded by the existing cap), and mention it in the toast. Cheap insurance; the support story becomes "we have your data" instead of "it's gone".

**R-3 (Medium) — two tabs overwrite each other silently.**
No `storage` event listener exists (verified by grep). Tab A and tab B each autosave their own snapshot; last writer wins with no indication. Fix: listen for `storage` events on `CV_STORAGE_KEY`, pause autosave in the stale tab and show "This CV was changed in another tab — reload to continue". ~20 lines; prevents a real data-loss path that requires no malice.

**R-4 (Low) — Clear and Import have no undo.**
Both are behind `AlertDialog` confirmation, and both are destructive. Export is the only recovery, and it is manual. Optional: keep one in-memory snapshot of the last non-empty CV for the session and offer "Undo clear" in the toast. Cheap; only helps until reload.

**R-5 (Good) — the write path is otherwise careful.** Single writer, 500 ms debounce, flush on `pagehide`/hidden `visibilitychange`/unmount, conflict pause for `unsupported`, migration write-back size guard, and a gate that refuses to persist what `loadCv` would delete.

---

## 8. What is already right (do not regress)

- Static route, no API, no database, no PII on the server — the cheapest possible scaling profile.
- One `CvData` value, one writer, one autosave; the editor has no private draft state that can drift from the preview.
- Import is validated before it is applied and applied through the normal edit path — one gate, one debounce.
- `unsupported` keeps the CV and pauses writes; `migrated` is one-way with a size guard; `too-large` is reported as such.
- No HTML injection surface; links restricted; `noindex`; members-only.
- 276 tests across the nine CV suites (full suite 1,028), including mutation-tested invariants for the date gate, version detection, migration guard and size reporting.

---

## 9. Prioritised improvements

| # | Finding | Severity | Effort | Why now |
|---|---|---|---|---|
| 1 | L-1 truthful save failure | High | S (1 file + indicator copy) | The only remaining lie; invisible data loss |
| 2 | S-1 per-user storage key | High (shared devices) | M (page `auth()` + key builder + adopt legacy) | PII shown to the wrong signed-in user |
| 3 | P-1 row-level memo + deferred preview | High (large CVs) | M | 25–122 ms per keystroke today |
| 4 | R-1 persistence hint + backup nudge | High (Safari) | S/M | Whole CV disappears after a week |
| 5 | R-2 quarantine recovered payload | Medium | S | Turns "gone" into "recoverable" |
| 6 | R-3 cross-tab guard | Medium | S | Silent last-writer-wins |
| 7 | P-4 raise `MAX_PAYLOAD_CHARS` to 1 MB (+ max-CV round-trip test) | Medium | S | Removes a reachable unsavable state |
| 8 | M-1 sampled failure events via `track()` | Medium | S | Currently zero operational signal |
| 9 | P-3 observer churn | Low | S | One layout read per keystroke |
| 10 | P-2 debounce/print snapshot | Low/Medium | S/M | Only if P-1 leaves the document cost visible |
| 11 | P-5 memoize storage handle | Low | S | Removes 2 sync ops per save |
| 12 | S-2 tighten CSP | Medium (platform) | L | Separate project; protects all client PII |
| 13 | Template choice persistence | Low | S | Paper persists, template does not — surprising on reload |

**Not recommended:** moving the CV to TiDB without an explicit consent + encryption design. It would add RU cost, a new attack surface, and break the plan's D2 ("no PII in TiDB") for a convenience the export/import path already covers.

**Closed so far** — L-1 / R-2 (T1, `d4c01d6`), S-1 (T2, `52fe1ad`), P-1 / P-2 / P-3 (T3, `c58fdb7`), R-1 / R-3 (T4, `f595ee1`), P-4 and template persistence (T5, `ef8d77a`), M-1 / M-2 (T6, `4bd65f5`), P-5 (delivered uncommitted — plan §19). Still open: **S-2** (CSP, platform-wide) and L-2 (client error reporting beyond this route, which M-2 partly covers).

---

## 10. Residual risk and what this review did not measure

- **No browser profile.** P-1's acceptance is a Chrome Performance trace with 4× CPU throttle; the table is render work, not frames.
- **No real quota test.** The L-1 failure path is reasoned from `writeAt`'s `catch`, not reproduced by filling a profile (the unit test stubs storage).
- **No mobile test.** 30,800 elements and 6.8 MB of HTML at the maximum are derived from server render; Safari/Android memory behaviour is unmeasured.
- **Safari eviction** is documented behaviour (ITP), not measured on a device here.
- **Clerk `auth()` cost in the page** for S-1 was not measured. If the page becomes dynamic (`ƒ`) to read `userId`, re-run the route table — a static page turning dynamic is a Vercel function-per-request change and would invalidate §1's cost model. The safer variant is to read the user id client-side in the already-client component, keeping the page static.
