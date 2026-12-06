import type { PoolConfig } from "pg";

/**
 * Connection settings shared by the app and the scripts. Neon is reached over
 * TLS with certificate validation; a local Postgres (tests, development) goes
 * without TLS.
 */
export function poolConfig(connectionString: string): PoolConfig {
  return {
    connectionString,
    ssl: connectionString.includes("neon.tech") ? { rejectUnauthorized: true } : undefined,
  };
}
