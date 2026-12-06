import { describe, expect, it } from "vitest";

import { keySeparationVerdict } from "./key-separation";

const HOT = "GDN67WXNNV6RJIYLBLP5FMP2QOYYID45LSC4ZADQM3ZMTRQ2Y57LUL7J";
const MULTISIG = "GCBM7PFRWJ2OKMPI26FK22ZKBNLR4UUSR76NY52FU2JWOAEV4LNKUZUB";

describe("keySeparationVerdict", () => {
  it("accepts a contract whose admin is not the server key", () => {
    expect(
      keySeparationVerdict({ network: "public", platformAddress: HOT, adminAddress: MULTISIG }),
    ).toBe("ok");
  });

  it("fails on mainnet when the server key is the admin", () => {
    for (const network of ["public", "mainnet", "PUBLIC"]) {
      expect(
        keySeparationVerdict({ network, platformAddress: HOT, adminAddress: HOT }),
      ).toBe("fail");
    }
  });

  it("only warns on testnet when the server key is the admin", () => {
    expect(
      keySeparationVerdict({ network: "testnet", platformAddress: HOT, adminAddress: HOT }),
    ).toBe("warn");
  });
});
