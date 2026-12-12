import { describe, expect, it } from "vitest";
import {
  createOrderSchema,
  pinFormatSchema,
  voidOrderSchema,
} from "../validation";

describe("validation schemas", () => {
  it("enforces 4 to 6 numeric digits for cashier PIN", () => {
    expect(pinFormatSchema.safeParse("1234").success).toBe(true);
    expect(pinFormatSchema.safeParse("123456").success).toBe(true);
    expect(pinFormatSchema.safeParse("123").success).toBe(false);
    expect(pinFormatSchema.safeParse("12ab").success).toBe(false);
  });

  it("requires at least 5 trimmed characters for void reason", () => {
    expect(voidOrderSchema.safeParse({ reason: "  abc  " }).success).toBe(
      false
    );
    expect(
      voidOrderSchema.safeParse({ reason: "Salah input pesanan" }).success
    ).toBe(true);
  });

  it("requires qris_proof_path for QRIS orders and cash_received for Cash orders", () => {
    const validItem = {
      menu_item_id: "44444444-4444-4444-8444-444444444401",
      quantity: 1,
      modifier_option_ids: [],
    };
    const shiftId = "11111111-1111-4111-8111-111111111101";

    expect(
      createOrderSchema.safeParse({
        shift_id: shiftId,
        payment_method: "qris",
        qris_proof_path: null,
        items: [validItem],
      }).success
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        shift_id: shiftId,
        payment_method: "qris",
        qris_proof_path: "2026/12/proof.webp",
        items: [validItem],
      }).success
    ).toBe(true);

    expect(
      createOrderSchema.safeParse({
        shift_id: shiftId,
        payment_method: "cash",
        cash_received: null,
        items: [validItem],
      }).success
    ).toBe(false);
  });
});
