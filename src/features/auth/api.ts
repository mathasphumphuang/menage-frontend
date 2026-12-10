import { apiRequest } from "@/lib/api-client";
import type { AuthResponse, Tenant, User } from "./types";

export interface RegisterShopPayload {
  shop_name: string;
  shop_slug?: string;
  full_name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

// สมัครเปิดร้านใหม่ (Backend จะสร้างร้าน + Role เริ่มต้น 4 ตำแหน่ง + ทดลองใช้ฟรี 14 วันให้เลย)
export function registerShop(payload: RegisterShopPayload) {
  return apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
    skipAuth: true,
  });
}

// เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน
export function login(payload: LoginPayload) {
  return apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
    skipAuth: true,
  });
}

// ดึงข้อมูลผู้ใช้ปัจจุบันและข้อมูลร้าน (ใช้เช็กว่า session ยังใช้งานได้อยู่ไหม)
export function getMe() {
  return apiRequest<{ user: User; tenant: Tenant }>("/auth/me", {
    method: "GET",
  });
}
