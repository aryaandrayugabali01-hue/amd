import { neon } from "@neondatabase/serverless";

type NeonSql = ReturnType<typeof neon>;

let cachedSql: NeonSql | undefined;

export function getDb(): NeonSql {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");
  if (!cachedSql) cachedSql = neon(connectionString);
  return cachedSql;
}

export async function queryRows<T extends Record<string, unknown>>(
  result: Promise<unknown>,
): Promise<T[]> {
  const resolved = await result;
  if (Array.isArray(resolved)) return resolved as T[];

  if (
    resolved &&
    typeof resolved === "object" &&
    "rows" in resolved &&
    Array.isArray((resolved as { rows: unknown[] }).rows)
  ) {
    return (resolved as { rows: T[] }).rows;
  }

  throw new Error("Unexpected database query result.");
}
