"use client";

import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { computeShiftReconciliation } from "@/lib/calculations";
import { formatRupiah, formatWibTime } from "@/lib/format";
import type {
  CashExpenseRecord,
  MenuItem,
  OrderRecord,
  ShiftRecord,
} from "@/lib/types";

const EXPENSE_CATEGORIES = ["Es Batu", "Susu & Bahan", "Air Galon", "Lainnya"];

export function ExpenseModal({
  shiftId,
  onClose,
  onAdded,
}: {
  shiftId: string;
  onClose: () => void;
  onAdded: (expense: CashExpenseRecord) => void;
}) {
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsedAmount = Number.parseInt(amount, 10);
    if (Number.isNaN(parsedAmount) || parsedAmount < 100) {
      setError("Nominal kas keluar minimal Rp 100.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shift_id: shiftId,
          amount: parsedAmount,
          category,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mencatat pengeluaran laci.");
        setSubmitting(false);
        return;
      }
      onAdded(data.expense as CashExpenseRecord);
    } catch {
      setError("Gagal terhubung ke server.");
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Catat Kas Keluar Laci"
      className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface border border-border-subtle rounded-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-dashed border-border-subtle">
          <h2 className="font-display text-lg font-bold text-text-primary">
            Catat Kas Keluar Laci
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="exp-cat"
              className="block text-sm font-semibold text-text-primary mb-1"
            >
              Kategori Pengeluaran
            </label>
            <select
              id="exp-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="exp-amount"
              className="block text-sm font-semibold text-text-primary mb-1"
            >
              Nominal Keluar (Rp)
            </label>
            <input
              id="exp-amount"
              type="number"
              min={100}
              step={500}
              required
              placeholder="15000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="exp-desc"
              className="block text-sm font-semibold text-text-primary mb-1"
            >
              Keterangan Belanja
            </label>
            <input
              id="exp-desc"
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Beli es batu 2 kantong di minimarket"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan Kas Keluar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ShiftOrdersModal({
  orders,
  onClose,
  onVoided,
}: {
  orders: OrderRecord[];
  onClose: () => void;
  onVoided: (updated: OrderRecord) => void;
}) {
  const [voidTarget, setVoidTarget] = useState<OrderRecord | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleVoidSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!voidTarget) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${voidTarget.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal membatalkan transaksi.");
        setSubmitting(false);
        return;
      }
      onVoided({ ...voidTarget, ...data.order });
      setVoidTarget(null);
      setReason("");
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Transaksi Shift Ini"
      className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85dvh] bg-surface border border-border-subtle rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 pb-3 border-b border-dashed border-border-subtle flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-text-primary">
            Transaksi Shift Berjalan ({orders.length})
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {voidTarget && (
            <form
              onSubmit={handleVoidSubmit}
              className="mb-5 p-4 rounded-xl bg-danger-tint border border-danger space-y-3"
            >
              <p className="text-sm font-bold text-danger-text">
                Batalkan (Void) {voidTarget.order_number} senilai{" "}
                {formatRupiah(voidTarget.total_amount)}
              </p>
              {error && (
                <p role="alert" className="text-xs font-semibold text-danger-text">
                  {error}
                </p>
              )}
              <div>
                <label
                  htmlFor="void-reason-input"
                  className="block text-xs font-semibold text-text-primary mb-1"
                >
                  Alasan Pembatalan (Wajib, minimal 5 karakter)
                </label>
                <input
                  id="void-reason-input"
                  type="text"
                  required
                  minLength={5}
                  placeholder="Contoh: Salah input menu, pembeli ganti pesanan"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVoidTarget(null);
                    setError(null);
                  }}
                  className="min-h-10 px-3 rounded-lg bg-surface border border-border-strong text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-10 px-4 rounded-lg bg-danger text-surface text-xs font-semibold"
                >
                  {submitting ? "Memproses..." : "Konfirmasi Void"}
                </button>
              </div>
            </form>
          )}

          {orders.length === 0 ? (
            <p className="text-sm text-text-secondary text-center py-8">
              Belum ada transaksi pada shift aktif ini.
            </p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-text-primary">
                        {ord.order_number}
                      </span>
                      <span className="font-mono text-xs text-text-secondary">
                        {formatWibTime(ord.created_at)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          ord.payment_method === "cash"
                            ? "bg-success-tint text-success-text"
                            : "bg-qris-tint text-qris-text"
                        }`}
                      >
                        {ord.payment_method === "cash" ? "Cash" : "QRIS"}
                      </span>
                      {ord.status === "voided" && (
                        <span className="px-2 py-0.5 rounded-md bg-danger-tint text-danger-text text-xs font-bold">
                          VOID
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mt-1 truncate">
                      {ord.items
                        .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
                        .join(", ")}
                    </p>
                    {ord.void_reason && (
                      <p className="text-xs text-danger-text mt-0.5">
                        Alasan: {ord.void_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-sm tabular-nums text-text-primary">
                      {formatRupiah(ord.total_amount)}
                    </span>
                    {ord.status === "paid" && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(ord);
                          setReason("");
                          setError(null);
                        }}
                        className="min-h-10 px-3 rounded-lg border border-danger text-danger-text text-xs font-semibold hover:bg-danger-tint"
                      >
                        Void
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CloseShiftModal({
  shift,
  orders,
  expenses,
  onClose,
  onClosed,
}: {
  shift: ShiftRecord;
  orders: OrderRecord[];
  expenses: CashExpenseRecord[];
  onClose: () => void;
  onClosed: () => void;
}) {
  const paidOrders = orders.filter((o) => o.status === "paid");
  const cashSales = paidOrders
    .filter((o) => o.payment_method === "cash")
    .reduce((sum, o) => sum + o.total_amount, 0);
  const qrisSales = paidOrders
    .filter((o) => o.payment_method === "qris")
    .reduce((sum, o) => sum + o.total_amount, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  const [actualCashInput, setActualCashInput] = useState(
    String(shift.opening_cash + cashSales - totalExpenses)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const actualCash = Number.parseInt(actualCashInput || "0", 10) || 0;
  const recon = computeShiftReconciliation({
    openingCash: shift.opening_cash,
    paidCashOrdersTotal: cashSales,
    expensesTotal: totalExpenses,
    actualCash,
  });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (recon.requiresVarianceNotes && notes.trim().length < 3) {
      setError("Terdapat selisih kas. Wajib isi catatan penjelasan.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/shifts/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shift_id: shift.id,
          actual_cash: actualCash,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menutup shift.");
        setSubmitting(false);
        return;
      }
      onClosed();
    } catch {
      setError("Gagal terhubung ke server.");
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tutup Shift dan Hitung Kas"
      className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-border-subtle rounded-xl p-6 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-dashed border-border-subtle">
          <div>
            <h2 className="font-display text-xl font-bold text-text-primary">
              Tutup Shift &amp; Hitung Kas
            </h2>
            <p className="text-xs text-text-secondary">
              Kasir: {shift.cashier_name ?? "Shift Aktif"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-canvas border border-border-subtle space-y-2 text-sm mb-4">
          <div className="flex justify-between">
            <span className="text-text-secondary">Modal Awal Laci</span>
            <span className="font-semibold tabular-nums">
              {formatRupiah(shift.opening_cash)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-secondary">Penjualan Cash</span>
            <span className="font-semibold text-success-text tabular-nums">
              +{formatRupiah(cashSales)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-secondary">Kas Keluar Laci</span>
            <span className="font-semibold text-danger-text tabular-nums">
              -{formatRupiah(totalExpenses)}
            </span>
          </div>
          <div className="pt-2 border-t border-dashed border-border-subtle flex justify-between font-bold text-base">
            <span>Kas Laci Seharusnya</span>
            <span className="tabular-nums">
              {formatRupiah(recon.expectedCash)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-text-secondary pt-1">
            <span>Total QRIS Masuk (Non-Tunai)</span>
            <span className="font-semibold text-qris-text tabular-nums">
              {formatRupiah(qrisSales)}
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="actual-cash-input"
              className="block text-sm font-semibold text-text-primary mb-1"
            >
              Total Uang Tunai Fisik di Laci (Rp)
            </label>
            <input
              id="actual-cash-input"
              type="number"
              min={0}
              required
              value={actualCashInput}
              onChange={(e) => setActualCashInput(e.target.value)}
              className="w-full min-h-12 px-3.5 rounded-lg bg-surface border border-border-strong text-lg font-bold tabular-nums"
            />
          </div>

          <div
            className={`p-3 rounded-lg border text-sm font-semibold flex justify-between items-center ${
              recon.cashVariance === 0
                ? "bg-success-tint border-success text-success-text"
                : "bg-warning-tint border-warning-text text-warning-text"
            }`}
          >
            <span>Status Selisih Kas</span>
            <span className="tabular-nums">
              {recon.cashVariance === 0
                ? "Klop (Rp 0)"
                : `${recon.cashVariance > 0 ? "+" : ""}${formatRupiah(
                    recon.cashVariance
                  )}`}
            </span>
          </div>

          <div>
            <label
              htmlFor="close-shift-notes"
              className="block text-sm font-semibold text-text-primary mb-1"
            >
              {recon.requiresVarianceNotes
                ? "Catatan Penjelasan Selisih (Wajib)"
                : "Catatan Serah Terima Shift (Opsional)"}
            </label>
            <textarea
              id="close-shift-notes"
              rows={2}
              required={recon.requiresVarianceNotes}
              placeholder="Contoh: Susu habis 1 kotak, sudah beli di minimarket"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3 rounded-lg bg-surface border border-border-strong text-sm"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50"
            >
              {submitting ? "Menutup shift..." : "Tutup Shift & Keluar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function StockToggleModal({
  menuItems,
  onToggle,
  onClose,
}: {
  menuItems: MenuItem[];
  onToggle: (item: MenuItem) => Promise<void>;
  onClose: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ubah Ketersediaan Menu"
      className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85dvh] bg-surface border border-border-subtle rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 pb-3 border-b border-dashed border-border-subtle flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-text-primary">
            Ubah Status Stok Menu
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 divide-y divide-border-subtle">
          {menuItems.map((item) => (
            <div
              key={item.id}
              className="py-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-semibold text-sm text-text-primary">
                  {item.name}
                </p>
                <p className="text-xs text-text-secondary">
                  {item.category_name}
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={async () => {
                  setBusyId(item.id);
                  await onToggle(item);
                  setBusyId(null);
                }}
                className={`min-h-11 px-4 rounded-lg border text-xs font-bold ${
                  item.is_available
                    ? "bg-success-tint text-success-text border-success"
                    : "bg-danger-tint text-danger-text border-danger"
                }`}
              >
                {item.is_available ? "Tersedia" : "HABIS"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
