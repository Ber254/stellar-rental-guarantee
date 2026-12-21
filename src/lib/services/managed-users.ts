import { randomBytes } from "node:crypto";

import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { isValidAlias, normalizeAlias } from "@/lib/alias";
import { db } from "@/lib/db";
import { users, type User } from "@/lib/db/schema";
import { stellarAddressSchema } from "@/lib/services/contracts";
import { badRequest, conflict } from "@/lib/services/errors";

/**
 * Users created through the partner API instead of the sign-up form. A
 * partner (an agency, a proptech) registers its own end users and then acts
 * on their behalf; Safexy still never custodies anything.
 *
 * Managed users get an unusable random password: they never log in to the
 * web app through it, and a leaked row cannot be used anywhere.
 */
export const managedUserSchema = z.object({
  alias: z.string().min(3).max(30),
  name: z.string().min(1).max(80),
  lastName: z.string().max(80).optional().or(z.literal("")),
  /** Optional: when absent, a placeholder unique to the alias is used. */
  email: z.string().email().optional().or(z.literal("")),
  wallet: stellarAddressSchema.optional().or(z.literal("")),
});

export type ManagedUserInput = z.infer<typeof managedUserSchema>;

export async function upsertManagedUser(
  partnerId: string,
  input: ManagedUserInput,
): Promise<{ user: User; created: boolean }> {
  const alias = normalizeAlias(input.alias);
  if (!isValidAlias(alias)) {
    throw badRequest("That alias is not valid", "invalidAlias");
  }

  const [existing] = await db.select().from(users).where(eq(users.alias, alias));
  if (existing) {
    // Tenants of this partner only (security review 2026-12-21, finding A2):
    // a partner can neither claim another partner's user nor a web user's alias.
    if (existing.partnerId !== partnerId) {
      throw conflict("That alias is already taken", "aliasTaken");
    }
    if (input.wallet && existing.stellarAddress !== input.wallet) {
      throw conflict("That alias is already bound to another wallet", "aliasTaken");
    }
    return { user: existing, created: false };
  }

  const email = input.email || `${alias}-${randomBytes(4).toString("hex")}@managed.safexy.test`;
  try {
    const [user] = await db
      .insert(users)
      .values({
        alias,
        name: input.name,
        lastName: input.lastName || null,
        email,
        passwordHash: await hash(randomBytes(32).toString("hex"), 10),
        stellarAddress: input.wallet || null,
        partnerId,
      })
      .returning();
    return { user, created: true };
  } catch (error) {
    if (/users_email_unique|unique constraint.*email/i.test(String(error))) {
      throw conflict("That email is already registered", "emailTaken");
    }
    throw error;
  }
}
