import { errorResponse } from "@/lib/api";
import { apiActor, authenticateApiKey } from "@/lib/api-auth";
import { cancelPendingContract } from "@/lib/services/contracts";

/** Safexy Core — the guarantor withdraws a guarantee nobody accepted yet. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:write");
    const user = await apiActor(request, partner);
    const { id } = await params;
    const contract = await cancelPendingContract(user, id);
    return Response.json({ contract });
  } catch (error) {
    return errorResponse(error);
  }
}
