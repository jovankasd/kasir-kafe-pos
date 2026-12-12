import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { buildCsvContent } from "@/lib/calculations";
import {
  formatWibDateTime,
  getWibPeriodBounds,
  getWibTodayString,
} from "@/lib/format";

export async function GET(request: Request) {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const today = getWibTodayString();
  const fromDate = searchParams.get("from") || today;
  const toDate = searchParams.get("to") || today;

  let startIso: string;
  let endIso: string;
  try {
    startIso = getWibPeriodBounds("day", fromDate).startIso;
    endIso = getWibPeriodBounds("day", toDate).endIso;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Rentang tanggal tidak valid." },
      { status: 400 }
    );
  }

  const [ordersRes, profilesRes] = await Promise.all([
    auth.supabase
      .from("orders")
      .select("*, order_items(*)")
      .gte("created_at", startIso)
      .lt("created_at", endIso)
      .order("created_at", { ascending: true }),
    auth.supabase.from("profiles").select("id, full_name"),
  ]);

  if (ordersRes.error) {
    return NextResponse.json(
      { error: "Gagal menyiapkan file export CSV." },
      { status: 500 }
    );
  }

  const nameMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const headers = [
    "No Transaksi",
    "Waktu (WIB)",
    "Kasir",
    "Metode Pembayaran",
    "Status",
    "Total Tagihan (Rp)",
    "Uang Diterima (Rp)",
    "Kembalian (Rp)",
    "Daftar Pesanan",
    "Alasan Void",
  ];

  const rows = (ordersRes.data ?? []).map((o) => {
    const itemsSummary = ((o.order_items ?? []) as Array<{
      quantity: number;
      item_name_snapshot: string;
      modifiers_snapshot: Array<{ option_name: string }>;
    }>)
      .map((i) => {
        const mods = (i.modifiers_snapshot ?? [])
          .map((m) => m.option_name)
          .join("/");
        return `${i.quantity}x ${i.item_name_snapshot}${mods ? ` (${mods})` : ""}`;
      })
      .join("; ");

    return [
      o.order_number,
      formatWibDateTime(o.created_at),
      nameMap.get(o.cashier_id) ?? "Kasir",
      o.payment_method.toUpperCase(),
      o.status === "paid" ? "LUNAS" : "VOID",
      o.total_amount,
      o.cash_received ?? "",
      o.change_amount ?? "",
      itemsSummary,
      o.void_reason ?? "",
    ];
  });

  const csv = buildCsvContent(headers, rows);
  const filename = `laporan-kasir-${fromDate}-sd-${toDate}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
