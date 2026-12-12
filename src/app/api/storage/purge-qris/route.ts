import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

const RETENTION_DAYS = 180;

function getCutoffIso(): string {
  const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  return new Date(cutoffMs).toISOString();
}

export async function GET() {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const cutoffIso = getCutoffIso();

  const { count, error } = await auth.supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .not("qris_proof_path", "is", null)
    .lt("created_at", cutoffIso);

  if (error) {
    return NextResponse.json(
      { error: "Gagal memeriksa jumlah foto bukti QRIS lama." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    retention_days: RETENTION_DAYS,
    cutoff_at: cutoffIso,
    eligible_count: count ?? 0,
  });
}

export async function POST() {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const cutoffIso = getCutoffIso();

  try {
    const admin = createAdminClient();
    const { data: candidates, error: fetchErr } = await admin
      .from("orders")
      .select("id, qris_proof_path")
      .not("qris_proof_path", "is", null)
      .lt("created_at", cutoffIso)
      .limit(500);

    if (fetchErr) {
      return NextResponse.json(
        { error: "Gagal mengambil daftar foto QRIS lama." },
        { status: 500 }
      );
    }

    const rows = candidates ?? [];
    if (rows.length === 0) {
      return NextResponse.json({
        purged_count: 0,
        message: "Tidak ada foto bukti QRIS yang berusia lebih dari 6 bulan.",
      });
    }

    const paths = rows
      .map((r) => r.qris_proof_path)
      .filter((p): p is string => Boolean(p));

    // Remove in batches of 100 from private storage bucket
    for (let i = 0; i < paths.length; i += 100) {
      const batch = paths.slice(i, i + 100);
      await admin.storage.from("qris-proofs").remove(batch);
    }

    const ids = rows.map((r) => r.id);
    const nowIso = new Date().toISOString();

    const { error: updErr } = await admin
      .from("orders")
      .update({
        qris_proof_path: null,
        qris_proof_purged_at: nowIso,
      })
      .in("id", ids);

    if (updErr) {
      return NextResponse.json(
        { error: "Sebagian foto dihapus, gagal memperbarui penanda transaksi." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_id: auth.profile.id,
      action: "QRIS_PHOTOS_PURGED",
      entity_type: "orders",
      metadata: {
        purged_count: ids.length,
        cutoff_at: cutoffIso,
      },
    });

    return NextResponse.json({
      purged_count: ids.length,
      message: `${ids.length} foto bukti QRIS lama berhasil dibersihkan. Angka penjualan tetap tersimpan utuh.`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membersihkan foto QRIS lama.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
