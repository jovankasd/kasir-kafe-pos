import type { createClient } from "@/lib/supabase/server";
import { getWibPeriodBounds } from "@/lib/format";
import type {
  CashExpenseRecord,
  Category,
  MenuItem,
  ModifierGroup,
  OrderRecord,
  OwnerAnalyticsDTO,
  OwnerSummaryDTO,
  Profile,
  ReportPeriod,
  ShiftRecord,
} from "@/lib/types";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

export interface PosBootstrapData {
  profile: Profile;
  open_shift: ShiftRecord | null;
  categories: Category[];
  menu_items: MenuItem[];
  queued_orders: OrderRecord[];
  shift_orders: OrderRecord[];
  shift_expenses: CashExpenseRecord[];
}

export interface VoidLogPreview {
  id: string;
  order_number: string;
  payment_method: string;
  total_amount: number;
  void_reason: string;
  voided_at: string;
  voided_by_name: string;
}

export interface VarianceShiftPreview {
  id: string;
  cashier_name: string;
  expected_cash: number;
  actual_cash: number;
  cash_variance: number;
  notes: string | null;
  closed_at: string;
}

export interface OwnerSummaryPayload {
  period: ReportPeriod;
  ref_date: string;
  period_label: string;
  summary: OwnerSummaryDTO;
  analytics_preview: OwnerAnalyticsDTO | null;
  void_logs: VoidLogPreview[];
  variance_shifts: VarianceShiftPreview[];
}

export interface OwnerAnalyticsPayload {
  period: ReportPeriod;
  ref_date: string;
  period_label: string;
  analytics: OwnerAnalyticsDTO;
}

export interface ShiftWithExpenses extends ShiftRecord {
  expenses: CashExpenseRecord[];
}

export interface AdminMenuPayload {
  categories: Category[];
  items: MenuItem[];
  modifier_groups: ModifierGroup[];
}

export async function fetchPosBootstrap(
  supabase: ServerSupabase
): Promise<{ data: PosBootstrapData | null; error: string | null }> {
  const { data, error } = await supabase.rpc("get_pos_bootstrap");
  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? "Gagal memuat data awal layar kasir.",
    };
  }
  return { data: data as PosBootstrapData, error: null };
}

export async function fetchOwnerSummaryData(
  supabase: ServerSupabase,
  period: ReportPeriod,
  refDate: string
): Promise<{ data: OwnerSummaryPayload | null; error: string | null }> {
  let bounds;
  try {
    bounds = getWibPeriodBounds(period, refDate);
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Tanggal tidak valid.",
    };
  }

  // All 5 queries execute in a single parallel wave (zero trailing sequential query)
  const [summaryRes, analyticsRes, voidRes, varianceRes, profilesRes] =
    await Promise.all([
      supabase.rpc("get_owner_summary", {
        p_period: period,
        p_ref_date: refDate,
      }),
      supabase.rpc("get_owner_analytics", {
        p_period: period,
        p_ref_date: refDate,
      }),
      supabase
        .from("orders")
        .select(
          "id, order_number, payment_method, total_amount, void_reason, voided_at, created_at, voided_by"
        )
        .eq("status", "voided")
        .gte("created_at", bounds.startIso)
        .lt("created_at", bounds.endIso)
        .order("voided_at", { ascending: false })
        .limit(10),
      supabase
        .from("shifts")
        .select(
          "id, cashier_id, expected_cash, actual_cash, cash_variance, notes, closed_at"
        )
        .eq("status", "closed")
        .neq("cash_variance", 0)
        .gte("closed_at", bounds.startIso)
        .lt("closed_at", bounds.endIso)
        .order("closed_at", { ascending: false })
        .limit(10),
      supabase.from("profiles").select("id, full_name"),
    ]);

  if (summaryRes.error || !summaryRes.data) {
    return {
      data: null,
      error: summaryRes.error?.message ?? "Gagal menghitung ringkasan laporan.",
    };
  }

  const nameMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const voidLogs: VoidLogPreview[] = (voidRes.data ?? []).map((v) => ({
    id: v.id,
    order_number: v.order_number,
    payment_method: v.payment_method,
    total_amount: v.total_amount,
    void_reason: v.void_reason ?? "",
    voided_at: v.voided_at ?? v.created_at,
    voided_by_name: v.voided_by ? nameMap.get(v.voided_by) ?? "Staf" : "Staf",
  }));

  const varianceShifts: VarianceShiftPreview[] = (varianceRes.data ?? []).map(
    (s) => ({
      id: s.id,
      cashier_name: nameMap.get(s.cashier_id) ?? "Kasir",
      expected_cash: s.expected_cash ?? 0,
      actual_cash: s.actual_cash ?? 0,
      cash_variance: s.cash_variance ?? 0,
      notes: s.notes ?? null,
      closed_at: s.closed_at ?? "",
    })
  );

  return {
    data: {
      period,
      ref_date: refDate,
      period_label: bounds.label,
      summary: summaryRes.data as OwnerSummaryDTO,
      analytics_preview: (analyticsRes.data as OwnerAnalyticsDTO) ?? null,
      void_logs: voidLogs,
      variance_shifts: varianceShifts,
    },
    error: null,
  };
}

export async function fetchOwnerAnalyticsData(
  supabase: ServerSupabase,
  period: ReportPeriod,
  refDate: string
): Promise<{ data: OwnerAnalyticsPayload | null; error: string | null }> {
  let bounds;
  try {
    bounds = getWibPeriodBounds(period, refDate);
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Tanggal tidak valid.",
    };
  }

  const { data, error } = await supabase.rpc("get_owner_analytics", {
    p_period: period,
    p_ref_date: refDate,
  });

  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? "Gagal memuat analisis penjualan.",
    };
  }

  return {
    data: {
      period,
      ref_date: refDate,
      period_label: bounds.label,
      analytics: data as OwnerAnalyticsDTO,
    },
    error: null,
  };
}

export async function fetchOwnerTransactionsData(
  supabase: ServerSupabase,
  params: {
    from: string;
    to: string;
    paymentMethod?: string;
    status?: string;
  }
): Promise<{ data: OrderRecord[] | null; error: string | null }> {
  let startIso: string;
  let endIso: string;
  try {
    startIso = getWibPeriodBounds("day", params.from).startIso;
    endIso = getWibPeriodBounds("day", params.to).endIso;
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Rentang tanggal tidak valid.",
    };
  }

  let query = supabase
    .from("orders")
    .select("*, order_items(*)")
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false })
    .limit(300);

  if (params.paymentMethod === "cash" || params.paymentMethod === "qris") {
    query = query.eq("payment_method", params.paymentMethod);
  }
  if (params.status === "paid" || params.status === "voided") {
    query = query.eq("status", params.status);
  }

  const [ordersRes, profilesRes] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (ordersRes.error) {
    return { data: null, error: "Gagal memuat daftar transaksi." };
  }

  const nameMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const transactions: OrderRecord[] = (ordersRes.data ?? []).map((o) => ({
    ...o,
    cashier_name: nameMap.get(o.cashier_id) ?? "Kasir",
    voided_by_name: o.voided_by ? nameMap.get(o.voided_by) ?? "Staf" : null,
    items: o.order_items ?? [],
  }));

  return { data: transactions, error: null };
}

export async function fetchOwnerShiftsData(
  supabase: ServerSupabase
): Promise<{ data: ShiftWithExpenses[] | null; error: string | null }> {
  const [shiftsRes, expensesRes, profilesRes] = await Promise.all([
    supabase
      .from("shifts")
      .select("*")
      .order("opened_at", { ascending: false })
      .limit(60),
    supabase
      .from("cash_expenses")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(250),
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (shiftsRes.error) {
    return { data: null, error: "Gagal memuat riwayat shift." };
  }

  const nameMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const expensesByShift = new Map<string, CashExpenseRecord[]>();
  for (const exp of (expensesRes.data ?? []) as CashExpenseRecord[]) {
    const arr = expensesByShift.get(exp.shift_id) ?? [];
    arr.push(exp);
    expensesByShift.set(exp.shift_id, arr);
  }

  const shifts: ShiftWithExpenses[] = (shiftsRes.data ?? []).map((s) => ({
    ...(s as ShiftRecord),
    cashier_name: nameMap.get(s.cashier_id) ?? "Kasir",
    expenses: expensesByShift.get(s.id) ?? [],
  }));

  return { data: shifts, error: null };
}

export async function fetchAdminMenuData(
  supabase: ServerSupabase
): Promise<{ data: AdminMenuPayload | null; error: string | null }> {
  const [catRes, menuRes, groupRes, optRes, linkRes] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("menu_items")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("modifier_groups")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("modifier_options")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("menu_item_modifier_groups")
      .select("*")
      .order("sort_order", { ascending: true }),
  ]);

  if (
    catRes.error ||
    menuRes.error ||
    groupRes.error ||
    optRes.error ||
    linkRes.error
  ) {
    return { data: null, error: "Gagal memuat data katalog menu." };
  }

  const categoryMap = new Map(
    (catRes.data ?? []).map((c) => [c.id, c.name as string])
  );

  const optionsByGroup = new Map<string, ModifierGroup["options"]>();
  for (const opt of optRes.data ?? []) {
    const existing = optionsByGroup.get(opt.group_id) ?? [];
    existing.push(opt);
    optionsByGroup.set(opt.group_id, existing);
  }

  const groupMap = new Map<string, ModifierGroup>(
    (groupRes.data ?? []).map((g) => [
      g.id,
      { ...g, options: optionsByGroup.get(g.id) ?? [] } as ModifierGroup,
    ])
  );

  const groupsByMenu = new Map<string, ModifierGroup[]>();
  for (const link of linkRes.data ?? []) {
    const grp = groupMap.get(link.modifier_group_id);
    if (!grp) continue;
    const list = groupsByMenu.get(link.menu_item_id) ?? [];
    list.push(grp);
    groupsByMenu.set(link.menu_item_id, list);
  }

  const items: MenuItem[] = (menuRes.data ?? []).map((m) => ({
    ...m,
    category_name: categoryMap.get(m.category_id) ?? "Lainnya",
    modifier_groups: groupsByMenu.get(m.id) ?? [],
  }));

  return {
    data: {
      categories: (catRes.data ?? []) as Category[],
      items,
      modifier_groups: Array.from(groupMap.values()),
    },
    error: null,
  };
}

export async function fetchAdminVariantsData(
  supabase: ServerSupabase
): Promise<{ data: ModifierGroup[] | null; error: string | null }> {
  const [groupRes, optRes] = await Promise.all([
    supabase
      .from("modifier_groups")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("modifier_options")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (groupRes.error || optRes.error) {
    return { data: null, error: "Gagal memuat template grup varian." };
  }

  const groups: ModifierGroup[] = (groupRes.data ?? []).map((g) => ({
    ...g,
    options: (optRes.data ?? []).filter((o) => o.group_id === g.id),
  }));

  return { data: groups, error: null };
}

export async function fetchAdminStaffData(
  supabase: ServerSupabase
): Promise<{ data: Profile[] | null; error: string | null }> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, auth_email, full_name, role, is_active, pin_locked_until, created_at"
    )
    .order("role", { ascending: true })
    .order("full_name", { ascending: true });

  if (error) {
    return { data: null, error: "Gagal memuat daftar staf." };
  }

  return { data: (data ?? []) as Profile[], error: null };
}
