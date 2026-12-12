import type { CartItem, CartModifierSelection } from "./types";

export function buildCartKey(
  menuItemId: string,
  modifiers: CartModifierSelection[],
  notes: string
): string {
  const optionIds = modifiers
    .map((m) => m.option_id)
    .sort()
    .join(",");
  return `${menuItemId}::${optionIds}::${notes.trim().toLowerCase()}`;
}

export function computeModifiersDelta(
  modifiers: Pick<CartModifierSelection, "price_delta">[]
): number {
  return modifiers.reduce((sum, m) => sum + Math.round(m.price_delta), 0);
}

export function computeCartLineTotal(
  item: Pick<CartItem, "unit_base_price" | "modifiers" | "quantity">
): number {
  const delta = computeModifiersDelta(item.modifiers);
  return (Math.round(item.unit_base_price) + delta) * item.quantity;
}

export function computeCartTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + computeCartLineTotal(item), 0);
}

export function computeCartCupCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function getQuickCashOptions(totalAmount: number): number[] {
  const safeTotal = Math.max(0, Math.round(totalAmount));
  const candidates = [safeTotal, 20000, 50000, 100000];
  const unique = new Set<number>();
  for (const c of candidates) {
    if (c >= safeTotal) {
      unique.add(c);
    }
  }
  if (safeTotal > 100000) {
    const roundedUp50k = Math.ceil(safeTotal / 50000) * 50000;
    unique.add(roundedUp50k);
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function computeCashChange(
  totalAmount: number,
  cashReceived: number
): { valid: boolean; change: number } {
  const total = Math.round(totalAmount);
  const received = Math.round(cashReceived);
  if (received < total) {
    return { valid: false, change: received - total };
  }
  return { valid: true, change: received - total };
}

export function computeShiftReconciliation(params: {
  openingCash: number;
  paidCashOrdersTotal: number;
  expensesTotal: number;
  actualCash: number;
}): {
  expectedCash: number;
  cashVariance: number;
  requiresVarianceNotes: boolean;
} {
  const expectedCash =
    Math.round(params.openingCash) +
    Math.round(params.paidCashOrdersTotal) -
    Math.round(params.expensesTotal);
  const cashVariance = Math.round(params.actualCash) - expectedCash;
  return {
    expectedCash,
    cashVariance,
    requiresVarianceNotes: cashVariance !== 0,
  };
}

export function computeAov(grossRevenue: number, paidOrdersCount: number): number {
  if (paidOrdersCount <= 0) return 0;
  return Math.round(grossRevenue / paidOrdersCount);
}

export function computePercentageDelta(
  currentValue: number,
  previousValue: number | null
): number | null {
  if (previousValue === null || previousValue <= 0) return null;
  return Math.round(((currentValue - previousValue) / previousValue) * 1000) / 10;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  // UTF-8 BOM for clean Indonesian/Excel opening
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}`;
}
