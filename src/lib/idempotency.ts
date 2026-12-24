/**
 * Reuse one request key for retries of the same logical operation.
 * A different signature gets an independent key.
 */
export function getOrCreateIdempotencyKey(
  keys: Map<string, string>,
  signature: string,
): string {
  const existing = keys.get(signature);
  if (existing) return existing;

  const key = globalThis.crypto.randomUUID();
  keys.set(signature, key);
  return key;
}
