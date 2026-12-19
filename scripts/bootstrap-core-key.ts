/**
 * Operator bootstrap for the Safexy Core API key used by the sandbox demo.
 *
 * Runs in every build right after the migrations (see `npm run build`), where
 * the database is reachable. When `CORE_BOOTSTRAP_KEY` (a full `sfk_...` key
 * the operator generated and holds) is present and no key with that prefix
 * exists yet, it is registered for the sandbox partner with scope `*`.
 *
 * Idempotent and non-destructive: an existing key is never overwritten or
 * rotated, and without the env var the script does nothing. The secret itself
 * is only ever stored as its SHA-256 digest, like every other API key.
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const key = process.env.CORE_BOOTSTRAP_KEY?.trim();
  if (!key || !key.startsWith("sfk_")) return;

  const { apiKeyPrefix, hashApiKey } = await import("../src/lib/api-keys");
  const prefix = apiKeyPrefix(key);
  if (!prefix) return;

  const { db } = await import("../src/lib/db");
  const { apiKeys, partners } = await import("../src/lib/db/schema");
  const { eq } = await import("drizzle-orm");

  const [existing] = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.keyPrefix, prefix));
  if (existing) return;

  const partnerName = "Safexy Sandbox";
  let [partner] = await db.select().from(partners).where(eq(partners.name, partnerName));
  if (!partner) {
    [partner] = await db.insert(partners).values({ name: partnerName }).returning();
  }

  await db.insert(apiKeys).values({
    partnerId: partner.id,
    name: "sandbox-demo",
    keyPrefix: prefix,
    keyHash: hashApiKey(key),
    scopes: ["*"],
  });
  console.log("Core bootstrap: sandbox API key registered");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
