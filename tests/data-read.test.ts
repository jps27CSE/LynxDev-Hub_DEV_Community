/**
 * @file
 *
 * Pins `readWithFallback` (`lib/data-read.ts`).
 *
 * The regression this guards is subtle: `try { return promise; } catch {}`
 * does NOT catch an asynchronous rejection. A DB handshake error during
 * `next build` bypassed the fallback and failed prerendering. The helper
 * must await inside the try, report the exact error once, and return the
 * fallback instead of rejecting.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readWithFallback } from "../lib/data-read";

describe("readWithFallback", () => {
  it("returns the resolved value and does not report an error", async () => {
    const errors: unknown[] = [];
    const result = await readWithFallback(
      async () => ["ok"],
      [] as string[],
      (error) => errors.push(error),
    );

    assert.deepEqual(result, ["ok"]);
    assert.deepEqual(errors, []);
  });

  it("catches an async rejection and returns the fallback", async () => {
    const errors: unknown[] = [];
    const boom = new Error("HANDSHAKE_SSL_ERROR");
    const result = await readWithFallback(
      () => Promise.reject(boom),
      [] as string[],
      (error) => errors.push(error),
    );

    assert.deepEqual(result, []);
    assert.deepEqual(errors, [boom]);
  });

  it("catches a synchronous throw before a promise is returned", async () => {
    const errors: unknown[] = [];
    const boom = new Error("sync failure");
    const result = await readWithFallback(
      (() => {
        throw boom;
      }) as () => Promise<string[]>,
      ["fallback"],
      (error) => errors.push(error),
    );

    assert.deepEqual(result, ["fallback"]);
    assert.deepEqual(errors, [boom]);
  });

  it("supports null and object fallbacks without replacing them", async () => {
    const objectFallback = { total: 0 };
    const nullResult = await readWithFallback(
      () => Promise.reject(new Error("db down")),
      null as { total: number } | null,
      () => {},
    );
    const objectResult = await readWithFallback(
      () => Promise.reject(new Error("db down")),
      objectFallback,
      () => {},
    );

    assert.equal(nullResult, null);
    assert.equal(objectResult, objectFallback);
  });
});
