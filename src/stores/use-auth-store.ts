"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Tenant, User } from "@/features/auth/types";

interface AuthState {
  token: string | null;
  user: User | null;
  tenant: Tenant | null;
  hasHydrated: boolean;
  setSession: (token: string, user: User, tenant: Tenant) => void;
  updateProfile: (user: User, tenant: Tenant) => void;
  updateTenant: (tenant: Tenant) => void;
  clearSession: () => void;
  setHasHydrated: (value: boolean) => void;
  hasPermission: (permission: string) => boolean;
}

// เก็บ Token และข้อมูลร้านค้าไว้ใน localStorage ผ่าน Zustand เพื่อให้รีเฟรชหน้าแล้วไม่หลุด
export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      tenant: null,
      hasHydrated: false,

      setSession: (token, user, tenant) => set({ token, user, tenant }),

      updateProfile: (user, tenant) => set({ user, tenant }),

      updateTenant: (tenant) => set({ tenant }),

      clearSession: () => set({ token: null, user: null, tenant: null }),

      setHasHydrated: (value) => set({ hasHydrated: value }),

      // เช็กสิทธิ์ของพนักงาน ("*" คือสิทธิ์ Owner ที่ทำได้ทุกอย่าง)
      hasPermission: (permission) => {
        const perms = get().user?.permissions;
        if (!perms) return false;
        if (perms["*"]) return true;
        return Boolean(perms[permission]);
      },
    }),
    {
      name: "menage-auth-storage",
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        tenant: state.tenant,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
