import { describe, expect, it } from "vitest";
import {
  buildCsvContent,
  computeAov,
  computeCartLineTotal,
  computeCartTotal,
  computeCashChange,
  computePercentageDelta,
  computeShiftReconciliation,
  getQuickCashOptions,
} from "../calculations";
import type { CartItem } from "../types";

describe("cart calculations", () => {
  it("computes item line total with modifier deltas and quantity", () => {
    const line = computeCartLineTotal({
      unit_base_price: 22000,
      modifiers: [
        {
          option_id: "1",
          group_name: "Tambahan",
          option_name: "Extra Shot",
          price_delta: 5000,
        },
        {
          option_id: "2",
          group_name: "Tambahan",
          option_name: "Oat Milk",
          price_delta: 8000,
        },
      ],
      quantity: 2,
    });
    expect(line).toBe(70000);
  });

  it("sums multiple cart items cleanly", () => {
    const items: CartItem[] = [
      {
        cartKey: "a",
        menu_item_id: "m1",
        item_name: "Americano",
        unit_base_price: 18000,
        modifiers: [],
        quantity: 2,
        notes: "",
      },
      {
        cartKey: "b",
        menu_item_id: "m2",
        item_name: "Croissant",
        unit_base_price: 22000,
        modifiers: [],
        quantity: 1,
        notes: "",
      },
    ];
    expect(computeCartTotal(items)).toBe(58000);
  });
});

describe("cash checkout & quick denominations", () => {
  it("returns valid quick cash options >= total", () => {
    expect(getQuickCashOptions(36000)).toEqual([36000, 50000, 100000]);
    expect(getQuickCashOptions(115000)).toEqual([115000, 150000]);
  });

  it("computes exact change and rejects insufficient cash", () => {
    expect(computeCashChange(45000, 50000)).toEqual({ valid: true, change: 5000 });
    expect(computeCashChange(45000, 40000)).toEqual({
      valid: false,
      change: -5000,
    });
  });
});

describe("shift reconciliation & analytics helpers", () => {
  it("reconciles expected cash and flags non-zero variance", () => {
    const clean = computeShiftReconciliation({
      openingCash: 200000,
      paidCashOrdersTotal: 350000,
      expensesTotal: 35000,
      actualCash: 515000,
    });
    expect(clean).toEqual({
      expectedCash: 515000,
      cashVariance: 0,
      requiresVarianceNotes: false,
    });

    const short = computeShiftReconciliation({
      openingCash: 200000,
      paidCashOrdersTotal: 350000,
      expensesTotal: 35000,
      actualCash: 505000,
    });
    expect(short).toEqual({
      expectedCash: 515000,
      cashVariance: -10000,
      requiresVarianceNotes: true,
    });
  });

  it("calculates AOV and suppresses delta when previous data is missing", () => {
    expect(computeAov(0, 0)).toBe(0);
    expect(computeAov(135000, 3)).toBe(45000);
    expect(computePercentageDelta(100000, null)).toBeNull();
    expect(computePercentageDelta(100000, 0)).toBeNull();
    expect(computePercentageDelta(120000, 100000)).toBe(20);
  });

  it("builds UTF-8 BOM CSV and escapes commas and quotes", () => {
    const csv = buildCsvContent(
      ["No", "Item"],
      [["ORD-1", 'Es Kopi, "Less Sugar"']]
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Es Kopi, ""Less Sugar"""');
  });
});
