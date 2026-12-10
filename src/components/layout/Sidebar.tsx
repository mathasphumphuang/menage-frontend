"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  ChevronDown,
  Clock,
  CreditCard,
  FileText,
  FolderKanban,
  History,
  LayoutDashboard,
  List,
  Package,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { getOrderSummary } from "@/features/orders/api";
import type { OrderSummary } from "@/features/orders/types";
import { listCategories } from "@/features/products/api";
import type { Category } from "@/features/products/types";
import { cn } from "@/lib/utils";
import { formatPlanLabel } from "@/lib/format";
import { useAuthStore } from "@/stores/use-auth-store";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  activePrefixes?: string[];
}

interface OrderSubNavItem {
  label: string;
  href: string;
  filterKey: string | null;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: keyof Pick<
    OrderSummary,
    "unpaid_count" | "in_production_items" | "ready_to_ship_count"
  >;
  highlight: boolean;
}

const ORDER_SUB_NAV: OrderSubNavItem[] = [
  {
    label: "ออเดอร์ทั้งหมด",
    href: "/orders",
    filterKey: null,
    icon: List,
    highlight: false,
  },
  {
    label: "รอตรวจสลิป",
    href: "/orders?filter=slip",
    filterKey: "slip",
    icon: CreditCard,
    badgeKey: "unpaid_count",
    highlight: true,
  },
  {
    label: "กำลังผลิต / สกรีน",
    href: "/orders?filter=production",
    filterKey: "production",
    icon: Clock,
    badgeKey: "in_production_items",
    highlight: false,
  },
  {
    label: "พร้อมจัดส่ง",
    href: "/orders?filter=ready",
    filterKey: "ready",
    icon: Truck,
    badgeKey: "ready_to_ship_count",
    highlight: false,
  },
];

const SECONDARY_NAV: NavItem[] = [
  {
    label: "ใบงานผลิต / แพ็ก",
    href: "/production",
    icon: FileText,
    permission: "production.view",
  },
  {
    label: "รอบพรีออเดอร์",
    href: "/preorders",
    icon: CalendarClock,
    permission: "order.read",
  },
];

const BOTTOM_NAV: NavItem[] = [
  {
    label: "พนักงานและสิทธิ์",
    href: "/settings/team",
    icon: Users,
    permission: "team.read",
  },
  {
    label: "ประวัติการทำงาน",
    href: "/settings/logs",
    icon: History,
    permission: "audit.read",
  },
  {
    label: "ตั้งค่าร้านค้า",
    href: "/settings/shop",
    icon: Settings,
    activePrefixes: ["/settings/shop", "/settings/slip"],
  },
];

// เมนูย่อยคำสั่งซื้อ
function OrderSubNavList({
  pathname,
  summary,
  onNavigate,
}: {
  pathname: string;
  summary?: OrderSummary;
  onNavigate: () => void;
}) {
  const searchParams = useSearchParams();
  const activeFilter = searchParams.get("filter");

  return (
    <div className="flex flex-col border-y border-sidebar-border bg-sidebar-sub">
      {ORDER_SUB_NAV.map((sub) => {
        const SubIcon = sub.icon;
        const subActive =
          pathname === "/orders" &&
          (sub.filterKey === null
            ? !activeFilter
            : activeFilter === sub.filterKey);
        const badgeCount = sub.badgeKey ? summary?.[sub.badgeKey] ?? 0 : 0;

        return (
          <Link
            key={sub.href}
            href={sub.href}
            onClick={onNavigate}
            className={cn(
              "flex w-full items-center justify-between rounded-none border-l-[3px] py-2.5 pl-11 pr-4 text-[13px] transition-colors",
              subActive
                ? "border-brand-600 bg-sidebar-subActive font-semibold text-slate-950"
                : "border-transparent font-medium text-slate-700 hover:bg-sidebar-subHover hover:text-slate-950"
            )}
          >
            <span className="flex items-center gap-2.5">
              <SubIcon
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  subActive ? "text-brand-700" : "text-slate-500"
                )}
              />
              <span>{sub.label}</span>
            </span>

            {badgeCount > 0 && (
              <span
                className={cn(
                  "tabular-nums rounded px-1.5 py-0.5 text-[11px] font-semibold",
                  sub.highlight
                    ? "bg-amber-400 text-slate-950"
                    : "bg-black/5 text-slate-700"
                )}
              >
                {badgeCount}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

// เมนูย่อยสินค้าและสต๊อก (ระดับเดียวกันทั้งหมด: สินค้าทั้งหมด, จัดการหมวดหมู่, และรายชื่อหมวดหมู่จริง)
function ProductSubNavList({
  pathname,
  categories,
  onNavigate,
}: {
  pathname: string;
  categories: Category[];
  onNavigate: () => void;
}) {
  const searchParams = useSearchParams();
  const activeCategoryId = searchParams.get("category_id");
  const isAllActive = pathname === "/products" && !activeCategoryId;
  const isCategoriesPage = pathname === "/products/categories";

  return (
    <div className="flex max-h-60 flex-col overflow-y-auto border-y border-sidebar-border bg-sidebar-sub">
      <Link
        href="/products"
        onClick={onNavigate}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-none border-l-[3px] py-2.5 pl-11 pr-4 text-[13px] transition-colors",
          isAllActive
            ? "border-brand-600 bg-sidebar-subActive font-semibold text-slate-950"
            : "border-transparent font-medium text-slate-700 hover:bg-sidebar-subHover hover:text-slate-950"
        )}
      >
        <List
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            isAllActive ? "text-brand-700" : "text-slate-500"
          )}
        />
        <span>สินค้าทั้งหมด</span>
      </Link>

      <Link
        href="/products/categories"
        onClick={onNavigate}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-none border-l-[3px] py-2.5 pl-11 pr-4 text-[13px] transition-colors",
          isCategoriesPage
            ? "border-brand-600 bg-sidebar-subActive font-semibold text-slate-950"
            : "border-transparent font-medium text-slate-700 hover:bg-sidebar-subHover hover:text-slate-950"
        )}
      >
        <FolderKanban
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            isCategoriesPage ? "text-brand-700" : "text-slate-500"
          )}
        />
        <span>จัดการหมวดหมู่</span>
      </Link>

      {categories.map((cat) => {
        const catActive =
          pathname === "/products" && activeCategoryId === cat.id;
        return (
          <Link
            key={cat.id}
            href={`/products?category_id=${cat.id}`}
            onClick={onNavigate}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-none border-l-[3px] py-2.5 pl-11 pr-4 text-[13px] transition-colors",
              catActive
                ? "border-brand-600 bg-sidebar-subActive font-semibold text-slate-950"
                : "border-transparent font-medium text-slate-700 hover:bg-sidebar-subHover hover:text-slate-950"
            )}
          >
            <Tag
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                catActive ? "text-brand-700" : "text-slate-500"
              )}
            />
            <span className="truncate">{cat.name}</span>
          </Link>
        );
      })}
    </div>
  );
}

interface SidebarProps {
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

// แถบเมนูซ้ายสไตล์ Soft Sage Formal POS (พื้นที่โล่งเต็มสำหรับเมนูนำทาง เพราะโลโก้/ปุ่มลัด/โปรไฟล์ย้ายขึ้น TopNavbar แล้ว)
export function Sidebar({
  desktopOpen,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const { tenant, hasPermission } = useAuthStore();

  // ค่าเริ่มต้นให้หุบเมนูย่อย (sub-row) ทั้งหมดไว้ก่อนเพื่อให้แถบเมนูซ้ายดูโล่ง
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);

  const canReadOrders = hasPermission("order.read");
  const canReadProducts = hasPermission("product.read");

  const summaryQuery = useQuery({
    queryKey: ["orders", "summary"],
    queryFn: () => getOrderSummary(),
    enabled: canReadOrders,
    refetchInterval: 60_000,
  });

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
    enabled: canReadProducts,
  });

  function isPathActive(href: string, activePrefixes?: string[]) {
    if (activePrefixes && activePrefixes.length > 0) {
      return activePrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
      );
    }
    if (href === "/") return pathname === "/";
    const baseHref = href.split("?")[0];
    return pathname === baseHref || pathname.startsWith(baseHref + "/");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-sidebar-border bg-sidebar-main text-slate-900">
      {/* เมนูหลัก */}
      <nav className="flex flex-col py-2 text-sm">
        <Link
          href="/"
          onClick={onCloseMobile}
          className={cn(
            "flex w-full items-center gap-3 rounded-none border-l-[3px] px-5 py-3 transition-colors",
            isPathActive("/")
              ? "border-brand-600 bg-sidebar-active font-semibold text-slate-950"
              : "border-transparent font-medium text-slate-700 hover:bg-sidebar-hover hover:text-slate-950"
          )}
        >
          <LayoutDashboard
            className={cn(
              "h-[18px] w-[18px] shrink-0",
              isPathActive("/") ? "text-brand-700" : "text-slate-600"
            )}
          />
          <span>หน้าหลัก</span>
        </Link>

        {canReadOrders && (
          <div>
            <button
              type="button"
              onClick={() => setOrdersOpen((prev) => !prev)}
              className={cn(
                "flex w-full items-center justify-between rounded-none border-l-[3px] px-5 py-3 text-left transition-colors",
                pathname.startsWith("/orders")
                  ? "border-brand-600 bg-sidebar-active font-semibold text-slate-950"
                  : "border-transparent font-medium text-slate-800 hover:bg-sidebar-hover hover:text-slate-950"
              )}
            >
              <span className="flex items-center gap-3">
                <ShoppingBag
                  className={cn(
                    "h-[18px] w-[18px] shrink-0",
                    pathname.startsWith("/orders")
                      ? "text-brand-700"
                      : "text-slate-600"
                  )}
                />
                <span>คำสั่งซื้อ</span>
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-slate-500 transition-transform duration-150",
                  !ordersOpen && "-rotate-90"
                )}
              />
            </button>

            {ordersOpen && (
              <Suspense fallback={null}>
                <OrderSubNavList
                  pathname={pathname}
                  summary={summaryQuery.data}
                  onNavigate={onCloseMobile}
                />
              </Suspense>
            )}
          </div>
        )}

        {SECONDARY_NAV.map((item) => {
          if (item.permission && !hasPermission(item.permission)) return null;
          const Icon = item.icon;
          const active = isPathActive(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                "flex w-full items-center gap-3 rounded-none border-l-[3px] px-5 py-3 transition-colors",
                active
                  ? "border-brand-600 bg-sidebar-active font-semibold text-slate-950"
                  : "border-transparent font-medium text-slate-700 hover:bg-sidebar-hover hover:text-slate-950"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0",
                  active ? "text-brand-700" : "text-slate-600"
                )}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {canReadProducts && (
          <div>
            <button
              type="button"
              onClick={() => setProductsOpen((prev) => !prev)}
              className={cn(
                "flex w-full items-center justify-between rounded-none border-l-[3px] px-5 py-3 text-left transition-colors",
                pathname.startsWith("/products")
                  ? "border-brand-600 bg-sidebar-active font-semibold text-slate-950"
                  : "border-transparent font-medium text-slate-800 hover:bg-sidebar-hover hover:text-slate-950"
              )}
            >
              <span className="flex items-center gap-3">
                <Package
                  className={cn(
                    "h-[18px] w-[18px] shrink-0",
                    pathname.startsWith("/products")
                      ? "text-brand-700"
                      : "text-slate-600"
                  )}
                />
                <span>สินค้าและสต๊อก</span>
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-slate-500 transition-transform duration-150",
                  !productsOpen && "-rotate-90"
                )}
              />
            </button>

            {productsOpen && (
              <Suspense fallback={null}>
                <ProductSubNavList
                  pathname={pathname}
                  categories={categoriesQuery.data ?? []}
                  onNavigate={onCloseMobile}
                />
              </Suspense>
            )}
          </div>
        )}
      </nav>

      {/* ส่วนล่าง: เมนูตั้งค่า + แถบสถานะแพ็กเกจแบบกระชับ */}
      <div className="border-t border-sidebar-border">
        <div className="flex flex-col py-1 text-sm">
          {BOTTOM_NAV.map((item) => {
            if (item.permission && !hasPermission(item.permission)) return null;
            const Icon = item.icon;
            const active = isPathActive(item.href, item.activePrefixes);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "flex w-full items-center gap-3 rounded-none border-l-[3px] px-5 py-3 transition-colors",
                  active
                    ? "border-brand-600 bg-sidebar-active font-semibold text-slate-950"
                    : "border-transparent font-medium text-slate-700 hover:bg-sidebar-hover hover:text-slate-950"
                )}
              >
                <Icon
                  className={cn(
                    "h-[18px] w-[18px] shrink-0",
                    active ? "text-brand-700" : "text-slate-600"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="border-t border-sidebar-border px-5 py-2.5 text-[11px] font-medium text-slate-600">
          {formatPlanLabel(tenant?.plan_tier)}
          {tenant?.subscription_status === "TRIAL" ? " · ทดลองใช้ 14 วัน" : ""}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Drawer เมนูบนมือถือ */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div className="flex w-64 shrink-0 flex-col bg-sidebar-main shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-sidebar-border bg-[#115E59] px-4 text-white">
              <span className="text-sm font-bold">เมนูระบบ</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="ปิดเมนู"
                className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{sidebarContent}</div>
          </div>
          <button
            type="button"
            className="flex-1 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-label="ปิดแถบเมนู"
          />
        </div>
      )}

      {/* Sidebar บนหน้าจอ Desktop (พับเปิด-ปิดได้จากปุ่มบน TopNavbar) */}
      {desktopOpen && (
        <aside className="no-print hidden w-60 shrink-0 md:block">
          {sidebarContent}
        </aside>
      )}
    </>
  );
}
