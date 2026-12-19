import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchRecentPayments } from "./network";

const HORIZON = "https://horizon.test";

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}

describe("fetchRecentPayments", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null when the read fails on the network", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    await expect(fetchRecentPayments("GABC", 6, HORIZON)).resolves.toBeNull();
  });

  it("returns null when Horizon answers with an error status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}, false));
    await expect(fetchRecentPayments("GABC", 6, HORIZON)).resolves.toBeNull();
  });

  it("returns an empty list when the account has no payments", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ _embedded: { records: [] } }),
    );
    await expect(fetchRecentPayments("GABC", 6, HORIZON)).resolves.toEqual([]);
  });

  it("maps payments with direction, counterparty and hash", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        _embedded: {
          records: [
            {
              id: "1",
              type: "payment",
              from: "GSENDER",
              to: "GABC",
              amount: "12.5",
              asset_type: "native",
              transaction_hash: "aa11",
              created_at: "2026-12-18T12:00:00Z",
            },
            {
              id: "2",
              type: "create_account",
              funder: "GSENDER",
              starting_balance: "3",
              account: "GABC",
              transaction_hash: "bb22",
              created_at: "2026-12-18T13:00:00Z",
            },
            {
              id: "3",
              type: "create_account",
              funder: "GABC",
              starting_balance: "5",
              account: "GOTHER",
              transaction_hash: "cc33",
              created_at: "2026-12-18T14:00:00Z",
            },
            { id: "4", type: "path_payment_strict_send" },
          ],
        },
      }),
    );
    const payments = await fetchRecentPayments("GABC", 6, HORIZON);
    expect(payments).toHaveLength(3);
    expect(payments?.[0]).toMatchObject({
      direction: "in",
      counterparty: "GSENDER",
      amount: "12.5",
      asset: "XLM",
      hash: "aa11",
    });
    expect(payments?.[1]).toMatchObject({
      direction: "in",
      counterparty: "GSENDER",
      amount: "3",
      hash: "bb22",
    });
    expect(payments?.[2]).toMatchObject({
      direction: "out",
      counterparty: "GOTHER",
      amount: "5",
      hash: "cc33",
    });
  });
});
