import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { updateStaffSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembaruan staf tidak valid." },
      { status: 400 }
    );
  }

  const { data: target, error: targetErr } = await auth.supabase
    .from("profiles")
    .select("id, role")
    .eq("id", id)
    .single();

  if (targetErr || !target) {
    return NextResponse.json(
      { error: "Staf tidak ditemukan." },
      { status: 404 }
    );
  }

  if (target.role !== "cashier" && auth.profile.role !== "owner") {
    return NextResponse.json(
      { error: "Hanya Owner yang dapat mengubah akun Admin atau Owner." },
      { status: 403 }
    );
  }

  if (id === auth.profile.id && parsed.data.is_active === false) {
    return NextResponse.json(
      { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
      { status: 400 }
    );
  }

  const { pin, ...profileFields } = parsed.data;
  if (Object.keys(profileFields).length > 0) {
    const { error: updErr } = await auth.supabase
      .from("profiles")
      .update(profileFields)
      .eq("id", id);

    if (updErr) {
      return NextResponse.json(
        { error: "Gagal memperbarui data staf." },
        { status: 500 }
      );
    }
  }

  if (pin) {
    if (target.role !== "cashier") {
      return NextResponse.json(
        { error: "PIN hanya berlaku untuk akun Kasir." },
        { status: 400 }
      );
    }
    const { error: pinErr } = await auth.supabase.rpc("set_profile_pin_hash", {
      p_profile_id: id,
      p_pin: pin,
    });
    if (pinErr) {
      return NextResponse.json(
        { error: "Gagal mengatur ulang PIN kasir." },
        { status: 500 }
      );
    }
  }

  const { data: updated } = await auth.supabase
    .from("profiles")
    .select("id, auth_email, full_name, role, is_active, pin_locked_until, created_at")
    .eq("id", id)
    .single();

  return NextResponse.json({ staff: updated });
}
