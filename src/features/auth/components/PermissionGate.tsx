"use client";

import type { ReactNode } from "react";
import { useAuthStore } from "@/stores/use-auth-store";

interface PermissionGateProps {
  permission: string;
  fallback?: ReactNode;
  children: ReactNode;
}

// ครอบปุ่มหรือส่วนหน้าจอที่ต้องการจำกัดสิทธิ์ เช่น ซ่อนปุ่ม "เพิ่มพนักงาน" ถ้าไม่มีสิทธิ์ team.manage
export function PermissionGate({
  permission,
  fallback = null,
  children,
}: PermissionGateProps) {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  if (!hasPermission(permission)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
