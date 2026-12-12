import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  deriveCashierAuthPassword,
  getDeviceTokenHashFromCookie,
} from "@/lib/auth/device";
import { pinLoginSchema } from "@/lib/validation";

interface PinRpcResult {
  ok: boolean;
  code?: string;
  message?: string;
  locked_until?: string;
  remaining_attempts?: number;
  id?: string;
  auth_email?: string;
  full_name?: string;
}

export async function POST(request: Request) {
  const tokenHash = await getDeviceTokenHashFromCookie();
  if (!tokenHash) {
    return NextResponse.json(
      { error: "Tablet ini belum diaktivasi oleh Owner." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = pinLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format PIN tidak valid." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("verify_cashier_pin_attempt", {
      p_token_hash: tokenHash,
      p_cashier_id: parsed.data.cashier_id,
      p_pin: parsed.data.pin,
    });

    if (error || !data) {
      return NextResponse.json(
        { error: "Gagal memverifikasi PIN kasir." },
        { status: 500 }
      );
    }

    const result = data as PinRpcResult;
    if (!result.ok || !result.id || !result.auth_email) {
      const status = result.code === "PIN_LOCKED" ? 429 : 401;
      return NextResponse.json(
        {
          error: result.message ?? "PIN tidak cocok.",
          code: result.code,
          locked_until: result.locked_until,
          remaining_attempts: result.remaining_attempts,
        },
        { status }
      );
    }

    const derivedPassword = deriveCashierAuthPassword(result.id);
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: result.auth_email,
      password: derivedPassword,
    });

    if (signInError) {
      return NextResponse.json(
        {
          error:
            "PIN benar, tetapi sesi kasir gagal dibuka. Pastikan akun kasir dibuat melalui menu Staf Admin.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      cashier: { id: result.id, full_name: result.full_name },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi gangguan autentikasi PIN.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
