import { timingSafeEqual } from "node:crypto";

import { processPendingDeliveries } from "@/lib/services/webhooks";

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Scheduled by Vercel Cron (see vercel.json). Retries every webhook delivery
 * whose receiver was down when the event happened, with backoff. Same auth as
 * `/api/cron/expire`: Bearer `CRON_SECRET`, refused when unconfigured.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!safeEquals(auth, `Bearer ${secret}`)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await processPendingDeliveries();
  return Response.json({ ok: true, ...result });
}
