import { errorResponse } from "@/lib/api";
import { apiActor, authenticateApiKey } from "@/lib/api-auth";
import {
  getContractDetail,
  updateContractSchema,
  updatePendingContract,
} from "@/lib/services/contracts";

/**
 * Safexy Core — read or edit one guarantee. The acting user must be a party.
 * GET needs `guarantees:read`; PATCH needs `guarantees:write`.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:read");
    const user = await apiActor(request, partner);
    const { id } = await params;
    return Response.json(await getContractDetail(id, user.id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:write");
    const user = await apiActor(request, partner);
    const { id } = await params;
    const input = updateContractSchema.parse(await request.json());
    const contract = await updatePendingContract(user, id, input);
    return Response.json({ contract });
  } catch (error) {
    return errorResponse(error);
  }
}
