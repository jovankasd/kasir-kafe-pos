"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChartBar,
  Warning,
} from "@phosphor-icons/react";
import { computePercentageDelta } from "@/lib/calculations";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import {
  formatRupiah,
  formatWibDateTime,
  getWibTodayString,
} from "@/lib/format";
import type {
  OwnerSummaryPayload,
  VarianceShiftPreview,
  VoidLogPreview,
} from "@/lib/server-loaders";
import type {
  OwnerAnalyticsDTO,
  OwnerSummaryDTO,
  ReportPeriod,
} from "@/lib/types";

const PERIOD_TABS: { key: ReportPeriod; label: string }[] = [
  { key: "day", label: "Hari Ini" },
  { key: "week", label: "Minggu Ini" },
  { key: "month", label: "Bulan Ini" },
  { key: "year", label: "Tahun Ini" },
];

interface OwnerDashboardClientProps {
  initialData?: OwnerSummaryPayload | null;
  initialError?: string | null;
}

export function OwnerDashboardClient({
  initialData = null,
  initialError = null,
}: OwnerDashboardClientProps = {}) {
  const [period, setPeriod] = useState<ReportPeriod>(
    initialData?.period ?? "day"
  );
  const [refDate, setRefDate] = useState<string>(
    () => initialData?.ref_date ?? getWibTodayString()
  );
  const [loading, setLoading] = useState(!initialData && !initialError);
  const [error, setError] = useState<string | null>(initialError);

  const [periodLabel, setPeriodLabel] = useState(
    initialData?.period_label ?? ""
  );
  const [summary, setSummary] = useState<OwnerSummaryDTO | null>(
    initialData?.summary ?? null
  );
  const [analyticsPreview, setAnalyticsPreview] =
    useState<OwnerAnalyticsDTO | null>(initialData?.analytics_preview ?? null);
  const [voidLogs, setVoidLogs] = useState<VoidLogPreview[]>(
    initialData?.void_logs ?? []
  );
  const [varianceShifts, setVarianceShifts] = useState<VarianceShiftPreview[]>(
    initialData?.variance_shifts ?? []
  );

  const hydratedInitialKey = useRef<string | null>(
    initialData ? `summary:${initialData.period}:${initialData.ref_date}` : null
  );

  useEffect(() => {
    if (initialData) {
      setClientCache(
        `summary:${initialData.period}:${initialData.ref_date}`,
        initialData
      );
    }
  }, [initialData]);

  const applyPayload = useCallback((data: OwnerSummaryPayload) => {
    setPeriodLabel(data.period_label ?? "");
    setSummary(data.summary ?? null);
    setAnalyticsPreview(data.analytics_preview ?? null);
    setVoidLogs(data.void_logs ?? []);
    setVarianceShifts(data.variance_shifts ?? []);
  }, []);

  const loadSummary = useCallback(
    async (silentIfCached: boolean = true) => {
      const cacheKey = `summary:${period}:${refDate}`;
      const cached = silentIfCached
        ? getClientCache<OwnerSummaryPayload>(cacheKey)
        : null;

      if (cached) {
        applyPayload(cached);
        setLoading(false);
        setError(null);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetch(
          `/api/reports/summary?period=${period}&date=${refDate}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok) {
          if (!cached) {
            setError(data.error ?? "Gagal memuat laporan keuangan.");
            setLoading(false);
          }
          return;
        }
        const payload: OwnerSummaryPayload = {
          period,
          ref_date: refDate,
          period_label: data.period_label ?? "",
          summary: data.summary,
          analytics_preview: data.analytics_preview ?? null,
          void_logs: data.void_logs ?? [],
          variance_shifts: data.variance_shifts ?? [],
        };
        setClientCache(cacheKey, payload);
        applyPayload(payload);
      } catch {
        if (!cached) {
          setError("Gagal terhubung ke server. Periksa koneksi internet.");
        }
      } finally {
        setLoading(false);
      }
    },
    [period, refDate, applyPayload]
  );

  useEffect(() => {
    const currentKey = `summary:${period}:${refDate}`;
    if (hydratedInitialKey.current === currentKey) {
      hydratedInitialKey.current = null;
      return;
    }
    loadSummary(true);
  }, [period, refDate, loadSummary]);

  const grossDelta = summary
    ? computePercentageDelta(
        summary.gross_revenue,
        summary.previous_gross_revenue
      )
    : null;

  const cashPct =
    summary && summary.gross_revenue > 0
      ? Math.round((summary.cash_sales / summary.gross_revenue) * 100)
      : 0;
  const qrisPct =
    summary && summary.gross_revenue > 0 ? 100 - cashPct : 0;

  const peakHour =
    analyticsPreview && analyticsPreview.peak_hours_wib.length > 0
      ? analyticsPreview.peak_hours_wib.reduce((best, cur) =>
          cur.orders_count > best.orders_count ? cur : best
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Header + Period Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Ringkasan Kas &amp; Omzet
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            {periodLabel ? `Periode WIB: ${periodLabel}` : "Laporan zona waktu WIB"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5 bg-surface border border-border-subtle p-1 rounded-[10px]">
            {PERIOD_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setPeriod(t.key)}
                className={`min-h-10 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                  period === t.key
                    ? "bg-espresso text-surface"
                    : "text-text-secondary hover:bg-canvas hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="owner-ref-date" className="sr-only">
              Pilih tanggal acuan WIB
            </label>
            <input
              id="owner-ref-date"
              type="date"
              value={refDate}
              onChange={(e) => {
                if (e.target.value) setRefDate(e.target.value);
              }}
              className="min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm text-text-primary"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
            <p className="text-sm font-medium text-text-secondary">
              Menghitung rekap {PERIOD_TABS.find((p) => p.key === period)?.label}...
            </p>
            <div className="h-10 w-52 rounded-lg bg-subtle animate-pulse" />
            <div className="h-16 rounded-lg bg-subtle animate-pulse" />
          </div>
        </div>
      ) : error || !summary ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">
            {error ?? "Gagal memuat laporan keuangan."}
          </p>
          <button
            type="button"
            onClick={() => loadSummary(false)}
            className="mt-3 min-h-11 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang Laporan
          </button>
        </div>
      ) : (
        <>
          {/* Block 1: Hero Ledger Card (Focal Point) */}
          <section
            aria-label="Arus Kas Bersih Utama"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-text-secondary">
                Arus Kas Bersih Operasional (Omzet Kotor dikurangi Kas Keluar)
              </p>
              {summary.has_previous_data && grossDelta !== null && (
                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                    grossDelta >= 0
                      ? "bg-success-tint text-success-text"
                      : "bg-danger-tint text-danger-text"
                  }`}
                >
                  Omzet {grossDelta >= 0 ? "+" : ""}
                  {grossDelta}% vs periode lalu
                </span>
              )}
            </div>

            <p className="font-display text-3xl sm:text-4xl font-bold text-text-primary tabular-nums mt-2">
              {formatRupiah(summary.net_operating_cashflow)}
            </p>

            {summary.paid_orders_count === 0 && (
              <p className="text-sm text-text-secondary mt-2">
                Belum ada transaksi tercatat pada periode {periodLabel}.
                Transaksi dari kasir akan langsung tampil di sini.
              </p>
            )}

            <div className="mt-5 pt-4 border-t border-dashed border-border-subtle grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-text-secondary">Omzet Kotor</p>
                <p className="font-bold text-base text-text-primary tabular-nums mt-0.5">
                  {formatRupiah(summary.gross_revenue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Kas Keluar Laci</p>
                <p className="font-bold text-base text-danger-text tabular-nums mt-0.5">
                  -{formatRupiah(summary.total_expenses)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Total Terjual</p>
                <p className="font-bold text-base text-text-primary tabular-nums mt-0.5">
                  {summary.cups_sold} cup ({summary.paid_orders_count} trx)
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Rata-Rata Belanja</p>
                <p className="font-bold text-base text-text-primary tabular-nums mt-0.5">
                  {formatRupiah(summary.aov)}
                </p>
              </div>
            </div>
          </section>

          {/* Block 2: Cash vs QRIS Split */}
          <section
            aria-label="Komposisi Cash vs QRIS"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <h2 className="font-display text-lg font-bold text-text-primary mb-3">
              Komposisi Cash vs QRIS ({periodLabel})
            </h2>

            {summary.gross_revenue > 0 ? (
              <div className="h-4 w-full rounded-md overflow-hidden flex bg-subtle mb-4">
                {cashPct > 0 && (
                  <div
                    style={{ width: `${cashPct}%` }}
                    className="bg-success h-full border-r-2 border-surface"
                    title={`Cash ${cashPct}%`}
                  />
                )}
                {qrisPct > 0 && (
                  <div
                    style={{ width: `${qrisPct}%` }}
                    className="bg-qris h-full"
                    title={`QRIS ${qrisPct}%`}
                  />
                )}
              </div>
            ) : (
              <div className="h-3 w-full rounded-md bg-subtle mb-4" />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-success-tint border border-success/30">
                <div className="flex items-center justify-between text-xs font-semibold text-success-text">
                  <span>Tunai (Cash)</span>
                  <span className="tabular-nums">{cashPct}%</span>
                </div>
                <p className="font-bold text-lg text-text-primary tabular-nums mt-1">
                  {formatRupiah(summary.cash_sales)}
                </p>
                <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
                  {summary.cash_count} transaksi lunas
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-qris-tint border border-qris/30">
                <div className="flex items-center justify-between text-xs font-semibold text-qris-text">
                  <span>QRIS Statis (Terverifikasi Foto)</span>
                  <span className="tabular-nums">{qrisPct}%</span>
                </div>
                <p className="font-bold text-lg text-text-primary tabular-nums mt-1">
                  {formatRupiah(summary.qris_sales)}
                </p>
                <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
                  {summary.qris_count} transaksi lunas
                </p>
              </div>
            </div>
          </section>

          {/* Block 3: Exception-First Audit (Void & Variance Shifts) */}
          <section
            aria-label="Perhatian dan Audit"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-bold text-text-primary">
                Perhatian &amp; Audit ({periodLabel})
              </h2>
              <Link
                href="/owner/transactions"
                className="text-xs font-semibold text-terracotta hover:text-terracotta-hover underline underline-offset-4"
              >
                Lihat Semua Transaksi
              </Link>
            </div>

            {voidLogs.length === 0 && varianceShifts.length === 0 ? (
              <div className="p-4 rounded-lg bg-success-tint text-success-text text-sm font-medium">
                Bersih: tidak ada pembatalan (Void) dan tidak ada selisih kas
                shift pada periode ini.
              </div>
            ) : (
              <div className="space-y-3">
                {voidLogs.map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-lg bg-danger-tint border border-danger/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-danger-text flex items-center gap-1.5">
                        <Warning size={16} weight="bold" aria-hidden="true" />
                        <span>
                          Void {v.order_number} ({formatRupiah(v.total_amount)})
                        </span>
                      </p>
                      <p className="text-xs text-text-primary mt-0.5">
                        Alasan: {v.void_reason} (oleh {v.voided_by_name})
                      </p>
                    </div>
                    <span className="font-mono text-xs text-text-secondary shrink-0">
                      {formatWibDateTime(v.voided_at)}
                    </span>
                  </div>
                ))}

                {varianceShifts.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-lg bg-warning-tint border border-warning-text/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-warning-text">
                        Selisih Kas Shift {s.cashier_name}:{" "}
                        {s.cash_variance > 0 ? "+" : ""}
                        {formatRupiah(s.cash_variance)}
                      </p>
                      {s.notes && (
                        <p className="text-xs text-text-primary mt-0.5">
                          Catatan: {s.notes}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-text-secondary shrink-0">
                      {formatWibDateTime(s.closed_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Block 4: Quick Analytics Preview */}
          <section
            aria-label="Cuplikan Analisis Penjualan"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <ChartBar size={20} weight="bold" className="text-espresso" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-text-primary">
                  Cuplikan Minat Pelanggan
                </h2>
              </div>
              <Link
                href="/owner/analytics"
                className="min-h-10 px-3.5 rounded-lg bg-terracotta text-surface text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-terracotta-hover"
              >
                <span>Lihat Analisis Lengkap</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </Link>
            </div>

            {!analyticsPreview || analyticsPreview.top_items.length === 0 ? (
              <p className="text-sm text-text-secondary">
                Belum ada item terjual pada periode ini untuk diringkas.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg">
                  {analyticsPreview.top_items.slice(0, 3).map((item, idx) => (
                    <div
                      key={`${item.item_name}-${idx}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-text-secondary mr-2">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-text-primary">
                          {item.item_name}
                        </span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span className="font-bold text-text-primary">
                          {item.qty_sold} terjual
                        </span>
                        <span className="text-xs text-text-secondary ml-2">
                          ({formatRupiah(item.revenue)})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {peakHour && (
                  <p className="text-xs text-text-secondary">
                    Jam paling ramai:{" "}
                    <strong className="text-text-primary font-mono">
                      {String(peakHour.hour_wib).padStart(2, "0")}:00 WIB
                    </strong>{" "}
                    ({peakHour.orders_count} transaksi,{" "}
                    {formatRupiah(peakHour.revenue)}).
                  </p>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
