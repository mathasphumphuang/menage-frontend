import { API_BASE_URL, API_ORIGIN, ApiError, apiRequest } from "@/lib/api-client";
import { useAuthStore } from "@/stores/use-auth-store";
import type {
  AdjustStockPayload,
  AdjustStockResponse,
  Category,
  CreateProductPayload,
  ListProductsParams,
  Product,
  StockMovement,
  UpdateProductPayload,
} from "@/features/products/types";

// แปลง path รูปภาพจาก Backend เช่น /uploads/xxx.jpg ให้เป็น URL เต็มพร้อมแสดงผล
export function resolveAssetUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  return `${API_ORIGIN}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

// ดึงหมวดหมู่สินค้าทั้งหมดของร้าน
export function listCategories() {
  return apiRequest<Category[]>("/categories", { method: "GET" });
}

// สร้างหมวดหมู่สินค้าใหม่
export function createCategory(name: string) {
  return apiRequest<Category>("/categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

// ลบหมวดหมู่สินค้า
export function deleteCategory(id: string) {
  return apiRequest<{ deleted: boolean }>(`/categories/${id}`, {
    method: "DELETE",
  });
}

// ดึงรายการสินค้าพร้อมตัวเลือกและสรุปสต๊อก (รองรับค้นหา กรองหมวดหมู่ และกรองใกล้หมด)
export function listProducts(params: ListProductsParams = {}) {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim()) {
    qs.set("search", params.search.trim());
  }
  if (params.category_id) {
    qs.set("category_id", params.category_id);
  }
  if (params.low_stock_only) {
    qs.set("low_stock_only", "true");
  }
  const query = qs.toString();
  return apiRequest<Product[]>(`/products${query ? `?${query}` : ""}`, {
    method: "GET",
  });
}

// ดึงข้อมูลสินค้าเดี่ยวพร้อมทุกตัวเลือก
export function getProduct(id: string) {
  return apiRequest<Product>(`/products/${id}`, { method: "GET" });
}

// สร้างสินค้าใหม่พร้อมตัวเลือก (Variants) และสต๊อกตั้งต้น
export function createProduct(payload: CreateProductPayload) {
  return apiRequest<Product>("/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// อัปเดตข้อมูลหลักของสินค้า
export function updateProduct(id: string, payload: UpdateProductPayload) {
  return apiRequest<Product>(`/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// ลบหรือเก็บสินค้า (Soft Delete)
export function deleteProduct(id: string) {
  return apiRequest<{ deleted: boolean }>(`/products/${id}`, {
    method: "DELETE",
  });
}

// ปรับสต๊อกรายตัวเลือก (รับเข้าเป็นบวก / ตัดออกเป็นลบ) แบบ Atomic
export function adjustVariantStock(
  variantId: string,
  payload: AdjustStockPayload
) {
  return apiRequest<AdjustStockResponse>(`/variants/${variantId}/stock`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ดึงประวัติการเข้า-ออกคลังล่าสุด (กรองตามตัวเลือกสินค้าและเหตุผลได้)
export function listStockMovements(params?: {
  variant_id?: string;
  reason?: string;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.variant_id) {
    qs.set("variant_id", params.variant_id);
  }
  if (params?.reason) {
    qs.set("reason", params.reason);
  }
  if (params?.limit) {
    qs.set("limit", String(params.limit));
  }
  const query = qs.toString();
  return apiRequest<StockMovement[]>(
    `/stock-movements${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
}

// อัปโหลดรูปภาพสินค้าผ่าน multipart/form-data (แนบ Bearer token เอง ไม่ส่ง Content-Type JSON)
export async function uploadImage(
  file: File
): Promise<{ url: string; fullUrl: string }> {
  const formData = new FormData();
  formData.append("file", file);

  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/uploads`, {
      method: "POST",
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError(
      0,
      "เชื่อมต่อเซิร์ฟเวอร์อัปโหลดไม่ได้ กรุณาตรวจสอบการเชื่อมต่ออีกครั้ง"
    );
  }

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      useAuthStore.getState().clearSession();
    }
    const msg =
      typeof payload?.error === "string"
        ? payload.error
        : "อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
    throw new ApiError(res.status, msg);
  }

  const rawUrl: string | undefined = payload?.data?.url ?? payload?.url;
  if (!rawUrl) {
    throw new ApiError(500, "เซิร์ฟเวอร์ไม่ได้ส่งที่อยู่รูปภาพกลับมา");
  }

  return {
    url: rawUrl,
    fullUrl: resolveAssetUrl(rawUrl) ?? rawUrl,
  };
}
