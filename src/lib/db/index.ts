import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { serverEnv } from "@/lib/env";
import { poolConfig } from "./pool-config";
import * as schema from "./schema";

// node-postgres for every database, Neon included: the neon-http driver has no
// transaction support, and chain steps and expiry must be atomic.
type Database = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as { db?: Database; pool?: Pool };

const createDb = (): Database => {
  const pool = globalForDb.pool ?? new Pool(poolConfig(serverEnv.databaseUrl()));
  globalForDb.pool = pool;
  return drizzle(pool, { schema });
};

export const db: Database = globalForDb.db ?? createDb();

if (process.env.NODE_ENV !== "production") globalForDb.db = db;

export { schema };
