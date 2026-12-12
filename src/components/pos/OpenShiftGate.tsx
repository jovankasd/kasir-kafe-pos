"use client";

import { useState } from "react";
import { LockOpen, SignOut } from "@phosphor-icons/react";
import { formatRupiah } from "@/lib/format";
import type { Profile, ShiftRecord } from "@/lib/types";

interface OpenShiftGateProps {
  profile: Profile;
  onShiftOpened: (shift: ShiftRecord) => void;
  onSwitchCashier: () => void;
}

const PRESET_OPENING = [0, 200000, 300000, 500000];

export function OpenShiftGate({
  profile,
  onShiftOpened,
  onSwitchCashier,
}: OpenShiftGateProps) {
  const [openingCash, setOpeningCash] = useState("200000");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsed = Number.parseInt(openingCash || "0", 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      setError("Modal awal laci tidak valid.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/shifts/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opening_cash: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal membuka shift kasir.");
        setSubmitting(false);
        return;
      }
      onShiftOpened({ ...data.shift, cashier_name: profile.full_name });
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa Wi-Fi kafe.");
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-canvas p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-md bg-surface border border-border-subtle rounded-xl p-6 sm:p-8">
        <div className="pb-4 mb-5 border-b border-dashed border-border-subtle">
          <p className="font-mono text-xs text-text-secondary">
            KASIR BERTUGAS: {profile.full_name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-text-primary mt-1">
            Buka Shift Kasir
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Belum ada shift terbuka. Masukkan uang modal awal di laci kasir
            untuk mulai menerima pesanan.
          </p>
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
              htmlFor="opening-cash-input"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Modal Awal Laci (Rp)
            </label>
            <input
              id="opening-cash-input"
              type="number"
              min={0}
              step={1000}
              required
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="w-full min-h-12 px-3.5 rounded-lg bg-surface border border-border-strong text-lg font-bold text-text-primary tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {PRESET_OPENING.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setOpeningCash(String(amt))}
                className={`min-h-11 px-3 rounded-lg border text-sm font-semibold tabular-nums ${
                  Number(openingCash) === amt
                    ? "bg-espresso text-surface border-espresso"
                    : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
                }`}
              >
                {formatRupiah(amt)}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-12 px-5 rounded-[10px] bg-terracotta text-surface font-semibold text-base flex items-center justify-center gap-2 hover:bg-terracotta-hover disabled:opacity-50 transition-colors"
          >
            <LockOpen size={20} weight="bold" aria-hidden="true" />
            <span>{submitting ? "Membuka shift..." : "Buka Shift Sekarang"}</span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-border-subtle flex justify-between items-center">
          <button
            type="button"
            onClick={onSwitchCashier}
            className="min-h-10 px-3 rounded-lg text-sm font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5"
          >
            <SignOut size={16} aria-hidden="true" />
            <span>Ganti Kasir (PIN)</span>
          </button>
        </div>
      </div>
    </main>
  );
}
