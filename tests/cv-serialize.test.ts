/**
 * @file
 *
 * Guards `lib/cv/serialize.ts` — the single gate that untrusted CV data
 * (browser localStorage, imported .json files) must cross before it reaches
 * the editor or renderer.
 *
 * These tests pin the contract that keeps bad input from becoming a crash or a
 * silently mangled CV: the size gate runs before JSON.parse, unknown keys are
 * stripped, future envelope versions are refused (never best-effort parsed),
 * the `current -> end: null` invariant is normalised for experience/projects
 * (but not applied to education), caps and month formats are enforced, and
 * `parseCvPayload` never throws for any input. Error messages must name the
 * field/expectation but never echo the offending value (a CV is PII).
 */

import assert from "node:assert/strict";
import test from "node:test";

import { CV_LIMITS, CV_SECTIONS, type CvData } from "../config/cv/types";
import {
  CV_STORAGE_VERSION,
  MAX_PAYLOAD_CHARS,
  createEmptyCv,
  createPayload,
  parseCvPayload,
  serializeCv,
} from "../lib/cv/serialize";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function fullCv(): CvData {
  return {
    contact: {
      fullName: "Alex Rivera",
      headline: "Software Engineer — Backend",
      email: "alex.rivera@example.com",
      phone: "+1 555-0100",
      location: "Bengaluru, India",
      website: "https://alexrivera.dev",
      linkedin: "https://www.linkedin.com/in/alexrivera",
      github: "https://github.com/alexrivera",
    },
    summary:
      "Backend engineer with 4 years of experience building reliable APIs and data pipelines.",
    skills: [
      { group: "Languages", items: ["TypeScript", "Go", "Python"] },
      { group: "Frameworks", items: ["Node.js", "React", "gRPC"] },
      { group: "Tools", items: ["Postgres", "Redis", "Docker"] },
    ],
    experience: [
      {
        company: "Acme Corp",
        role: "Software Engineer",
        location: "Bengaluru, India",
        start: "2022-06",
        end: null,
        current: true,
        bullets: [
          "Built an event-driven ingestion service handling 50k msgs/min.",
          "Cut p95 API latency from 420ms to 110ms by reworking query plans.",
        ],
      },
      {
        company: "Startup Labs",
        role: "Junior Developer",
        location: "Remote",
        start: "2020-01",
        end: "2022-05",
        current: false,
        bullets: [
          "Shipped a billing dashboard used by 200+ customers.",
          "Automated deployment pipeline reducing release time by 30%.",
        ],
      },
    ],
    projects: [
      {
        name: "Logscope",
        link: "https://github.com/alexrivera/logscope",
        tech: ["Go", "SQLite"],
        start: "2023-01",
        end: "2023-04",
        current: false,
        bullets: [
          "Built a local log search TUI with indexed full-text queries.",
        ],
      },
      {
        name: "Patchwork",
        link: "",
        tech: ["TypeScript", "React"],
        start: "2024-02",
        end: null,
        current: true,
        bullets: ["Prototyping a diff review UI for small teams."],
      },
    ],
    education: [
      {
        institution: "State University",
        degree: "B.S. Computer Science",
        location: "Chennai, India",
        start: "2016-08",
        end: "2020-05",
        details: "GPA 8.4/10; coursework: OS, DBMS, Networks.",
      },
      {
        institution: "Online Institute",
        degree: "Certificate, Distributed Systems",
        location: "Remote",
        start: null,
        end: null,
        details: "",
      },
    ],
    extras: [
      {
        label: "Awards",
        items: ["Hackathon Winner 2023", "Dean's List 2019"],
      },
    ],
  };
}

function makeEntry(overrides: Partial<CvData["experience"][number]> = {}) {
  return {
    company: "Co",
    role: "Eng",
    location: "City",
    start: "2021-01",
    end: "2022-01",
    current: false,
    bullets: ["Did a thing."],
    ...overrides,
  };
}

function makeProject(overrides: Partial<CvData["projects"][number]> = {}) {
  return {
    name: "Proj",
    link: "",
    tech: ["TS"],
    start: "2021-01",
    end: "2021-06",
    current: false,
    bullets: ["Shipped it."],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Empty / round-trip / envelope
// ---------------------------------------------------------------------------

test("createEmptyCv() returns the documented blank shape and is schema-valid", () => {
  const empty = createEmptyCv();
  assert.deepEqual(empty, {
    contact: {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      location: "",
      website: "",
      linkedin: "",
      github: "",
    },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    extras: [],
  });

  // The empty state must survive its own gate; otherwise a fresh editor could
  // not be saved/reloaded.
  const result = parseCvPayload(serializeCv(empty));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, empty);
    assert.equal(result.migrated, false);
  }
});

test("round-trips a fully populated CV through serialize -> parse", () => {
  const data = fullCv();
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, data);
    assert.equal(result.migrated, false);
    assert.equal(typeof result.updatedAt, "string");
  }
});

test("empty survives: parseCvPayload(serializeCv(createEmptyCv())) is ok", () => {
  const result = parseCvPayload(serializeCv(createEmptyCv()));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, createEmptyCv());
  }
});

test("createPayload stamps version and a provided updatedAt", () => {
  const data = createEmptyCv();
  const payload = createPayload(data, "2026-01-02T00:00:00.000Z");
  assert.equal(payload.version, CV_STORAGE_VERSION);
  assert.equal(payload.updatedAt, "2026-01-02T00:00:00.000Z");
  assert.deepEqual(payload.data, data);
});

// ---------------------------------------------------------------------------
// Failure modes the gate must classify
// ---------------------------------------------------------------------------

test("null and blank strings are 'empty', not parse errors", () => {
  for (const raw of [null, "", "   ", "\n\t"]) {
    const result = parseCvPayload(raw);
    assert.deepEqual(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "empty");
  }
});

test("an over-large payload is rejected as too-large before JSON.parse", () => {
  // A string that is both oversized and not JSON. If the gate tried to parse
  // it first, this would be classified as 'corrupt' instead of 'too-large'.
  const huge = "x".repeat(MAX_PAYLOAD_CHARS + 1);
  const result = parseCvPayload(huge);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "too-large");
  }
});

test("the size gate runs before the blank check (an over-limit all-whitespace string is 'too-large', not 'empty')", () => {
  // This pins ordering, not just the cap. Whitespace alone classifies as
  // 'empty' once trimmed, so the only way this string reports 'too-large' is if
  // the length check runs first. If `trim()` ever moves ahead of it, the size
  // gate walks the whole string it was meant to refuse untouched.
  const spaces = " ".repeat(MAX_PAYLOAD_CHARS + 1);
  const result = parseCvPayload(spaces);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "too-large");
  }
});

test("malformed JSON and non-object JSON values are 'corrupt'", () => {
  for (const raw of ["{", "undefined", "[]", "0", '"hello"', "true", "null"]) {
    const result = parseCvPayload(raw);
    assert.equal(result.ok, false, `expected failure for ${raw}`);
    if (!result.ok) {
      assert.equal(result.reason, "corrupt", `reason for ${raw}`);
    }
  }
});

test("a future envelope version is refused as unsupported-version (no best-effort parse)", () => {
  const raw = JSON.stringify({
    version: CV_STORAGE_VERSION + 1,
    updatedAt: "2026-01-02T00:00:00.000Z",
    data: fullCv(),
  });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "unsupported-version");
    assert.match(result.message, /newer version/i);
  }
});

test("an older envelope version is refused as unsupported-version", () => {
  const raw = JSON.stringify({
    version: 0,
    updatedAt: "2026-01-02T00:00:00.000Z",
    data: fullCv(),
  });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "unsupported-version");
  }
});

test("a versioned envelope with invalid data is 'invalid' (not corrupt)", () => {
  const raw = JSON.stringify({
    version: CV_STORAGE_VERSION,
    updatedAt: "2026-01-02T00:00:00.000Z",
    data: { contact: { fullName: 123 } },
  });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    // The message names a field path; it must not dump the raw value.
    assert.match(result.message, /contact/);
  }
});

test("a bare CvData object (no envelope) is accepted as a migrated legacy payload", () => {
  const data = fullCv();
  const result = parseCvPayload(JSON.stringify(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, data);
    assert.equal(result.migrated, true);
    assert.equal(result.updatedAt, null);
  }
});

test("a bare object that is not valid CvData is 'invalid'", () => {
  const result = parseCvPayload(JSON.stringify({ foo: "bar" }));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
  }
});

test("parseCvPayload never throws for nasty inputs", () => {
  const nasty: (string | null)[] = [
    null,
    "",
    "{",
    "undefined",
    "[]",
    "0",
    '{"version":1}',
    "NaN",
    "\u0000",
    "a".repeat(MAX_PAYLOAD_CHARS + 10),
  ];
  for (const raw of nasty) {
    assert.doesNotThrow(
      () => parseCvPayload(raw),
      `threw for ${String(raw).slice(0, 20)}`,
    );
    const result = parseCvPayload(raw);
    assert.equal(typeof result.ok, "boolean");
  }
});

// ---------------------------------------------------------------------------
// Unknown keys / prototype pollution
// ---------------------------------------------------------------------------

test("unknown keys are stripped and prototype pollution does not survive parsing", () => {
  const polluted = JSON.stringify({
    __proto__: { polluted: true },
    version: CV_STORAGE_VERSION,
    updatedAt: "2026-01-02T00:00:00.000Z",
    data: {
      ...fullCv(),
      hacked: true,
      contact: { ...fullCv().contact, injected: "x" },
    },
  });

  const result = parseCvPayload(polluted);

  // The hostile `__proto__` value must not land on Object.prototype.
  assert.equal(({} as Record<string, unknown>).polluted, undefined);

  // The envelope schema rejects unknown top-level handling by ignoring extras
  // (Zod strips unknown keys from objects) but we also feed a clean `data`
  // through cvDataSchema which strips `hacked`/`injected`. Either way the
  // resulting data, when parsed successfully, must not carry the hostile keys.
  if (result.ok) {
    assert.equal("hacked" in (result.data as Record<string, unknown>), false);
    assert.equal(
      "injected" in (result.data.contact as Record<string, unknown>),
      false,
    );
  } else {
    // If the implementation ever chooses to reject such an envelope instead,
    // that is also safe — the critical assertion is that nothing polluted the
    // prototype and no hostile key survives in a successful result.
    assert.equal(result.ok, false);
  }
});

test("a bare-object __proto__ poison attempt does not pollute Object.prototype", () => {
  // Parse a bare (legacy) object carrying a __proto__ key. This exercises the
  // non-envelope branch while pinning the prototype-pollution invariant.
  const raw =
    '{"__proto__":{"pollutedBare":true},"contact":{"fullName":"","headline":"","email":"","phone":"","location":"","website":"","linkedin":"","github":""},"summary":"","skills":[],"experience":[],"projects":[],"education":[],"extras":[]}';
  const result = parseCvPayload(raw);
  assert.equal(({} as Record<string, unknown>).pollutedBare, undefined);
  // The CV itself is valid regardless of the stripped __proto__ key.
  assert.equal(result.ok, true);
});

// ---------------------------------------------------------------------------
// Invariants and normalisation
// ---------------------------------------------------------------------------

test("current experience normalises a stale end date to null", () => {
  const data = fullCv();
  data.experience = [makeEntry({ current: true, end: "2023-05" })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.experience[0].current, true);
    assert.equal(result.data.experience[0].end, null);
  }
});

test("current project normalises a stale end date to null", () => {
  const data = fullCv();
  data.projects = [makeProject({ current: true, end: "2024-01" })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.projects[0].current, true);
    assert.equal(result.data.projects[0].end, null);
  }
});

test("current: false with end: null is allowed (half-filled CV stays saveable)", () => {
  const data = fullCv();
  data.experience = [makeEntry({ current: false, end: null })];
  data.projects = [makeProject({ current: false, end: null })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
});

test("education end: null is allowed and the current/end invariant is NOT applied to education", () => {
  // Education has no `current` flag. A null end means "no end date" and must
  // parse cleanly — the experience/project normalisation must not touch it.
  const data = fullCv();
  data.education = [
    {
      institution: "Uni",
      degree: "BSc",
      location: "X",
      start: "2018-09",
      end: null,
      details: "",
    },
  ];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.education[0].end, null);
    assert.equal("current" in (result.data.education[0] as object), false);
  }
});

// ---------------------------------------------------------------------------
// Caps / validation bounds
// ---------------------------------------------------------------------------

test("rejects more than maxEntries experience items", () => {
  const data = fullCv();
  data.experience = Array.from({ length: CV_LIMITS.maxEntries + 1 }, () =>
    makeEntry(),
  );
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /experience/);
  }
});

test("rejects more than maxSkillGroups skill groups", () => {
  const data = fullCv();
  data.skills = Array.from(
    { length: CV_LIMITS.maxSkillGroups + 1 },
    (_, i) => ({
      group: `G${i}`,
      items: ["TypeScript"],
    }),
  );
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /skills/);
  }
});

test("rejects more than maxExtraGroups extra groups", () => {
  const data = fullCv();
  data.extras = Array.from(
    { length: CV_LIMITS.maxExtraGroups + 1 },
    (_, i) => ({
      label: `E${i}`,
      items: ["x"],
    }),
  );
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /extras/);
  }
});

test("rejects a bullet longer than the bullet cap", () => {
  const data = fullCv();
  data.experience = [
    makeEntry({ bullets: ["x".repeat(CV_LIMITS.bullet + 1)] }),
  ];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /bullets/);
  }
});

test("accepts a bullet exactly at the cap (boundary)", () => {
  const data = fullCv();
  data.experience = [makeEntry({ bullets: ["x".repeat(CV_LIMITS.bullet)] })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
});

// ---------------------------------------------------------------------------
// Date validation (delegates to isValidMonth, but the gate must enforce it)
// ---------------------------------------------------------------------------

test("rejects a partial/non-canonical month like '2024-1'", () => {
  const data = fullCv();
  data.experience = [makeEntry({ start: "2024-1", end: "2024-05" })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /start/);
  }
});

test("rejects an impossible month value", () => {
  const data = fullCv();
  data.experience = [makeEntry({ start: "2024-13", end: "2024-05" })];
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "invalid");
});

test("rejects a non-string month", () => {
  const raw = JSON.stringify({
    version: CV_STORAGE_VERSION,
    updatedAt: "2026-01-02T00:00:00.000Z",
    data: {
      ...fullCv(),
      experience: [{ ...makeEntry(), start: 202401 }],
    },
  });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "invalid");
});

// ---------------------------------------------------------------------------
// Error messages: path + expectation, never the offending value (PII)
// ---------------------------------------------------------------------------

test("invalid messages include the field path/expectation but not the offending value", () => {
  const secret = "VERY_PRIVATE_SECRET_VALUE";
  const data = fullCv();
  data.contact.fullName = "x".repeat(CV_LIMITS.fullName + 1) + secret;
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /fullName/);
    assert.equal(result.message.includes(secret), false);
    // Also must not echo the overlong value itself.
    assert.equal(result.message.includes("x".repeat(50)), false);
  }
});

// ---------------------------------------------------------------------------
// A saveable half-filled CV: no min(1) traps
// ---------------------------------------------------------------------------

test("a partially filled CV with empty strings/nulls is valid (no min(1) traps)", () => {
  const partial: CvData = {
    contact: {
      fullName: "A",
      headline: "",
      email: "",
      phone: "",
      location: "",
      website: "",
      linkedin: "",
      github: "",
    },
    summary: "",
    skills: [{ group: "", items: [] }],
    experience: [
      makeEntry({ company: "", role: "", location: "", bullets: [] }),
    ],
    projects: [
      makeProject({
        name: "",
        link: "",
        tech: [],
        start: null,
        end: null,
        current: false,
        bullets: [],
      }),
    ],
    education: [
      {
        institution: "",
        degree: "",
        location: "",
        start: null,
        end: null,
        details: "",
      },
    ],
    extras: [{ label: "", items: [] }],
  };
  const result = parseCvPayload(serializeCv(partial));
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.data, partial);
});

// ---------------------------------------------------------------------------
// Schema/contract sanity checks
// ---------------------------------------------------------------------------

test("CV_LIMITS exposes the group-count caps added for this gate", () => {
  assert.equal(CV_LIMITS.maxSkillGroups, 12);
  assert.equal(CV_LIMITS.maxExtraGroups, 12);
});

test("the section union still lists the canonical sections in order", () => {
  // Guard against an accidental reorder/rename while editing types.
  assert.deepEqual(
    [...CV_SECTIONS],
    [
      "contact",
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "extras",
    ],
  );
});

// ---------------------------------------------------------------------------
// updatedAt: normalised, never a reason to discard a CV
// ---------------------------------------------------------------------------

test("a malformed updatedAt is normalised to null instead of costing the CV", () => {
  // The field is write-only today, so format-checking it in the schema could
  // only turn a valid CV into `recovered` — i.e. delete it — over a timestamp
  // no screen shows. If someone adds `.datetime()` to `envelopeSchema`, this
  // test fails: normalise instead.
  const raw = JSON.stringify({
    version: CV_STORAGE_VERSION,
    updatedAt: "the day before yesterday",
    data: createEmptyCv(),
  });

  const result = parseCvPayload(raw);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.updatedAt, null);
    assert.deepEqual(result.data, createEmptyCv());
  }
});

test("a well-formed updatedAt is passed through verbatim, offset form included", () => {
  for (const stamp of [
    "2026-01-02T00:00:00.000Z",
    "2026-01-02T10:20:30+05:30",
    "2026-01-02T10:20:30Z",
  ]) {
    const result = parseCvPayload(
      JSON.stringify({
        version: CV_STORAGE_VERSION,
        updatedAt: stamp,
        data: createEmptyCv(),
      }),
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      // No `Date` conversion: a timestamp is a tag we print, and parsing it
      // would reintroduce the timezone shift D7 exists to avoid.
      assert.equal(result.updatedAt, stamp);
    }
  }
});

// ---------------------------------------------------------------------------
// Import error messages stay readable
// ---------------------------------------------------------------------------

test("a payload failing many fields names three, then counts the rest", () => {
  // `{"contact":{}}` fails 14 checks. The import path shows this message in a
  // toast, so it has to stay a sentence — not a transcript.
  const result = parseCvPayload(
    JSON.stringify({ version: CV_STORAGE_VERSION, updatedAt: "x", data: {} }),
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    const clauses = result.message.split("; ");
    assert.equal(clauses.length, 3);
    assert.match(result.message, /\(\+\d+ more\)$/);
  }
});

test("a payload failing three or fewer fields is reported in full, with no count", () => {
  const result = parseCvPayload(
    JSON.stringify({ version: CV_STORAGE_VERSION, updatedAt: "x", data: 7 }),
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.message.includes("more)"), false);
  }
});

// ---------------------------------------------------------------------------
// 2026-12-10 fix round: draft dates + envelope version detection
// ---------------------------------------------------------------------------

test("parseCvPayload accepts an empty experience.start as a draft (not corruption)", () => {
  // The editor creates a row with start:"" and the review engine reports the
  // gap. Treating it as invalid froze autosave and made exports un-importable.
  const data = fullCv();
  data.experience[0].start = "";
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.experience[0].start, "");
    assert.equal(result.migrated, false);
  }
});

test("parseCvPayload still rejects a malformed month (empty is not a wildcard)", () => {
  const data = fullCv();
  data.experience[0].start = "2024-3";
  const result = parseCvPayload(serializeCv(data));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "invalid");
    assert.match(result.message, /start/);
  }
});

test("parseCvPayload treats a non-numeric version as unsupported (keeps the CV)", () => {
  // A string version used to fall through to the legacy branch and get deleted.
  const raw = JSON.stringify({
    version: "2",
    updatedAt: "2026-12-10T00:00:00.000Z",
    data: fullCv(),
  });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "unsupported-version");
  }
});

test("parseCvPayload treats a version key of the wrong type as unsupported, not legacy", () => {
  // Even a number-as-string must not be parsed as data; only a real number is a
  // readable envelope version.
  const raw = JSON.stringify({ version: "1", data: createEmptyCv() });
  const result = parseCvPayload(raw);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "unsupported-version");
});
