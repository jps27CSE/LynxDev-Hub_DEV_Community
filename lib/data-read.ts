/**
 * Runs a DB/content read with a graceful fallback.
 *
 * The `await` is load-bearing: `return read()` inside `try` hands the pending
 * promise to the caller before rejection is observed, so `catch` never runs.
 * That let a TiDB TLS handshake failure escape the fallback and fail static
 * prerendering during `next build`.
 */
export async function readWithFallback<T>(
  read: () => Promise<T>,
  fallback: T,
  onError: (error: unknown) => void,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    onError(error);
    return fallback;
  }
}
