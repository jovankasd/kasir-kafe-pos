import { describe, expect, it } from "vitest";
import {
  formatElapsedMinutes,
  formatRupiah,
  getInitials,
  getWibPeriodBounds,
  getWibTodayString,
} from "../format";

describe("formatRupiah", () => {
  it("formats positive, zero, and negative integer IDR amounts cleanly", () => {
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(22000)).toBe("Rp 22.000");
    expect(formatRupiah(-5000)).toBe("-Rp 5.000");
  });
});

describe("WIB timezone boundaries (Asia/Jakarta UTC+7)", () => {
  it("rolls over to the next WIB date at 17:00 UTC", () => {
    const beforeMidnightWib = new Date("2026-12-08T16:59:59Z");
    const afterMidnightWib = new Date("2026-12-08T17:00:00Z");

    expect(getWibTodayString(beforeMidnightWib)).toBe("2026-12-08");
    expect(getWibTodayString(afterMidnightWib)).toBe("2026-12-09");
  });

  it("computes exact UTC instants for a WIB day", () => {
    const bounds = getWibPeriodBounds("day", "2026-12-08");
    expect(bounds.startIso).toBe("2026-12-07T17:00:00.000Z");
    expect(bounds.endIso).toBe("2026-12-08T17:00:00.000Z");
  });

  it("computes Monday-to-Sunday WIB week bounds", () => {
    // 2026-12-08 is Tuesday; week starts Monday 2026-12-07 WIB
    const bounds = getWibPeriodBounds("week", "2026-12-08");
    expect(bounds.startIso).toBe("2026-12-06T17:00:00.000Z");
    expect(bounds.endIso).toBe("2026-12-13T17:00:00.000Z");
  });
});

describe("misc formatters", () => {
  it("formats elapsed minutes accurately", () => {
    const base = new Date("2026-12-08T10:00:00Z").getTime();
    expect(formatElapsedMinutes("2026-12-08T09:59:40Z", base)).toEqual({
      minutes: 0,
      label: "baru saja",
    });
    expect(formatElapsedMinutes("2026-12-08T09:48:00Z", base)).toEqual({
      minutes: 12,
      label: "12 mnt lalu",
    });
  });

  it("extracts initials cleanly", () => {
    expect(getInitials("Budi Santoso")).toBe("BS");
    expect(getInitials("Andi")).toBe("AN");
  });
});
