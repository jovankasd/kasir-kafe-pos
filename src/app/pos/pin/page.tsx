"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Backspace, Check, Coffee, LockKey, WarningCircle } from "@phosphor-icons/react";
import { getInitials } from "@/lib/format";

interface PinCashierItem {
  id: string;
  full_name: string;
  pin_locked_until: string | null;
}

const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export default function PosPinPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [paired, setPaired] = useState(false);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [cashiers, setCashiers] = useState<PinCashierItem[]>([]);
  const [selectedCashierId, setSelectedCashierId] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState<number>(0);

  const cafeName =
    process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Apartemen POS";

  const loadCashiers = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/pin-cashiers", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal memuat daftar kasir perangkat.");
        setLoading(false);
        return;
      }
      setPaired(Boolean(data.paired));
      setDeviceName(data.device_name ?? null);
      const list = (data.cashiers ?? []) as PinCashierItem[];
      setCashiers(list);
      if (list.length > 0) {
        setSelectedCashierId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0].id
        );
      }
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Periksa Wi-Fi kafe.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCashiers();
  }, [loadCashiers]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const selectedCashier =
    cashiers.find((c) => c.id === selectedCashierId) ?? null;

  function appendDigit(digit: string) {
    if (submitting || lockSeconds > 0 || !selectedCashierId) return;
    if (pin.length >= 6) return;
    setErrorMessage(null);
    setPin((prev) => prev + digit);
  }

  function removeLastDigit() {
    if (submitting) return;
    setErrorMessage(null);
    setPin((prev) => prev.slice(0, -1));
  }

  async function handleLoginSubmit() {
    if (!selectedCashierId) {
      setErrorMessage("Pilih nama kasir terlebih dahulu.");
      return;
    }
    if (pin.length < 4 || pin.length > 6) {
      setErrorMessage("Masukkan PIN 4 sampai 6 digit.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/auth/pin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cashier_id: selectedCashierId, pin }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.locked_until) {
          const untilMs = new Date(data.locked_until).getTime();
          const diff = Math.max(1, Math.ceil((untilMs - Date.now()) / 1000));
          setLockSeconds(diff);
        }
        setErrorMessage(data.error ?? "PIN tidak valid.");
        setPin("");
        setSubmitting(false);
        return;
      }

      router.push("/pos");
      router.refresh();
    } catch {
      setErrorMessage("Gagal memverifikasi PIN. Periksa koneksi Wi-Fi kafe.");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-dvh bg-canvas p-6 flex items-center justify-center">
        <div className="w-full max-w-3xl bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-medium text-text-secondary">
            Memeriksa status aktivasi tablet kasir...
          </p>
        </div>
      </main>
    );
  }

  if (!paired) {
    return (
      <main className="min-h-dvh bg-canvas p-6 flex items-center justify-center">
        <div className="w-full max-w-lg bg-surface border border-border-subtle rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-lg bg-warning-tint text-warning-text flex items-center justify-center">
              <LockKey size={24} weight="bold" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-text-primary">
                Tablet Belum Diaktivasi
              </h1>
              <p className="text-xs text-text-secondary">{cafeName}</p>
            </div>
          </div>
          <p className="text-sm text-text-secondary leading-relaxed mb-6">
            Perangkat ini belum dipasangkan sebagai terminal kasir resmi.
            Minta Owner login di perangkat ini terlebih dahulu, lalu buka menu{" "}
            <strong className="text-text-primary">Pengaturan</strong> dan klik{" "}
            <strong className="text-text-primary">Aktifkan Perangkat Ini</strong>.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-12 px-5 rounded-[10px] bg-terracotta text-surface font-semibold text-sm hover:bg-terracotta-hover transition-colors"
            >
              Login Owner untuk Aktivasi
            </Link>
            <button
              type="button"
              onClick={loadCashiers}
              className="inline-flex items-center justify-center min-h-12 px-5 rounded-[10px] bg-subtle text-text-primary border border-border-strong font-semibold text-sm hover:bg-border-subtle transition-colors"
            >
              Periksa Ulang
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-canvas p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-4xl bg-surface border border-border-subtle rounded-xl p-5 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Left: Cafe identity and cashier selection */}
        <section aria-label="Pilih nama kasir" className="flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-4 mb-5 border-b border-dashed border-border-subtle">
              <div className="w-11 h-11 rounded-lg bg-espresso text-surface flex items-center justify-center shrink-0">
                <Coffee size={24} weight="bold" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-text-primary">
                  {cafeName}
                </h1>
                <p className="font-mono text-xs text-text-secondary">
                  {deviceName ?? "Tablet Kasir"}
                </p>
              </div>
            </div>

            <h2 className="text-sm font-semibold text-text-secondary mb-3">
              Pilih Kasir yang Bertugas
            </h2>

            {cashiers.length === 0 ? (
              <div className="p-4 rounded-lg bg-canvas border border-border-subtle text-sm text-text-secondary">
                Belum ada akun kasir aktif. Owner atau Admin dapat menambahkan
                kasir di menu Staf &amp; PIN.
              </div>
            ) : (
              <div className="space-y-3">
                {cashiers.map((cashier) => {
                  const selected = cashier.id === selectedCashierId;
                  return (
                    <button
                      key={cashier.id}
                      type="button"
                      onClick={() => {
                        setSelectedCashierId(cashier.id);
                        setPin("");
                        setErrorMessage(null);
                      }}
                      className={`w-full min-h-[68px] px-4 py-3 rounded-lg border text-left flex items-center gap-3.5 transition-colors ${
                        selected
                          ? "bg-espresso text-surface border-espresso"
                          : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
                      }`}
                    >
                      <span
                        className={`w-11 h-11 rounded-lg font-display font-bold text-sm flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-terracotta text-surface"
                            : "bg-subtle text-text-primary"
                        }`}
                      >
                        {getInitials(cashier.full_name)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold text-base truncate">
                          {cashier.full_name}
                        </span>
                        <span
                          className={`block text-xs ${
                            selected ? "text-subtle" : "text-text-secondary"
                          }`}
                        >
                          Kasir / Barista Shift
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-border-subtle flex items-center justify-between text-xs text-text-secondary">
            <span>Owner / Admin ingin kelola menu?</span>
            <Link
              href="/login"
              className="font-semibold text-terracotta hover:text-terracotta-hover underline underline-offset-4"
            >
              Login Email
            </Link>
          </div>
        </section>

        {/* Right: PIN Dots & 68x68px Numeric Keypad */}
        <section aria-label="Masukkan PIN kasir" className="flex flex-col items-center justify-center">
          <p className="text-sm font-semibold text-text-primary mb-3">
            {selectedCashier
              ? `PIN untuk ${selectedCashier.full_name}`
              : "Pilih nama kasir di sebelah kiri"}
          </p>

          <div
            aria-label={`Panjang PIN dimasukkan ${pin.length} digit`}
            className="flex items-center justify-center gap-3 mb-4 min-h-8"
          >
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border transition-colors ${
                  idx < pin.length
                    ? "bg-espresso border-espresso"
                    : "bg-canvas border-border-strong"
                }`}
              />
            ))}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="w-full max-w-[244px] mb-4 p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-xs font-medium flex items-start gap-2"
            >
              <WarningCircle size={16} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {errorMessage}
                {lockSeconds > 0
                  ? ` (${Math.floor(lockSeconds / 60)}:${String(
                      lockSeconds % 60
                    ).padStart(2, "0")})`
                  : ""}
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            {KEYPAD_DIGITS.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={submitting || lockSeconds > 0 || !selectedCashierId}
                onClick={() => appendDigit(digit)}
                className="w-[68px] h-[68px] rounded-lg bg-canvas border border-border-strong font-display text-2xl font-bold text-text-primary tabular-nums hover:bg-subtle active:bg-border-subtle disabled:opacity-45 transition-colors"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              aria-label="Hapus digit PIN terakhir"
              disabled={submitting || pin.length === 0}
              onClick={removeLastDigit}
              className="w-[68px] h-[68px] rounded-lg bg-subtle border border-border-strong text-text-primary flex flex-col items-center justify-center text-xs font-semibold hover:bg-border-subtle disabled:opacity-45 transition-colors"
            >
              <Backspace size={22} weight="bold" aria-hidden="true" />
              <span>Hapus</span>
            </button>

            <button
              type="button"
              disabled={submitting || lockSeconds > 0 || !selectedCashierId}
              onClick={() => appendDigit("0")}
              className="w-[68px] h-[68px] rounded-lg bg-canvas border border-border-strong font-display text-2xl font-bold text-text-primary tabular-nums hover:bg-subtle active:bg-border-subtle disabled:opacity-45 transition-colors"
            >
              0
            </button>

            <button
              type="button"
              aria-label="Masuk dengan PIN"
              disabled={
                submitting ||
                lockSeconds > 0 ||
                !selectedCashierId ||
                pin.length < 4
              }
              onClick={handleLoginSubmit}
              className="w-[68px] h-[68px] rounded-lg bg-terracotta text-surface flex flex-col items-center justify-center text-xs font-semibold hover:bg-terracotta-hover disabled:opacity-45 transition-colors"
            >
              <Check size={22} weight="bold" aria-hidden="true" />
              <span>{submitting ? "..." : "Masuk"}</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
