"use client";

import { useCallback, useEffect, useState } from "react";
import { CaretDown, CaretUp } from "@phosphor-icons/react";
import { formatRupiah, formatWibDateTime } from "@/lib/format";
import type { ShiftWithExpenses } from "@/lib/server-loaders";

interface OwnerShiftsClientProps {
  initialShifts?: ShiftWithExpenses[] | null;
  initialError?: string | null;
}

export function OwnerShiftsClient({
  initialShifts = null,
  initialError = null,
}: OwnerShiftsClientProps = {}) {
  const [loading, setLoading] = useState(!initialShifts && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [shifts, setShifts] = useState<ShiftWithExpenses[]>(
    initialShifts ?? []
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/reports/shifts", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat riwayat shift.");
        setLoading(false);
        return;
      }
      setShifts(data.shifts ?? []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialShifts || initialError) return;
    loadShifts();
  }, [initialShifts, initialError, loadShifts]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-dashed border-border-subtle">
        <h1 className="font-display text-2xl font-bold text-text-primary">
          Riwayat Shift &amp; Rekonsiliasi Kas
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Pantau serah terima laci antar shift, pengeluaran dadakan, dan
          selisih uang tunai.
        </p>
      </div>

      {loading ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm text-text-secondary">
            Memuat riwayat buka dan tutup shift...
          </p>
          <div className="h-24 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">{error}</p>
          <button
            type="button"
            onClick={loadShifts}
            className="mt-3 min-h-10 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      ) : shifts.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada riwayat shift tercatat
          </p>
          <p className="text-sm text-text-secondary mt-1">
            Setiap kasir membuka dan menutup shift di tablet, rekapnya akan
            muncul otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {shifts.map((shift) => {
            const expanded = expandedId === shift.id;
            const variance = shift.cash_variance ?? 0;

            return (
              <article
                key={shift.id}
                className="bg-surface border border-border-subtle rounded-xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed border-border-subtle">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-text-primary">
                        {shift.cashier_name ?? "Kasir"}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          shift.status === "open"
                            ? "bg-qris-tint text-qris-text"
                            : variance === 0
                            ? "bg-success-tint text-success-text"
                            : "bg-warning-tint text-warning-text"
                        }`}
                      >
                        {shift.status === "open"
                          ? "Sedang Berjalan"
                          : variance === 0
                          ? "Klop (Rp 0)"
                          : `Selisih ${variance > 0 ? "+" : ""}${formatRupiah(
                              variance
                            )}`}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-text-secondary mt-1">
                      Buka: {formatWibDateTime(shift.opened_at)}
                      {shift.closed_at
                        ? ` | Tutup: ${formatWibDateTime(shift.closed_at)}`
                        : ""}
                    </p>
                  </div>

                  {shift.expenses.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() =>
                        setExpandedId(expanded ? null : shift.id)
                      }
                      className="min-h-10 px-3 rounded-lg bg-canvas border border-border-strong text-xs font-semibold flex items-center gap-1.5"
                    >
                      <span>Kas Keluar ({shift.expenses.length})</span>
                      {expanded ? (
                        <CaretUp size={14} weight="bold" aria-hidden="true" />
                      ) : (
                        <CaretDown size={14} weight="bold" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 text-sm tabular-nums">
                  <div>
                    <p className="text-xs text-text-secondary">Modal Awal</p>
                    <p className="font-semibold text-text-primary">
                      {formatRupiah(shift.opening_cash)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Sales Cash</p>
                    <p className="font-semibold text-success-text">
                      {formatRupiah(shift.total_cash_sales)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Sales QRIS</p>
                    <p className="font-semibold text-qris-text">
                      {formatRupiah(shift.total_qris_sales)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Kas Keluar</p>
                    <p className="font-semibold text-danger-text">
                      {formatRupiah(shift.total_expenses)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary">Kas Fisik</p>
                    <p className="font-bold text-text-primary">
                      {shift.actual_cash !== null
                        ? formatRupiah(shift.actual_cash)
                        : "-"}
                    </p>
                  </div>
                </div>

                {shift.notes && (
                  <p className="mt-3 text-xs text-text-primary bg-canvas border border-border-subtle rounded-lg px-3 py-2">
                    Catatan shift: {shift.notes}
                  </p>
                )}

                {expanded && shift.expenses.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-border-subtle space-y-2">
                    <p className="text-xs font-bold text-text-secondary uppercase">
                      Rincian Kas Keluar Laci
                    </p>
                    {shift.expenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex items-center justify-between gap-2 text-xs bg-canvas px-3 py-2 rounded-lg"
                      >
                        <div>
                          <span className="font-semibold text-text-primary">
                            [{exp.category}] {exp.description}
                          </span>
                          <span className="font-mono text-text-secondary ml-2">
                            {formatWibDateTime(exp.created_at)}
                          </span>
                        </div>
                        <span className="font-bold text-danger-text tabular-nums shrink-0">
                          -{formatRupiah(exp.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
