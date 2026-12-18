/**
 * Wire format between `app/api/mentor/chat/route.ts` and `MentorChat.tsx`.
 *
 * Newline-delimited JSON (NDJSON): one event object per line, every frame
 * terminated by "\n" so two frames can never concatenate into one unparseable
 * line when the network coalesces writes. `parseMentorEvents` carries the
 * incomplete tail across chunks; the client must keep feeding it back until
 * the stream ends (flush a dangling tail with `parseMentorEvents(buffer, "\n")`).
 *
 * Kept free of `config/db` / server-only imports so the client component can
 * import it without dragging mysql2 into the browser bundle.
 */

export type MentorStreamEvent =
  | { token: string }
  | { done: true }
  | { error: string };

/** Server side: serialise one event as an NDJSON line. */
export function encodeMentorEvent(event: MentorStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

function toEvent(value: unknown): MentorStreamEvent | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.token === "string") return { token: record.token };
  if (record.done === true) return { done: true };
  if (typeof record.error === "string") return { error: record.error };
  return null;
}

/**
 * Client side: fold a new chunk into the carry-over `buffer` and return the
 * events that reached a newline plus the unparsed tail to keep for next read.
 * Blank lines, malformed JSON and unknown shapes are skipped — a broken frame
 * must not kill the stream.
 */
export function parseMentorEvents(
  buffer: string,
  chunk: string,
): { events: MentorStreamEvent[]; rest: string } {
  const combined = buffer + chunk;
  const lines = combined.split("\n");
  const rest = lines.pop() ?? "";
  const events: MentorStreamEvent[] = [];

  for (const rawLine of lines) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line.trim().length === 0) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }

    const event = toEvent(parsed);
    if (event) events.push(event);
  }

  return { events, rest };
}
