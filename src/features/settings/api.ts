import { apiRequest } from "@/lib/api-client";
import type { Role, User } from "@/features/auth/types";

export interface CreateTeamUserPayload {
  full_name: string;
  email: string;
  password: string;
  role_id: string;
}

export interface UpdateTeamUserPayload {
  full_name?: string;
  role_id?: string;
  is_active?: boolean;
  new_password?: string;
}

// ดึงรายชื่อพนักงานทั้งหมดของร้าน
export function listTeamUsers() {
  return apiRequest<User[]>("/team/users", { method: "GET" });
}

// ดึงรายการตำแหน่งและสิทธิ์ทั้งหมดในร้าน
export function listRoles() {
  return apiRequest<Role[]>("/team/roles", { method: "GET" });
}

// เพิ่มพนักงานใหม่ (Backend จะเช็กโควต้า max_users ตามแพ็กเกจให้อัตโนมัติ)
export function createTeamUser(payload: CreateTeamUserPayload) {
  return apiRequest<User>("/team/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// แก้ไขข้อมูลพนักงาน เปลี่ยนตำแหน่ง ปิด/เปิดบัญชี หรือรีเซ็ตรหัสผ่าน
export function updateTeamUser(id: string, payload: UpdateTeamUserPayload) {
  return apiRequest<User>(`/team/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
