/**
 * @file
 *
 * Guards `lib/cv/storage.ts` — the SSR-safe localStorage wrapper around the
 * CV serialize gate.
 *
 * No DOM/jsdom: `globalThis.window` and `globalThis.localStorage` are stubbed
 * with a small in-memory `Storage` implementation and restored after each
 * test. The tests pin the contract the editor relies on: SSR no-ops, silent
 * quota failures, corrupted/invalid/oversized values recover to a clean empty
 * state (and clear the bad key so recovery is one-time), a future-version value
 * is kept untouched and reported as `unsupported`, an empty string stays
 * `empty` and keeps its key, legacy bare objects migrate and are written back as
 * a versioned envelope, and `importCvJson` validates without ever touching
 * storage.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { CV_LIMITS, type CvData } from "../config/cv/types";
import {
  CV_STORAGE_VERSION,
  MAX_PAYLOAD_CHARS,
  createEmptyCv,
  createPayload,
  serializeCv,
} from "../lib/cv/serialize";
import { EXAMPLE_CV } from "../config/cv/example";
import { DEFAULT_PAPER_SIZE } from "../lib/cv/pages";
import {
  CV_PAPER_KEY,
  CV_STORAGE_KEY,
  buildCvFileName,
  clearCv,
  exportCvJson,
  importCvJson,
  loadCv,
  loadPaperSize,
  saveCv,
  savePaperSize,
} from "../lib/cv/storage";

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

function storedRaw(): string | null {
  return g.localStorage?.getItem(CV_STORAGE_KEY) ?? null;
}

// ---------------------------------------------------------------------------
// loadCv
// ---------------------------------------------------------------------------

test("loadCv returns an empty CV with status 'empty' when the key is missing", () => {
  const result = loadCv();
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
});

test("saveCv then loadCv round-trips the CV and reports 'loaded'", () => {
  const cv = sampleCv();
  saveCv(cv);

  const result = loadCv();
  assert.equal(result.status, "loaded");
  assert.deepEqual(result.data, cv);
});

test("loadCv recovers from corrupted JSON and clears the bad key", () => {
  g.localStorage?.setItem(CV_STORAGE_KEY, "this is not json {{{");

  const result = loadCv();
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storedRaw(), null);
});

test("loadCv recovers from valid JSON that fails schema validation and clears the bad key", () => {
  g.localStorage?.setItem(
    CV_STORAGE_KEY,
    JSON.stringify({
      version: CV_STORAGE_VERSION,
      updatedAt: "x",
      data: { nope: true },
    }),
  );

  const result = loadCv();
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  assert.equal(storedRaw(), null);
});

test("loadCv recovers from an oversized stored payload and clears the bad key", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  g.localStorage?.setItem(CV_STORAGE_KEY, oversized);

  const result = loadCv();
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
  g.localStorage?.setItem(CV_STORAGE_KEY, future);

  const result = loadCv();
  assert.equal(result.status, "unsupported");
  assert.deepEqual(result.data, createEmptyCv());
  // A newer build's CV is valid data this build cannot read — it must survive
  // so a rollback does not erase it.
  assert.equal(storedRaw(), future);
});

test("a second loadCv after an unsupported load still reports 'unsupported' (the data survived)", () => {
  g.localStorage?.setItem(
    CV_STORAGE_KEY,
    JSON.stringify({
      version: CV_STORAGE_VERSION + 1,
      updatedAt: "x",
      data: sampleCv(),
    }),
  );

  assert.equal(loadCv().status, "unsupported");
  // If the key had been cleared, the next load would be a clean `empty`.
  assert.equal(loadCv().status, "unsupported");
});

test("loadCv reports an empty stored string as 'empty' and keeps the key", () => {
  g.localStorage?.setItem(CV_STORAGE_KEY, "");

  const result = loadCv();
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
  // Blank is not damage: the key is kept rather than cleared.
  assert.equal(storedRaw(), "");
});

test("loadCv migrates a legacy bare-object payload and writes back a versioned envelope", () => {
  const legacy = sampleCv();
  g.localStorage?.setItem(CV_STORAGE_KEY, JSON.stringify(legacy));

  const result = loadCv();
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
  const second = loadCv();
  assert.equal(second.status, "loaded");
  assert.deepEqual(second.data, legacy);
});

test("a recovered corrupt load does not poison the next save (bad key is cleared)", () => {
  g.localStorage?.setItem(CV_STORAGE_KEY, "{broken");

  const recovered = loadCv();
  assert.equal(recovered.status, "recovered");
  assert.equal(storedRaw(), null);

  const cv = sampleCv();
  saveCv(cv);

  const after = loadCv();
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

  assert.doesNotThrow(() => saveCv(sampleCv()));
});

test("saveCv swallows a throwing localStorage (blocked storage) and does not throw", () => {
  const broken = new MemoryStorage();
  broken.setItem = () => {
    throw new Error("blocked");
  };
  // getStorage() probes by writing; make the probe fail too so getStorage()
  // returns null and save becomes a no-op. Either path must not throw.
  installStorage(broken);
  assert.doesNotThrow(() => saveCv(sampleCv()));
});

// ---------------------------------------------------------------------------
// clearCv
// ---------------------------------------------------------------------------

test("clearCv removes the saved key", () => {
  saveCv(sampleCv());
  assert.notEqual(storedRaw(), null);

  clearCv();
  assert.equal(storedRaw(), null);
});

test("clearCv does not throw when storage is unavailable", () => {
  removeStorage();
  assert.doesNotThrow(() => clearCv());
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
    assert.ok(result.message.length > 0);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson rejects an oversized payload before parse with ok:false and does not write storage", () => {
  const oversized = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  const result = importCvJson(oversized);
  assert.equal(result.ok, false);
  if (!result.ok) {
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
    assert.match(result.message, /newer version/i);
  }
  assert.equal(storedRaw(), null);
});

test("importCvJson does not mutate existing stored CV on failure", () => {
  const existing = sampleCv();
  existing.contact.fullName = "Kept Name";
  saveCv(existing);

  const result = importCvJson("not json");
  assert.equal(result.ok, false);

  const after = loadCv();
  assert.equal(after.status, "loaded");
  assert.equal(after.data.contact.fullName, "Kept Name");
});

// ---------------------------------------------------------------------------
// SSR / unavailable storage
// ---------------------------------------------------------------------------

test("loadCv returns empty when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  const result = loadCv();
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
});

test("saveCv does not throw when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  assert.doesNotThrow(() => saveCv(sampleCv()));
});

test("clearCv is a no-op when window/localStorage are unavailable (SSR)", () => {
  removeStorage();
  assert.doesNotThrow(() => clearCv());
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

  const result = loadCv();
  assert.equal(result.status, "empty");
  assert.deepEqual(result.data, createEmptyCv());
  assert.doesNotThrow(() => saveCv(sampleCv()));
  assert.doesNotThrow(() => clearCv());
});

// ---------------------------------------------------------------------------
// Recovery clears the bad key even if removeItem throws (best-effort)
// ---------------------------------------------------------------------------

test("recovered load still reports recovered when clearing the bad key throws", () => {
  const flaky = new MemoryStorage();
  flaky.setItem(CV_STORAGE_KEY, "{broken");
  const originalRemove = flaky.removeItem.bind(flaky);
  flaky.removeItem = (key: string) => {
    if (key === CV_STORAGE_KEY) {
      throw new Error("cannot remove");
    }
    return originalRemove(key);
  };
  installStorage(flaky);

  const result = loadCv();
  assert.equal(result.status, "recovered");
  assert.deepEqual(result.data, createEmptyCv());
  // The bad key could not be removed — we still surfaced recovery (no throw).
  assert.equal(flaky.getItem(CV_STORAGE_KEY), "{broken");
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
  saveCv(EXAMPLE_CV);
  const before = storedRaw();

  const result = importCvJson(
    JSON.stringify({ version: CV_STORAGE_VERSION, updatedAt: "x", data: {} }),
  );

  assert.equal(result.ok, false);
  // Import never writes, so a file the user picked and we refused cannot cost
  // them the CV they already had.
  assert.equal(storedRaw(), before);
  assert.deepEqual(loadCv().data, EXAMPLE_CV);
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
