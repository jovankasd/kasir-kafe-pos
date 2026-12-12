import type { ReportPeriod } from "./types";

const WIB_TIMEZONE = "Asia/Jakarta";

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? "-" : "";
  const absFormatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.abs(safe));
  return `${sign}Rp ${absFormatted}`;
}

export function formatWibTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "-";
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${formatted.replace(".", ":")} WIB`;
}

export function formatWibDate(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatWibDateTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "-";
  return `${formatWibDate(isoString)}, ${formatWibTime(isoString)}`;
}

export function formatElapsedMinutes(
  isoString: string,
  nowMs: number = Date.now()
): { minutes: number; label: string } {
  const createdMs = new Date(isoString).getTime();
  if (Number.isNaN(createdMs)) return { minutes: 0, label: "baru saja" };
  const diffMin = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  if (diffMin < 1) return { minutes: 0, label: "baru saja" };
  return { minutes: diffMin, label: `${diffMin} mnt lalu` };
}

export function getWibTodayString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    throw new Error(`Format tanggal tidak valid: ${ymd}. Gunakan YYYY-MM-DD.`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function wibMidnightToUtcIso(year: number, month: number, day: number): string {
  // WIB is fixed UTC+7 with no DST
  const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0) - 7 * 60 * 60 * 1000;
  return new Date(utcMs).toISOString();
}

export function getWibPeriodBounds(
  period: ReportPeriod,
  refDateYmd: string
): { startIso: string; endIso: string; label: string } {
  const { year, month, day } = parseYmd(refDateYmd);

  if (period === "day") {
    const startIso = wibMidnightToUtcIso(year, month, day);
    const next = new Date(Date.UTC(year, month - 1, day + 1));
    const endIso = wibMidnightToUtcIso(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate()
    );
    return { startIso, endIso, label: formatWibDate(startIso) };
  }

  if (period === "week") {
    const refUtc = new Date(Date.UTC(year, month - 1, day));
    const dow = refUtc.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(Date.UTC(year, month - 1, day + mondayOffset));
    const nextMonday = new Date(
      Date.UTC(
        monday.getUTCFullYear(),
        monday.getUTCMonth(),
        monday.getUTCDate() + 7
      )
    );
    const sunday = new Date(
      Date.UTC(
        monday.getUTCFullYear(),
        monday.getUTCMonth(),
        monday.getUTCDate() + 6
      )
    );
    const startIso = wibMidnightToUtcIso(
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate()
    );
    const endIso = wibMidnightToUtcIso(
      nextMonday.getUTCFullYear(),
      nextMonday.getUTCMonth() + 1,
      nextMonday.getUTCDate()
    );
    const sundayIso = wibMidnightToUtcIso(
      sunday.getUTCFullYear(),
      sunday.getUTCMonth() + 1,
      sunday.getUTCDate()
    );
    return {
      startIso,
      endIso,
      label: `${formatWibDate(startIso)} s/d ${formatWibDate(sundayIso)}`,
    };
  }

  if (period === "month") {
    const startIso = wibMidnightToUtcIso(year, month, 1);
    const nextMonth = new Date(Date.UTC(year, month, 1));
    const endIso = wibMidnightToUtcIso(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth() + 1,
      1
    );
    const monthLabel = new Intl.DateTimeFormat("id-ID", {
      timeZone: WIB_TIMEZONE,
      month: "long",
      year: "numeric",
    }).format(new Date(startIso));
    return { startIso, endIso, label: monthLabel };
  }

  const startIso = wibMidnightToUtcIso(year, 1, 1);
  const endIso = wibMidnightToUtcIso(year + 1, 1, 1);
  return { startIso, endIso, label: `Tahun ${year}` };
}

export const ISO_DAY_LABELS_ID: Record<number, string> = {
  1: "Sen",
  2: "Sel",
  3: "Rab",
  4: "Kam",
  5: "Jum",
  6: "Sab",
  7: "Min",
};

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
