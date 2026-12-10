import { apiRequest } from "@/lib/api-client";

export type SlipProvider = "slipok" | "easyslip" | null;

export interface SlipSettings {
  slip_provider: SlipProvider;
  has_api_key: boolean;
  masked_key: string;
}

export interface UpdateSlipSettingsPayload {
  slip_provider: SlipProvider;
  slip_api_key?: string;
}

// ดึงสถานะการตั้งค่าผู้ให้บริการตรวจสลิปของร้าน (ไม่คืนคีย์จริง)
export function getSlipSettings() {
  return apiRequest<SlipSettings>("/settings/slip", { method: "GET" });
}

// บันทึกผู้ให้บริการตรวจสลิปและ API Key แบบเข้ารหัสประจำร้านค้า
export function updateSlipSettings(payload: UpdateSlipSettingsPayload) {
  return apiRequest<SlipSettings>("/settings/slip", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// แปลงรหัสผู้ให้บริการตรวจสลิปเป็นชื่อแสดงผลภาษาไทย
export function formatSlipProviderLabel(provider?: SlipProvider): string {
  switch (provider) {
    case "slipok":
      return "SlipOK";
    case "easyslip":
      return "EasySlip";
    default:
      return "ปิดใช้งาน";
  }
}
