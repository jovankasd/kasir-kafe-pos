"use client";

import { useEffect, useRef, useState } from "react";
import { Backspace, Camera, CheckCircle, Money, QrCode, X } from "@phosphor-icons/react";
import {
  computeCashChange,
  getQuickCashOptions,
} from "@/lib/calculations";
import { formatRupiah } from "@/lib/format";
import {
  compressProofImage,
  type CompressedProofResult,
} from "@/lib/image-compress";
import type { CartItem, OrderRecord, PaymentMethod } from "@/lib/types";

interface CheckoutModalProps {
  shiftId: string;
  items: CartItem[];
  totalAmount: number;
  onClose: () => void;
  onSuccess: (order: OrderRecord) => void;
}

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function CheckoutModal({
  shiftId,
  items,
  totalAmount,
  onClose,
  onSuccess,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cashInput, setCashInput] = useState<string>(String(totalAmount));
  const [compressing, setCompressing] = useState(false);
  const [proof, setProof] = useState<CompressedProofResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, submitting]);

  useEffect(() => {
    return () => {
      if (proof?.previewUrl) {
        URL.revokeObjectURL(proof.previewUrl);
      }
    };
  }, [proof]);

  const quickCashOptions = getQuickCashOptions(totalAmount);
  const cashReceivedNum = Number.parseInt(cashInput || "0", 10) || 0;
  const cashEval = computeCashChange(totalAmount, cashReceivedNum);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);

    try {
      const compressed = await compressProofImage(file);
      if (proof?.previewUrl) {
        URL.revokeObjectURL(proof.previewUrl);
      }
      setProof(compressed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memproses foto bukti transfer."
      );
    } finally {
      setCompressing(false);
    }
  }

  function appendCashDigit(digit: string) {
    setCashInput((prev) => {
      const clean = prev === "0" ? "" : prev;
      if (clean.length >= 9) return clean;
      return clean + digit;
    });
  }

  async function handleSubmitOrder() {
    setError(null);
    setSubmitting(true);

    const payloadItems = items.map((item) => ({
      menu_item_id: item.menu_item_id,
      quantity: item.quantity,
      modifier_option_ids: item.modifiers.map((m) => m.option_id),
      notes: item.notes || undefined,
    }));

    try {
      let qrisProofPath: string | null = null;

      if (method === "qris") {
        if (!proof) {
          setError("Ambil foto bukti transfer QRIS terlebih dahulu.");
          setSubmitting(false);
          return;
        }

        const signRes = await fetch("/api/storage/qris-upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ extension: proof.extension }),
        });
        const signData = await signRes.json();
        if (!signRes.ok || !signData.signed_url || !signData.object_path) {
          setError(
            signData.error ?? "Gagal menyiapkan unggahan bukti transfer."
          );
          setSubmitting(false);
          return;
        }

        const uploadRes = await fetch(signData.signed_url, {
          method: "PUT",
          headers: {
            "Content-Type": proof.mimeType,
          },
          body: proof.blob,
        });

        if (!uploadRes.ok) {
          setError("Gagal mengunggah foto bukti QRIS. Coba tekan simpan lagi.");
          setSubmitting(false);
          return;
        }

        qrisProofPath = signData.object_path;
      }

      const orderRes = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shift_id: shiftId,
          payment_method: method,
          cash_received: method === "cash" ? cashReceivedNum : null,
          qris_proof_path: method === "qris" ? qrisProofPath : null,
          items: payloadItems,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.order) {
        setError(
          orderData.error ?? "Transaksi gagal disimpan. Silakan coba lagi."
        );
        setSubmitting(false);
        return;
      }

      onSuccess(orderData.order as OrderRecord);
    } catch {
      setError("Koneksi terputus saat menyimpan transaksi. Periksa Wi-Fi kafe.");
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pembayaran Pesanan"
      className="fixed inset-0 z-50 bg-text-primary/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-[560px] max-h-[94dvh] bg-surface border border-border-subtle rounded-t-xl sm:rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 pb-4 border-b border-dashed border-border-subtle flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-text-secondary">
              TOTAL TAGIHAN
            </p>
            <h2 className="font-display text-3xl font-bold text-text-primary tabular-nums">
              {formatRupiah(totalAmount)}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog pembayaran"
            disabled={submitting}
            onClick={onClose}
            className="w-11 h-11 rounded-lg bg-subtle text-text-primary flex items-center justify-center"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Method Tabs */}
        <div className="px-5 pt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMethod("cash");
              setError(null);
            }}
            className={`min-h-[52px] px-4 rounded-[10px] border font-semibold text-base flex items-center justify-center gap-2 transition-colors ${
              method === "cash"
                ? "bg-success text-surface border-success"
                : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
            }`}
          >
            <Money size={20} weight="bold" aria-hidden="true" />
            <span>Tunai (Cash)</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMethod("qris");
              setError(null);
            }}
            className={`min-h-[52px] px-4 rounded-[10px] border font-semibold text-base flex items-center justify-center gap-2 transition-colors ${
              method === "qris"
                ? "bg-qris text-surface border-qris"
                : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
            }`}
          >
            <QrCode size={20} weight="bold" aria-hidden="true" />
            <span>QRIS</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
            >
              {error}
            </div>
          )}

          {method === "cash" ? (
            <div className="space-y-4">
              {/* Quick Nominal Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {quickCashOptions.map((amt, idx) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashInput(String(amt))}
                    className={`min-h-[52px] px-2.5 rounded-lg border text-sm font-bold tabular-nums transition-colors ${
                      cashReceivedNum === amt
                        ? "bg-espresso text-surface border-espresso"
                        : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
                    }`}
                  >
                    {idx === 0 && amt === totalAmount
                      ? "Uang Pas"
                      : formatRupiah(amt)}
                  </button>
                ))}
              </div>

              {/* Cash Received & Change Summary */}
              <div className="p-4 rounded-xl bg-canvas border border-border-subtle grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="cash-received-display"
                    className="block text-xs font-semibold text-text-secondary mb-1"
                  >
                    Uang Diterima
                  </label>
                  <input
                    id="cash-received-display"
                    type="number"
                    min={0}
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-lg font-bold text-text-primary tabular-nums"
                  />
                </div>
                <div className="flex flex-col justify-center">
                  <span className="text-xs font-semibold text-text-secondary">
                    Kembalian
                  </span>
                  <span
                    className={`font-display text-2xl font-bold tabular-nums mt-0.5 ${
                      cashEval.valid ? "text-success" : "text-danger"
                    }`}
                  >
                    {cashEval.valid
                      ? formatRupiah(cashEval.change)
                      : `Kurang ${formatRupiah(Math.abs(cashEval.change))}`}
                  </span>
                </div>
              </div>

              {/* Optional 3x4 Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {KEYPAD.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendCashDigit(d)}
                    className="min-h-12 rounded-lg bg-canvas border border-border-strong font-bold text-lg text-text-primary tabular-nums hover:bg-subtle"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCashInput("0")}
                  className="min-h-12 rounded-lg bg-subtle border border-border-strong text-xs font-bold text-text-primary"
                >
                  Hapus Semua
                </button>
                <button
                  type="button"
                  onClick={() => appendCashDigit("0")}
                  className="min-h-12 rounded-lg bg-canvas border border-border-strong font-bold text-lg text-text-primary tabular-nums hover:bg-subtle"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="Hapus satu digit"
                  onClick={() =>
                    setCashInput((prev) =>
                      prev.length <= 1 ? "0" : prev.slice(0, -1)
                    )
                  }
                  className="min-h-12 rounded-lg bg-subtle border border-border-strong text-text-primary flex items-center justify-center"
                >
                  <Backspace size={20} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-text-secondary">
                Minta pembeli memindai QRIS statis kafe, lalu ambil foto layar
                bukti transfer berhasil menggunakan kamera tablet.
              </p>

              <input
                ref={fileInputRef}
                id="qris-camera-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileSelect}
                className="sr-only"
              />

              {!proof ? (
                <label
                  htmlFor="qris-camera-input"
                  className="min-h-[168px] w-full rounded-xl border-2 border-dashed border-border-strong bg-canvas flex flex-col items-center justify-center gap-2.5 p-6 text-center hover:bg-subtle transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg bg-qris-tint text-qris-text flex items-center justify-center">
                    <Camera size={26} weight="bold" aria-hidden="true" />
                  </div>
                  <span className="font-semibold text-base text-text-primary">
                    {compressing
                      ? "Mengompresi foto bukti..."
                      : "Ambil Foto Bukti Transfer QRIS"}
                  </span>
                  <span className="text-xs text-text-secondary">
                    Foto dikompresi otomatis (~100 KB) dan disimpan aman ke
                    data transaksi ini.
                  </span>
                </label>
              ) : (
                <div className="p-4 rounded-xl bg-canvas border border-border-subtle space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success-text">
                      <CheckCircle size={18} weight="bold" aria-hidden="true" />
                      Foto siap diunggah: {proof.sizeKb} KB
                    </span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-10 px-3.5 rounded-lg bg-surface border border-border-strong text-xs font-semibold text-text-primary hover:bg-subtle"
                    >
                      Foto Ulang
                    </button>
                  </div>
                  <div className="w-full max-w-[240px] mx-auto aspect-[3/4] rounded-lg overflow-hidden border border-border-subtle bg-surface">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proof.previewUrl}
                      alt="Pratinjau foto bukti transfer QRIS"
                      width={240}
                      height={320}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-surface border-t border-border-subtle">
          <button
            type="button"
            disabled={
              submitting ||
              compressing ||
              (method === "cash" && !cashEval.valid) ||
              (method === "qris" && !proof)
            }
            onClick={handleSubmitOrder}
            className="w-full min-h-[56px] px-5 rounded-[10px] bg-terracotta text-surface font-bold text-base hover:bg-terracotta-hover disabled:opacity-45 transition-colors"
          >
            {submitting
              ? "Menyimpan transaksi..."
              : method === "cash"
              ? "Selesaikan Tunai"
              : "Selesaikan QRIS"}
          </button>
        </div>
      </div>
    </div>
  );
}
