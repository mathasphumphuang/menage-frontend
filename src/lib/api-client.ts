import { useAuthStore } from "@/stores/use-auth-store";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081/api/v1";

// Origin ของ Backend (ตัด /api/v1 ออก) ใช้ต่อ path รูปภาพที่อัปโหลด เช่น /uploads/...
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

// Error มาตรฐานจาก Backend เอาไว้แสดงข้อความแจ้งเตือนให้ผู้ใช้เข้าใจง่าย
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

interface RequestOptions extends RequestInit {
  // ปิดการแนบ token สำหรับหน้า public เช่น login / register
  skipAuth?: boolean;
}

// ตัวกลางสำหรับยิง API ไปหา Go Backend (แนบ Bearer Token และแกะ {"data": ...} ให้อัตโนมัติ)
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { skipAuth = false, headers, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  };

  if (!skipAuth) {
    const token = useAuthStore.getState().token;
    if (token) {
      finalHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
    });
  } catch {
    throw new ApiError(
      0,
      "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบว่าเปิดรัน Backend (go run ./cmd/api) อยู่หรือไม่"
    );
  }

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    // ถ้า Token หมดอายุหรือไม่ถูกต้อง ให้ล้าง session ทันที
    if (res.status === 401 && !skipAuth) {
      useAuthStore.getState().clearSession();
    }
    const msg =
      typeof payload?.error === "string"
        ? payload.error
        : "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ";
    throw new ApiError(res.status, msg);
  }

  return payload.data as T;
}
