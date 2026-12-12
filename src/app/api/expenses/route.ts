import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { expenseSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data kas keluar tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("cash_expenses")
    .insert({
      shift_id: parsed.data.shift_id,
      recorded_by: auth.profile.id,
      amount: parsed.data.amount,
      category: parsed.data.category,
      description: parsed.data.description,
      receipt_photo_path: parsed.data.receipt_photo_path || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      {
        error:
          "Gagal mencatat pengeluaran kas laci. Pastikan shift masih berstatus terbuka.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ expense: data }, { status: 201 });
}
