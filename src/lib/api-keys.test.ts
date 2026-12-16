import { describe, expect, it } from "vitest";

import {
  apiKeyMatches,
  apiKeyPrefix,
  generateApiKey,
  hasScope,
  hashApiKey,
} from "./api-keys";

describe("api keys", () => {
  it("generates a key whose prefix identifies it and whose hash matches", () => {
    const key = generateApiKey();
    expect(key.secret.startsWith("sfk_")).toBe(true);
    expect(key.prefix).toHaveLength(12);
    expect(apiKeyPrefix(key.secret)).toBe(key.prefix);
    expect(key.hash).toBe(hashApiKey(key.secret));
  });

  it("never generates the same key twice", () => {
    const keys = new Set(Array.from({ length: 200 }, () => generateApiKey().secret));
    expect(keys.size).toBe(200);
  });

  it("matches only the key it was created from", () => {
    const key = generateApiKey();
    const other = generateApiKey();
    expect(apiKeyMatches(key.secret, key.hash)).toBe(true);
    expect(apiKeyMatches(other.secret, key.hash)).toBe(false);
    expect(apiKeyMatches(key.secret + "x", key.hash)).toBe(false);
    expect(apiKeyMatches("", key.hash)).toBe(false);
  });

  it("rejects malformed keys instead of guessing a prefix", () => {
    expect(apiKeyPrefix("not-a-key")).toBeNull();
    expect(apiKeyPrefix("sfk_short_secret")).toBeNull();
    expect(apiKeyPrefix("")).toBeNull();
    const key = generateApiKey();
    expect(apiKeyPrefix(key.secret)).not.toBeNull();
  });

  it("does not match against a malformed stored hash", () => {
    const key = generateApiKey();
    expect(apiKeyMatches(key.secret, "zz")).toBe(false);
    expect(apiKeyMatches(key.secret, "")).toBe(false);
  });

  it("grants access by scope, with a wildcard for internal keys", () => {
    expect(hasScope(["guarantees:read"], "guarantees:read")).toBe(true);
    expect(hasScope(["guarantees:read"], "guarantees:write")).toBe(false);
    expect(hasScope(["*"], "anything:at:all")).toBe(true);
    expect(hasScope([], "guarantees:read")).toBe(false);
  });
});
