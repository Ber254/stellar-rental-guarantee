/**
 * Removes the demo reviewer accounts (`alice@example.com`, `bob@example.com`)
 * that `scripts/migrate.ts` seeds while `NEXT_PUBLIC_DEMO_MODE` is on.
 *
 * They are useful for the reviewer walkthrough and terrible to carry into a
 * deployment that touches real money: their password is public. Run this once
 * before there are real funds:
 *
 *   npm run db:purge-demo
 *
 * Accounts that already have guarantees are not deleted — removing them would
 * destroy evidence — and are reported instead so a human decides.
 */
import { Pool } from "pg";

import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const DEMO_EMAILS = ["alice@example.com", "bob@example.com"];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const pool = new Pool({
    connectionString: url,
    ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
  });

  for (const email of DEMO_EMAILS) {
    const { rows } = await pool.query<{ id: string; alias: string | null }>(
      `select id, alias from users where email = $1`,
      [email],
    );
    const user = rows[0];
    if (!user) {
      console.log(`${email}: no existe, nada que hacer`);
      continue;
    }

    const { rows: linked } = await pool.query<{ n: string }>(
      `select (select count(*) from rental_contracts
                where guarantor_id = $1 or landlord_id = $1) as n`,
      [user.id],
    );
    const contracts = Number(linked[0]?.n ?? 0);
    if (contracts > 0) {
      console.log(
        `${email}: TIENE ${contracts} garantía(s) — no se borra para no destruir ` +
          `evidencia. Revisá a mano si hace falta.`,
      );
      continue;
    }

    await pool.query(`delete from users where id = $1`, [user.id]);
    console.log(`${email}: eliminada (sin garantías asociadas)`);
  }

  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
