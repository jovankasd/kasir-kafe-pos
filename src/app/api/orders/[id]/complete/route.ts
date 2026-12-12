import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  const { data, error } = await auth.supabase
    .from("orders")
    .update({
      fulfillment_status: "completed",
      completed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "paid")
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Pesanan tidak ditemukan atau gagal diperbarui." },
      { status: 400 }
    );
  }

  return NextResponse.json({ order: data });
}
