"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "@/features/auth/api";
import { useAuthStore } from "@/stores/use-auth-store";
import { Sidebar } from "./Sidebar";
import { TopNavbar } from "./TopNavbar";

// โครงหลักของทุกหน้าหลังล็อกอิน: TopNavbar ด้านบน + Sidebar ซ้าย + พื้นที่เนื้อหาหลัก
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { token, hasHydrated, updateProfile, clearSession } = useAuthStore();

  // สถานะเปิด/พับ Sidebar (มือถือเป็น Drawer, Desktop พับซ่อนได้)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  const { data, isError, isLoading } = useQuery({
    queryKey: ["auth", "me", token],
    queryFn: getMe,
    enabled: hasHydrated && Boolean(token),
    retry: false,
  });

  useEffect(() => {
    if (hasHydrated && !token) {
      router.replace("/login");
    }
  }, [hasHydrated, token, router]);

  useEffect(() => {
    if (data) {
      updateProfile(data.user, data.tenant);
    }
  }, [data, updateProfile]);

  useEffect(() => {
    if (isError) {
      clearSession();
      router.replace("/login");
    }
  }, [isError, clearSession, router]);

  function handleToggleSidebar() {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setDesktopSidebarOpen((prev) => !prev);
    }
  }

  // รอเช็ก session ก่อนโชว์เนื้อหา เพื่อไม่ให้หน้าเว็บกระพริบ
  if (!hasHydrated || !token || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          <span>กำลังโหลดข้อมูลร้านค้า...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <TopNavbar onToggleSidebar={handleToggleSidebar} />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          desktopOpen={desktopSidebarOpen}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="min-w-0 flex-1 p-5 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
