import { beforeEach, describe, expect, it } from "vitest";
import {
  clearClientCache,
  getClientCache,
  invalidateClientCachePrefix,
  setClientCache,
} from "../client-cache";

describe("client-cache TTL & prefix invalidation", () => {
  beforeEach(() => {
    clearClientCache();
  });

  it("returns cached entry before TTL and expires after TTL", () => {
    setClientCache("summary:day:2026-12-08", { total: 50000 }, 1000, 10000);
    expect(getClientCache("summary:day:2026-12-08", 10500)).toEqual({
      total: 50000,
    });
    expect(getClientCache("summary:day:2026-12-08", 11001)).toBeNull();
  });

  it("invalidates only keys matching prefix", () => {
    setClientCache("summary:day:2026-12-08", 1, 60000, 0);
    setClientCache("summary:week:2026-12-08", 2, 60000, 0);
    setClientCache("analytics:week:2026-12-08", 3, 60000, 0);

    invalidateClientCachePrefix("summary:");
    expect(getClientCache("summary:day:2026-12-08", 10)).toBeNull();
    expect(getClientCache("summary:week:2026-12-08", 10)).toBeNull();
    expect(getClientCache("analytics:week:2026-12-08", 10)).toBe(3);
  });
});
