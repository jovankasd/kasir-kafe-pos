"use client";

import { useEffect, useState } from "react";
import { CheckCircle, Clock } from "@phosphor-icons/react";
import { formatElapsedMinutes, formatWibTime } from "@/lib/format";
import type { OrderRecord } from "@/lib/types";

interface BrewQueuePaneProps {
  orders: OrderRecord[];
  onCompleteOrder: (orderId: string) => Promise<void>;
}

export function BrewQueuePane({
  orders,
  onCompleteOrder,
}: BrewQueuePaneProps) {
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  if (orders.length === 0) {
    return (
      <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
        <p className="font-display text-lg font-bold text-text-primary">
          Semua pesanan sudah selesai diseduh
        </p>
        <p className="text-sm text-text-secondary mt-1">
          Pesanan baru yang lunas akan muncul otomatis di sini agar tidak
          terlewat saat ramai.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {orders.map((order) => {
        const elapsed = formatElapsedMinutes(order.created_at, nowMs);
        const isDelayed = elapsed.minutes >= 10;

        return (
          <article
            key={order.id}
            className="bg-surface border border-border-subtle rounded-xl p-4 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-dashed border-border-subtle">
                <div>
                  <p className="font-mono text-xs font-medium text-text-primary">
                    {order.order_number}
                  </p>
                  <p className="font-mono text-xs text-text-secondary">
                    {formatWibTime(order.created_at)}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
                    isDelayed
                      ? "bg-warning-tint text-warning-text"
                      : "bg-subtle text-text-primary"
                  }`}
                >
                  <Clock size={14} weight="bold" aria-hidden="true" />
                  {elapsed.label}
                </span>
              </div>

              <ul className="space-y-2.5">
                {order.items.map((item) => (
                  <li key={item.id} className="text-sm">
                    <p className="font-bold text-text-primary">
                      {item.quantity}x {item.item_name_snapshot}
                    </p>
                    {item.modifiers_snapshot.length > 0 && (
                      <p className="text-xs font-semibold text-text-secondary pl-5">
                        {item.modifiers_snapshot
                          .map((m) => m.option_name)
                          .join(", ")}
                      </p>
                    )}
                    {item.notes && (
                      <p className="text-xs font-medium text-terracotta pl-5">
                        Catatan: {item.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled={completingId === order.id}
              onClick={async () => {
                setCompletingId(order.id);
                await onCompleteOrder(order.id);
                setCompletingId(null);
              }}
              className="w-full min-h-[52px] px-4 rounded-[10px] bg-success text-surface font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity"
            >
              <CheckCircle size={20} weight="bold" aria-hidden="true" />
              <span>
                {completingId === order.id
                  ? "Menyelesaikan..."
                  : "Selesai Diseduh"}
              </span>
            </button>
          </article>
        );
      })}
    </div>
  );
}
