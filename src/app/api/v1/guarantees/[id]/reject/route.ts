import { z } from "zod";

import { errorResponse } from "@/lib/api";
import { apiActor, authenticateApiKey } from "@/lib/api-auth";
import { rejectContract } from "@/lib/services/contracts";

const rejectSchema = z.object({
  reason: z.string().min(1).max(500),
});

/** Safexy Core — the landlord rejects a guarantee request, with a reason. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:write");
    const user = await apiActor(request, partner);
    const { id } = await params;
    const { reason } = rejectSchema.parse(await request.json());
    const contract = await rejectContract(user, id, reason);
    return Response.json({ contract });
  } catch (error) {
    return errorResponse(error);
  }
}
