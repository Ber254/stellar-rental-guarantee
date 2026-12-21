import { z } from "zod";

import { errorResponse } from "@/lib/api";
import { apiActor, authenticateApiKey } from "@/lib/api-auth";
import {
  CHAIN_STEPS,
  completeStep,
  extensionPayloadSchema,
  proposePayloadSchema,
  returnUnilateralPayloadSchema,
  startStep,
  type ChainStep,
  type StepPayload,
} from "@/lib/services/chain";
import { badRequest } from "@/lib/services/errors";

const stepBodySchema = z.object({
  propose: proposePayloadSchema.optional(),
  returnUnilateral: returnUnilateralPayloadSchema.optional(),
  extension: extensionPayloadSchema.optional(),
  /** Present only in the second phase, when the wallet already signed. */
  signedXdr: z.string().min(1).optional(),
});

function parseStep(raw: string): ChainStep {
  if ((CHAIN_STEPS as readonly string[]).includes(raw)) return raw as ChainStep;
  throw badRequest(
    `Unknown step "${raw}". Valid steps: ${CHAIN_STEPS.join(", ")}`,
    "invalidInput",
  );
}

/**
 * Safexy Core — run a guarantee movement on the Soroban escrow
 * (`create`, `fund`, `propose`, `accept`, `execute`, `return-unilateral`,
 * `extend-*`…). Two phases, the same as the web app:
 *
 * 1. POST without `signedXdr` → `{ outcome: { mode: "sign", xdr } }` for the
 *    user's wallet to sign (or `{ mode: "done" }` when the step is
 *    platform-signed or the wallet is a sandbox demo wallet).
 * 2. POST again with the same payload plus `signedXdr` → `{ mode: "done",
 *    txHash }` and the movement is recorded on-chain.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; step: string }> },
) {
  try {
    const { partner } = await authenticateApiKey(request, "guarantees:write");
    const user = await apiActor(request, partner);
    const { id, step: rawStep } = await params;
    const step = parseStep(rawStep);

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      // Steps like `accept` or `execute` carry no payload.
    }
    const input = stepBodySchema.parse(body ?? {});
    const payload: StepPayload = {
      propose: input.propose,
      returnUnilateral: input.returnUnilateral,
      extension: input.extension,
    };

    const outcome = input.signedXdr
      ? await completeStep(user, id, step, payload, input.signedXdr)
      : await startStep(user, id, step, payload);
    return Response.json({ outcome });
  } catch (error) {
    return errorResponse(error);
  }
}
