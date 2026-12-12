import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { voidOrderSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = voidOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Alasan void tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.rpc("void_order_atomic", {
    p_order_id: id,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Gagal membatalkan (Void) transaksi." },
      { status: 400 }
    );
  }

  return NextResponse.json({ order: data });
}
