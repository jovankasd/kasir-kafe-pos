import { z } from "zod";

export const pinFormatSchema = z
  .string()
  .regex(/^\d{4,6}$/, "PIN harus berupa 4 sampai 6 digit angka.");

export const pinLoginSchema = z.object({
  cashier_id: z.string().uuid("ID kasir tidak valid."),
  pin: pinFormatSchema,
});

export const deviceActivateSchema = z.object({
  device_name: z
    .string()
    .trim()
    .min(2, "Nama perangkat minimal 2 karakter.")
    .max(60, "Nama perangkat maksimal 60 karakter."),
});

export const openShiftSchema = z.object({
  opening_cash: z
    .number()
    .int("Modal laci harus bilangan bulat Rupiah.")
    .min(0, "Modal laci tidak boleh negatif."),
});

export const closeShiftSchema = z
  .object({
    shift_id: z.string().uuid("ID shift tidak valid."),
    actual_cash: z
      .number()
      .int("Nominal kas fisik harus bilangan bulat Rupiah.")
      .min(0, "Nominal kas fisik tidak boleh negatif."),
    notes: z.string().trim().max(300, "Catatan maksimal 300 karakter.").optional(),
  });

export const orderItemInputSchema = z.object({
  menu_item_id: z.string().uuid("ID menu tidak valid."),
  quantity: z.number().int().min(1, "Jumlah minimal 1.").max(99, "Jumlah maksimal 99."),
  modifier_option_ids: z.array(z.string().uuid()).default([]),
  notes: z.string().trim().max(120, "Catatan item maksimal 120 karakter.").optional(),
});

export const createOrderSchema = z
  .object({
    shift_id: z.string().uuid("ID shift tidak valid."),
    payment_method: z.enum(["cash", "qris"]),
    cash_received: z.number().int().min(0).nullable().optional(),
    qris_proof_path: z.string().trim().min(1).nullable().optional(),
    items: z
      .array(orderItemInputSchema)
      .min(1, "Keranjang pesanan tidak boleh kosong."),
  })
  .superRefine((data, ctx) => {
    if (data.payment_method === "cash" && (data.cash_received === null || data.cash_received === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Nominal uang tunai wajib diisi.",
        path: ["cash_received"],
      });
    }
    if (data.payment_method === "qris" && !data.qris_proof_path) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Foto bukti transfer QRIS wajib diunggah.",
        path: ["qris_proof_path"],
      });
    }
  });

export const voidOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Alasan pembatalan (Void) minimal 5 karakter.")
    .max(250, "Alasan pembatalan maksimal 250 karakter."),
});

export const expenseSchema = z.object({
  shift_id: z.string().uuid("ID shift tidak valid."),
  amount: z
    .number()
    .int("Nominal pengeluaran harus bilangan bulat Rupiah.")
    .min(100, "Nominal pengeluaran minimal Rp 100."),
  category: z
    .string()
    .trim()
    .min(2, "Kategori pengeluaran minimal 2 karakter.")
    .max(40),
  description: z
    .string()
    .trim()
    .min(3, "Keterangan pengeluaran minimal 3 karakter.")
    .max(200),
  receipt_photo_path: z.string().trim().nullable().optional(),
});

export const categoryUpsertSchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(40),
  color_token: z
    .enum(["espresso", "terracotta", "matcha", "slate"])
    .default("espresso"),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export const menuUpsertSchema = z.object({
  category_id: z.string().uuid("Kategori wajib dipilih."),
  name: z.string().trim().min(1, "Nama menu wajib diisi.").max(60),
  base_price: z.number().int().min(0, "Harga tidak boleh negatif."),
  image_path: z.string().trim().nullable().optional(),
  is_available: z.boolean().default(true),
  is_active: z.boolean().default(true),
  is_pinned: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
  modifier_group_ids: z.array(z.string().uuid()).default([]),
});

export const modifierOptionInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Nama opsi wajib diisi.").max(40),
  price_delta: z.number().int().min(0, "Tambahan harga tidak boleh negatif."),
  is_default: z.boolean().default(false),
  is_available: z.boolean().default(true),
  sort_order: z.number().int().min(0).default(0),
});

export const modifierGroupUpsertSchema = z.object({
  name: z.string().trim().min(1, "Nama grup varian wajib diisi.").max(40),
  selection_type: z.enum(["single", "multiple"]),
  is_required: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
  options: z
    .array(modifierOptionInputSchema)
    .min(1, "Minimal harus ada 1 opsi varian."),
});

export const createStaffSchema = z
  .object({
    full_name: z.string().trim().min(2, "Nama staf minimal 2 karakter.").max(60),
    role: z.enum(["cashier", "admin"]),
    pin: z.string().optional(),
    email: z.string().email("Format email tidak valid.").optional(),
    password: z.string().min(8, "Password minimal 8 karakter.").optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === "cashier") {
      if (!data.pin || !/^\d{4,6}$/.test(data.pin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Kasir wajib memiliki PIN 4 sampai 6 digit angka.",
          path: ["pin"],
        });
      }
    } else {
      if (!data.email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Admin wajib memiliki alamat email.",
          path: ["email"],
        });
      }
      if (!data.password || data.password.length < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Password Admin minimal 8 karakter.",
          path: ["password"],
        });
      }
    }
  });

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(60).optional(),
  is_active: z.boolean().optional(),
  pin: pinFormatSchema.optional(),
});

export const reportPeriodSchema = z.enum(["day", "week", "month", "year"]);
