/**
 * @file
 *
 * Server-only entry point for the credential cipher. Application code imports
 * `sealSecret` / `openSecret` from here, never from `./seal`.
 *
 * ## Why two files instead of one
 *
 * `server-only`'s package export map throws from its `default` condition and
 * resolves to an empty module only under the `react-server` condition. The test
 * runner (`npm test`, i.e. `node --import tsx --test` over `tests/**`) sets no
 * conditions, so a module that does `import "server-only"` cannot be imported by
 * a test — it throws at import time, and `tests/crypto-secrets.test.ts` could
 * not exist. So the cipher lives in `./seal` (no guard, directly testable) and
 * this module adds the guard for everything else.
 *
 * The guard is the entire point of the split: it turns "a Client Component
 * imported the cipher" into a build error instead of a runtime surprise. Do not
 * simplify this back into one file by dropping the guard (plan 31, D12).
 */

import "server-only";

export {
  SEALED_SECRET_IV_BYTES,
  SEALED_SECRET_MAX_PLAINTEXT_CHARS,
  SEALED_SECRET_SEPARATOR,
  SEALED_SECRET_TAG_BYTES,
  SecretDecryptError,
  SecretSealError,
  openSecret,
  sealSecret,
} from "./seal";
export type { SealedSecret } from "./seal";
