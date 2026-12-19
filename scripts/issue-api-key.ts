/**
 * Issues a Safexy Core API key for a partner.
 *
 *   npm run core:key -- "<partner name>" "<key name>" "<scope,scope,...>"
 *
 * Scopes: users:read, users:write, guarantees:read, guarantees:write,
 * webhooks:read, webhooks:write, or "*" for everything. The secret is printed
 * once and stored only as a SHA-256 hash.
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const [partnerName, keyName, scopesArg] = process.argv.slice(2);
if (!partnerName || !keyName || !scopesArg) {
  console.error(
    'Usage: npm run core:key -- "<partner name>" "<key name>" "<scope,scope,..."',
  );
  process.exit(1);
}

async function main() {
  const { issueApiKey } = await import("../src/lib/services/partners");

  const scopes = scopesArg.split(",").map((scope) => scope.trim()).filter(Boolean);
  const { partner, key, secret } = await issueApiKey({
    partnerName,
    keyName,
    scopes,
  });

  console.log(`Partner:  ${partner.name} (${partner.id})`);
  console.log(`Key:      ${key.name} — prefix ${key.keyPrefix}`);
  console.log(`Scopes:   ${scopes.join(", ")}`);
  console.log("");
  console.log(`API key (shown once, store it now): ${secret}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
