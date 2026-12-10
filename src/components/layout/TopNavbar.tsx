"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  ChevronDown,
  ClipboardList,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Search,
  Truck,
  X,
} from "lucide-react";
import { MenageLogo } from "@/components/ui/MenageLogo";
import { getOrderSummary, listOrders } from "@/features/orders/api";
import { formatPaymentStatus } from "@/features/orders/types";
import { formatRoleLabel, formatTHB, getInitials } from "@/lib/format";
import { useAuthStore } from "@/stores/use-auth-store";

interface TopNavbarProps {
  onToggleSidebar: () => void;
}

// แถบด้านบนสี Forest Teal เข้ม (สไตล์ Jera Cloud เข้าชุดกับ Sidebar สี Soft Sage)
// รวม Global Search ค้นหาออเดอร์ด่วน, ปุ่มลัดสีชัด (Hot Buttons), แจ้งเตือนงานค้าง และโปรไฟล์ผู้ใช้
export function TopNavbar({ onToggleSidebar }: TopNavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, tenant, clearSession, hasPermission } = useAuthStore();

  const canReadOrders = hasPermission("order.read");
  const canCreateOrders = hasPermission("order.create");
  const canViewProduction = hasPermission("production.view");

  // สถานะช่องค้นหาด่วน (Global Order Search)
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // สถานะเมนูแจ้งเตือน (Notification Bell)
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  // สถานะเมนูย่อยของปุ่มเปิดบิล (ทั่วไป / พรีออเดอร์)
  const [orderMenuOpen, setOrderMenuOpen] = useState(false);
  const orderMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // ปิด Dropdown อัตโนมัติเมื่อคลิกนอกพื้นที่
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (orderMenuRef.current && !orderMenuRef.current.contains(target)) {
        setOrderMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const searchOrdersQuery = useQuery({
    queryKey: ["orders", "global-search", debouncedQuery],
    queryFn: () => listOrders({ search: debouncedQuery, limit: 6 }),
    enabled: canReadOrders && debouncedQuery.length >= 1,
  });

  const summaryQuery = useQuery({
    queryKey: ["orders", "summary"],
    queryFn: () => getOrderSummary(),
    enabled: canReadOrders,
    refetchInterval: 60_000,
  });

  const summary = summaryQuery.data;
  const alertCount =
    (summary?.unpaid_count ?? 0) +
    (summary?.ready_to_ship_count ?? 0) +
    (summary?.low_stock_count ?? 0);

  function handleLogout() {
    clearSession();
    router.replace("/login");
  }

  // กดเลือกเปิดบิลทั่วไปหรือพรีออเดอร์ ถ้าอยู่หน้า /orders/new อยู่แล้วให้ redirect ใหม่พร้อมสลับโหมดทันที
  function handleNavigateNewOrder(type: "READY" | "PREORDER") {
    setOrderMenuOpen(false);
    const targetUrl =
      type === "PREORDER"
        ? "/orders/new?type=PREORDER"
        : "/orders/new?type=READY";

    if (pathname === "/orders/new") {
      window.location.assign(targetUrl);
      return;
    }
    router.push(targetUrl);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const first = searchOrdersQuery.data?.[0];
    if (first) {
      setSearchOpen(false);
      setSearchInput("");
      router.push(`/orders/${first.id}`);
    } else if (searchInput.trim()) {
      setSearchOpen(false);
      router.push("/orders");
    }
  }

  return (
    <header className="no-print sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between gap-3 border-b border-[#0B4642] bg-[#115E59] px-3 text-white sm:px-4">
      {/* ซ้าย: ปุ่มพับ/เปิด Sidebar + โลโก้และชื่อร้าน */}
      <div className="flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="เปิดหรือซ่อนแถบเมนูซ้าย"
          className="rounded p-1.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link href="/" className="flex items-center gap-2.5">
          <MenageLogo variant="inverse" className="h-8 w-8 shrink-0" />
          <div className="hidden min-w-0 sm:block">
            <div className="text-sm font-bold leading-none tracking-tight text-white">
              Menage
            </div>
            <div className="mt-0.5 max-w-[140px] truncate text-[11px] text-teal-100/80">
              {tenant?.name || "ร้านค้าของคุณ"}
            </div>
          </div>
        </Link>
      </div>

      {/* ตรงกลาง: ช่องค้นหาเลขออเดอร์ / ลูกค้าแบบเต็มพื้นที่สีขาวตัดกับแถบเข้ม */}
      {canReadOrders ? (
        <div ref={searchBoxRef} className="relative mx-1 flex-1 sm:mx-3">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="ค้นหาเลขบิล, ชื่อลูกค้า หรือเบอร์โทร..."
              className="w-full rounded border border-[#0B4642]/30 bg-white py-1.5 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-300 focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          {/* ผลลัพธ์ค้นหาด่วนแบบ Dropdown */}
          {searchOpen && debouncedQuery.length >= 1 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 overflow-hidden rounded-md border border-slate-300 bg-white text-slate-900 shadow-lg">
              {searchOrdersQuery.isLoading ? (
                <div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                  <span>กำลังค้นหาออเดอร์...</span>
                </div>
              ) : (searchOrdersQuery.data?.length ?? 0) === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-slate-500">
                  ไม่พบออเดอร์ที่ตรงกับ &ldquo;{debouncedQuery}&rdquo;
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {searchOrdersQuery.data?.map((order) => {
                    const payBadge = formatPaymentStatus(order.payment_status);
                    return (
                      <Link
                        key={order.id}
                        href={`/orders/${order.id}`}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchInput("");
                        }}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="tabular-nums font-bold text-slate-900">
                            {order.order_number}
                          </div>
                          <div className="truncate text-slate-500">
                            {order.customer_name}
                            {order.customer_phone
                              ? ` · ${order.customer_phone}`
                              : ""}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="tabular-nums font-semibold text-slate-900">
                            {formatTHB(order.total_amount)}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${payBadge.badgeClass}`}
                          >
                            {payBadge.label}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* ขวา: ปุ่มทำงานด่วนสไตล์ Soft Sage + กระดิ่งแจ้งเตือน + โปรไฟล์ */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5">
          {canCreateOrders && (
            <div ref={orderMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setOrderMenuOpen((prev) => !prev)}
                aria-expanded={orderMenuOpen}
                aria-haspopup="menu"
                className="inline-flex h-8 items-center gap-1.5 rounded border border-white/60 bg-[#ECF5F0] px-3 text-xs font-semibold text-[#0F524D] transition-colors hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                <span>เปิดบิล</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    orderMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* เมนูย่อยเลือกประเภทบิล (ทั่วไป / พรีออเดอร์) */}
              {orderMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1.5 w-56 overflow-hidden rounded-md border border-slate-300 bg-white py-1 text-slate-900 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigateNewOrder("READY")}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#ECF5F0]"
                  >
                    <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        เปิดบิลทั่วไป
                      </div>
                      <div className="text-[11px] text-slate-500">
                        สินค้าพร้อมส่ง ตัดสต๊อกทันที
                      </div>
                    </div>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigateNewOrder("PREORDER")}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#ECF5F0]"
                  >
                    <CalendarPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        เปิดบิลพรีออเดอร์
                      </div>
                      <div className="text-[11px] text-slate-500">
                        งานสั่งทำ / รอของเข้า กำหนดมัดจำได้
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}

          {canViewProduction && (
            <Link
              href="/production"
              title="ใบงานผลิต / แพ็กของ"
              className="hidden h-8 items-center gap-1.5 rounded border border-white/60 bg-[#ECF5F0] px-2.5 text-xs font-semibold text-[#0F524D] transition-colors hover:bg-white md:inline-flex"
            >
              <ClipboardList className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden lg:inline">ใบงานผลิต</span>
            </Link>
          )}
        </div>

        {/* เส้นคั่นบางๆ */}
        <div className="mx-0.5 hidden h-6 w-px bg-white/15 sm:block" />

        {/* กระดิ่งแจ้งเตือนงานค้าง */}
        {canReadOrders && (
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="แจ้งเตือนงานค้าง"
              className="relative rounded p-2 text-white/85 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Bell className="h-[18px] w-[18px]" />
              {alertCount > 0 && (
                <span className="tabular-nums absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded bg-red-500 px-1 text-[10px] font-bold text-white">
                  {alertCount > 99 ? "99+" : alertCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-72 overflow-hidden rounded-md border border-slate-300 bg-white text-slate-900 shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-slate-800">
                    งานค้างที่ต้องจัดการ
                  </span>
                  <span className="tabular-nums text-[11px] font-semibold text-slate-500">
                    รวม {alertCount} รายการ
                  </span>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  <Link
                    href="/orders?filter=slip"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <CreditCard className="h-4 w-4 text-amber-600" />
                      รอตรวจสลิป / รอชำระ
                    </span>
                    <span className="tabular-nums rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-bold text-amber-800">
                      {summary?.unpaid_count ?? 0} บิล
                    </span>
                  </Link>

                  <Link
                    href="/orders?filter=production"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <Clock className="h-4 w-4 text-blue-600" />
                      กำลังผลิต / สกรีน
                    </span>
                    <span className="tabular-nums rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-bold text-blue-800">
                      {summary?.in_production_items ?? 0} ชิ้น
                    </span>
                  </Link>

                  <Link
                    href="/orders?filter=ready"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <Truck className="h-4 w-4 text-emerald-600" />
                      พร้อมแพ็กจัดส่ง
                    </span>
                    <span className="tabular-nums rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">
                      {summary?.ready_to_ship_count ?? 0} บิล
                    </span>
                  </Link>

                  <Link
                    href="/products"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                      สินค้าใกล้หมด (≤ 5 ชิ้น)
                    </span>
                    <span className="tabular-nums rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-bold text-red-700">
                      {summary?.low_stock_count ?? 0} รายการ
                    </span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* โปรไฟล์ผู้ใช้ + ปุ่มออกจากระบบ */}
        <div className="flex items-center gap-2 pl-0.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-white/15 text-xs font-bold text-white ring-1 ring-white/20">
            {getInitials(user?.full_name || "MN")}
          </div>
          <div className="hidden max-w-[120px] md:block">
            <div className="truncate text-xs font-semibold leading-tight text-white">
              {user?.full_name || "ผู้ใช้งาน"}
            </div>
            <div className="truncate text-[11px] text-teal-100/75">
              {formatRoleLabel(user?.role_name)}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="ออกจากระบบ"
            aria-label="ออกจากระบบ"
            className="rounded p-1.5 text-teal-100/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
