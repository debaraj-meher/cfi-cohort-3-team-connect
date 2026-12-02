import { getDataDriver } from "@/lib/config";
import type { CohortRepository } from "@/lib/data/repository";
import { SqliteCohortRepository } from "@/lib/data/sqlite-repository";
import { SupabaseCohortRepository } from "@/lib/data/supabase-repository";

let cachedSqlite: SqliteCohortRepository | null = null;
let cachedSupabase: SupabaseCohortRepository | null = null;

export function getRepository(): CohortRepository {
  const driver = getDataDriver();
  if (driver === "supabase") {
    if (!cachedSupabase) cachedSupabase = new SupabaseCohortRepository();
    return cachedSupabase;
  }
  if (!cachedSqlite) cachedSqlite = new SqliteCohortRepository();
  return cachedSqlite;
}
