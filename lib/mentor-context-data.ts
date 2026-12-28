/**
 * Server-only entry point for "Ask Lynx" context resolution.
 *
 * Application code (the mentor page and the chat route) imports from here so a
 * Client Component that reaches the content loaders fails at build time instead
 * of dragging `config/db` / mysql2 / Node `net` into the browser bundle (I.9).
 *
 * The logic lives in `./mentor-context-resolve` without the guard because
 * `server-only` throws under `node --import tsx --test`; the same split as
 * `lib/crypto/secrets.ts` + `lib/crypto/seal.ts`.
 */

import "server-only";

export {
  resolveMentorContext,
  resolveMentorContextLabel,
  type ResolvedMentorContext,
} from "./mentor-context-resolve";
