/**
 * Pins the NDJSON framing between `app/api/mentor/chat/route.ts` and
 * `MentorChat.tsx`.
 *
 * The bug this fixes: the route enqueued bare `JSON.stringify({ token })` with
 * no newline, while the client split each decoded network chunk on "\n" and
 * tried `JSON.parse` on every line, silently skipping failures. Network reads
 * routinely coalesce several enqueues into one chunk or split one frame across
 * two — so tokens were dropped from the answer (missing words, broken
 * markdown). The contract is: one JSON object per line, and the client carries
 * the incomplete tail to the next chunk.
 *
 * `lib/mentor-stream.ts` is pure and DB-free so this suite runs before Build.
 * The structural checks at the bottom only prove the wiring; they cannot prove
 * what the browser renders — manual stream verification still applies.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  encodeMentorEvent,
  parseMentorEvents,
  type MentorStreamEvent,
} from "../lib/mentor-stream";

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

/** Mimics the client: fixed-size reads, carry `rest`, flush tail at EOF. */
function collect(stream: string, chunkSize: number): MentorStreamEvent[] {
  const events: MentorStreamEvent[] = [];
  let buffer = "";
  for (let i = 0; i < stream.length; i += chunkSize) {
    const { events: batch, rest } = parseMentorEvents(
      buffer,
      stream.slice(i, i + chunkSize),
    );
    buffer = rest;
    events.push(...batch);
  }
  if (buffer) {
    events.push(...parseMentorEvents(buffer, "\n").events);
  }
  return events;
}

const MARKDOWN_TOKENS = [
  "In programming, a ",
  "`variable` is a **container** ",
  "you can use later.\n\n",
  "```js\n",
  "const pi = 3.14;\n",
  "```\n",
  "It can throw an error.",
];

describe("encodeMentorEvent", () => {
  it("always ends a frame with a newline so frames never concatenate", () => {
    assert.equal(encodeMentorEvent({ token: "a" }), '{"token":"a"}\n');
    assert.ok(encodeMentorEvent({ done: true }).endsWith("\n"));
    assert.ok(encodeMentorEvent({ error: "nope" }).endsWith("\n"));
  });

  it("escapes newlines inside tokens so they cannot fake a frame boundary", () => {
    const frame = encodeMentorEvent({ token: "line1\nline2" });
    assert.equal(frame.split("\n").length, 2);
    assert.equal(frame.trimEnd(), '{"token":"line1\\nline2"}');
  });
});

describe("parseMentorEvents", () => {
  it("parses several frames from one chunk", () => {
    const chunk = MARKDOWN_TOKENS.map((t) =>
      encodeMentorEvent({ token: t }),
    ).join("");
    const { events, rest } = parseMentorEvents("", chunk);
    assert.equal(rest, "");
    assert.deepEqual(
      events,
      MARKDOWN_TOKENS.map((token) => ({ token })),
    );
  });

  it("carries a split frame in rest until the rest of it arrives", () => {
    const frame = encodeMentorEvent({ token: "hello" });
    const first = parseMentorEvents("", frame.slice(0, 5));
    assert.deepEqual(first.events, []);
    assert.equal(first.rest, frame.slice(0, 5));

    const second = parseMentorEvents(first.rest, frame.slice(5));
    assert.deepEqual(second.events, [{ token: "hello" }]);
    assert.equal(second.rest, "");
  });

  it("strict prefix mode: recovers every token for every chunk size", () => {
    const stream =
      MARKDOWN_TOKENS.map((t) => encodeMentorEvent({ token: t })).join("") +
      encodeMentorEvent({ done: true });
    for (let size = 1; size <= stream.length; size++) {
      const events = collect(stream, size);
      const text = events
        .filter((e): e is { token: string } => "token" in e)
        .map((e) => e.token)
        .join("");
      assert.equal(text, MARKDOWN_TOKENS.join(""), `chunk size ${size}`);
      assert.ok(
        events.some((e) => "done" in e && e.done === true),
        `chunk size ${size} lost the done frame`,
      );
    }
  });

  it("skips blank lines, malformed JSON and unknown shapes", () => {
    const { events } = parseMentorEvents(
      "",
      [
        "",
        "not json",
        "42",
        "null",
        "[]",
        "{}",
        '{"token":123}',
        encodeMentorEvent({ token: "kept" }).trimEnd(),
        "",
      ].join("\n") + "\n",
    );
    assert.deepEqual(events, [{ token: "kept" }]);
  });

  it("carries error and done frames as events", () => {
    const { events, rest } = parseMentorEvents(
      "",
      encodeMentorEvent({ done: true }) +
        encodeMentorEvent({ error: "The AI request failed." }),
    );
    assert.equal(rest, "");
    assert.deepEqual(events, [
      { done: true },
      { error: "The AI request failed." },
    ]);
  });

  it("accepts CRLF endings", () => {
    const { events, rest } = parseMentorEvents(
      "",
      '{"token":"hi"}\r\n{"token":" there"}\r\n',
    );
    assert.equal(rest, "");
    assert.deepEqual(events, [{ token: "hi" }, { token: " there" }]);
  });
});

describe("mentor chat wiring", () => {
  const route = readSource("../app/api/mentor/chat/route.ts");
  const chat = readSource("../app/(routes)/mentor/_components/MentorChat.tsx");

  it("route encodes frames through encodeMentorEvent", () => {
    assert.match(route, /encodeMentorEvent\(/);
    assert.equal(/JSON\.stringify\(\s*\{\s*token\s*:/.test(route), false);
  });

  it("client decodes frames through parseMentorEvents with carry-over", () => {
    assert.match(chat, /parseMentorEvents\(/);
    assert.equal(/chunk\.split\("\\n"\)/.test(chat), false);
  });
});
