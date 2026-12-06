import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { cancelPendingContract } from "@/lib/services/contracts";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    enforceRateLimit(request, "contracts:cancel", 30, 60_000);
    const { id } = await params;
    const contract = await cancelPendingContract(user, id);
    return Response.json({ contract });
  } catch (error) {
    return errorResponse(error);
  }
}
