import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { openShiftSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = openShiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Nominal modal awal tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("shifts")
    .insert({
      cashier_id: auth.profile.id,
      status: "open",
      opening_cash: parsed.data.opening_cash,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        {
          error:
            "Masih ada shift lain yang belum ditutup. Tutup shift sebelumnya terlebih dahulu.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal membuka shift baru." },
      { status: 500 }
    );
  }

  return NextResponse.json({ shift: data }, { status: 201 });
}
