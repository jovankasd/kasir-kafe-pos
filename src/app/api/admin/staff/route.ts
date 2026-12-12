import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildCashierEmail, deriveCashierAuthPassword } from "@/lib/auth/device";
import { createStaffSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("profiles")
    .select("id, auth_email, full_name, role, is_active, pin_locked_until, created_at")
    .order("role", { ascending: true })
    .order("full_name", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar staf." },
      { status: 500 }
    );
  }

  return NextResponse.json({ staff: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data staf tidak valid." },
      { status: 400 }
    );
  }

  if (parsed.data.role === "admin" && auth.profile.role !== "owner") {
    return NextResponse.json(
      { error: "Hanya Owner yang dapat menambahkan akun Admin baru." },
      { status: 403 }
    );
  }

  try {
    const admin = createAdminClient();
    const isCashier = parsed.data.role === "cashier";
    const tempEmail = isCashier
      ? `pending.${randomBytes(8).toString("hex")}@pos.local`
      : parsed.data.email!.trim().toLowerCase();
    const tempPassword = isCashier
      ? randomBytes(24).toString("hex")
      : parsed.data.password!;

    const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
      email: tempEmail,
      password: tempPassword,
      email_confirm: true,
    });

    if (userErr || !userRes.user) {
      return NextResponse.json(
        { error: userErr?.message ?? "Gagal membuat akun autentikasi staf." },
        { status: 400 }
      );
    }

    const userId = userRes.user.id;
    let finalEmail = tempEmail;

    if (isCashier) {
      finalEmail = buildCashierEmail(userId);
      const derivedPass = deriveCashierAuthPassword(userId);
      const { error: updAuthErr } = await admin.auth.admin.updateUserById(
        userId,
        {
          email: finalEmail,
          password: derivedPass,
        }
      );
      if (updAuthErr) {
        await admin.auth.admin.deleteUser(userId);
        return NextResponse.json(
          { error: "Gagal mengonfigurasi kredensial kasir." },
          { status: 500 }
        );
      }
    }

    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .insert({
        id: userId,
        auth_email: finalEmail,
        full_name: parsed.data.full_name,
        role: parsed.data.role,
        is_active: true,
      })
      .select("id, auth_email, full_name, role, is_active, pin_locked_until, created_at")
      .single();

    if (profErr || !profile) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: "Gagal menyimpan profil staf." },
        { status: 500 }
      );
    }

    if (isCashier && parsed.data.pin) {
      const { error: pinErr } = await auth.supabase.rpc("set_profile_pin_hash", {
        p_profile_id: userId,
        p_pin: parsed.data.pin,
      });
      if (pinErr) {
        return NextResponse.json(
          { error: "Profil dibuat, tetapi gagal menyimpan hash PIN kasir." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ staff: profile }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menambahkan staf baru.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
