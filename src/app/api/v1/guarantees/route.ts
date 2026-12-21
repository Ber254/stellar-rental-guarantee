import { errorResponse } from "@/lib/api";
import { apiActor, authenticateApiKey } from "@/lib/api-auth";
import {
  createContractSchema,
  createRentalContract,
  listContracts,
} from "@/lib/services/contracts";

/**
 * Safexy Core — guarantees of the acting user (`x-safexy-user-id`).
 * GET needs `guarantees:read`; POST needs `guarantees:write` and creates a
 * guarantee request from the acting user as guarantor.
 */
export async function GET(request: Request) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:read");
    const user = await apiActor(request, partner);
    return Response.json({ contracts: await listContracts(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:write");
    const user = await apiActor(request, partner);
    const input = createContractSchema.parse(await request.json());
    const contract = await createRentalContract(user, input);
    return Response.json({ contract }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
