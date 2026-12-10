import { apiRequest } from "@/lib/api-client";
import type {
  CreateOrderPayload,
  FulfillmentStatus,
  ListOrdersParams,
  Order,
  OrderSummary,
  OrderSummaryParams,
  RecordOrderPaymentPayload,
  RecordOrderPaymentResponse,
  UpdateOrderStatusPayload,
} from "@/features/orders/types";

// ดึงตัวเลขสรุปยอดขายตามช่วงวันที่ (หรือวันนี้ถ้าไม่ระบุ) และคิวงานสำคัญสำหรับหน้าแรกและ Sidebar
export function getOrderSummary(params?: OrderSummaryParams) {
  const qs = new URLSearchParams();
  if (params?.all) {
    qs.set("all", "true");
  } else {
    if (params?.start_date) qs.set("start_date", params.start_date);
    if (params?.end_date) qs.set("end_date", params.end_date);
  }
  const query = qs.toString();
  return apiRequest<OrderSummary>(
    `/orders/summary${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
}

// ดึงรายการออเดอร์ทั้งหมดพร้อมรองรับคำค้นหาและตัวกรองสถานะ
export function listOrders(params: ListOrdersParams = {}) {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim()) {
    qs.set("search", params.search.trim());
  }
  if (params.order_type) {
    qs.set("order_type", params.order_type);
  }
  if (params.payment_status) {
    qs.set("payment_status", params.payment_status);
  }
  if (params.fulfillment_status) {
    qs.set("fulfillment_status", params.fulfillment_status);
  }
  if (params.preorder_lot_id) {
    qs.set("preorder_lot_id", params.preorder_lot_id);
  }
  if (params.start_date) {
    qs.set("start_date", params.start_date);
  }
  if (params.end_date) {
    qs.set("end_date", params.end_date);
  }
  if (params.limit && params.limit > 0) {
    qs.set("limit", String(params.limit));
  }
  const query = qs.toString();
  return apiRequest<Order[]>(`/orders${query ? `?${query}` : ""}`, {
    method: "GET",
  });
}

// ดึงรายละเอียดบิลเดี่ยวพร้อมรายการสินค้าและประวัติการชำระเงิน
export function getOrder(id: string) {
  return apiRequest<Order>(`/orders/${id}`, { method: "GET" });
}

// เปิดบิลคำสั่งซื้อใหม่ (ตัดสต๊อกอัตโนมัติหากเป็นบิลพร้อมส่ง)
export function createOrder(payload: CreateOrderPayload) {
  return apiRequest<Order>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// อัปเดตสถานะงานผลิต/จัดส่ง ยอดรับชำระ เลขพัสดุ หรือยกเลิกบิล
export function updateOrderStatus(
  id: string,
  payload: UpdateOrderStatusPayload
) {
  return apiRequest<Order>(`/orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// บันทึกการชำระเงินและตรวจสลิป (รองรับทั้งตรวจสอบเองและตรวจอัตโนมัติ BYOK)
export function recordOrderPayment(
  orderId: string,
  payload: RecordOrderPaymentPayload
) {
  return apiRequest<RecordOrderPaymentResponse>(
    `/orders/${orderId}/payments`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

// ดึงรายการใบงานผลิตและแพ็กของแบบเรียงตามลำดับมาก่อนทำก่อน (FIFO)
export function listProductionSheet(statuses?: FulfillmentStatus[]) {
  const qs = new URLSearchParams();
  if (statuses && statuses.length > 0) {
    qs.set("status", statuses.join(","));
  }
  const query = qs.toString();
  return apiRequest<Order[]>(
    `/production-sheet${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
}
