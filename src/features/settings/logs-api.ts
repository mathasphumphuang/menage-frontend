import { apiRequest } from "@/lib/api-client";
import type { StockMovement } from "@/features/products/types";

export interface AuditLog {
  id: string;
  tenant_id?: string;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
  created_at: string;
}

export interface ListAuditLogsParams {
  action?: string;
  entity_type?: string;
  actor_user_id?: string;
  limit?: number;
}

export interface ListStockLedgerParams {
  variant_id?: string;
  reason?: string;
  limit?: number;
}

// ตัวเลือกประเภทเหตุการณ์สำหรับกรองในหน้า Audit Log
export const AUDIT_ACTION_OPTIONS: { value: string; label: string }[] = [
  { value: "ORDER_CREATED", label: "เปิดบิลใหม่" },
  { value: "ORDER_UPDATED", label: "อัปเดตสถานะบิล" },
  { value: "ORDER_CANCELLED", label: "ยกเลิกบิล" },
  { value: "ORDER_PAYMENT_RECORDED", label: "บันทึกการโอน / ตรวจสลิป" },
  { value: "STOCK_ADJUSTED", label: "ปรับสต๊อกสินค้า" },
  { value: "PRODUCT_CREATED", label: "เพิ่มสินค้าใหม่" },
  { value: "PRODUCT_UPDATED", label: "แก้ไขสินค้า" },
  { value: "PRODUCT_ARCHIVED", label: "เก็บรายการสินค้า" },
  { value: "CATEGORY_CREATED", label: "เพิ่มหมวดหมู่สินค้า" },
  { value: "CATEGORY_DELETED", label: "ลบหมวดหมู่สินค้า" },
  { value: "PREORDER_LOT_CREATED", label: "สร้างรอบพรีออเดอร์" },
  { value: "PREORDER_LOT_STATUS_UPDATED", label: "อัปเดตสถานะรอบพรีออเดอร์" },
  { value: "USER_CREATED", label: "เพิ่มพนักงาน" },
  { value: "USER_UPDATED", label: "แก้ไขข้อมูลพนักงาน" },
  { value: "SHOP_PROFILE_UPDATED", label: "แก้ไขข้อมูลร้านและบัญชีรับโอน" },
  { value: "SLIP_SETTINGS_UPDATED", label: "แก้ไขตั้งค่าตรวจสลิป" },
];

// ตัวเลือกเหตุผลการเคลื่อนไหวสต๊อกสำหรับแท็บประวัติสต๊อกรวมทั้งร้าน
export const STOCK_REASON_OPTIONS: { value: string; label: string }[] = [
  { value: "RESTOCK", label: "รับของเข้าคลัง" },
  { value: "ORDER_DEDUCT", label: "ตัดสต๊อกตามออเดอร์" },
  { value: "ADJUSTMENT", label: "ปรับยอดสต๊อก" },
  { value: "CANCEL_RETURN", label: "คืนสต๊อก (ยกเลิกบิล)" },
];

// ดึงประวัติการทำงานของร้าน (ต้องมีสิทธิ์ audit.read)
export function listAuditLogs(params: ListAuditLogsParams = {}) {
  const qs = new URLSearchParams();
  if (params.action) qs.set("action", params.action);
  if (params.entity_type) qs.set("entity_type", params.entity_type);
  if (params.actor_user_id) qs.set("actor_user_id", params.actor_user_id);
  qs.set("limit", String(params.limit ?? 50));
  return apiRequest<AuditLog[]>(`/audit-logs?${qs.toString()}`, {
    method: "GET",
  });
}

// ดึงประวัติสต๊อกรวมทั้งร้าน (ต้องมีสิทธิ์ product.read)
export function listStockLedger(params: ListStockLedgerParams = {}) {
  const qs = new URLSearchParams();
  if (params.variant_id) qs.set("variant_id", params.variant_id);
  if (params.reason) qs.set("reason", params.reason);
  qs.set("limit", String(params.limit ?? 50));
  return apiRequest<StockMovement[]>(`/stock-movements?${qs.toString()}`, {
    method: "GET",
  });
}

// แปลงรหัส Action ของ Audit Log เป็นชื่อภาษาไทยและสีป้ายอ่านง่าย
export function formatAuditAction(action: string): {
  label: string;
  badgeClass: string;
} {
  switch (action) {
    case "ORDER_CREATED":
      return {
        label: "เปิดบิลใหม่",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "ORDER_UPDATED":
    case "ORDER_STATUS_UPDATED":
      return {
        label: "อัปเดตสถานะบิล",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "ORDER_CANCELLED":
      return {
        label: "ยกเลิกบิล",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "ORDER_PAYMENT_RECORDED":
    case "PAYMENT_RECORDED":
      return {
        label: "บันทึกการโอน",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "STOCK_ADJUSTED":
      return {
        label: "ปรับสต๊อก",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "PRODUCT_CREATED":
      return {
        label: "เพิ่มสินค้าใหม่",
        badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
      };
    case "PRODUCT_UPDATED":
      return {
        label: "แก้ไขสินค้า",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "PRODUCT_ARCHIVED":
    case "PRODUCT_DELETED":
      return {
        label: "เก็บรายการสินค้า",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "CATEGORY_CREATED":
      return {
        label: "เพิ่มหมวดหมู่สินค้า",
        badgeClass: "border-slate-200 bg-slate-100 text-slate-800",
      };
    case "CATEGORY_DELETED":
      return {
        label: "ลบหมวดหมู่สินค้า",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "PREORDER_LOT_CREATED":
      return {
        label: "สร้างรอบพรีออเดอร์",
        badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
      };
    case "PREORDER_LOT_STATUS_UPDATED":
      return {
        label: "อัปเดตสถานะรอบพรีออเดอร์",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "USER_CREATED":
      return {
        label: "เพิ่มพนักงาน",
        badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
      };
    case "USER_UPDATED":
      return {
        label: "แก้ไขข้อมูลพนักงาน",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "SHOP_REGISTERED":
      return {
        label: "สมัครเปิดร้านใหม่",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "SHOP_PROFILE_UPDATED":
      return {
        label: "แก้ไขข้อมูลร้านและบัญชีรับโอน",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "SLIP_SETTINGS_UPDATED":
      return {
        label: "แก้ไขตั้งค่าตรวจสลิป",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      };
    default:
      return {
        label: action || "ทำรายการในระบบ",
        badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
      };
  }
}

// แปลงชื่อตาราง/ประเภทข้อมูลเป็นภาษาไทย
export function formatEntityTypeLabel(entityType: string): string {
  switch (entityType) {
    case "order":
      return "คำสั่งซื้อ";
    case "product":
      return "สินค้า";
    case "product_variant":
      return "สต๊อกตัวเลือกสินค้า";
    case "category":
      return "หมวดหมู่สินค้า";
    case "preorder_lot":
      return "รอบพรีออเดอร์";
    case "user":
      return "บัญชีพนักงาน";
    case "tenant":
      return "ข้อมูลร้านค้า";
    default:
      return entityType || "-";
  }
}

// สรุปข้อมูลสำคัญจาก new_data / old_data ให้อ่านเข้าใจได้ในบรรทัดเดียว
export function summarizeAuditLog(log: AuditLog): string {
  const data = log.new_data ?? log.old_data;
  if (!data || typeof data !== "object") return "-";

  const parts: string[] = [];
  const str = (key: string) => {
    const v = data[key];
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  const num = (key: string) => {
    const v = data[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };

  if (str("order_number")) parts.push(`เลขบิล ${str("order_number")}`);
  if (str("lot_code")) parts.push(`ล็อต ${str("lot_code")}`);
  if (str("name")) parts.push(str("name")!);
  if (str("full_name")) parts.push(str("full_name")!);
  if (str("email")) parts.push(str("email")!);
  if (str("fulfillment_status")) parts.push(`สถานะงาน: ${str("fulfillment_status")}`);
  if (str("payment_status")) parts.push(`ชำระเงิน: ${str("payment_status")}`);
  if (str("status") && !str("fulfillment_status")) parts.push(`สถานะ: ${str("status")}`);
  if (num("amount") !== null) parts.push(`ยอด ${num("amount")!.toLocaleString("th-TH")} บาท`);
  if (num("total_amount") !== null && num("amount") === null) {
    parts.push(`ยอดสุทธิ ${num("total_amount")!.toLocaleString("th-TH")} บาท`);
  }
  if (num("change_qty") !== null) {
    const qty = num("change_qty")!;
    parts.push(`เปลี่ยนแปลง ${qty > 0 ? `+${qty}` : qty} ชิ้น`);
  }
  if (str("reason")) parts.push(`เหตุผล: ${str("reason")}`);
  if (str("note")) parts.push(`หมายเหตุ: ${str("note")}`);
  if (typeof data["is_active"] === "boolean") {
    parts.push(data["is_active"] ? "เปิดใช้งาน" : "ปิดใช้งาน");
  }
  if (str("slip_provider")) parts.push(`ผู้ให้บริการ: ${str("slip_provider")}`);

  if (parts.length > 0) return parts.join(" · ");

  const keys = Object.keys(data);
  if (keys.length === 0) return "-";
  return `อัปเดตข้อมูล ${keys.length} รายการ`;
}

// สีป้ายเหตุผลการเคลื่อนไหวสต๊อก
export function getStockReasonBadgeClass(reason: string): string {
  switch (reason) {
    case "RESTOCK":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "ORDER_DEDUCT":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "ADJUSTMENT":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "CANCEL_RETURN":
    case "ORDER_CANCEL":
      return "border-brand-600/30 bg-brand-50 text-brand-700";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}
