import { createHash, createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export const POS_DEVICE_COOKIE = "pos_device_token";

export function generateRawDeviceToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashDeviceToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function getDeviceTokenHashFromCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(POS_DEVICE_COOKIE)?.value;
  if (!raw || raw.length < 16) return null;
  return hashDeviceToken(raw);
}

/**
 * Derives a deterministic, high-entropy Supabase Auth password for managed
 * cashier accounts so cashiers never type long passwords on the tablet.
 */
export function deriveCashierAuthPassword(cashierId: string): string {
  const secret = process.env.PIN_AUTH_SECRET?.trim();
  if (!secret || secret.length < 16 || secret.includes("replace-with")) {
    throw new Error(
      "PIN_AUTH_SECRET belum dikonfigurasi dengan aman di .env.local (minimal 16 karakter)."
    );
  }
  return createHmac("sha256", secret)
    .update(`cashier-auth:${cashierId}`)
    .digest("hex");
}

export function buildCashierEmail(cashierId: string): string {
  return `kasir.${cashierId}@pos.local`;
}
