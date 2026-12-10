// โครงสร้างข้อมูลสำหรับระบบสินค้า ตัวเลือกสินค้า และสต๊อก (Phase 2)

export interface Category {
  id: string;
  tenant_id?: string;
  name: string;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  tenant_id?: string;
  product_id: string;
  sku?: string | null;
  price: number;
  cost: number;
  stock_qty: number;
  allow_preorder: boolean;
  image_url?: string | null;
  attributes: Record<string, string>;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Product {
  id: string;
  tenant_id?: string;
  category_id?: string | null;
  category_name?: string | null;
  name: string;
  description?: string | null;
  base_image_url?: string | null;
  is_active: boolean;
  total_stock: number;
  min_price: number;
  max_price: number;
  variants: ProductVariant[];
  created_at?: string;
  updated_at?: string;
}

export interface OptionTypeInput {
  name: string;
  values: string[];
}

export interface ProductVariantInput {
  sku?: string;
  price: number;
  cost: number;
  stock_qty: number;
  allow_preorder: boolean;
  image_url?: string;
  attributes: Record<string, string>;
}

export interface CreateProductPayload {
  name: string;
  category_id?: string | null;
  description?: string;
  base_image_url?: string;
  option_types: OptionTypeInput[];
  variants: ProductVariantInput[];
}

export interface UpdateProductVariantInput {
  id?: string;
  sku?: string;
  price: number;
  cost: number;
  stock_qty?: number;
  allow_preorder: boolean;
  image_url?: string;
  is_active?: boolean;
  attributes?: Record<string, string>;
}

export interface UpdateProductPayload {
  name: string;
  category_id?: string | null;
  description?: string;
  base_image_url?: string | null;
  is_active?: boolean;
  variants: UpdateProductVariantInput[];
}

export type AdjustStockReason = "RESTOCK" | "ADJUSTMENT";

export interface AdjustStockPayload {
  change_qty: number;
  reason: AdjustStockReason;
  note?: string;
}

export interface StockMovement {
  id: string;
  variant_id: string;
  change_qty: number;
  reason: string;
  note?: string | null;
  created_at: string;
  product_name?: string | null;
  variant_sku?: string | null;
  variant_attributes?: Record<string, string> | null;
  actor_name?: string | null;
}

export interface AdjustStockResponse {
  variant: ProductVariant;
  movement: StockMovement;
}

export interface ListProductsParams {
  search?: string;
  category_id?: string;
  low_stock_only?: boolean;
}

// แปลง attributes ของตัวเลือก เช่น { สี: "ดำ", ไซส์: "XL" } เป็นข้อความอ่านง่าย
export function formatVariantAttributes(
  attributes?: Record<string, string> | null
): string {
  if (!attributes) return "แบบมาตรฐาน (สินค้าชิ้นเดียว)";
  const entries = Object.entries(attributes).filter(
    ([k, v]) => k.trim() !== "" && String(v).trim() !== ""
  );
  if (entries.length === 0) return "แบบมาตรฐาน (สินค้าชิ้นเดียว)";
  return entries.map(([k, v]) => `${k}: ${v}`).join(" · ");
}

// แปลงเหตุผลการเคลื่อนไหวสต๊อกเป็นภาษาไทยที่เป็นมิตรกับเจ้าของร้าน
export function formatStockReasonLabel(reason: string): string {
  switch (reason) {
    case "RESTOCK":
      return "รับของเข้าคลัง";
    case "ADJUSTMENT":
      return "ปรับยอดสต๊อก";
    case "ORDER_DEDUCT":
      return "ตัดสต๊อกตามออเดอร์";
    case "CANCEL_RETURN":
    case "ORDER_CANCEL":
      return "คืนสต๊อก (ยกเลิกบิล)";
    default:
      return reason || "ปรับยอดสต๊อก";
  }
}
