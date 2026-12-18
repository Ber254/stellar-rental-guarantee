import { describe, expect, it } from "vitest";

import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps a normal internal path", () => {
    expect(safeNextPath("/contracts/123")).toBe("/contracts/123");
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
  });

  it("falls back when there is nothing to return to", () => {
    expect(safeNextPath(undefined)).toBe("/dashboard");
    expect(safeNextPath("")).toBe("/dashboard");
    expect(safeNextPath([], "/login")).toBe("/login");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath("\\\\evil.example")).toBe("/dashboard");
    expect(safeNextPath("javascript:alert(1)")).toBe("/dashboard");
  });

  it("rejects paths that start with a control character", () => {
    expect(safeNextPath("/\u0000evil")).toBe("/dashboard");
    expect(safeNextPath("/\t/evil.example")).toBe("/dashboard");
  });

  it("uses the first value when the parameter is repeated", () => {
    expect(safeNextPath(["/profile", "//evil.example"])).toBe("/profile");
    expect(safeNextPath(["//evil.example", "/profile"])).toBe("/dashboard");
  });
});
