import { getDb, queryRows } from "./db";
import { hashRateLimitIdentifier } from "./security";

export async function consumeRateLimit(
  scope: string,
  identifier: string,
  maxAttempts: number,
  windowSeconds: number,
): Promise<boolean> {
  const sql = getDb();
  const key = hashRateLimitIdentifier(scope + ":" + identifier);

  const rows = await queryRows<{ attempts: number }>(sql`
    INSERT INTO auth_rate_limits (identifier_hash, window_started_at, attempts)
    VALUES (${key}, NOW(), 1)
    ON CONFLICT (identifier_hash) DO UPDATE SET
      attempts = CASE
        WHEN auth_rate_limits.window_started_at <
          NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN 1
        ELSE auth_rate_limits.attempts + 1
      END,
      window_started_at = CASE
        WHEN auth_rate_limits.window_started_at <
          NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN NOW()
        ELSE auth_rate_limits.window_started_at
      END,
      updated_at = NOW()
    RETURNING attempts
  `);

  return Number(rows[0]?.attempts ?? maxAttempts + 1) <= maxAttempts;
}
