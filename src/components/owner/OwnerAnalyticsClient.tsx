"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { computePercentageDelta } from "@/lib/calculations";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import {
  formatRupiah,
  getWibTodayString,
  ISO_DAY_LABELS_ID,
} from "@/lib/format";
import type { OwnerAnalyticsPayload } from "@/lib/server-loaders";
import type {
  BusiestDayInsight,
  OwnerAnalyticsDTO,
  PeakHourInsight,
  ReportPeriod,
} from "@/lib/types";

const PERIOD_TABS: { key: ReportPeriod; label: string }[] = [
  { key: "day", label: "Hari Ini" },
  { key: "week", label: "Minggu Ini" },
  { key: "month", label: "Bulan Ini" },
  { key: "year", label: "Tahun Ini" },
];

interface OwnerAnalyticsClientProps {
  initialData?: OwnerAnalyticsPayload | null;
  initialError?: string | null;
}

export function OwnerAnalyticsClient({
  initialData = null,
  initialError = null,
}: OwnerAnalyticsClientProps = {}) {
  const [period, setPeriod] = useState<ReportPeriod>(
    initialData?.period ?? "week"
  );
  const [refDate, setRefDate] = useState<string>(
    () => initialData?.ref_date ?? getWibTodayString()
  );
  const [loading, setLoading] = useState(!initialData && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [periodLabel, setPeriodLabel] = useState(
    initialData?.period_label ?? ""
  );
  const [analytics, setAnalytics] = useState<OwnerAnalyticsDTO | null>(
    initialData?.analytics ?? null
  );

  const [itemTab, setItemTab] = useState<"top" | "slow">("top");
  const [selectedHour, setSelectedHour] = useState<PeakHourInsight | null>(
    null
  );
  const [selectedDay, setSelectedDay] = useState<BusiestDayInsight | null>(
    null
  );

  const hydratedInitialKey = useRef<string | null>(
    initialData
      ? `analytics:${initialData.period}:${initialData.ref_date}`
      : null
  );

  useEffect(() => {
    if (initialData) {
      setClientCache(
        `analytics:${initialData.period}:${initialData.ref_date}`,
        initialData
      );
    }
  }, [initialData]);

  const loadAnalytics = useCallback(
    async (silentIfCached: boolean = true) => {
      const cacheKey = `analytics:${period}:${refDate}`;
      const cached = silentIfCached
        ? getClientCache<OwnerAnalyticsPayload>(cacheKey)
        : null;

      setSelectedHour(null);
      setSelectedDay(null);

      if (cached) {
        setPeriodLabel(cached.period_label ?? "");
        setAnalytics(cached.analytics);
        setLoading(false);
        setError(null);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetch(
          `/api/reports/analytics?period=${period}&date=${refDate}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok) {
          if (!cached) {
            setError(data.error ?? "Gagal memuat data analisis penjualan.");
            setLoading(false);
          }
          return;
        }
        const payload: OwnerAnalyticsPayload = {
          period,
          ref_date: refDate,
          period_label: data.period_label ?? "",
          analytics: data.analytics,
        };
        setClientCache(cacheKey, payload);
        setPeriodLabel(payload.period_label);
        setAnalytics(payload.analytics);
      } catch {
        if (!cached) {
          setError("Gagal terhubung ke server. Periksa koneksi internet.");
        }
      } finally {
        setLoading(false);
      }
    },
    [period, refDate]
  );

  useEffect(() => {
    const currentKey = `analytics:${period}:${refDate}`;
    if (hydratedInitialKey.current === currentKey) {
      hydratedInitialKey.current = null;
      return;
    }
    loadAnalytics(true);
  }, [period, refDate, loadAnalytics]);

  const cupsDelta = analytics
    ? computePercentageDelta(
        analytics.total_cups_sold,
        analytics.previous_cups_sold
      )
    : null;

  const maxTopQty =
    analytics && analytics.top_items.length > 0
      ? Math.max(...analytics.top_items.map((i) => i.qty_sold), 1)
      : 1;

  const maxHourOrders =
    analytics && analytics.peak_hours_wib.length > 0
      ? Math.max(...analytics.peak_hours_wib.map((h) => h.orders_count), 1)
      : 1;

  const maxDayOrders =
    analytics && analytics.busiest_days_wib.length > 0
      ? Math.max(...analytics.busiest_days_wib.map((d) => d.orders_count), 1)
      : 1;

  const hourMap = new Map(
    (analytics?.peak_hours_wib ?? []).map((h) => [h.hour_wib, h])
  );
  const operationalHours = Array.from({ length: 16 }, (_, i) => i + 7).map(
    (hour) =>
      hourMap.get(hour) ?? {
        hour_wib: hour,
        orders_count: 0,
        revenue: 0,
      }
  );
  const extraHours = (analytics?.peak_hours_wib ?? []).filter(
    (h) => h.hour_wib < 7 || h.hour_wib > 22
  );
  const allHours = [...extraHours, ...operationalHours].sort(
    (a, b) => a.hour_wib - b.hour_wib
  );

  const dayMap = new Map(
    (analytics?.busiest_days_wib ?? []).map((d) => [d.iso_dow, d])
  );
  const allDays = [1, 2, 3, 4, 5, 6, 7].map(
    (dow) =>
      dayMap.get(dow) ?? {
        iso_dow: dow,
        orders_count: 0,
        revenue: 0,
      }
  );

  return (
    <div className="space-y-6">
      {/* Header & Period Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Analisis Penjualan Kafe
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            {periodLabel
              ? `Pola pesanan periode WIB: ${periodLabel}`
              : "Analisis pola pesanan pelanggan"}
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
            <label htmlFor="analytics-ref-date" className="sr-only">
              Pilih tanggal acuan WIB
            </label>
            <input
              id="analytics-ref-date"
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
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm font-medium text-text-secondary">
            Menganalisis pola pesanan {periodLabel || period}...
          </p>
          <div className="h-24 rounded-lg bg-subtle animate-pulse" />
          <div className="h-32 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error || !analytics ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">
            {error ?? "Gagal memuat data analisis penjualan."}
          </p>
          <button
            type="button"
            onClick={() => loadAnalytics(false)}
            className="mt-3 min-h-11 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang Analisis
          </button>
        </div>
      ) : analytics.paid_orders_count === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="font-display text-lg font-bold text-text-primary">
            Belum ada data pesanan pada periode {periodLabel}
          </p>
          <p className="text-sm text-text-secondary mt-1 mb-4">
            Pilih periode lain yang sudah memiliki transaksi lunas untuk melihat
            menu terlaris, preferensi varian, dan jam ramai.
          </p>
          <button
            type="button"
            onClick={() => setPeriod("month")}
            className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
          >
            Lihat Bulan Ini
          </button>
        </div>
      ) : (
        <>
          {/* Summary Strip: AOV & Total Cups (conditional delta ONLY when previous data exists) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-surface border border-border-subtle rounded-xl p-5">
              <p className="text-xs font-semibold text-text-secondary">
                Rata-Rata Belanja per Transaksi (AOV)
              </p>
              <p className="font-display text-2xl font-bold text-text-primary tabular-nums mt-1">
                {formatRupiah(analytics.aov)}
              </p>
              <p className="text-xs text-text-secondary mt-1 tabular-nums">
                Dari {analytics.paid_orders_count} transaksi lunas (
                {formatRupiah(analytics.total_revenue)})
              </p>
            </div>

            <div className="bg-surface border border-border-subtle rounded-xl p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-text-secondary">
                  Total Porsi / Cup Terjual
                </p>
                {analytics.has_previous_data && cupsDelta !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                      cupsDelta >= 0
                        ? "bg-success-tint text-success-text"
                        : "bg-danger-tint text-danger-text"
                    }`}
                  >
                    {cupsDelta >= 0 ? "+" : ""}
                    {cupsDelta}% vs periode lalu
                  </span>
                )}
              </div>
              <p className="font-display text-2xl font-bold text-text-primary tabular-nums mt-1">
                {analytics.total_cups_sold} item
              </p>
              <p className="text-xs text-text-secondary mt-1">
                Tidak termasuk transaksi yang dibatalkan (Void)
              </p>
            </div>
          </div>

          {/* Block 1: Top & Slow-Moving Items */}
          <section
            aria-label="Menu Terlaris dan Jarang Dipesan"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-lg font-bold text-text-primary">
                Menu Paling Banyak &amp; Jarang Dipesan ({periodLabel})
              </h2>

              <div className="flex gap-1 bg-canvas border border-border-subtle p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setItemTab("top")}
                  className={`min-h-9 px-3 rounded-md text-xs font-semibold ${
                    itemTab === "top"
                      ? "bg-espresso text-surface"
                      : "text-text-secondary"
                  }`}
                >
                  Terlaris ({analytics.top_items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setItemTab("slow")}
                  className={`min-h-9 px-3 rounded-md text-xs font-semibold ${
                    itemTab === "slow"
                      ? "bg-espresso text-surface"
                      : "text-text-secondary"
                  }`}
                >
                  Jarang Dipesan ({analytics.slow_moving_items.length})
                </button>
              </div>
            </div>

            {itemTab === "top" ? (
              <div className="space-y-3">
                {analytics.top_items.map((item, idx) => {
                  const barPct = Math.round((item.qty_sold / maxTopQty) * 100);
                  const qtyDelta =
                    analytics.has_previous_data && item.prev_qty_sold !== null
                      ? computePercentageDelta(item.qty_sold, item.prev_qty_sold)
                      : null;

                  return (
                    <div key={`${item.item_name}-${idx}`} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-text-secondary mr-2">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="font-semibold text-text-primary">
                            {item.item_name}
                          </span>
                          <span className="text-xs text-text-secondary ml-2">
                            ({item.category_name})
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <span className="font-bold text-text-primary">
                            {item.qty_sold} cup
                          </span>
                          <span className="text-xs text-text-secondary ml-2">
                            {item.revenue_share_pct}% omzet
                          </span>
                          {qtyDelta !== null && (
                            <span className="text-xs font-semibold text-text-secondary ml-2">
                              ({qtyDelta >= 0 ? "+" : ""}
                              {qtyDelta}%)
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded bg-subtle overflow-hidden">
                        <div
                          style={{ width: `${barPct}%` }}
                          className="h-full bg-espresso rounded"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg">
                {analytics.slow_moving_items.map((item) => (
                  <div
                    key={item.menu_item_id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-text-primary">
                        {item.item_name}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {item.category_name}
                      </p>
                    </div>
                    {item.qty_sold === 0 ? (
                      <span className="px-2.5 py-1 rounded-md bg-warning-tint text-warning-text text-xs font-bold">
                        0 terjual
                      </span>
                    ) : (
                      <span className="font-semibold text-text-primary tabular-nums text-xs">
                        {item.qty_sold} terjual ({formatRupiah(item.revenue)})
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Block 2: Variant Preferences */}
          <section
            aria-label="Preferensi Varian Pelanggan"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <h2 className="font-display text-lg font-bold text-text-primary mb-4">
              Preferensi Varian Pelanggan ({periodLabel})
            </h2>

            {analytics.variant_preferences.length === 0 ? (
              <p className="text-sm text-text-secondary">
                Belum ada pilihan varian tercatat pada periode ini.
              </p>
            ) : (
              <div className="space-y-5">
                {analytics.variant_preferences.map((group) => (
                  <div key={group.group_name}>
                    <div className="flex items-baseline justify-between mb-2">
                      <h3 className="text-sm font-bold text-text-primary">
                        {group.group_name}
                      </h3>
                      <span className="text-xs text-text-secondary tabular-nums">
                        Total {group.group_total} pilihan
                      </span>
                    </div>

                    <div className="h-3.5 w-full rounded overflow-hidden flex bg-subtle mb-2.5">
                      {group.options.map((opt, idx) => (
                        <div
                          key={opt.option_name}
                          style={{ width: `${opt.pct}%` }}
                          className={`h-full ${
                            idx === 0 ? "bg-espresso" : "bg-border-strong"
                          } ${
                            idx < group.options.length - 1
                              ? "border-r-2 border-surface"
                              : ""
                          }`}
                          title={`${opt.option_name}: ${opt.pct}%`}
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                      {group.options.map((opt, idx) => (
                        <span
                          key={opt.option_name}
                          className="inline-flex items-center gap-1.5 text-text-primary tabular-nums"
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-sm ${
                              idx === 0 ? "bg-espresso" : "bg-border-strong"
                            }`}
                          />
                          <strong className="font-semibold">
                            {opt.option_name}:
                          </strong>{" "}
                          {opt.pct}% ({opt.qty_selected} gelas)
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Block 3: Peak Hours & Busiest Days (WIB) */}
          <section
            aria-label="Jam dan Hari Paling Ramai"
            className="bg-surface border border-border-subtle rounded-xl p-6 space-y-6"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-lg font-bold text-text-primary">
                  Jam Paling Ramai (WIB)
                </h2>
                {selectedHour && (
                  <p className="text-xs font-semibold text-terracotta tabular-nums">
                    Jam {String(selectedHour.hour_wib).padStart(2, "0")}:00 WIB:{" "}
                    {selectedHour.orders_count} transaksi (
                    {formatRupiah(selectedHour.revenue)})
                  </p>
                )}
              </div>

              <div className="flex items-end gap-1.5 h-36 pt-4 overflow-x-auto pb-1">
                {allHours.map((h) => {
                  const isPeak =
                    h.orders_count > 0 && h.orders_count === maxHourOrders;
                  const heightPct =
                    h.orders_count > 0
                      ? Math.max(12, Math.round((h.orders_count / maxHourOrders) * 100))
                      : 4;
                  return (
                    <button
                      key={h.hour_wib}
                      type="button"
                      onClick={() => setSelectedHour(h)}
                      aria-label={`Jam ${String(h.hour_wib).padStart(2, "0")}:00 WIB, ${h.orders_count} transaksi`}
                      className="flex-1 min-w-[28px] h-full flex flex-col items-center justify-end gap-1.5 group"
                    >
                      <span className="font-mono text-[10px] text-text-secondary tabular-nums">
                        {h.orders_count > 0 ? h.orders_count : ""}
                      </span>
                      <span
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t transition-colors ${
                          isPeak
                            ? "bg-terracotta"
                            : h.orders_count > 0
                            ? "bg-border-strong group-hover:bg-espresso"
                            : "bg-subtle"
                        }`}
                      />
                      <span className="font-mono text-[11px] text-text-secondary">
                        {String(h.hour_wib).padStart(2, "0")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {period !== "day" && (
              <div className="pt-5 border-t border-dashed border-border-subtle">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="font-display text-lg font-bold text-text-primary">
                    Hari Paling Ramai ({periodLabel})
                  </h2>
                  {selectedDay && (
                    <p className="text-xs font-semibold text-terracotta tabular-nums">
                      Hari {ISO_DAY_LABELS_ID[selectedDay.iso_dow]}:{" "}
                      {selectedDay.orders_count} transaksi (
                      {formatRupiah(selectedDay.revenue)})
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-32 pt-3">
                  {allDays.map((d) => {
                    const isPeak =
                      d.orders_count > 0 && d.orders_count === maxDayOrders;
                    const heightPct =
                      d.orders_count > 0
                        ? Math.max(
                            14,
                            Math.round((d.orders_count / maxDayOrders) * 100)
                          )
                        : 6;
                    return (
                      <button
                        key={d.iso_dow}
                        type="button"
                        onClick={() => setSelectedDay(d)}
                        aria-label={`Hari ${ISO_DAY_LABELS_ID[d.iso_dow]}, ${d.orders_count} transaksi`}
                        className="h-full flex flex-col items-center justify-end gap-1.5 group"
                      >
                        <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                          {d.orders_count > 0 ? d.orders_count : ""}
                        </span>
                        <span
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-12 rounded-t transition-colors ${
                            isPeak
                              ? "bg-terracotta"
                              : d.orders_count > 0
                              ? "bg-border-strong group-hover:bg-espresso"
                              : "bg-subtle"
                          }`}
                        />
                        <span className="text-xs font-semibold text-text-primary">
                          {ISO_DAY_LABELS_ID[d.iso_dow]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Block 4: Category Revenue Breakdown */}
          <section
            aria-label="Kontribusi Penjualan per Kategori"
            className="bg-surface border border-border-subtle rounded-xl p-6"
          >
            <h2 className="font-display text-lg font-bold text-text-primary mb-4">
              Kontribusi Penjualan per Kategori ({periodLabel})
            </h2>

            <div className="space-y-3">
              {analytics.category_breakdown.map((cat) => (
                <div key={cat.category_name} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-text-primary">
                      {cat.category_name}
                    </span>
                    <span className="tabular-nums text-text-primary">
                      <strong>{formatRupiah(cat.revenue)}</strong>{" "}
                      <span className="text-xs text-text-secondary">
                        ({cat.cups_sold} item, {cat.share_pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-subtle overflow-hidden">
                    <div
                      style={{ width: `${cat.share_pct}%` }}
                      className="h-full bg-espresso rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
