import { eq } from "drizzle-orm";

import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { notFound } from "@/lib/services/errors";

/**
 * Safexy Core — read a partner's end user.
 * Scope: `users:read`.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await authenticateApiKey(request, "users:read");
    const { id } = await context.params;
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) throw notFound("No user with that id", "aliasNotFound");
    return Response.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
