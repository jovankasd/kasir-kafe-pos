"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartBar,
  ClockCounterClockwise,
  Coffee,
  CurrencyCircleDollar,
  GearSix,
  List,
  Receipt,
  SignOut,
  SlidersHorizontal,
  Storefront,
  Users,
  X,
} from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/types";

interface OwnerAdminShellProps {
  role: UserRole;
  fullName: string;
  children: React.ReactNode;
}

export function OwnerAdminShell({
  role,
  fullName,
  children,
}: OwnerAdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [manageDrawerOpen, setManageDrawerOpen] = useState(false);

  const cafeName =
    process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Apartemen POS";

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setManageDrawerOpen(false);
    }
    if (manageDrawerOpen) {
      window.addEventListener("keydown", handleKey);
    }
    return () => window.removeEventListener("keydown", handleKey);
  }, [manageDrawerOpen]);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const reportLinks =
    role === "owner"
      ? [
          { href: "/owner", label: "Ringkasan", icon: CurrencyCircleDollar },
          { href: "/owner/analytics", label: "Analisis", icon: ChartBar },
          { href: "/owner/transactions", label: "Transaksi", icon: Receipt },
          { href: "/owner/shifts", label: "Shift", icon: ClockCounterClockwise },
        ]
      : [];

  const manageLinks = [
    { href: "/admin/menu", label: "Menu & Kategori", icon: Coffee },
    { href: "/admin/variants", label: "Grup Varian", icon: SlidersHorizontal },
    { href: "/admin/staff", label: "Staf & PIN", icon: Users },
    ...(role === "owner"
      ? [{ href: "/owner/settings", label: "Pengaturan", icon: GearSix }]
      : []),
  ];

  const isActive = (href: string) => {
    if (href === "/owner") return pathname === "/owner";
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-dvh bg-canvas flex flex-col md:flex-row">
      {/* Desktop / Tablet Side Rail (220px) */}
      <aside className="hidden md:flex md:w-[220px] md:shrink-0 md:flex-col md:justify-between bg-surface border-r border-border-subtle p-4">
        <div>
          <div className="pb-4 mb-4 border-b border-dashed border-border-subtle">
            <p className="font-display font-bold text-base text-text-primary truncate">
              {cafeName}
            </p>
            <p className="text-xs text-text-secondary mt-0.5 truncate">
              {fullName} ({role === "owner" ? "Owner" : "Admin"})
            </p>
          </div>

          <nav aria-label="Navigasi utama panel" className="space-y-5">
            {reportLinks.length > 0 && (
              <div>
                <p className="px-2.5 mb-1.5 text-xs font-semibold text-text-muted">
                  Laporan &amp; Analisis
                </p>
                <ul className="space-y-1">
                  {reportLinks.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`min-h-11 px-3 rounded-lg flex items-center gap-2.5 text-sm transition-colors ${
                            active
                              ? "bg-subtle font-bold text-text-primary border border-border-subtle"
                              : "font-medium text-text-secondary hover:bg-canvas hover:text-text-primary"
                          }`}
                        >
                          <Icon
                            size={18}
                            weight={active ? "bold" : "regular"}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div>
              <p className="px-2.5 mb-1.5 text-xs font-semibold text-text-muted">
                Pengaturan Kafe
              </p>
              <ul className="space-y-1">
                {manageLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`min-h-11 px-3 rounded-lg flex items-center gap-2.5 text-sm transition-colors ${
                          active
                            ? "bg-subtle font-bold text-text-primary border border-border-subtle"
                            : "font-medium text-text-secondary hover:bg-canvas hover:text-text-primary"
                        }`}
                      >
                        <Icon
                          size={18}
                          weight={active ? "bold" : "regular"}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </nav>
        </div>

        <div className="pt-4 border-t border-border-subtle space-y-2">
          <Link
            href="/pos"
            className="w-full min-h-11 px-3 rounded-lg bg-espresso text-surface text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition-opacity"
          >
            <Storefront size={18} weight="bold" aria-hidden="true" />
            <span>Buka Layar Kasir</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-11 px-3 rounded-lg bg-canvas border border-border-strong text-text-primary text-sm font-semibold flex items-center gap-2 hover:bg-subtle transition-colors"
          >
            <SignOut size={18} weight="regular" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden bg-surface border-b border-border-subtle px-4 h-14 flex items-center justify-between sticky top-0 z-20">
        <div className="min-w-0">
          <p className="font-display font-bold text-base text-text-primary truncate">
            {cafeName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/pos"
            className="min-h-10 px-3 rounded-lg bg-espresso text-surface text-xs font-semibold flex items-center gap-1.5"
          >
            <Storefront size={16} weight="bold" aria-hidden="true" />
            <span>Kasir</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar dari akun"
            className="min-h-10 min-w-10 px-2.5 rounded-lg border border-border-strong bg-canvas text-text-primary flex items-center justify-center"
          >
            <SignOut size={18} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        <div className="max-w-5xl mx-auto p-4 sm:p-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation (56px, 5 tabs Owner / 3 tabs Admin) */}
      <nav
        aria-label="Navigasi bawah seluler"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-surface border-t border-border-subtle z-30 flex items-stretch"
      >
        {role === "owner" ? (
          <>
            {reportLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                    active
                      ? "bg-subtle text-text-primary font-bold"
                      : "text-text-secondary font-medium"
                  }`}
                >
                  <Icon
                    size={20}
                    weight={active ? "bold" : "regular"}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setManageDrawerOpen(true)}
              aria-expanded={manageDrawerOpen}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                pathname.startsWith("/admin") || pathname === "/owner/settings"
                  ? "bg-subtle text-text-primary font-bold"
                  : "text-text-secondary font-medium"
              }`}
            >
              <List size={20} weight="regular" aria-hidden="true" />
              <span>Kelola</span>
            </button>
          </>
        ) : (
          manageLinks.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                  active
                    ? "bg-subtle text-text-primary font-bold"
                    : "text-text-secondary font-medium"
                }`}
              >
                <Icon
                  size={20}
                  weight={active ? "bold" : "regular"}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })
        )}
      </nav>

      {/* Mobile "Kelola" Sheet */}
      {manageDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Kelola Kafe"
          className="md:hidden fixed inset-0 z-50 flex items-end bg-text-primary/45"
          onClick={() => setManageDrawerOpen(false)}
        >
          <div
            className="w-full bg-surface rounded-t-xl border-t border-border-subtle p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border-subtle">
              <h2 className="font-display text-lg font-bold text-text-primary">
                Pengaturan Kafe
              </h2>
              <button
                type="button"
                aria-label="Tutup menu kelola"
                onClick={() => setManageDrawerOpen(false)}
                className="w-11 h-11 rounded-lg bg-subtle text-text-primary flex items-center justify-center"
              >
                <X size={20} weight="bold" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2">
              {manageLinks.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setManageDrawerOpen(false)}
                    className={`min-h-12 px-4 rounded-lg border flex items-center gap-3 text-sm ${
                      active
                        ? "bg-subtle border-border-strong font-bold text-text-primary"
                        : "bg-canvas border-border-subtle font-medium text-text-primary"
                    }`}
                  >
                    <Icon size={20} weight="regular" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
