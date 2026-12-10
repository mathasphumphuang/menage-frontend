// โครงสร้างข้อมูลและตัวช่วยแปลงสถานะสำหรับรอบพรีออเดอร์ (Phase 4)

export type PreorderLotStatus =
  | "OPEN"
  | "CLOSED"
  | "ORDERED_FROM_SUPPLIER"
  | "ARRIVED";

export interface PreorderLot {
  id: string;
  tenant_id?: string;
  lot_code: string;
  title: string;
  expected_arrival_date?: string | null;
  status: PreorderLotStatus;
  orders_count: number;
  total_amount: number;
  unpaid_orders_count: number;
  created_at: string;
}

export interface CreatePreorderLotPayload {
  lot_code: string;
  title: string;
  expected_arrival_date?: string | null;
}

export interface UpdatePreorderLotStatusPayload {
  status: PreorderLotStatus;
}

export interface UpdatePreorderLotStatusResponse {
  lot: PreorderLot;
  updated_orders_count: number;
}

export interface PreorderLotStatusInfo {
  label: string;
  badgeClass: string;
}

// ตัวเลือกสถานะรอบพรีออเดอร์สำหรับตัวกรองและปุ่มเปลี่ยนสถานะ
export const PREORDER_LOT_STATUS_OPTIONS: {
  value: PreorderLotStatus;
  label: string;
}[] = [
  { value: "OPEN", label: "เปิดรับออเดอร์" },
  { value: "CLOSED", label: "ปิดรับรอบแล้ว" },
  { value: "ORDERED_FROM_SUPPLIER", label: "สั่งผลิต / นำเข้าแล้ว" },
  { value: "ARRIVED", label: "ของเข้าคลังแล้ว" },
];

// แปลงสถานะรอบพรีออเดอร์เป็นภาษาไทยพร้อมคลาสป้ายสี่เหลี่ยมคม
export function formatPreorderLotStatus(
  status?: string | null
): PreorderLotStatusInfo {
  switch (status) {
    case "CLOSED":
      return {
        label: "ปิดรับรอบแล้ว",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "ORDERED_FROM_SUPPLIER":
      return {
        label: "สั่งผลิต / นำเข้าแล้ว",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "ARRIVED":
      return {
        label: "ของเข้าคลังแล้ว",
        badgeClass: "border-brand-600/30 bg-brand-50 text-brand-700",
      };
    case "OPEN":
    default:
      return {
        label: "เปิดรับออเดอร์",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
  }
}
