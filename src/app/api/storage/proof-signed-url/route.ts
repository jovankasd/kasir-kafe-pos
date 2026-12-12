import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path")?.trim() ?? "";
  const bucket = searchParams.get("bucket")?.trim() || "qris-proofs";

  if (!path || path.includes("..")) {
    return NextResponse.json(
      { error: "Path berkas bukti tidak valid." },
      { status: 400 }
    );
  }

  if (bucket !== "qris-proofs" && bucket !== "expense-receipts") {
    return NextResponse.json(
      { error: "Bucket penyimpanan tidak diizinkan." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(path, 300);

    if (error || !data) {
      return NextResponse.json(
        { error: "Gagal membuat tautan foto sementara." },
        { status: 404 }
      );
    }

    return NextResponse.json({ signed_url: data.signedUrl });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat foto bukti.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
