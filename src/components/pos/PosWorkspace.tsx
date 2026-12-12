"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  Coffee,
  ListChecks,
  Lock,
  MagnifyingGlass,
  Minus,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
  Trash,
  Wallet,
  X,
} from "@phosphor-icons/react";
import {
  buildCartKey,
  computeCartCupCount,
  computeCartLineTotal,
  computeCartTotal,
} from "@/lib/calculations";
import { formatRupiah } from "@/lib/format";
import type { PosBootstrapData } from "@/lib/server-loaders";
import type {
  CartItem,
  CartModifierSelection,
  CashExpenseRecord,
  Category,
  MenuItem,
  OrderRecord,
  Profile,
  ShiftRecord,
} from "@/lib/types";
import { BrewQueuePane } from "./BrewQueuePane";
import { CheckoutModal } from "./CheckoutModal";
import { ModifierSheet } from "./ModifierSheet";
import { OpenShiftGate } from "./OpenShiftGate";
import {
  CloseShiftModal,
  ExpenseModal,
  ShiftOrdersModal,
  StockToggleModal,
} from "./ShiftModals";

interface PosWorkspaceProps {
  initialData?: PosBootstrapData | null;
  initialError?: string | null;
}

export function PosWorkspace({
  initialData = null,
  initialError = null,
}: PosWorkspaceProps = {}) {
  const router = useRouter();
  const [loading, setLoading] = useState(!initialData && !initialError);
  const [error, setError] = useState<string | null>(initialError);

  const [profile, setProfile] = useState<Profile | null>(
    initialData?.profile ?? null
  );
  const [openShift, setOpenShift] = useState<ShiftRecord | null>(
    initialData?.open_shift ?? null
  );
  const [categories, setCategories] = useState<Category[]>(
    initialData?.categories ?? []
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(
    initialData?.menu_items ?? []
  );
  const [queuedOrders, setQueuedOrders] = useState<OrderRecord[]>(
    initialData?.queued_orders ?? []
  );
  const [shiftOrders, setShiftOrders] = useState<OrderRecord[]>(
    initialData?.shift_orders ?? []
  );
  const [shiftExpenses, setShiftExpenses] = useState<CashExpenseRecord[]>(
    initialData?.shift_expenses ?? []
  );

  const [activeTab, setActiveTab] = useState<"catalog" | "queue">("catalog");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [modifierTarget, setModifierTarget] = useState<{
    menuItem: MenuItem;
    editingCartKey?: string;
    initialOptionIds?: string[];
    initialQuantity?: number;
    initialNotes?: string;
  } | null>(null);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [closeShiftOpen, setCloseShiftOpen] = useState(false);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [lastOrderBanner, setLastOrderBanner] = useState<OrderRecord | null>(
    null
  );

  const cafeName =
    process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Apartemen POS";

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pos/bootstrap", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat data kasir.");
        setLoading(false);
        return;
      }
      setProfile(data.profile ?? null);
      setOpenShift(data.open_shift ?? null);
      setCategories(data.categories ?? []);
      setMenuItems(data.menu_items ?? []);
      setQueuedOrders(data.queued_orders ?? []);
      setShiftOrders(data.shift_orders ?? []);
      setShiftExpenses(data.shift_expenses ?? []);
    } catch {
      setError("Gagal terhubung ke server. Periksa Wi-Fi kafe lalu muat ulang.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialData || initialError) return;
    loadBootstrap();
  }, [initialData, initialError, loadBootstrap]);

  async function handleSwitchCashierPin() {
    await fetch("/api/auth/pin-logout", { method: "POST" });
    router.push("/pos/pin");
    router.refresh();
  }

  function addItemToCart(
    menuItem: MenuItem,
    modifiers: CartModifierSelection[],
    quantity: number,
    notes: string,
    replacingKey?: string
  ) {
    const newKey = buildCartKey(menuItem.id, modifiers, notes);
    setCart((prev) => {
      const filtered = replacingKey
        ? prev.filter((c) => c.cartKey !== replacingKey)
        : prev;
      const existing = filtered.find((c) => c.cartKey === newKey);
      if (existing) {
        return filtered.map((c) =>
          c.cartKey === newKey
            ? { ...c, quantity: c.quantity + quantity }
            : c
        );
      }
      return [
        ...filtered,
        {
          cartKey: newKey,
          menu_item_id: menuItem.id,
          item_name: menuItem.name,
          unit_base_price: menuItem.base_price,
          modifiers,
          quantity,
          notes,
        },
      ];
    });
  }

  function handleMenuTileTap(item: MenuItem) {
    if (!item.is_available) return;
    if (item.modifier_groups.length === 0) {
      addItemToCart(item, [], 1, "");
      return;
    }
    setModifierTarget({ menuItem: item });
  }

  function handleUpdateCartQty(cartKey: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  }

  async function handleCompleteBrew(orderId: string) {
    const prevQueued = queuedOrders;
    const prevOrders = shiftOrders;
    // Optimistic update: barista sees immediate completion
    setQueuedOrders((prev) => prev.filter((o) => o.id !== orderId));
    setShiftOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, fulfillment_status: "completed" } : o
      )
    );
    const res = await fetch(`/api/orders/${orderId}/complete`, {
      method: "PATCH",
    });
    if (!res.ok) {
      setQueuedOrders(prevQueued);
      setShiftOrders(prevOrders);
    }
  }

  async function handleToggleStock(item: MenuItem) {
    const nextAvail = !item.is_available;
    setMenuItems((prev) =>
      prev.map((m) =>
        m.id === item.id ? { ...m, is_available: nextAvail } : m
      )
    );
    const res = await fetch(`/api/admin/menu/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: nextAvail }),
    });
    if (!res.ok) {
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: item.is_available } : m
        )
      );
    }
  }

  if (loading) {
    return (
      <main className="min-h-dvh bg-canvas p-6 flex items-center justify-center">
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center max-w-md w-full">
          <p className="font-semibold text-text-primary">
            Memeriksa status shift dan memuat menu kafe...
          </p>
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="min-h-dvh bg-canvas p-6 flex items-center justify-center">
        <div
          role="alert"
          className="bg-surface border border-danger rounded-xl p-6 max-w-md w-full"
        >
          <p className="text-sm font-semibold text-danger-text">
            {error ?? "Tidak dapat memverifikasi sesi kasir."}
          </p>
          <button
            type="button"
            onClick={loadBootstrap}
            className="mt-4 min-h-11 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      </main>
    );
  }

  if (!openShift) {
    return (
      <OpenShiftGate
        profile={profile}
        onShiftOpened={(shift) => setOpenShift(shift)}
        onSwitchCashier={handleSwitchCashierPin}
      />
    );
  }

  const cartTotal = computeCartTotal(cart);
  const cartCupCount = computeCartCupCount(cart);

  const filteredMenu = menuItems.filter((item) => {
    const matchesSearch =
      searchQuery.trim().length === 0 ||
      item.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (selectedCategory === "all") return true;
    if (selectedCategory === "pinned") return item.is_pinned;
    return item.category_id === selectedCategory;
  });

  const cartPanel = (
    <div className="h-full flex flex-col bg-surface border border-border-subtle rounded-xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-dashed border-border-subtle flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-text-primary">
            PESANAN AKTIF
          </h2>
          <p className="text-xs text-text-secondary tabular-nums">
            {cartCupCount} item di keranjang
          </p>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => setCart([])}
            className="min-h-10 px-3 rounded-lg border border-border-strong text-xs font-semibold text-danger-text hover:bg-danger-tint flex items-center gap-1"
          >
            <Trash size={14} aria-hidden="true" />
            <span>Kosongkan</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 px-3">
            <p className="text-sm font-semibold text-text-primary">
              Keranjang masih kosong
            </p>
            <p className="text-xs text-text-secondary mt-1">
              Ketuk menu di sebelah kiri untuk memulai pesanan baru.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {cart.map((item) => {
              const lineTotal = computeCartLineTotal(item);
              const sourceMenu = menuItems.find(
                (m) => m.id === item.menu_item_id
              );

              return (
                <li key={item.cartKey} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      disabled={!sourceMenu || sourceMenu.modifier_groups.length === 0}
                      onClick={() => {
                        if (sourceMenu && sourceMenu.modifier_groups.length > 0) {
                          setModifierTarget({
                            menuItem: sourceMenu,
                            editingCartKey: item.cartKey,
                            initialOptionIds: item.modifiers.map(
                              (m) => m.option_id
                            ),
                            initialQuantity: item.quantity,
                            initialNotes: item.notes,
                          });
                        }
                      }}
                      className="text-left flex-1 min-w-0 disabled:cursor-default"
                    >
                      <p className="font-semibold text-sm text-text-primary leading-snug">
                        {item.item_name}
                      </p>
                      {item.modifiers.length > 0 && (
                        <p className="text-xs text-text-secondary mt-0.5">
                          {item.modifiers.map((m) => m.option_name).join(", ")}
                        </p>
                      )}
                      {item.notes && (
                        <p className="text-xs text-terracotta mt-0.5">
                          Catatan: {item.notes}
                        </p>
                      )}
                    </button>

                    <span className="font-bold text-sm text-text-primary tabular-nums shrink-0">
                      {formatRupiah(lineTotal)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Kurangi ${item.item_name}`}
                      onClick={() => handleUpdateCartQty(item.cartKey, -1)}
                      className="w-11 h-11 rounded-lg bg-canvas border border-border-strong text-text-primary flex items-center justify-center hover:bg-subtle"
                    >
                      <Minus size={16} weight="bold" aria-hidden="true" />
                    </button>
                    <span className="w-8 text-center font-bold text-sm tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Tambah ${item.item_name}`}
                      onClick={() => handleUpdateCartQty(item.cartKey, 1)}
                      className="w-11 h-11 rounded-lg bg-canvas border border-border-strong text-text-primary flex items-center justify-center hover:bg-subtle"
                    >
                      <Plus size={16} weight="bold" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Sticky Total & Pay Footer */}
      <div className="p-4 bg-surface border-t border-dashed border-border-subtle shadow-[0_-2px_8px_rgba(31,25,22,0.08)]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-text-secondary">
            Total ({cartCupCount} item)
          </span>
          <span className="font-display text-2xl font-bold text-text-primary tabular-nums">
            {formatRupiah(cartTotal)}
          </span>
        </div>

        <button
          type="button"
          disabled={cart.length === 0}
          onClick={() => {
            setMobileCartOpen(false);
            setCheckoutOpen(true);
          }}
          className="w-full min-h-[60px] px-5 rounded-[10px] bg-terracotta text-surface font-bold text-base tabular-nums hover:bg-terracotta-hover disabled:opacity-45 transition-colors"
        >
          Bayar {formatRupiah(cartTotal)}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:h-dvh bg-canvas flex flex-col lg:overflow-hidden">
      {/* 56px Top Bar */}
      <header className="min-h-14 bg-surface border-b border-border-subtle px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 pr-2 border-r border-border-subtle">
            <Coffee size={20} weight="bold" className="text-espresso" aria-hidden="true" />
            <span className="font-display font-bold text-sm sm:text-base text-text-primary hidden sm:inline">
              {cafeName}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`min-h-10 px-3.5 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === "catalog"
                ? "bg-espresso text-surface"
                : "bg-canvas text-text-primary border border-border-subtle hover:bg-subtle"
            }`}
          >
            Katalog
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={`min-h-10 px-3.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === "queue"
                ? "bg-espresso text-surface"
                : "bg-canvas text-text-primary border border-border-subtle hover:bg-subtle"
            }`}
          >
            <ListChecks size={18} weight="bold" aria-hidden="true" />
            <span>Antrean Seduhan</span>
            <span
              className={`px-1.5 py-0.5 rounded text-xs font-bold tabular-nums ${
                queuedOrders.length > 0
                  ? "bg-warning-tint text-warning-text"
                  : "bg-subtle text-text-primary"
              }`}
            >
              {queuedOrders.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden xl:inline-block px-2.5 py-1 rounded-md bg-subtle text-xs font-semibold text-text-primary">
            Shift: {profile.full_name}
          </span>

          <button
            type="button"
            onClick={() => setStockModalOpen(true)}
            className="min-h-10 px-3 rounded-lg bg-canvas border border-border-strong text-xs font-semibold text-text-primary flex items-center gap-1.5 hover:bg-subtle"
          >
            <Package size={16} aria-hidden="true" />
            <span>Stok Menu</span>
          </button>

          <button
            type="button"
            onClick={() => setExpenseModalOpen(true)}
            className="min-h-10 px-3 rounded-lg bg-canvas border border-border-strong text-xs font-semibold text-text-primary flex items-center gap-1.5 hover:bg-subtle"
          >
            <Wallet size={16} aria-hidden="true" />
            <span>Kas Keluar</span>
          </button>

          <button
            type="button"
            onClick={() => setOrdersModalOpen(true)}
            className="min-h-10 px-3 rounded-lg bg-canvas border border-border-strong text-xs font-semibold text-text-primary flex items-center gap-1.5 hover:bg-subtle"
          >
            <Receipt size={16} aria-hidden="true" />
            <span>Riwayat Shift</span>
          </button>

          <button
            type="button"
            onClick={() => setCloseShiftOpen(true)}
            className="min-h-10 px-3 rounded-lg bg-espresso text-surface text-xs font-semibold flex items-center gap-1.5"
          >
            <Lock size={16} weight="bold" aria-hidden="true" />
            <span>Tutup Shift</span>
          </button>

          {(profile.role === "owner" || profile.role === "admin") && (
            <Link
              href={profile.role === "owner" ? "/owner" : "/admin/menu"}
              className="min-h-10 px-3 rounded-lg bg-subtle border border-border-strong text-xs font-semibold text-text-primary flex items-center"
            >
              Panel {profile.role === "owner" ? "Owner" : "Admin"}
            </Link>
          )}
        </div>
      </header>

      {/* Post-checkout confirmation banner */}
      {lastOrderBanner && (
        <div className="bg-success-tint border-b border-success px-4 py-2.5 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-success-text flex items-center gap-2">
            <CheckCircle size={18} weight="bold" aria-hidden="true" />
            <span>
              Transaksi{" "}
              <span className="font-mono">{lastOrderBanner.order_number}</span>{" "}
              berhasil ({formatRupiah(lastOrderBanner.total_amount)}).
              {lastOrderBanner.payment_method === "cash" &&
              lastOrderBanner.change_amount !== null
                ? ` Kembalian: ${formatRupiah(lastOrderBanner.change_amount)}.`
                : " Bukti QRIS tersimpan."}
            </span>
          </p>
          <button
            type="button"
            aria-label="Tutup pemberitahuan"
            onClick={() => setLastOrderBanner(null)}
            className="text-success-text font-bold text-xs px-2 py-1"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Split-Screen Area */}
      <main className="flex-1 min-h-0 p-3 sm:p-4 pb-24 lg:pb-4 flex flex-col lg:flex-row gap-4">
        {/* Left Zone: Catalog or Brew Queue (62%) */}
        <section
          aria-label={activeTab === "catalog" ? "Katalog Menu" : "Antrean Seduhan"}
          className="flex-1 lg:w-[62%] lg:flex-none min-h-0 flex flex-col"
        >
          {activeTab === "queue" ? (
            <div className="flex-1 overflow-y-auto pr-1">
              <BrewQueuePane
                orders={queuedOrders}
                onCompleteOrder={handleCompleteBrew}
              />
            </div>
          ) : (
            <>
              {/* Persistent Category Bar & Separate Transient Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 shrink-0">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("all")}
                    className={`min-h-11 px-3.5 rounded-lg text-sm font-semibold border ${
                      selectedCategory === "all"
                        ? "bg-espresso text-surface border-espresso"
                        : "bg-surface text-text-primary border-border-subtle hover:bg-subtle"
                    }`}
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("pinned")}
                    className={`min-h-11 px-3.5 rounded-lg text-sm font-semibold border ${
                      selectedCategory === "pinned"
                        ? "bg-espresso text-surface border-espresso"
                        : "bg-surface text-text-primary border-border-subtle hover:bg-subtle"
                    }`}
                  >
                    Terlaris
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`min-h-11 px-3.5 rounded-lg text-sm font-semibold border ${
                        selectedCategory === cat.id
                          ? "bg-espresso text-surface border-espresso"
                          : "bg-surface text-text-primary border-border-subtle hover:bg-subtle"
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-56 shrink-0">
                  <label htmlFor="pos-search-input" className="sr-only">
                    Cari menu cepat
                  </label>
                  <MagnifyingGlass
                    size={16}
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                  />
                  <input
                    id="pos-search-input"
                    type="text"
                    placeholder="Cari menu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full min-h-11 pl-9 pr-8 rounded-lg bg-surface border border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded flex items-center justify-center text-text-secondary"
                    >
                      <X size={14} weight="bold" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Menu Grid (>=96px height, 12px gap) */}
              <div className="flex-1 overflow-y-auto pr-1">
                {filteredMenu.length === 0 ? (
                  <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
                    <p className="font-semibold text-base text-text-primary">
                      Menu tidak ditemukan di kategori ini
                    </p>
                    <p className="text-sm text-text-secondary mt-1 mb-4">
                      Tambahkan menu lewat panel Admin atau tampilkan semua
                      kategori.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory("all");
                        setSearchQuery("");
                      }}
                      className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
                    >
                      Lihat Semua Menu
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredMenu.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!item.is_available}
                        onClick={() => handleMenuTileTap(item)}
                        className={`min-h-[104px] p-3.5 rounded-lg border text-left flex flex-col justify-between gap-2 transition-colors ${
                          item.is_available
                            ? "bg-surface border-border-subtle hover:border-espresso active:bg-subtle"
                            : "bg-surface border-border-subtle opacity-55"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="font-semibold text-[15px] leading-snug text-text-primary line-clamp-2">
                              {item.name}
                            </span>
                            {!item.is_available && (
                              <span className="px-1.5 py-0.5 rounded bg-danger-tint text-danger-text text-[10px] font-bold shrink-0">
                                HABIS
                              </span>
                            )}
                          </div>
                          {item.modifier_groups.length > 0 && (
                            <span className="block text-[11px] text-text-secondary mt-1">
                              {item.modifier_groups.length} pilihan varian
                            </span>
                          )}
                        </div>

                        <span className="font-bold text-base text-text-primary tabular-nums">
                          {formatRupiah(item.base_price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* Right Zone: Cart Ticket Desktop/Tablet Landscape (38%) */}
        <aside
          aria-label="Keranjang Pesanan Aktif"
          className="hidden lg:block lg:w-[38%] min-h-0"
        >
          {cartPanel}
        </aside>
      </main>

      {/* Narrow Screen Bottom Cart Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-border-subtle p-3 z-30">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="w-full min-h-12 px-4 rounded-[10px] bg-terracotta text-surface font-bold text-sm flex items-center justify-between tabular-nums"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag size={18} weight="bold" aria-hidden="true" />
            <span>Lihat Keranjang ({cartCupCount} item)</span>
          </span>
          <span>{formatRupiah(cartTotal)}</span>
        </button>
      </div>

      {/* Narrow Screen Cart Sheet */}
      {mobileCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keranjang Pesanan"
          className="lg:hidden fixed inset-0 z-50 bg-text-primary/45 p-3 flex items-end"
          onClick={() => setMobileCartOpen(false)}
        >
          <div
            className="w-full h-[80dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {cartPanel}
          </div>
        </div>
      )}

      {/* Modifier Sheet */}
      {modifierTarget && (
        <ModifierSheet
          menuItem={modifierTarget.menuItem}
          initialOptionIds={modifierTarget.initialOptionIds}
          initialQuantity={modifierTarget.initialQuantity}
          initialNotes={modifierTarget.initialNotes}
          submitLabel={
            modifierTarget.editingCartKey
              ? "Perbarui Pesanan"
              : "Tambah ke Pesanan"
          }
          onClose={() => setModifierTarget(null)}
          onConfirm={({ modifiers, quantity, notes }) => {
            addItemToCart(
              modifierTarget.menuItem,
              modifiers,
              quantity,
              notes,
              modifierTarget.editingCartKey
            );
            setModifierTarget(null);
          }}
        />
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <CheckoutModal
          shiftId={openShift.id}
          items={cart}
          totalAmount={cartTotal}
          onClose={() => setCheckoutOpen(false)}
          onSuccess={(order) => {
            setCheckoutOpen(false);
            setCart([]);
            setLastOrderBanner(order);
            setShiftOrders((prev) => [order, ...prev]);
            setQueuedOrders((prev) => [...prev, order]);
          }}
        />
      )}

      {expenseModalOpen && (
        <ExpenseModal
          shiftId={openShift.id}
          onClose={() => setExpenseModalOpen(false)}
          onAdded={(exp) => {
            setShiftExpenses((prev) => [exp, ...prev]);
            setExpenseModalOpen(false);
          }}
        />
      )}

      {ordersModalOpen && (
        <ShiftOrdersModal
          orders={shiftOrders}
          onClose={() => setOrdersModalOpen(false)}
          onVoided={(updated) => {
            setShiftOrders((prev) =>
              prev.map((o) => (o.id === updated.id ? updated : o))
            );
            setQueuedOrders((prev) =>
              prev.filter((o) => o.id !== updated.id)
            );
          }}
        />
      )}

      {closeShiftOpen && (
        <CloseShiftModal
          shift={openShift}
          orders={shiftOrders}
          expenses={shiftExpenses}
          onClose={() => setCloseShiftOpen(false)}
          onClosed={handleSwitchCashierPin}
        />
      )}

      {stockModalOpen && (
        <StockToggleModal
          menuItems={menuItems}
          onToggle={handleToggleStock}
          onClose={() => setStockModalOpen(false)}
        />
      )}
    </div>
  );
}
