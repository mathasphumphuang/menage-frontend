import { apiRequest } from "@/lib/api-client";
import type { Tenant } from "@/features/auth/types";

export interface UpdateShopSettingsPayload {
  name?: string;
  shop_phone?: string;
  shop_address?: string;
  bank_name?: string;
  bank_account_name?: string;
  bank_account_number?: string;
  promptpay_id?: string;
}

// รายชื่อธนาคารยอดนิยมสำหรับให้เจ้าของร้านเลือกหรือพิมพ์เพิ่มได้สะดวก
export const THAI_BANK_PRESETS = [
  "ธนาคารกสิกรไทย (KBANK)",
  "ธนาคารไทยพาณิชย์ (SCB)",
  "ธนาคารกรุงไทย (KTB)",
  "ธนาคารกรุงเทพ (BBL)",
  "ธนาคารกรุงศรีอยุธยา (BAY)",
  "ธนาคารทหารไทยธนชาต (ttb)",
  "ธนาคารออมสิน (GSB)",
  "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)",
  "ธนาคารยูโอบี (UOB)",
  "ธนาคารเกียรตินาคินภัทร (KKP)",
] as const;

// ดึงข้อมูลร้านค้าและบัญชีรับโอนปัจจุบัน
export function getShopSettings() {
  return apiRequest<Tenant>("/settings/shop", { method: "GET" });
}

// บันทึกข้อมูลร้านค้าและบัญชีรับโอน (ต้องมีสิทธิ์ team.manage)
export function updateShopSettings(payload: UpdateShopSettingsPayload) {
  return apiRequest<Tenant>("/settings/shop", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
