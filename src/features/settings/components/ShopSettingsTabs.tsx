"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const SHOP_SETTING_TABS = [
  {
    href: "/settings/shop",
    label: "ข้อมูลร้านและบัญชีรับโอน",
  },
  {
    href: "/settings/slip",
    label: "ตรวจสลิปอัตโนมัติ",
  },
] as const;

// แถบสลับหน้าย่อยภายในหมวดตั้งค่าร้านค้า
export function ShopSettingsTabs() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
      {SHOP_SETTING_TABS.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "rounded border px-3.5 py-2 text-xs font-semibold transition-colors",
              active
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-brand-600 hover:text-brand-700"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
