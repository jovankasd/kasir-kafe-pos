export type UserRole = "owner" | "admin" | "cashier";
export type PaymentMethod = "cash" | "qris";
export type OrderStatus = "paid" | "voided";
export type FulfillmentStatus = "queued" | "completed";
export type ShiftStatus = "open" | "closed";
export type ReportPeriod = "day" | "week" | "month" | "year";
export type SelectionType = "single" | "multiple";

export interface Profile {
  id: string;
  auth_email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  pin_locked_until: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  color_token: string;
  sort_order: number;
  is_active: boolean;
}

export interface ModifierOption {
  id: string;
  group_id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  selection_type: SelectionType;
  is_required: boolean;
  sort_order: number;
  is_active: boolean;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  category_id: string;
  category_name: string;
  name: string;
  base_price: number;
  image_path: string | null;
  is_available: boolean;
  is_active: boolean;
  is_pinned: boolean;
  sort_order: number;
  modifier_groups: ModifierGroup[];
}

export interface CartModifierSelection {
  option_id: string;
  group_name: string;
  option_name: string;
  price_delta: number;
}

export interface CartItem {
  cartKey: string;
  menu_item_id: string;
  item_name: string;
  unit_base_price: number;
  modifiers: CartModifierSelection[];
  quantity: number;
  notes: string;
}

export interface ShiftRecord {
  id: string;
  cashier_id: string;
  cashier_name?: string;
  status: ShiftStatus;
  opening_cash: number;
  total_cash_sales: number;
  total_qris_sales: number;
  total_expenses: number;
  expected_cash: number | null;
  actual_cash: number | null;
  cash_variance: number | null;
  notes: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface OrderItemRecord {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name_snapshot: string;
  category_name_snapshot: string;
  unit_base_price: number;
  modifiers_snapshot: CartModifierSelection[];
  modifiers_total_delta: number;
  quantity: number;
  line_total: number;
  notes: string | null;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  shift_id: string;
  cashier_id: string;
  cashier_name?: string;
  payment_method: PaymentMethod;
  total_amount: number;
  cash_received: number | null;
  change_amount: number | null;
  qris_proof_path: string | null;
  qris_proof_purged_at: string | null;
  fulfillment_status: FulfillmentStatus;
  status: OrderStatus;
  void_reason: string | null;
  voided_by: string | null;
  voided_by_name?: string | null;
  voided_at: string | null;
  created_at: string;
  completed_at: string | null;
  items: OrderItemRecord[];
}

export interface CashExpenseRecord {
  id: string;
  shift_id: string;
  recorded_by: string;
  recorded_by_name?: string;
  amount: number;
  category: string;
  description: string;
  receipt_photo_path: string | null;
  created_at: string;
}

export interface OwnerSummaryDTO {
  period: ReportPeriod;
  start_at: string;
  end_at: string;
  gross_revenue: number;
  cash_sales: number;
  qris_sales: number;
  cash_count: number;
  qris_count: number;
  paid_orders_count: number;
  total_expenses: number;
  net_operating_cashflow: number;
  cups_sold: number;
  aov: number;
  void_count: number;
  void_amount: number;
  variance_shifts_count: number;
  has_previous_data: boolean;
  previous_gross_revenue: number | null;
}

export interface TopMenuInsight {
  menu_item_id: string | null;
  item_name: string;
  category_name: string;
  qty_sold: number;
  revenue: number;
  revenue_share_pct: number;
  prev_qty_sold: number | null;
}

export interface SlowMenuInsight {
  menu_item_id: string;
  item_name: string;
  category_name: string;
  qty_sold: number;
  revenue: number;
}

export interface VariantPreferenceGroup {
  group_name: string;
  group_total: number;
  options: {
    option_name: string;
    qty_selected: number;
    pct: number;
  }[];
}

export interface PeakHourInsight {
  hour_wib: number;
  orders_count: number;
  revenue: number;
}

export interface BusiestDayInsight {
  iso_dow: number;
  orders_count: number;
  revenue: number;
}

export interface CategoryBreakdownInsight {
  category_name: string;
  cups_sold: number;
  revenue: number;
  share_pct: number;
}

export interface OwnerAnalyticsDTO {
  period: ReportPeriod;
  start_at: string;
  end_at: string;
  paid_orders_count: number;
  total_cups_sold: number;
  total_revenue: number;
  aov: number;
  has_previous_data: boolean;
  previous_orders_count: number | null;
  previous_cups_sold: number | null;
  previous_revenue: number | null;
  top_items: TopMenuInsight[];
  slow_moving_items: SlowMenuInsight[];
  variant_preferences: VariantPreferenceGroup[];
  peak_hours_wib: PeakHourInsight[];
  busiest_days_wib: BusiestDayInsight[];
  category_breakdown: CategoryBreakdownInsight[];
}
