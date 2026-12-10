// โครงสร้างข้อมูลและฟังก์ชันแปลงป้ายสถานะสำหรับระบบคำสั่งซื้อ (Phase 3)

export type OrderType = "READY" | "PREORDER";

export type PaymentStatus = "UNPAID" | "DEPOSIT_PAID" | "PAID" | "REFUNDED";

export type FulfillmentStatus =
  | "PENDING"
  | "IN_PRODUCTION"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "CANCELLED";

export type SocialChannel = "LINE" | "FB" | "IG" | "TIKTOK" | "OTHER";

export interface OrderItem {
  id: string;
  tenant_id?: string;
  order_id: string;
  variant_id?: string | null;
  product_name_snapshot: string;
  variant_label_snapshot?: string | null;
  variant_attributes_snapshot?: Record<string, string> | null;
  quantity: number;
  unit_price: number;
  custom_note?: string | null;
  mockup_image_url?: string | null;
  created_at?: string;
}

export interface OrderPayment {
  id: string;
  tenant_id?: string;
  order_id: string;
  amount: number;
  slip_image_url?: string | null;
  is_verified: boolean;
  verified_ref?: string | null;
  verified_by_user_id?: string | null;
  paid_at: string;
}

export interface Order {
  id: string;
  tenant_id?: string;
  order_number: string;
  order_type: OrderType;
  preorder_lot_id?: string | null;
  created_by_user_id?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  shipping_address?: string | null;
  social_channel?: string | null;
  social_name?: string | null;
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  deposit_amount: number;
  paid_amount: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  tracking_number?: string | null;
  courier_name?: string | null;
  note?: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  payments?: OrderPayment[];
}

export interface OrderSummary {
  today_revenue: number;
  today_orders_count: number;
  today_full_paid: number;
  today_deposit_paid: number;
  period_collected: number;
  period_unpaid_amount: number;
  period_avg_order: number;
  period_cancelled_count: number;
  unpaid_count: number;
  in_production_items: number;
  ready_to_ship_count: number;
  low_stock_count: number;
  total_orders_count: number;
}

export interface OrderSummaryParams {
  start_date?: string;
  end_date?: string;
  all?: boolean;
}

export interface ListOrdersParams {
  search?: string;
  order_type?: OrderType | "";
  payment_status?: PaymentStatus | "";
  fulfillment_status?: FulfillmentStatus | "";
  preorder_lot_id?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
}

export interface CreateOrderItemPayload {
  variant_id: string;
  quantity: number;
  unit_price?: number;
  custom_note?: string;
  mockup_image_url?: string;
}

export interface CreateOrderPayload {
  order_type: OrderType;
  preorder_lot_id?: string | null;
  customer_name: string;
  customer_phone?: string;
  shipping_address?: string;
  social_channel?: string;
  social_name?: string;
  discount_amount: number;
  shipping_fee: number;
  deposit_amount: number;
  note?: string;
  items: CreateOrderItemPayload[];
}

export type PaymentVerifyMode = "MANUAL" | "AUTO_VERIFY";

export interface RecordOrderPaymentPayload {
  amount: number;
  slip_image_url?: string;
  mode: PaymentVerifyMode;
  verified_ref?: string;
}

export interface RecordOrderPaymentResponse {
  payment: OrderPayment;
  order: Order;
}

export interface UpdateOrderStatusPayload {
  fulfillment_status?: FulfillmentStatus;
  payment_status?: PaymentStatus;
  paid_amount?: number;
  tracking_number?: string;
  courier_name?: string;
  note?: string;
}

export interface StatusBadgeInfo {
  label: string;
  badgeClass: string;
}

// แปลงสถานะการชำระเงินเป็นภาษาไทยพร้อมคลาสป้ายสีเหลี่ยมคม
export function formatPaymentStatus(status?: string | null): StatusBadgeInfo {
  switch (status) {
    case "PAID":
      return {
        label: "ชำระครบแล้ว",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "DEPOSIT_PAID":
      return {
        label: "ชำระมัดจำแล้ว",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "REFUNDED":
      return {
        label: "คืนเงินแล้ว",
        badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
      };
    case "UNPAID":
    default:
      return {
        label: "รอชำระเงิน",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      };
  }
}

// แปลงสถานะงานผลิตและจัดส่งเป็นภาษาไทยพร้อมคลาสป้ายสีเหลี่ยมคม
export function formatFulfillmentStatus(
  status?: string | null
): StatusBadgeInfo {
  switch (status) {
    case "IN_PRODUCTION":
      return {
        label: "กำลังผลิต / สกรีน",
        badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
      };
    case "READY_TO_SHIP":
      return {
        label: "พร้อมจัดส่ง",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "SHIPPED":
      return {
        label: "จัดส่งแล้ว",
        badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
      };
    case "CANCELLED":
      return {
        label: "ยกเลิกบิล",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "PENDING":
    default:
      return {
        label: "รอดำเนินการ",
        badgeClass: "border-slate-300 bg-slate-100 text-slate-700",
      };
  }
}

// แปลงประเภทออเดอร์ (พร้อมส่ง vs พรีออเดอร์) เป็นภาษาไทยพร้อมคลาสป้าย
export function formatOrderType(orderType?: string | null): StatusBadgeInfo {
  if (orderType === "PREORDER") {
    return {
      label: "พรีออเดอร์",
      badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
    };
  }
  return {
    label: "พร้อมส่ง",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
  };
}

// แปลงรหัสช่องทางแชตลูกค้าเป็นชื่อที่อ่านง่าย
export function formatSocialChannel(channel?: string | null): string {
  switch (channel?.toUpperCase()) {
    case "LINE":
      return "LINE";
    case "FB":
      return "Facebook";
    case "IG":
      return "Instagram";
    case "TIKTOK":
      return "TikTok";
    case "OTHER":
      return "อื่นๆ";
    default:
      return channel?.trim() ? channel : "-";
  }
}

// ตัวเลือกช่องทางลูกค้าสำหรับหน้าเปิดบิล
export const SOCIAL_CHANNEL_OPTIONS: { value: SocialChannel; label: string }[] =
  [
    { value: "LINE", label: "LINE" },
    { value: "FB", label: "Facebook" },
    { value: "IG", label: "Instagram" },
    { value: "TIKTOK", label: "TikTok" },
    { value: "OTHER", label: "อื่นๆ" },
  ];

// รายชื่อขนส่งยอดนิยมในไทยสำหรับกรอกเลขพัสดุ
export const COURIER_PRESETS = [
  "Flash Express",
  "J&T Express",
  "KEX (Kerry)",
  "ไปรษณีย์ไทย (EMS)",
  "SPX Express",
  "อื่นๆ",
];
