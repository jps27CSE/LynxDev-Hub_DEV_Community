/**
 * @file
 *
 * Guards `lib/cv/storage.ts` — the SSR-safe localStorage wrapper around the
 * CV serialize gate.
 *
 * No DOM/jsdom: `globalThis.window` and `globalThis.localStorage` are stubbed
 * with a small in-memory `Storage` implementation and restored after each
 * test. The tests pin the contract the editor relies on: SSR no-ops, write
 * failures reported rather than swallowed (`CvSaveResult`), corrupted/invalid
 * payloads recovered to a clean empty state with the original quarantined under
 * that user's quarantine key before the bad key is cleared (so recovery is
 * one-time and never the last copy), oversized payloads recovered without a
 * quarantine copy, a future-version value kept untouched and reported as
 * `unsupported`, an empty string stays `empty` and keeps its key, legacy bare
 * objects migrate and are written back as a versioned envelope, and
 * `importCvJson` validates without ever touching storage.
 *
 * Per-user isolation (production review finding S-1): every storage call takes
 * a user id, two ids never see each other's CV or quarantine, `clearCv` scopes
 * its deletes, and the pre-scoping single key is adopted once by the first user
 * to load — without overwriting an existing scoped CV or deleting a value this
 * build cannot read.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { CV_LIMITS, type CvData } from "../config/cv/types";
import {
  CV_STORAGE_VERSION,
  MAX_PAYLOAD_CHARS,
  createEmptyCv,
  createPayload,
  parseCvPayload,
  serializeCv,
} from "../lib/cv/serialize";
import { EXAMPLE_CV } from "../config/cv/example";
import { DEFAULT_TEMPLATE_ID } from "../config/cv/templates";
import { DEFAULT_PAPER_SIZE } from "../lib/cv/pages";
import {
  CV_PAPER_KEY,
  CV_STORAGE_PREFIX,
  CV_TEMPLATE_KEY,
  buildCvFileName,
  clearCv,
  cvExportedKey,
  cvRecoveredKey,
  cvStorageKey,
  exportCvJson,
  importCvJson,
  isCvStorageEvent,
  loadCv,
  loadCvExportMarker,
  loadPaperSize,
  loadTemplateId,
  markCvExported,
  saveCv,
  savePaperSize,
  saveTemplateId,
  type CvSaveResult,
} from "../lib/cv/storage";

/** Two accounts signing in on the same browser. Storage must not mix them. */
const USER_A = "user_alex";
const USER_B = "user_blair";

// ---------------------------------------------------------------------------
// localStorage stub
// ---------------------------------------------------------------------------

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

/**
 * A full browser: the `getStorage` probe (its own key) succeeds, so storage is
 * reachable, but the CV write is refused. That is the case `saveCv` must report
 * as `write-failed`. A storage that throws on *every* `setItem` fails the probe
 * instead and is covered by the `unavailable` tests below.
 */
class ThrowingStorage extends MemoryStorage {
  override setItem(key: string, value: string): void {
    if (key === cvStorageKey(USER_A)) {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    }
    super.setItem(key, value);
  }
}

const g = globalThis as unknown as {
  window?: unknown;
  localStorage?: Storage;
};

const originalWindow = g.window;
const originalLocalStorage = g.localStorage;

function installStorage(storage: Storage = new MemoryStorage()): Storage {
  g.localStorage = storage;
  // The wrapper gates on `typeof window !== "undefined"`, so a window marker is
  // required. It does not need to be a real DOM window.
  g.window = g.window ?? {};
  return storage;
}

function removeStorage(): void {
  // Remove the properties entirely so `typeof window === "undefined"` holds and
  // `"localStorage" in globalThis` is false (matching a real SSR/absent host).
  Reflect.deleteProperty(g, "localStorage");
  Reflect.deleteProperty(g, "window");
}

beforeEach(() => {
  installStorage();
});

afterEach(() => {
  // Restore the host environment exactly.
  if (originalLocalStorage === undefined) {
    Reflect.deleteProperty(g, "localStorage");
  } else {
    g.localStorage = originalLocalStorage;
  }
  if (originalWindow === undefined) {
    Reflect.deleteProperty(g, "window");
  } else {
    g.window = originalWindow;
  }
});

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function sampleCv(): CvData {
  return {
    contact: {
      fullName: "Alex Rivera",
      headline: "Software Engineer",
      email: "alex@example.com",
      phone: "+1 555-0100",
      location: "Bengaluru, India",
      website: "https://alex.dev",
      linkedin: "https://linkedin.com/in/alex",
      github: "https://github.com/alex",
    },
    summary: "Backend engineer.",
    skills: [{ group: "Languages", items: ["TypeScript", "Go"] }],
    experience: [
      {
        company: "Acme",
        role: "Engineer",
        location: "Remote",
        start: "2022-01",
        end: null,
        current: true,
        bullets: ["Built things."],
      },
    ],
    projects: [],
    education: [],
    extras: [],
  };
}

function storedRaw(userId: string = USER_A): string | null {
  return g.localStorage?.getItem(cvStorageKey(userId)) ?? null;
}

// ---------------------------------------------------------------------------
// loadCv
// ---------------------------------------------------------------------------

test("loadCv returns an empty CV with status 'empty' when the key is missing", () => {
  const result = loadCv(USER_A);
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
});

test("saveCv then loadCv round-trips the CV and reports 'loaded'", () => {
  const cv = sampleCv();
  saveCv(USER_A, cv);

  const result = loadCv(USER_A);
  assert.equal(result.status, "loaded");
  assert.deepEqual(result.data, cv);
});

test("loadCv recovers from corrupted JSON and clears the bad key", () => {
  g.localStorage?.setItem(cvStorageKey(USER_A), "this is not json {{{");

  const result = loadCv(USER_A);
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storedRaw(), null);
});

test("loadCv recovers from valid JSON that fails schema validation and clears the bad key", () => {
  g.localStorage?.setItem(
    cvStorageKey(USER_A),
    JSON.stringify({
      version: CV_STORAGE_VERSION,
      updatedAt: "x",
      data: { nope: true },
    }),
  );

  const result = loadCv(USER_A);
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storedRaw(), null);
});

test("loadCv recovers from an oversized stored payload and clears the bad key", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  g.localStorage?.setItem(cvStorageKey(USER_A), oversized);

  const result = loadCv(USER_A);
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storedRaw(), null);
});

test("loadCv keeps an unsupported future-version payload untouched and reports 'unsupported'", () => {
  const future = JSON.stringify({
    version: CV_STORAGE_VERSION + 1,
    updatedAt: "x",
    data: sampleCv(),
  });
  g.localStorage?.setItem(cvStorageKey(USER_A), future);

  const result = loadCv(USER_A);
  assert.equal(result.status, "unsupported");
  assert.deepEqual(result.data, createEmptyCv());
  // A newer build's CV is valid data this build cannot read — it must survive
  // so a rollback does not erase it.
  assert.equal(storedRaw(), future);
});

test("a second loadCv after an unsupported load still reports 'unsupported' (the data survived)", () => {
  g.localStorage?.setItem(
    cvStorageKey(USER_A),
    JSON.stringify({
      version: CV_STORAGE_VERSION + 1,
      updatedAt: "x",
      data: sampleCv(),
    }),
  );

  assert.equal(loadCv(USER_A).status, "unsupported");
  // If the key had been cleared, the next load would be a clean `empty`.
  assert.equal(loadCv(USER_A).status, "unsupported");
});

test("loadCv reports an empty stored string as 'empty' and keeps the key", () => {
  g.localStorage?.setItem(cvStorageKey(USER_A), "");

  const result = loadCv(USER_A);
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
  // Blank is not damage: the key is kept rather than cleared.
  assert.equal(storedRaw(), "");
});

test("loadCv migrates a legacy bare-object payload and writes back a versioned envelope", () => {
  const legacy = sampleCv();
  g.localStorage?.setItem(cvStorageKey(USER_A), JSON.stringify(legacy));

  const result = loadCv(USER_A);
  assert.equal(result.status, "migrated");
  assert.deepEqual(result.data, legacy);

  // Migration is one-way: the stored value is now a versioned envelope.
  const persisted = storedRaw();
  assert.notEqual(persisted, null);
  const envelope = JSON.parse(persisted as string) as {
    version: number;
    data: CvData;
  };
  assert.equal(envelope.version, CV_STORAGE_VERSION);
  assert.deepEqual(envelope.data, legacy);

  // A subsequent load reads the envelope cleanly (no second migration).
  const second = loadCv(USER_A);
  assert.equal(second.status, "loaded");
  assert.deepEqual(second.data, legacy);
});

test("a recovered corrupt load does not poison the next save (bad key is cleared)", () => {
  g.localStorage?.setItem(cvStorageKey(USER_A), "{broken");

  const recovered = loadCv(USER_A);
  assert.equal(recovered.status, "recovered");
  assert.equal(storedRaw(), null);

  const cv = sampleCv();
  saveCv(USER_A, cv);

  const after = loadCv(USER_A);
  assert.equal(after.status, "loaded");
  assert.deepEqual(after.data, cv);
});

// ---------------------------------------------------------------------------
// saveCv
// ---------------------------------------------------------------------------

test("saveCv swallows quota errors and does not throw", () => {
  const quotaStorage = new MemoryStorage();
  quotaStorage.setItem = () => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  };
  installStorage(quotaStorage);

  assert.doesNotThrow(() => saveCv(USER_A, sampleCv()));
});

test("saveCv swallows a throwing localStorage (blocked storage) and does not throw", () => {
  const broken = new MemoryStorage();
  broken.setItem = () => {
    throw new Error("blocked");
  };
  // getStorage() probes by writing; make the probe fail too so getStorage()
  // returns null and save becomes a no-op. Either path must not throw.
  installStorage(broken);
  assert.doesNotThrow(() => saveCv(USER_A, sampleCv()));
});

// ---------------------------------------------------------------------------
// clearCv
// ---------------------------------------------------------------------------

test("clearCv removes the saved key", () => {
  saveCv(USER_A, sampleCv());
  assert.notEqual(storedRaw(), null);

  clearCv(USER_A);
  assert.equal(storedRaw(), null);
});

test("clearCv does not throw when storage is unavailable", () => {
  removeStorage();
  assert.doesNotThrow(() => clearCv(USER_A));
});

// ---------------------------------------------------------------------------
// exportCvJson / importCvJson
// ---------------------------------------------------------------------------

test("exportCvJson returns a versioned JSON envelope string", () => {
  const cv = sampleCv();
  const json = exportCvJson(cv);
  const parsed = JSON.parse(json) as { version: number; data: CvData };
  assert.equal(parsed.version, CV_STORAGE_VERSION);
  assert.deepEqual(parsed.data, cv);
});

test("importCvJson accepts a valid versioned envelope without touching storage", () => {
  const cv = sampleCv();
  const raw = serializeCv(cv);

  const result = importCvJson(raw);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, cv);
  }
  // import never writes storage
  assert.equal(storedRaw(), null);
});

test("importCvJson accepts a valid legacy bare-object payload (migration path)", () => {
  const legacy = sampleCv();
  const result = importCvJson(JSON.stringify(legacy));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, legacy);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson rejects bad JSON with ok:false and a message, and does not write storage", () => {
  const result = importCvJson("{not json");
  assert.equal(result.ok, false);
  if (!result.ok) {
    // The reason is what telemetry reports (M-1); the message is for the user.
    // Pinned here because `importCvJson` is the only producer of the pair the
    // route accepts, and a hardcoded reason would pass every UI check.
    assert.equal(result.reason, "corrupt");
    assert.equal(typeof result.message, "string");
    assert.ok(result.message.length > 0);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson rejects a bad shape with ok:false and a message, and does not write storage", () => {
  const result = importCvJson(
    JSON.stringify({
      version: CV_STORAGE_VERSION,
      updatedAt: "x",
      data: { nope: true },
    }),
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.ok(result.message.length > 0);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson rejects an oversized payload before parse with ok:false and does not write storage", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  const result = importCvJson(oversized);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "too-large");
    assert.match(result.message, /too large/i);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson rejects an unsupported future version with ok:false", () => {
  const raw = JSON.stringify({
    version: CV_STORAGE_VERSION + 1,
    updatedAt: "x",
    data: sampleCv(),
  });
  const result = importCvJson(raw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "unsupported-version");
    assert.match(result.message, /newer version/i);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson does not mutate existing stored CV on failure", () => {
  const existing = sampleCv();
  existing.contact.fullName = "Kept Name";
  saveCv(USER_A, existing);

  const result = importCvJson("not json");
  assert.equal(result.ok, false);

  const after = loadCv(USER_A);
  assert.equal(after.status, "loaded");
  assert.equal(after.data.contact.fullName, "Kept Name");
});

// ---------------------------------------------------------------------------
// SSR / unavailable storage
// ---------------------------------------------------------------------------

test("loadCv returns empty when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  const result = loadCv(USER_A);
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
});

test("saveCv does not throw when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  assert.doesNotThrow(() => saveCv(USER_A, sampleCv()));
});

test("clearCv is a no-op when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  assert.doesNotThrow(() => clearCv(USER_A));
});

test("getStorage probe failure (blocked storage) makes load return empty and save/clear no-throw", () => {
  // A storage object that throws on setItem (probe) AND getItem/removeItem.
  const blocked = new MemoryStorage();
  blocked.setItem = () => {
    throw new Error("blocked");
  };
  blocked.getItem = () => {
    throw new Error("blocked");
  };
  blocked.removeItem = () => {
    throw new Error("blocked");
  };
  installStorage(blocked);

  const result = loadCv(USER_A);
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
  assert.doesNotThrow(() => saveCv(USER_A, sampleCv()));
  assert.doesNotThrow(() => clearCv(USER_A));
});

// ---------------------------------------------------------------------------
// Recovery clears the bad key even if removeItem throws (best-effort)
// ---------------------------------------------------------------------------

test("recovered load still reports recovered when clearing the bad key throws", () => {
  const flaky = new MemoryStorage();
  flaky.setItem(cvStorageKey(USER_A), "{broken");
  const originalRemove = flaky.removeItem.bind(flaky);
  flaky.removeItem = (key: string) => {
    if (key === cvStorageKey(USER_A)) {
      throw new Error("cannot remove");
    }
    return originalRemove(key);
  };
  installStorage(flaky);

  const result = loadCv(USER_A);
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  // The bad key could not be removed — we still surfaced recovery (no throw).
  assert.equal(flaky.getItem(cvStorageKey(USER_A)), "{broken");
});

// ---------------------------------------------------------------------------
// Round trip (Task 7)
// ---------------------------------------------------------------------------

test("export -> import round-trips a full CV losslessly", () => {
  const data = structuredClone(EXAMPLE_CV);
  const result = importCvJson(exportCvJson(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, data);
  }
});

test("a rejected import leaves the saved CV exactly as it was", () => {
  saveCv(USER_A, EXAMPLE_CV);
  const before = storedRaw();

  const result = importCvJson(
    JSON.stringify({ version: CV_STORAGE_VERSION, updatedAt: "x", data: {} }),
  );

  assert.equal(result.ok, false);
  // Import never writes, so a file the user picked and we refused cannot cost
  // them the CV they already had.
  assert.equal(storedRaw(), before);
  assert.deepEqual(loadCv(USER_A).data, EXAMPLE_CV);
});

test("an all-whitespace import is refused as empty, not parsed", () => {
  const result = importCvJson("   \n\t ");
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.message, /empty/i);
  }
});

// ---------------------------------------------------------------------------
// Export file name (pure)
// ---------------------------------------------------------------------------

function cvNamed(fullName: string): CvData {
  const cv = sampleCv();
  return { ...cv, contact: { ...cv.contact, fullName } };
}

test("buildCvFileName slugs the name and stamps the local date", () => {
  assert.equal(
    buildCvFileName(cvNamed("Alex Rivera"), new Date(2026, 11, 10)),
    "cv-alex-rivera-2026-12-10.json",
  );
});

test("buildCvFileName dates the file in the local calendar, not UTC", () => {
  // 23:30 local on the 10th is already the 11th in UTC for every negative-offset
  // zone, where `toISOString().slice(0, 10)` would name the file "tomorrow".
  // This assertion is what goes red if that expression replaces the getters.
  assert.equal(
    buildCvFileName(cvNamed("Alex"), new Date(2026, 11, 10, 23, 30)),
    "cv-alex-2026-12-10.json",
  );
});

test("buildCvFileName strips diacritics and collapses punctuation", () => {
  assert.equal(
    buildCvFileName(cvNamed("  José  María  O'Neill!! "), new Date(2026, 0, 2)),
    "cv-jose-maria-o-neill-2026-01-02.json",
  );
});

test("buildCvFileName falls back to the date alone when there is no name", () => {
  assert.equal(
    buildCvFileName(cvNamed(""), new Date(2026, 0, 2)),
    "cv-2026-01-02.json",
  );
  assert.equal(
    buildCvFileName(cvNamed("   "), new Date(2026, 0, 2)),
    "cv-2026-01-02.json",
  );
});

test("buildCvFileName caps a pathological name so the file stays openable", () => {
  const name = buildCvFileName(cvNamed("A".repeat(200)), new Date(2026, 0, 2));
  assert.equal(name, `cv-${"a".repeat(40)}-2026-01-02.json`);
});

// ---------------------------------------------------------------------------
// Paper size preference (outside the CV envelope)
// ---------------------------------------------------------------------------

test("paper size defaults when nothing is stored", () => {
  assert.equal(loadPaperSize(), DEFAULT_PAPER_SIZE);
});

test("paper size round-trips through its own key, never the CV key", () => {
  savePaperSize("letter");
  assert.equal(loadPaperSize(), "letter");
  assert.equal(g.localStorage?.getItem(CV_PAPER_KEY), "letter");
  assert.equal(storedRaw(), null);
});

test("an unrecognised stored paper size falls back without rewriting the key", () => {
  const storage = installStorage();
  storage.setItem(CV_PAPER_KEY, "a3");
  assert.equal(loadPaperSize(), DEFAULT_PAPER_SIZE);
  // A read must not mutate what it could not understand — that would destroy
  // the value a newer build wrote.
  assert.equal(storage.getItem(CV_PAPER_KEY), "a3");
});

test("paper size no-ops without a storage host (SSR) and when storage throws", () => {
  removeStorage();
  assert.equal(loadPaperSize(), DEFAULT_PAPER_SIZE);
  assert.doesNotThrow(() => savePaperSize("letter"));

  const blocked = new MemoryStorage();
  blocked.getItem = () => {
    throw new Error("blocked");
  };
  blocked.setItem = () => {
    throw new Error("blocked");
  };
  installStorage(blocked);
  assert.equal(loadPaperSize(), DEFAULT_PAPER_SIZE);
  assert.doesNotThrow(() => savePaperSize("letter"));
});

// ---------------------------------------------------------------------------
// Template preference (outside the CV envelope)
// ---------------------------------------------------------------------------

test("template defaults when nothing is stored", () => {
  assert.equal(loadTemplateId(), DEFAULT_TEMPLATE_ID);
});

test("template round-trips through its own key, never the CV or paper key", () => {
  saveTemplateId("modern");
  assert.equal(loadTemplateId(), "modern");
  assert.equal(g.localStorage?.getItem(CV_TEMPLATE_KEY), "modern");
  assert.equal(storedRaw(), null);
  assert.equal(g.localStorage?.getItem(CV_PAPER_KEY), null);
});

test("an unrecognised stored template falls back without rewriting the key", () => {
  const storage = installStorage();
  storage.setItem(CV_TEMPLATE_KEY, "newsletter");
  assert.equal(loadTemplateId(), DEFAULT_TEMPLATE_ID);
  // Same rule as paper size: a read must not destroy a value a newer build
  // may understand.
  assert.equal(storage.getItem(CV_TEMPLATE_KEY), "newsletter");
});

test("saveTemplateId normalises an unknown id to the default", () => {
  const storage = installStorage();
  saveTemplateId("newsletter");
  assert.equal(storage.getItem(CV_TEMPLATE_KEY), DEFAULT_TEMPLATE_ID);
  assert.equal(loadTemplateId(), DEFAULT_TEMPLATE_ID);
});

test("template no-ops without a storage host (SSR) and when storage throws", () => {
  removeStorage();
  assert.equal(loadTemplateId(), DEFAULT_TEMPLATE_ID);
  assert.doesNotThrow(() => saveTemplateId("modern"));

  const blocked = new MemoryStorage();
  blocked.getItem = () => {
    throw new Error("blocked");
  };
  blocked.setItem = () => {
    throw new Error("blocked");
  };
  installStorage(blocked);
  assert.equal(loadTemplateId(), DEFAULT_TEMPLATE_ID);
  assert.doesNotThrow(() => saveTemplateId("modern"));
});

test("loadCv reads a stored CV whose experience.start is blank (draft, not corrupt)", () => {
  // A user added an experience row and left the start month empty — a real
  // in-progress state. The old parser rejected it, and loadCv deleted the key.
  const data = sampleCv();
  data.experience[0].start = "";
  const storage = installStorage();
  storage.setItem(cvStorageKey(USER_A), serializeCv(data));

  const result = loadCv(USER_A);

  assert.equal(result.status, "loaded");
  assert.equal(result.data.experience[0].start, "");
  // The key must still be there (not deleted as "recovered").
  assert.equal(typeof storage.getItem(cvStorageKey(USER_A)), "string");
});

test("importCvJson accepts a draft with a blank experience.start", () => {
  const data = sampleCv();
  data.experience[0].start = "";
  const raw = exportCvJson(data);
  const result = importCvJson(raw);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.experience[0].start, "");
});

test("loadCv keeps a non-numeric-version envelope as unsupported (does not delete it)", () => {
  // Regression: version:"2" used to fall into the legacy branch, fail CvData
  // validation, and be deleted as "corrupt". A rollback must not cost the CV.
  const raw = JSON.stringify({
    version: "2",
    updatedAt: "2026-12-10T00:00:00.000Z",
    data: sampleCv(),
  });
  const storage = installStorage();
  storage.setItem(cvStorageKey(USER_A), raw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "unsupported");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storage.getItem(cvStorageKey(USER_A)), raw);
});

// ---------------------------------------------------------------------------
// Probe cost (production review P-5)
// ---------------------------------------------------------------------------

/**
 * Counts the access probe. The key literal is duplicated from the module on
 * purpose: renaming the probe without updating this test makes the count 0 and
 * the assertions below fail, rather than silently measuring nothing.
 */
class CountingStorage extends MemoryStorage {
  probes = 0;

  override setItem(key: string, value: string): void {
    if (key === "__cv_storage_probe__") this.probes += 1;
    super.setItem(key, value);
  }
}

test("the storage probe runs once per storage object, not once per operation", () => {
  const storage = installStorage(new CountingStorage());

  // Every one of these used to probe: two autosaves, a load, and two preference
  // calls. The probe is two synchronous storage operations, and it ran on the
  // 500 ms autosave path.
  saveCv(USER_A, sampleCv());
  saveCv(USER_A, sampleCv());
  loadCv(USER_A);
  savePaperSize("letter");
  loadTemplateId();

  assert.equal(storage.probes, 1);
});

test("a different storage object is probed on its own merits", () => {
  // A module-level "already probed" boolean would serve the first object to the
  // second — which is exactly what the test harness does between cases.
  const first = installStorage(new CountingStorage());
  saveCv(USER_A, sampleCv());
  saveCv(USER_A, sampleCv());

  const second = installStorage(new CountingStorage());
  saveCv(USER_A, sampleCv());
  saveCv(USER_A, sampleCv());

  assert.equal(first.probes, 1);
  assert.equal(second.probes, 1);
});

test("a failed probe is not cached: storage that becomes usable is picked up", () => {
  // Caching the failure would leave a user who unblocks storage (or dismisses a
  // permission prompt) broken until they reload.
  class IntermittentStorage extends CountingStorage {
    blocked = true;

    override setItem(key: string, value: string): void {
      if (key === "__cv_storage_probe__" && this.blocked) {
        throw new DOMException("Blocked", "SecurityError");
      }
      super.setItem(key, value);
    }
  }

  const storage = installStorage(new IntermittentStorage());
  assert.equal(loadCv(USER_A).status, "empty");
  assert.equal(saveCv(USER_A, sampleCv()).ok, false);

  storage.blocked = false;
  assert.deepEqual(saveCv(USER_A, sampleCv()), { ok: true });
  assert.equal(loadCv(USER_A).status, "loaded");
});

// ---------------------------------------------------------------------------
// 2026-12-11 fix round: write results (L-1) and quarantine on recovery (R-2)
// ---------------------------------------------------------------------------

test("saveCv reports { ok: true } when storage accepts the write", () => {
  assert.deepEqual(saveCv(USER_A, sampleCv()), { ok: true });
  assert.equal(loadCv(USER_A).status, "loaded");
});

test("saveCv reports write-failed instead of throwing when storage refuses the CV write", () => {
  const storage = installStorage(new ThrowingStorage());

  let result: CvSaveResult | undefined;
  assert.doesNotThrow(() => {
    result = saveCv(USER_A, sampleCv());
  });
  // A full quota, a privacy mode, or a blocked storage all look like this from
  // the writer's side; the caller must be told, not handed a silent success.
  assert.deepEqual(result, { ok: false, reason: "write-failed" });
  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
});

test("saveCv reports unavailable when there is no storage host (SSR / blocked)", () => {
  removeStorage();
  assert.deepEqual(saveCv(USER_A, sampleCv()), {
    ok: false,
    reason: "unavailable",
  });
});

test("loadCv quarantines an invalid payload before clearing the CV key", () => {
  const raw = "this is not json {{{";
  g.localStorage?.setItem(cvStorageKey(USER_A), raw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "recovered");
  // The unusable key is cleared so recovery does not repeat on every visit...
  assert.equal(storedRaw(), null);
  // ...but the original is kept under the quarantine key, so a parser bug is a
  // recoverable incident rather than silent data loss.
  assert.equal(g.localStorage?.getItem(cvRecoveredKey(USER_A)), raw);
});

test("loadCv does not quarantine an over-cap payload", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  g.localStorage?.setItem(cvStorageKey(USER_A), oversized);

  const result = loadCv(USER_A);

  assert.equal(result.status, "recovered");
  assert.equal(storedRaw(), null);
  // A value too large to be a valid CV is not worth duplicating — it may be the
  // thing that filled the quota — so only the clear happens.
  assert.equal(g.localStorage?.getItem(cvRecoveredKey(USER_A)), null);
});

test("quarantining leaves the paper preference and later loads untouched", () => {
  const storage = installStorage();
  storage.setItem(CV_PAPER_KEY, "letter");
  storage.setItem(cvStorageKey(USER_A), "{broken");

  assert.equal(loadCv(USER_A).status, "recovered");
  assert.equal(storage.getItem(cvRecoveredKey(USER_A)), "{broken");
  // The quarantine is a separate key; it must not be able to disturb the
  // printing preference.
  assert.equal(storage.getItem(CV_PAPER_KEY), "letter");
  // Recovery is still one-time: the next load is a clean empty state, not a
  // second recovery.
  assert.equal(loadCv(USER_A).status, "empty");

  // And saving after recovery writes normally.
  assert.deepEqual(saveCv(USER_A, sampleCv()), { ok: true });
  assert.equal(loadCv(USER_A).status, "loaded");
});

// ---------------------------------------------------------------------------
// Per-user scoping (production review finding S-1)
// ---------------------------------------------------------------------------

test("cvStorageKey and cvRecoveredKey are per user and never the shared legacy key", () => {
  // Different accounts must land on different keys, or the isolation below is
  // theatre.
  assert.notEqual(cvStorageKey(USER_A), cvStorageKey(USER_B));
  assert.notEqual(cvRecoveredKey(USER_A), cvRecoveredKey(USER_B));
  // A user's CV and quarantine are also distinct from each other.
  assert.notEqual(cvStorageKey(USER_A), cvRecoveredKey(USER_A));

  assert.equal(cvStorageKey(USER_A), `${CV_STORAGE_PREFIX}:${USER_A}`);
  assert.equal(cvRecoveredKey(USER_A), `lynxdev:cv:recovered:v1:${USER_A}`);
  assert.ok(cvStorageKey(USER_A).includes("lynxdev:cv"));
  assert.ok(cvRecoveredKey(USER_A).includes("lynxdev:cv"));

  // The scoped key is never the bare prefix: that is the old shared key, and
  // writing to it is exactly the leak this scope closes.
  assert.notEqual(cvStorageKey(USER_A), CV_STORAGE_PREFIX);
});

test("two users are isolated: each load sees only their own CV", () => {
  const cvA = sampleCv();
  const cvB = sampleCv();
  cvB.contact.fullName = "Blair Chen";

  saveCv(USER_A, cvA);
  // B has never saved anything. Before this scope, B would have loaded A's CV.
  assert.equal(loadCv(USER_B).status, "empty");

  saveCv(USER_B, cvB);

  const readA = loadCv(USER_A);
  assert.equal(readA.status, "loaded");
  assert.equal(readA.data.contact.fullName, "Alex Rivera");

  const readB = loadCv(USER_B);
  assert.equal(readB.status, "loaded");
  assert.equal(readB.data.contact.fullName, "Blair Chen");
});

test("loadCv adopts a valid legacy CV for the first user and removes the legacy key", () => {
  const legacy = sampleCv();
  legacy.contact.fullName = "Legacy Owner";
  // The exact string the pre-scoping build wrote, so `updatedAt` and `version`
  // can be compared byte-for-byte after adoption.
  const legacyRaw = serializeCv(legacy);
  const storage = installStorage();
  storage.setItem(CV_STORAGE_PREFIX, legacyRaw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "loaded");
  assert.deepEqual(result.data, legacy);
  // Copied raw, not re-serialised: the envelope (version/updatedAt) survives.
  assert.equal(storage.getItem(cvStorageKey(USER_A)), legacyRaw);
  // Removed only after the scoped write succeeded, so the next user cannot see
  // it and the first user cannot be handed it twice.
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), null);
});

test("legacy adoption also handles a bare-object legacy payload (migration)", () => {
  // The first build stored a bare object; adopting it must still run it through
  // the normal migration write-back rather than returning it unversioned.
  const legacy = sampleCv();
  const storage = installStorage();
  storage.setItem(CV_STORAGE_PREFIX, JSON.stringify(legacy));

  const result = loadCv(USER_A);

  assert.equal(result.status, "migrated");
  assert.deepEqual(result.data, legacy);
  const scoped = storage.getItem(cvStorageKey(USER_A));
  assert.notEqual(scoped, null);
  const envelope = JSON.parse(scoped as string) as { version: number };
  assert.equal(envelope.version, CV_STORAGE_VERSION);
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), null);
});

test("legacy adoption never overwrites an existing scoped CV and leaves the legacy value alone", () => {
  const scoped = sampleCv();
  scoped.contact.fullName = "Scoped Owner";
  const legacy = sampleCv();
  legacy.contact.fullName = "Legacy Owner";
  const legacyRaw = serializeCv(legacy);

  const storage = installStorage();
  storage.setItem(cvStorageKey(USER_A), serializeCv(scoped));
  storage.setItem(CV_STORAGE_PREFIX, legacyRaw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "loaded");
  assert.equal(result.data.contact.fullName, "Scoped Owner");
  // The legacy value belongs to someone (or something) else; do not destroy it
  // just because this user already has a CV.
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), legacyRaw);
});

test("legacy adoption is refused for an invalid payload: value stays, user starts empty", () => {
  const storage = installStorage();
  storage.setItem(CV_STORAGE_PREFIX, "{not json");

  const result = loadCv(USER_A);

  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
  // This build cannot know who the bad value belongs to, so it must not delete
  // or quarantine it under the current user.
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), "{not json");
  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
  assert.equal(storage.getItem(cvRecoveredKey(USER_A)), null);
});

test("legacy adoption is refused for an oversized payload", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  const storage = installStorage();
  storage.setItem(CV_STORAGE_PREFIX, oversized);

  const result = loadCv(USER_A);

  assert.equal(result.status, "empty");
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), oversized);
  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
});

test("legacy adoption is refused for a newer-version payload", () => {
  const future = JSON.stringify({
    version: CV_STORAGE_VERSION + 1,
    updatedAt: "x",
    data: sampleCv(),
  });
  const storage = installStorage();
  storage.setItem(CV_STORAGE_PREFIX, future);

  const result = loadCv(USER_A);

  assert.equal(result.status, "empty");
  // A newer build's CV is exactly the value a rollback must not destroy.
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), future);
});

test("a blank scoped value is not replaced by a legacy CV (null, not '', triggers adoption)", () => {
  const legacyRaw = serializeCv(sampleCv());
  const storage = installStorage();
  storage.setItem(cvStorageKey(USER_A), "");
  storage.setItem(CV_STORAGE_PREFIX, legacyRaw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "empty");
  // The user's own blank value is theirs; adoption only fills a truly missing
  // key.
  assert.equal(storage.getItem(cvStorageKey(USER_A)), "");
  assert.equal(storage.getItem(CV_STORAGE_PREFIX), legacyRaw);
});

test("quarantine is written under the user's own key, not another user's", () => {
  const raw = "{broken user a only";
  const storage = installStorage();
  storage.setItem(cvStorageKey(USER_A), raw);

  const result = loadCv(USER_A);

  assert.equal(result.status, "recovered");
  assert.equal(storage.getItem(cvRecoveredKey(USER_A)), raw);
  assert.equal(storage.getItem(cvRecoveredKey(USER_B)), null);
  assert.equal(storage.getItem(cvStorageKey(USER_B)), null);
});

test("clearCv removes the user's CV and quarantine but leaves other users and paper alone", () => {
  const storage = installStorage();
  saveCv(USER_A, sampleCv());
  saveCv(USER_B, sampleCv());
  storage.setItem(cvRecoveredKey(USER_A), "quarantined-a");
  storage.setItem(cvRecoveredKey(USER_B), "quarantined-b");
  storage.setItem(CV_PAPER_KEY, "letter");

  clearCv(USER_A);

  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
  // The quarantine holds a CV too; leaving it behind would keep the PII the
  // user just asked to delete.
  assert.equal(storage.getItem(cvRecoveredKey(USER_A)), null);
  // Another account's CV and quarantine, and a device printing preference, are
  // out of scope for this delete.
  assert.notEqual(storage.getItem(cvStorageKey(USER_B)), null);
  assert.equal(storage.getItem(cvRecoveredKey(USER_B)), "quarantined-b");
  assert.equal(storage.getItem(CV_PAPER_KEY), "letter");
});

// ---------------------------------------------------------------------------
// Load result timestamp (R-1: "when was this saved")
// ---------------------------------------------------------------------------

test("loadCv reports the envelope's updatedAt for a readable CV", () => {
  const updatedAt = "2026-12-09T10:20:30.000Z";
  saveCv(USER_A, sampleCv());
  g.localStorage?.setItem(
    cvStorageKey(USER_A),
    serializeCv(sampleCv(), updatedAt),
  );

  const result = loadCv(USER_A);

  assert.equal(result.status, "loaded");
  assert.equal(result.updatedAt, updatedAt);
});

test("loadCv reports updatedAt null when the stored tag is not a timestamp", () => {
  // `parseCvPayload` normalises a malformed tag instead of rejecting the CV — a
  // missing edit time is not a reason to delete a CV — so the caller must see
  // `null`, not a string it might render.
  g.localStorage?.setItem(
    cvStorageKey(USER_A),
    JSON.stringify({
      version: CV_STORAGE_VERSION,
      updatedAt: "not a date",
      data: sampleCv(),
    }),
  );

  const result = loadCv(USER_A);

  assert.equal(result.status, "loaded");
  assert.equal(result.updatedAt, null);
});

test("loadCv reports updatedAt null for every unreadable status", () => {
  // Nothing stored.
  assert.equal(loadCv(USER_A).updatedAt, null);

  // Corrupt — quarantined and cleared.
  g.localStorage?.setItem(cvStorageKey(USER_A), "{broken");
  assert.equal(loadCv(USER_A).updatedAt, null);

  // Newer envelope — kept but unreadable, so its timestamp must not be shown
  // as if this build had loaded the document.
  g.localStorage?.setItem(
    cvStorageKey(USER_A),
    JSON.stringify({
      version: CV_STORAGE_VERSION + 1,
      updatedAt: "2026-12-09T10:20:30.000Z",
      data: sampleCv(),
    }),
  );
  assert.equal(loadCv(USER_A).updatedAt, null);
});

test("a migrated legacy bare object reports updatedAt null", () => {
  g.localStorage?.setItem(cvStorageKey(USER_A), JSON.stringify(sampleCv()));

  const result = loadCv(USER_A);

  assert.equal(result.status, "migrated");
  // A bare object has no tag; an unknown edit time must not be invented.
  assert.equal(result.updatedAt, null);
});

// ---------------------------------------------------------------------------
// Export marker (R-1: has this CV been backed up?)
// ---------------------------------------------------------------------------

test("cvExportedKey is per user and distinct from the CV and quarantine keys", () => {
  assert.notEqual(cvExportedKey(USER_A), cvExportedKey(USER_B));
  assert.notEqual(cvExportedKey(USER_A), cvStorageKey(USER_A));
  assert.notEqual(cvExportedKey(USER_A), cvRecoveredKey(USER_A));
  assert.equal(cvExportedKey(USER_A), `lynxdev:cv:exported:v1:${USER_A}`);
});

test("markCvExported round-trips through its own key and leaves the CV alone", () => {
  const storage = installStorage();
  const cv = sampleCv();
  saveCv(USER_A, cv);
  const cvRaw = storage.getItem(cvStorageKey(USER_A));

  const exportedAt = "2026-12-11T09:00:00.000Z";
  markCvExported(USER_A, exportedAt);

  assert.equal(loadCvExportMarker(USER_A), exportedAt);
  assert.equal(storage.getItem(cvExportedKey(USER_A)), exportedAt);
  // The marker is not a CV: it must not land in, or alter, the CV slot. This is
  // the same failure `writeAt`'s explicit key exists to prevent.
  assert.equal(storage.getItem(cvStorageKey(USER_A)), cvRaw);
});

test("the export marker is scoped per user", () => {
  markCvExported(USER_A, "2026-12-11T09:00:00.000Z");
  assert.equal(loadCvExportMarker(USER_A), "2026-12-11T09:00:00.000Z");
  assert.equal(loadCvExportMarker(USER_B), null);
});

test("loadCv does not read, create or disturb the export marker", () => {
  const storage = installStorage();
  markCvExported(USER_A, "2026-12-11T09:00:00.000Z");
  const markerRaw = storage.getItem(cvExportedKey(USER_A));
  saveCv(USER_A, sampleCv());

  assert.equal(loadCv(USER_A).status, "loaded");

  // Loading a CV is not a backup: the marker must survive untouched.
  assert.equal(storage.getItem(cvExportedKey(USER_A)), markerRaw);
});

test("loadCvExportMarker returns null for a missing or unparseable marker", () => {
  assert.equal(loadCvExportMarker(USER_A), null);

  const storage = installStorage();
  storage.setItem(cvExportedKey(USER_A), "yesterday-ish");
  assert.equal(loadCvExportMarker(USER_A), null);
  // A read must not rewrite what it could not understand.
  assert.equal(storage.getItem(cvExportedKey(USER_A)), "yesterday-ish");
});

test("markCvExported never throws without a storage host or when the write is refused", () => {
  removeStorage();
  assert.doesNotThrow(() => markCvExported(USER_A, "2026-12-11T09:00:00.000Z"));
  assert.equal(loadCvExportMarker(USER_A), null);

  const blocked = new MemoryStorage();
  blocked.setItem = () => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  };
  installStorage(blocked);
  // A refused marker write is advisory-loss only; it must not reach the caller.
  assert.doesNotThrow(() => markCvExported(USER_A, "2026-12-11T09:00:00.000Z"));
});

test("clearCv leaves the export marker in place", () => {
  const storage = installStorage();
  saveCv(USER_A, sampleCv());
  const exportedAt = "2026-12-11T09:00:00.000Z";
  markCvExported(USER_A, exportedAt);

  clearCv(USER_A);

  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
  // The marker records that a copy was taken, carries no PII, and dropping it
  // would make the next CV start out looking overdue for a backup.
  assert.equal(loadCvExportMarker(USER_A), exportedAt);
});

// ---------------------------------------------------------------------------
// Cross-tab event matching (R-3)
// ---------------------------------------------------------------------------

test("isCvStorageEvent matches this user's CV key", () => {
  assert.equal(isCvStorageEvent(cvStorageKey(USER_A), USER_A), true);
});

test("isCvStorageEvent treats localStorage.clear() (key null) as this CV changing", () => {
  // `clear()` reports `key: null`; the CV is gone, so the other tab must stop
  // writing exactly as it would after an ordinary write.
  assert.equal(isCvStorageEvent(null, USER_A), true);
});

test("isCvStorageEvent ignores other keys and other accounts", () => {
  assert.equal(isCvStorageEvent(cvStorageKey(USER_B), USER_A), false);
  // Preferences and the backup marker are not this document changing.
  assert.equal(isCvStorageEvent(CV_PAPER_KEY, USER_A), false);
  assert.equal(isCvStorageEvent(CV_TEMPLATE_KEY, USER_A), false);
  assert.equal(isCvStorageEvent(cvExportedKey(USER_A), USER_A), false);
  assert.equal(isCvStorageEvent(cvRecoveredKey(USER_A), USER_A), false);
  assert.equal(isCvStorageEvent("some:other:key", USER_A), false);
});

test("clearCv leaves the template preference in place", () => {
  const storage = installStorage();
  saveCv(USER_A, sampleCv());
  saveTemplateId("modern");

  clearCv(USER_A);

  assert.equal(storage.getItem(cvStorageKey(USER_A)), null);
  // A layout preference is not PII; clearing the CV must not reset it, exactly
  // like the paper key.
  assert.equal(loadTemplateId(), "modern");
});

// ---------------------------------------------------------------------------
// P-4: the payload cap must cover the largest CV the schema allows
// ---------------------------------------------------------------------------

/**
 * A CV at every `CV_LIMITS` bound: 30 experience + 30 projects × 20 × 500-char
 * bullets, plus the max skills/education/extras. Measured envelope: 804,409
 * chars / 785.6 KB — the fixture is the argument for the 1 MB cap.
 */
function schemaMaxCv(): CvData {
  const fill = (length: number) => "x".repeat(length);
  return {
    contact: {
      fullName: fill(CV_LIMITS.fullName),
      headline: fill(CV_LIMITS.headline),
      email: fill(CV_LIMITS.email),
      phone: fill(CV_LIMITS.line),
      location: fill(CV_LIMITS.line),
      website: fill(CV_LIMITS.url),
      linkedin: fill(CV_LIMITS.url),
      github: fill(CV_LIMITS.url),
    },
    summary: fill(CV_LIMITS.summary),
    skills: Array.from({ length: CV_LIMITS.maxSkillGroups }, () => ({
      group: fill(CV_LIMITS.groupLabel),
      items: Array.from({ length: CV_LIMITS.maxSkillsPerGroup }, () =>
        fill(CV_LIMITS.skillItem),
      ),
    })),
    experience: Array.from({ length: CV_LIMITS.maxEntries }, () => ({
      company: fill(CV_LIMITS.line),
      role: fill(CV_LIMITS.line),
      location: fill(CV_LIMITS.line),
      start: "2020-01",
      end: null,
      current: false,
      bullets: Array.from({ length: CV_LIMITS.maxBullets }, () =>
        fill(CV_LIMITS.bullet),
      ),
    })),
    projects: Array.from({ length: CV_LIMITS.maxEntries }, () => ({
      name: fill(CV_LIMITS.line),
      link: fill(CV_LIMITS.url),
      tech: Array.from({ length: CV_LIMITS.maxSkillsPerGroup }, () =>
        fill(CV_LIMITS.skillItem),
      ),
      start: null,
      end: null,
      current: false,
      bullets: Array.from({ length: CV_LIMITS.maxBullets }, () =>
        fill(CV_LIMITS.bullet),
      ),
    })),
    education: Array.from({ length: CV_LIMITS.maxEntries }, () => ({
      institution: fill(CV_LIMITS.line),
      degree: fill(CV_LIMITS.line),
      location: fill(CV_LIMITS.line),
      start: "2020-01",
      end: "2021-01",
      details: fill(CV_LIMITS.details),
    })),
    extras: Array.from({ length: CV_LIMITS.maxExtraGroups }, () => ({
      label: fill(CV_LIMITS.groupLabel),
      items: Array.from({ length: CV_LIMITS.maxExtraItems }, () =>
        fill(CV_LIMITS.line),
      ),
    })),
  };
}

test("a schema-maximum CV fits the payload cap and survives save → load", () => {
  const cv = schemaMaxCv();
  const raw = serializeCv(cv);

  // The fixture must be larger than the old 256 KB cap, or it would not have
  // caught P-4 in the first place. This pins the fixture's size, not the cap.
  assert.ok(
    raw.length > 256 * 1024,
    `fixture is only ${raw.length} chars; it no longer exercises the old cap`,
  );
  assert.ok(
    raw.length <= MAX_PAYLOAD_CHARS,
    `schema-max CV is ${raw.length} chars, over the ${MAX_PAYLOAD_CHARS} cap`,
  );

  const parsed = parseCvPayload(raw);
  assert.equal(parsed.ok, true);

  assert.deepEqual(saveCv(USER_A, cv), { ok: true });

  const loaded = loadCv(USER_A);
  assert.equal(loaded.status, "loaded");
  assert.deepEqual(loaded.data, cv);
});
