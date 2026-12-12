"use client";

import { useCallback, useEffect, useState } from "react";
import { DesktopTower, Trash } from "@phosphor-icons/react";
import { formatWibDateTime } from "@/lib/format";

interface PosDeviceRow {
  id: string;
  device_name: string;
  is_active: boolean;
  last_seen_at: string;
  created_at: string;
  is_current_device: boolean;
}

export function OwnerSettingsClient() {
  const [devices, setDevices] = useState<PosDeviceRow[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState("Tablet Kasir Utama");
  const [activating, setActivating] = useState(false);

  const [purgeLoading, setPurgeLoading] = useState(true);
  const [eligibleCount, setEligibleCount] = useState<number>(0);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purging, setPurging] = useState(false);
  const [purgeMessage, setPurgeMessage] = useState<string | null>(null);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoadingDevices(true);
    setPurgeLoading(true);
    setDeviceError(null);
    setPurgeError(null);

    try {
      const [devRes, purgeRes] = await Promise.all([
        fetch("/api/auth/device", { cache: "no-store" }),
        fetch("/api/storage/purge-qris", { cache: "no-store" }),
      ]);

      const devData = await devRes.json();
      if (devRes.ok) {
        setDevices(devData.devices ?? []);
      } else {
        setDeviceError(devData.error ?? "Gagal memuat perangkat terdaftar.");
      }

      const purgeData = await purgeRes.json();
      if (purgeRes.ok) {
        setEligibleCount(purgeData.eligible_count ?? 0);
      } else {
        setPurgeError(purgeData.error ?? "Gagal memeriksa kapasitas foto QRIS.");
      }
    } catch {
      setDeviceError("Gagal terhubung ke server.");
    } finally {
      setLoadingDevices(false);
      setPurgeLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPurgeConfirmOpen(false);
    }
    if (purgeConfirmOpen) window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [purgeConfirmOpen]);

  async function handleActivateDevice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDeviceError(null);
    setActivating(true);
    try {
      const res = await fetch("/api/auth/device/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_name: deviceName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeviceError(data.error ?? "Gagal mengaktifkan perangkat.");
        setActivating(false);
        return;
      }
      await loadSettings();
    } catch {
      setDeviceError("Gagal menghubungi server.");
    } finally {
      setActivating(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    const res = await fetch("/api/auth/device/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: deviceId }),
    });
    if (res.ok) {
      await loadSettings();
    }
  }

  async function handleConfirmPurge() {
    setPurging(true);
    setPurgeError(null);
    setPurgeMessage(null);
    try {
      const res = await fetch("/api/storage/purge-qris", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setPurgeError(data.error ?? "Gagal membersihkan foto QRIS lama.");
        setPurging(false);
        return;
      }
      setPurgeMessage(data.message ?? "Pembersihan foto selesai.");
      setPurgeConfirmOpen(false);
      await loadSettings();
    } catch {
      setPurgeError("Gagal terhubung ke server.");
    } finally {
      setPurging(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-dashed border-border-subtle">
        <h1 className="font-display text-2xl font-bold text-text-primary">
          Pengaturan Perangkat &amp; Penyimpanan
        </h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Pasangkan tablet kasir resmi kafe dan kelola kapasitas penyimpanan
          foto bukti QRIS.
        </p>
      </div>

      {/* Section 1: Tablet Pairing */}
      <section
        aria-label="Aktivasi Perangkat Tablet Kasir"
        className="bg-surface border border-border-subtle rounded-xl p-6 space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-subtle text-espresso flex items-center justify-center shrink-0">
            <DesktopTower size={22} weight="bold" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-text-primary">
              Aktivasi Tablet Kasir (Layar PIN Cepat)
            </h2>
            <p className="text-sm text-text-secondary mt-0.5">
              Buka halaman ini dari browser Chrome di tablet Android kafe, lalu
              klik tombol di bawah agar kasir bisa masuk memakai PIN tanpa
              mengetik email.
            </p>
          </div>
        </div>

        {deviceError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
          >
            {deviceError}
          </div>
        )}

        <form
          onSubmit={handleActivateDevice}
          className="flex flex-col sm:flex-row gap-3 sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="device-name-input"
              className="block text-xs font-semibold text-text-primary mb-1"
            >
              Label Perangkat Tablet
            </label>
            <input
              id="device-name-input"
              type="text"
              required
              minLength={2}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              className="w-full min-h-11 px-3 rounded-lg bg-canvas border border-border-strong text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={activating}
            className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50 shrink-0"
          >
            {activating ? "Mengaktifkan..." : "Aktifkan Perangkat Ini"}
          </button>
        </form>

        <div>
          <h3 className="text-xs font-bold text-text-secondary uppercase mb-2">
            Daftar Perangkat Terdaftar
          </h3>
          {loadingDevices ? (
            <p className="text-sm text-text-secondary">
              Memuat daftar perangkat...
            </p>
          ) : devices.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Belum ada tablet kasir yang dipasangkan.
            </p>
          ) : (
            <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg">
              {devices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-text-primary">
                        {dev.device_name}
                      </span>
                      {dev.is_current_device && (
                        <span className="px-2 py-0.5 rounded bg-success-tint text-success-text text-xs font-semibold">
                          Browser Ini
                        </span>
                      )}
                      {!dev.is_active && (
                        <span className="px-2 py-0.5 rounded bg-danger-tint text-danger-text text-xs font-semibold">
                          Dicabut
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-text-secondary mt-0.5">
                      Aktif terakhir: {formatWibDateTime(dev.last_seen_at)}
                    </p>
                  </div>

                  {dev.is_active && (
                    <button
                      type="button"
                      onClick={() => handleRevokeDevice(dev.id)}
                      className="min-h-10 px-3 rounded-lg border border-danger text-danger-text text-xs font-semibold hover:bg-danger-tint"
                    >
                      Cabut Akses
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: QRIS Storage Retention Cleanup */}
      <section
        aria-label="Pembersihan Foto Bukti QRIS Lama"
        className="bg-surface border border-border-subtle rounded-xl p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-warning-tint text-warning-text flex items-center justify-center shrink-0">
            <Trash size={22} weight="bold" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-text-primary">
              Bersihkan Foto Bukti QRIS (&gt; 6 Bulan)
            </h2>
            <p className="text-sm text-text-secondary mt-0.5">
              Menghapus berkas foto bukti transfer QRIS yang berusia lebih dari
              180 hari untuk menjaga ruang penyimpanan cloud tetap hemat. Seluruh
              angka omzet dan riwayat transaksi tetap tersimpan utuh.
            </p>
          </div>
        </div>

        {purgeMessage && (
          <div className="p-3 rounded-lg bg-success-tint border border-success text-success-text text-sm font-medium">
            {purgeMessage}
          </div>
        )}

        {purgeError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
          >
            {purgeError}
          </div>
        )}

        <div className="p-4 rounded-lg bg-canvas border border-border-subtle flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-text-secondary">
              Foto QRIS berusia lebih dari 180 hari saat ini
            </p>
            <p className="font-display text-xl font-bold text-text-primary tabular-nums mt-0.5">
              {purgeLoading
                ? "Menghitung berkas..."
                : `${eligibleCount} foto siap dibersihkan`}
            </p>
          </div>

          <button
            type="button"
            disabled={purgeLoading || eligibleCount === 0}
            onClick={() => setPurgeConfirmOpen(true)}
            className="min-h-11 px-4 rounded-[10px] bg-danger text-surface text-sm font-semibold disabled:opacity-45"
          >
            Bersihkan Foto &gt; 6 Bulan
          </button>
        </div>
      </section>

      {purgeConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Pembersihan Foto QRIS"
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
          onClick={() => setPurgeConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface border border-border-subtle rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-text-primary">
              Konfirmasi Hapus {eligibleCount} Foto Lama
            </h2>
            <p className="text-sm text-text-secondary">
              Berkas gambar bukti transfer QRIS yang berusia lebih dari 6 bulan
              akan dihapus permanen dari penyimpanan. Catatan angka penjualan
              Rupiah tidak akan berubah.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={purging}
                onClick={() => setPurgeConfirmOpen(false)}
                className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={handleConfirmPurge}
                className="min-h-11 px-4 rounded-[10px] bg-danger text-surface text-sm font-semibold"
              >
                {purging ? "Membersihkan..." : "Ya, Bersihkan Sekarang"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
