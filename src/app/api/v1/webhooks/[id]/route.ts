import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import { deactivateWebhookSubscription } from "@/lib/services/partners";

/**
 * Safexy Core — deactivate a webhook subscription. The delivery log is kept.
 * Scope: `webhooks:write`.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "webhooks:write");
    const { id } = await params;
    await deactivateWebhookSubscription(partner.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
