import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import type { User } from "@/lib/db/schema";
import {
  managedUserSchema,
  upsertManagedUser,
} from "@/lib/services/managed-users";

type PublicUser = Pick<
  User,
  "id" | "name" | "lastName" | "alias" | "photoUrl" | "stellarAddress" | "createdAt"
>;

/** Never leak internal columns (passwordHash & co.) through the partner API. */
function publicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    lastName: user.lastName,
    alias: user.alias,
    photoUrl: user.photoUrl,
    stellarAddress: user.stellarAddress,
    createdAt: user.createdAt,
  };
}

/**
 * Safexy Core — register (or fetch) a partner's end user.
 * Scope: `users:write`.
 */
export async function POST(request: Request) {
  try {
    const { partner } = await authenticateApiKey(request, "users:write");
    const input = managedUserSchema.parse(await request.json());
    const { user, created } = await upsertManagedUser(partner.id, input);
    return Response.json({ user: publicUser(user), created }, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
