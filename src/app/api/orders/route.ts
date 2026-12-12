import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOrderSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid." },
      { status: 400 }
    );
  }

  const { shift_id, payment_method, cash_received, qris_proof_path, items } =
    parsed.data;

  const { data: order, error } = await auth.supabase.rpc(
    "create_order_atomic",
    {
      p_shift_id: shift_id,
      p_payment_method: payment_method,
      p_cash_received: cash_received ?? null,
      p_qris_proof_path: qris_proof_path ?? null,
      p_items: items,
    }
  );

  if (error || !order) {
    // Cleanup orphan QRIS proof from private storage if DB transaction failed
    if (payment_method === "qris" && qris_proof_path) {
      try {
        const admin = createAdminClient();
        await admin.storage.from("qris-proofs").remove([qris_proof_path]);
      } catch {
        // Non-blocking cleanup
      }
    }

    return NextResponse.json(
      { error: error?.message ?? "Gagal menyimpan pesanan ke database." },
      { status: 400 }
    );
  }

  const { data: fullOrder } = await auth.supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", order.id)
    .single();

  return NextResponse.json(
    {
      order: fullOrder
        ? { ...fullOrder, items: fullOrder.order_items ?? [] }
        : order,
    },
    { status: 201 }
  );
}
