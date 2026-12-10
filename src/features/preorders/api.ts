import { apiRequest } from "@/lib/api-client";
import type {
  CreatePreorderLotPayload,
  PreorderLot,
  PreorderLotStatus,
  UpdatePreorderLotStatusPayload,
  UpdatePreorderLotStatusResponse,
} from "@/features/preorders/types";

// ดึงรายการรอบพรีออเดอร์ทั้งหมดพร้อมยอดสรุปบิลในแต่ละล็อต
export function listPreorderLots(status?: PreorderLotStatus | "") {
  const qs = new URLSearchParams();
  if (status) {
    qs.set("status", status);
  }
  const query = qs.toString();
  return apiRequest<PreorderLot[]>(
    `/preorder-lots${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
}

// สร้างรอบพรีออเดอร์ (Pre-order Lot) ใหม่
export function createPreorderLot(payload: CreatePreorderLotPayload) {
  return apiRequest<PreorderLot>("/preorder-lots", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// อัปเดตสถานะรอบพรีออเดอร์ (หากเป็น ARRIVED ระบบจะอัปเดตบิลที่จ่ายครบในล็อตให้พร้อมส่งทันที)
export function updatePreorderLotStatus(
  id: string,
  payload: UpdatePreorderLotStatusPayload
) {
  return apiRequest<UpdatePreorderLotStatusResponse>(
    `/preorder-lots/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}
