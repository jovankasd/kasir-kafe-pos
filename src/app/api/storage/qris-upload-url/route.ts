import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWibTodayString } from "@/lib/format";

const uploadSchema = z.object({
  extension: z.enum(["webp", "jpg", "png"]).default("webp"),
});

export async function POST(request: Request) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { data: openShift } = await auth.supabase
    .from("shifts")
    .select("id")
    .eq("status", "open")
    .maybeSingle();

  if (!openShift) {
    return NextResponse.json(
      { error: "Shift belum dibuka. Buka shift terlebih dahulu." },
      { status: 409 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = uploadSchema.safeParse(body);
  const ext = parsed.success ? parsed.data.extension : "webp";

  const wibToday = getWibTodayString();
  const [year, month] = wibToday.split("-");
  const objectPath = `${year}/${month}/${randomUUID()}.${ext}`;

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from("qris-proofs")
      .createSignedUploadUrl(objectPath);

    if (error || !data) {
      return NextResponse.json(
        { error: "Gagal menyiapkan tautan unggah foto bukti QRIS." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      signed_url: data.signedUrl,
      token: data.token,
      object_path: objectPath,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal terhubung ke Storage.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
