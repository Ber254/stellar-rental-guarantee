import { and, eq } from "drizzle-orm";

import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { PUBLIC_USER_COLUMNS } from "@/lib/services/contracts";
import { notFound } from "@/lib/services/errors";

/**
 * Safexy Core — read a partner's end user (public columns only).
 * Scope: `users:read`. Only users of the calling partner are visible
 * (security review 2026-12-21, finding A2).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "users:read");
    const { id } = await context.params;
    const [user] = await db
      .select(PUBLIC_USER_COLUMNS)
      .from(users)
      .where(and(eq(users.id, id), eq(users.partnerId, partner.id)));
    if (!user) throw notFound("No user with that id", "aliasNotFound");
    return Response.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
