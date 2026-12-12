"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DownloadSimple, QrCode, X } from "@phosphor-icons/react";
import {
  formatRupiah,
  formatWibDateTime,
  getWibTodayString,
} from "@/lib/format";
import type { OrderRecord } from "@/lib/types";

interface OwnerTransactionsClientProps {
  initialDate?: string;
  initialTransactions?: OrderRecord[] | null;
  initialError?: string | null;
}

export function OwnerTransactionsClient({
  initialDate,
  initialTransactions = null,
  initialError = null,
}: OwnerTransactionsClientProps = {}) {
  const [fromDate, setFromDate] = useState(
    () => initialDate ?? getWibTodayString()
  );
  const [toDate, setToDate] = useState(
    () => initialDate ?? getWibTodayString()
  );
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(
    !initialTransactions && !initialError
  );
  const [error, setError] = useState<string | null>(initialError);
  const [transactions, setTransactions] = useState<OrderRecord[]>(
    initialTransactions ?? []
  );

  const skipFirstFetch = useRef(Boolean(initialTransactions || initialError));

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofSignedUrl, setProofSignedUrl] = useState<string | null>(null);

  const [voidReason, setVoidReason] = useState("");
  const [voidBusy, setVoidBusy] = useState(false);
  const [voidErr, setVoidErr] = useState<string | null>(null);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        from: fromDate,
        to: toDate,
        payment_method: paymentFilter,
        status: statusFilter,
      });
      const res = await fetch(`/api/reports/transactions?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat riwayat transaksi.");
        setLoading(false);
        return;
      }
      setTransactions(data.transactions ?? []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, paymentFilter, statusFilter]);

  useEffect(() => {
    if (skipFirstFetch.current) {
      skipFirstFetch.current = false;
      return;
    }
    loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedOrder(null);
    }
    if (selectedOrder) window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedOrder]);

  const fetchProofSignedUrl = useCallback(async (path: string) => {
    setProofLoading(true);
    setProofError(null);
    setProofSignedUrl(null);
    try {
      const res = await fetch(
        `/api/storage/proof-signed-url?bucket=qris-proofs&path=${encodeURIComponent(
          path
        )}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.signed_url) {
        setProofError(data.error ?? "Tautan foto kedaluwarsa atau gagal dimuat.");
        return;
      }
      setProofSignedUrl(data.signed_url);
    } catch {
      setProofError("Gagal memuat foto bukti transfer.");
    } finally {
      setProofLoading(false);
    }
  }, []);

  function openOrderDrawer(order: OrderRecord) {
    setSelectedOrder(order);
    setVoidReason("");
    setVoidErr(null);
    setProofSignedUrl(null);
    setProofError(null);
    if (order.payment_method === "qris" && order.qris_proof_path) {
      fetchProofSignedUrl(order.qris_proof_path);
    }
  }

  async function handleOwnerVoid(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedOrder) return;
    setVoidErr(null);
    setVoidBusy(true);
    try {
      const res = await fetch(`/api/orders/${selectedOrder.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVoidErr(data.error ?? "Gagal membatalkan transaksi.");
        setVoidBusy(false);
        return;
      }
      const updated = { ...selectedOrder, ...data.order };
      setSelectedOrder(updated);
      setTransactions((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
      setVoidReason("");
    } catch {
      setVoidErr("Gagal terhubung ke server.");
    } finally {
      setVoidBusy(false);
    }
  }

  const exportUrl = `/api/reports/export?from=${encodeURIComponent(
    fromDate
  )}&to=${encodeURIComponent(toDate)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Riwayat Transaksi &amp; Bukti QRIS
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Ketuk transaksi untuk memeriksa item pesanan dan foto bukti
            transfer QRIS.
          </p>
        </div>

        <a
          href={exportUrl}
          className="min-h-11 px-4 rounded-[10px] bg-espresso text-surface text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95"
        >
          <DownloadSimple size={18} weight="bold" aria-hidden="true" />
          <span>Export CSV</span>
        </a>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface border border-border-subtle rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor="trx-from"
            className="block text-xs font-semibold text-text-secondary mb-1"
          >
            Dari Tanggal (WIB)
          </label>
          <input
            id="trx-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full min-h-10 px-2.5 rounded-lg bg-canvas border border-border-strong text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="trx-to"
            className="block text-xs font-semibold text-text-secondary mb-1"
          >
            Sampai Tanggal (WIB)
          </label>
          <input
            id="trx-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full min-h-10 px-2.5 rounded-lg bg-canvas border border-border-strong text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="trx-method"
            className="block text-xs font-semibold text-text-secondary mb-1"
          >
            Metode Bayar
          </label>
          <select
            id="trx-method"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="w-full min-h-10 px-2.5 rounded-lg bg-canvas border border-border-strong text-sm"
          >
            <option value="all">Semua Metode</option>
            <option value="cash">Cash (Tunai)</option>
            <option value="qris">QRIS</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="trx-status"
            className="block text-xs font-semibold text-text-secondary mb-1"
          >
            Status
          </label>
          <select
            id="trx-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full min-h-10 px-2.5 rounded-lg bg-canvas border border-border-strong text-sm"
          >
            <option value="all">Semua Status</option>
            <option value="paid">Lunas</option>
            <option value="voided">Void (Dibatalkan)</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm text-text-secondary">
            Memuat daftar transaksi...
          </p>
          <div className="h-14 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">{error}</p>
          <button
            type="button"
            onClick={loadTransactions}
            className="mt-3 min-h-10 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      ) : transactions.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-text-primary">
            Tidak ada transaksi pada filter ini
          </p>
          <p className="text-sm text-text-secondary mt-1">
            Ubah rentang tanggal atau reset filter metode/status pembayaran.
          </p>
        </div>
      ) : (
        <div className="bg-surface border border-border-subtle rounded-xl divide-y divide-border-subtle">
          {transactions.map((ord) => (
            <button
              key={ord.id}
              type="button"
              onClick={() => openOrderDrawer(ord)}
              className="w-full p-4 text-left hover:bg-canvas transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-medium text-text-primary">
                    {ord.order_number}
                  </span>
                  <span className="font-mono text-xs text-text-secondary">
                    {formatWibDateTime(ord.created_at)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                      ord.payment_method === "cash"
                        ? "bg-success-tint text-success-text"
                        : "bg-qris-tint text-qris-text"
                    }`}
                  >
                    {ord.payment_method.toUpperCase()}
                  </span>
                  {ord.status === "voided" && (
                    <span className="px-2 py-0.5 rounded-md bg-danger-tint text-danger-text text-xs font-bold">
                      VOID
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-secondary mt-1 truncate">
                  Kasir: {ord.cashier_name} |{" "}
                  {ord.items
                    .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
                    .join(", ")}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {ord.payment_method === "qris" && (
                  <QrCode size={18} className="text-qris" aria-hidden="true" />
                )}
                <span
                  className={`font-bold text-base tabular-nums ${
                    ord.status === "voided"
                      ? "line-through text-text-muted"
                      : "text-text-primary"
                  }`}
                >
                  {formatRupiah(ord.total_amount)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Transaksi ${selectedOrder.order_number}`}
          className="fixed inset-0 z-50 bg-text-primary/45 flex justify-end"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-md h-full bg-surface border-l border-border-subtle flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 pb-4 border-b border-dashed border-border-subtle flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-text-secondary">
                  {selectedOrder.order_number}
                </p>
                <h2 className="font-display text-xl font-bold text-text-primary mt-0.5">
                  {formatRupiah(selectedOrder.total_amount)}
                </h2>
                <p className="font-mono text-xs text-text-secondary mt-0.5">
                  {formatWibDateTime(selectedOrder.created_at)} | Kasir:{" "}
                  {selectedOrder.cashier_name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail transaksi"
                onClick={() => setSelectedOrder(null)}
                className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Items */}
              <div>
                <h3 className="text-xs font-bold text-text-secondary uppercase mb-2">
                  Rincian Pesanan
                </h3>
                <ul className="divide-y divide-border-subtle border border-border-subtle rounded-lg px-3.5">
                  {selectedOrder.items.map((item) => (
                    <li
                      key={item.id}
                      className="py-2.5 flex justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-text-primary">
                          {item.quantity}x {item.item_name_snapshot}
                        </p>
                        {item.modifiers_snapshot.length > 0 && (
                          <p className="text-xs text-text-secondary">
                            {item.modifiers_snapshot
                              .map((m) => m.option_name)
                              .join(", ")}
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-xs text-terracotta">
                            Catatan: {item.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-bold tabular-nums shrink-0">
                        {formatRupiah(item.line_total)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Payment details */}
              {selectedOrder.payment_method === "cash" ? (
                <div className="p-3.5 rounded-lg bg-canvas border border-border-subtle text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Uang Diterima</span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(selectedOrder.cash_received ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Kembalian</span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(selectedOrder.change_amount ?? 0)}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="text-xs font-bold text-text-secondary uppercase mb-2">
                    Bukti Transfer QRIS
                  </h3>
                  {selectedOrder.qris_proof_purged_at ? (
                    <div className="p-4 rounded-lg bg-canvas border border-border-subtle text-xs text-text-secondary">
                      Foto bukti QRIS telah dibersihkan pada{" "}
                      {formatWibDateTime(selectedOrder.qris_proof_purged_at)}{" "}
                      untuk menghemat ruang penyimpanan. Data nominal transaksi
                      tetap tersimpan.
                    </div>
                  ) : proofLoading ? (
                    <div className="w-full max-w-[260px] mx-auto aspect-[3/4] rounded-lg bg-subtle flex items-center justify-center p-4 text-center text-xs text-text-secondary">
                      Mengambil foto bukti transfer...
                    </div>
                  ) : proofError ? (
                    <div className="p-4 rounded-lg bg-danger-tint border border-danger text-xs text-danger-text space-y-2">
                      <p>{proofError}</p>
                      {selectedOrder.qris_proof_path && (
                        <button
                          type="button"
                          onClick={() =>
                            fetchProofSignedUrl(selectedOrder.qris_proof_path!)
                          }
                          className="min-h-9 px-3 rounded bg-surface border border-border-strong text-text-primary font-semibold"
                        >
                          Muat Ulang Foto
                        </button>
                      )}
                    </div>
                  ) : proofSignedUrl ? (
                    <div className="w-full max-w-[280px] mx-auto aspect-[3/4] rounded-lg overflow-hidden border border-border-subtle bg-canvas">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proofSignedUrl}
                        alt={`Bukti transfer QRIS ${selectedOrder.order_number}`}
                        width={280}
                        height={373}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary">
                      Tidak ada berkas bukti terlampir.
                    </p>
                  )}
                </div>
              )}

              {/* Void Status or Owner Void Form */}
              {selectedOrder.status === "voided" ? (
                <div className="p-4 rounded-lg bg-danger-tint border border-danger text-xs text-danger-text space-y-1">
                  <p className="font-bold">Transaksi Dibatalkan (Void)</p>
                  <p>Alasan: {selectedOrder.void_reason}</p>
                  {selectedOrder.voided_at && (
                    <p className="font-mono">
                      Waktu: {formatWibDateTime(selectedOrder.voided_at)}
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleOwnerVoid}
                  className="pt-4 border-t border-dashed border-border-subtle space-y-3"
                >
                  <h3 className="text-xs font-bold text-text-secondary uppercase">
                    Batalkan Transaksi (Owner Void)
                  </h3>
                  {voidErr && (
                    <p role="alert" className="text-xs font-semibold text-danger-text">
                      {voidErr}
                    </p>
                  )}
                  <div>
                    <label
                      htmlFor="owner-void-reason"
                      className="block text-xs font-semibold text-text-primary mb-1"
                    >
                      Alasan Void (minimal 5 karakter)
                    </label>
                    <input
                      id="owner-void-reason"
                      type="text"
                      required
                      minLength={5}
                      placeholder="Contoh: Dana transfer QRIS tidak masuk mutasi"
                      value={voidReason}
                      onChange={(e) => setVoidReason(e.target.value)}
                      className="w-full min-h-10 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={voidBusy}
                    className="min-h-10 px-4 rounded-lg bg-danger text-surface text-xs font-semibold"
                  >
                    {voidBusy ? "Memproses Void..." : "Konfirmasi Void"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
