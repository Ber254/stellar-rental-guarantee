import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import {
  managedUserSchema,
  upsertManagedUser,
} from "@/lib/services/managed-users";

/**
 * Safexy Core — register (or fetch) a partner's end user.
 * Scope: `users:write`.
 */
export async function POST(request: Request) {
  try {
    await authenticateApiKey(request, "users:write");
    const input = managedUserSchema.parse(await request.json());
    const { user, created } = await upsertManagedUser(input);
    return Response.json({ user, created }, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
