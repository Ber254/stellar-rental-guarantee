import { z } from "zod";

import { errorResponse } from "@/lib/api";
import { authenticateApiKey } from "@/lib/api-auth";
import {
  createWebhookSubscription,
  listWebhookSubscriptions,
} from "@/lib/services/partners";

const createSchema = z.object({
  url: z.string().url(),
  /** Notification kinds to receive; omit or leave empty for every event. */
  events: z.array(z.string()).optional(),
});

/**
 * Safexy Core — webhook subscriptions of the calling partner. The signing
 * secret is returned **once**, at creation; listing never shows it again.
 * GET needs `webhooks:read`; POST needs `webhooks:write`.
 */
export async function GET(request: Request) {
  try {
    const { partner } = await authenticateApiKey(request, "webhooks:read");
    return Response.json({ webhooks: await listWebhookSubscriptions(partner.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { partner } = await authenticateApiKey(request, "webhooks:write");
    const input = createSchema.parse(await request.json());
    const { subscription, secret } = await createWebhookSubscription({
      partnerId: partner.id,
      url: input.url,
      events: input.events ?? [],
    });
    return Response.json(
      {
        webhook: {
          id: subscription.id,
          url: subscription.url,
          events: subscription.events,
          active: subscription.active,
          createdAt: subscription.createdAt,
        },
        secret,
      },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
