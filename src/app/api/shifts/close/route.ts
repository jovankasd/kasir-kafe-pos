import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { closeShiftSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = closeShiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tutup shift tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.rpc("close_shift_atomic", {
    p_shift_id: parsed.data.shift_id,
    p_actual_cash: parsed.data.actual_cash,
    p_notes: parsed.data.notes ?? null,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Gagal menutup shift." },
      { status: 400 }
    );
  }

  return NextResponse.json({ shift: data });
}
