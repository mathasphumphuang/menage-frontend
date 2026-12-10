"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CreditCard,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { DatePickerInput } from "@/components/ui/DatePickerInput";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { getOrderSummary, listOrders } from "@/features/orders/api";
import {
  formatFulfillmentStatus,
  formatOrderType,
  formatPaymentStatus,
  formatSocialChannel,
  type Order,
} from "@/features/orders/types";
import { formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

type DashboardFilter =
  | "ALL"
  | "READY"
  | "PREORDER"
  | "UNPAID"
  | "IN_PRODUCTION"
  | "READY_TO_SHIP";

type DatePreset = "TODAY" | "7D" | "MONTH" | "ALL" | "CUSTOM";

// แปลงวันที่เป็นรูปแบบ YYYY-MM-DD ตามเวลาท้องถิ่นสำหรับช่อง input type="date"
function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// คืนช่วงวันเริ่มต้น-วันสิ้นสุดของตัวเลือกช่วงเวลายอดนิยม
function getPresetRange(preset: Exclude<DatePreset, "CUSTOM">): {
  start: string;
  end: string;
} {
  const now = new Date();
  const todayStr = toDateInputValue(now);

  if (preset === "TODAY") {
    return { start: todayStr, end: todayStr };
  }
  if (preset === "7D") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { start: toDateInputValue(start), end: todayStr };
  }
  if (preset === "MONTH") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toDateInputValue(start), end: todayStr };
  }
  return { start: "", end: "" };
}

// แปลงวันที่ YYYY-MM-DD เป็นข้อความภาษาไทยสั้นๆ เช่น 10 ธ.ค.
function formatShortThaiDate(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
  }).format(new Date(y, m - 1, d));
}

// สร้างข้อความสรุปรายการสินค้าหลักของบิลสำหรับตารางหน้าแรก
function summarizeOrderItems(order: Order) {
  const items = order.items ?? [];
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const mockupCount = items.filter((item) => Boolean(item.mockup_image_url)).length;
  const first = items[0];
  const label = first
    ? `${first.product_name_snapshot} × ${first.quantity}${
        items.length > 1 ? ` และอีก ${items.length - 1} รายการ` : ""
      }`
    : "-";
  return { label, totalQty, mockupCount };
}

export default function DashboardPage() {
  const tenant = useAuthStore((s) => s.tenant);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canReadOrders = hasPermission("order.read");

  // ค่าเริ่มต้นเป็น "เดือนนี้" แยกค่าช่องกรอก (draft) ออกจากค่าที่ยิง API จริง (applied) เพื่อไม่ให้ยิง fetch หลายรอบระหว่างเลือกวันที่
  const initialRange = getPresetRange("MONTH");
  const [draftStartDate, setDraftStartDate] = useState(initialRange.start);
  const [draftEndDate, setDraftEndDate] = useState(initialRange.end);
  const [appliedRange, setAppliedRange] = useState<{
    preset: DatePreset;
    start: string;
    end: string;
  }>({
    preset: "MONTH",
    start: initialRange.start,
    end: initialRange.end,
  });
  const [filter, setFilter] = useState<DashboardFilter>("ALL");

  const isAllTime =
    appliedRange.preset === "ALL" ||
    (!appliedRange.start && !appliedRange.end);

  function applyPreset(preset: Exclude<DatePreset, "CUSTOM">) {
    const range = getPresetRange(preset);
    setDraftStartDate(range.start);
    setDraftEndDate(range.end);
    setAppliedRange({
      preset,
      start: range.start,
      end: range.end,
    });
  }

  function handleDraftStartChange(value: string) {
    setDraftStartDate(value);
    if (value && draftEndDate && value > draftEndDate) {
      setDraftEndDate(value);
    }
  }

  function handleDraftEndChange(value: string) {
    setDraftEndDate(value);
    if (value && draftStartDate && value < draftStartDate) {
      setDraftStartDate(value);
    }
  }

  // กดปุ่มค้นหาเพื่อดึงข้อมูลยอดขายและรายการออเดอร์ตามช่วงวันที่ที่เลือกทีเดียว
  function handleApplyDateSearch(e: React.FormEvent) {
    e.preventDefault();
    let start = draftStartDate;
    let end = draftEndDate;
    if (start && end && start > end) {
      end = start;
      setDraftEndDate(end);
    }
    const nextPreset: DatePreset = !start && !end ? "ALL" : "CUSTOM";
    setAppliedRange({ preset: nextPreset, start, end });
  }

  const periodBadgeLabel =
    appliedRange.preset === "TODAY"
      ? "วันนี้"
      : appliedRange.preset === "7D"
        ? "7 วันล่าสุด"
        : appliedRange.preset === "MONTH"
          ? "เดือนนี้"
          : isAllTime
            ? "ทั้งหมด"
            : appliedRange.start && appliedRange.end
              ? appliedRange.start === appliedRange.end
                ? formatShortThaiDate(appliedRange.start)
                : `${formatShortThaiDate(appliedRange.start)} – ${formatShortThaiDate(appliedRange.end)}`
              : appliedRange.start
                ? `ตั้งแต่ ${formatShortThaiDate(appliedRange.start)}`
                : `ถึง ${formatShortThaiDate(appliedRange.end)}`;

  const summaryQuery = useQuery({
    queryKey: [
      "orders",
      "summary",
      isAllTime ? "ALL" : appliedRange.start,
      isAllTime ? "ALL" : appliedRange.end,
    ],
    queryFn: () =>
      getOrderSummary(
        isAllTime
          ? { all: true }
          : {
              start_date: appliedRange.start || undefined,
              end_date: appliedRange.end || undefined,
            }
      ),
    enabled: canReadOrders,
  });

  const ordersQuery = useQuery({
    queryKey: [
      "orders",
      "dashboard-recent",
      isAllTime ? "ALL" : appliedRange.start,
      isAllTime ? "ALL" : appliedRange.end,
    ],
    queryFn: () =>
      listOrders({
        start_date: isAllTime ? undefined : appliedRange.start || undefined,
        end_date: isAllTime ? undefined : appliedRange.end || undefined,
        limit: 20,
      }),
    enabled: canReadOrders,
  });

  const summary = summaryQuery.data;
  const recentOrders = ordersQuery.data ?? [];

  const filteredOrders = recentOrders.filter((o) => {
    if (filter === "ALL") return true;
    if (filter === "READY" || filter === "PREORDER") {
      return o.order_type === filter;
    }
    if (filter === "UNPAID") {
      return (
        o.payment_status === "UNPAID" && o.fulfillment_status !== "CANCELLED"
      );
    }
    return o.fulfillment_status === filter;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* แถบหัวหน้าจอ + ตัวกรองช่วงวันที่ */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            ภาพรวม
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            ยอดขายและคิวงานของร้าน {tenant?.name || "ของคุณ"}
          </p>
        </div>

        {/* แถบเลือกช่วงวันที่: ปุ่มช่วงด่วน + วันเริ่มต้น - วันสิ้นสุด */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded border border-slate-300 bg-white p-0.5 text-xs">
            {(
              [
                { id: "TODAY", label: "วันนี้" },
                { id: "7D", label: "7 วัน" },
                { id: "MONTH", label: "เดือนนี้" },
                { id: "ALL", label: "ทั้งหมด" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyPreset(item.id)}
                className={cn(
                  "rounded px-2.5 py-1.5 font-medium transition-colors",
                  appliedRange.preset === item.id
                    ? "bg-brand-600 font-semibold text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleApplyDateSearch}
            className="flex flex-wrap items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <label htmlFor="dash-start-date" className="text-slate-500">
              เริ่ม
            </label>
            <DatePickerInput
              id="dash-start-date"
              value={draftStartDate}
              onChange={handleDraftStartChange}
              ariaLabel="วันเริ่มต้น (dd/mm/yyyy)"
            />
            <span className="text-slate-400">ถึง</span>
            <DatePickerInput
              id="dash-end-date"
              value={draftEndDate}
              onChange={handleDraftEndChange}
              ariaLabel="วันสิ้นสุด (dd/mm/yyyy)"
            />
            <button
              type="submit"
              className="ml-0.5 inline-flex items-center gap-1 rounded bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span>ค้นหา</span>
            </button>
          </form>
        </div>
      </div>

      {/* แถวบน: 2 กล่องสรุปหลักคู่กัน (ทรงเหลี่ยมคมเป็นทางการ) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ซ้าย: สรุปยอดขายตามช่วงวันที่เลือก */}
        <div className="flex flex-col justify-between gap-4 rounded-md border border-slate-300/80 bg-white p-5 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <span>ยอดขายรวม</span>
                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {periodBadgeLabel}
                </span>
              </div>
              <div className="tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-slate-900">
                {summaryQuery.isLoading
                  ? "..."
                  : formatTHB(summary?.today_revenue ?? 0)}
              </div>
              <div className="tabular-nums mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>
                  เฉลี่ย{" "}
                  <strong className="font-semibold text-slate-700">
                    {formatTHB(summary?.period_avg_order ?? 0)}
                  </strong>{" "}
                  / บิล
                </span>
                <span>·</span>
                <span>
                  ค้างรับ{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      (summary?.period_unpaid_amount ?? 0) > 0
                        ? "text-amber-700"
                        : "text-slate-700"
                    )}
                  >
                    {formatTHB(summary?.period_unpaid_amount ?? 0)}
                  </strong>
                </span>
                {(summary?.period_cancelled_count ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-red-600">
                      ยกเลิก {summary?.period_cancelled_count} บิล
                    </span>
                  </>
                )}
              </div>
            </div>

            <span className="tabular-nums inline-flex shrink-0 items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-600">
              บิลทั้งหมด {summary?.total_orders_count ?? 0} บิล
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 border-t border-slate-200 pt-4">
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">จำนวนบิลในช่วง</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-slate-900">
                {summary?.today_orders_count ?? 0} บิล
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">โอนครบแล้ว</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-emerald-700">
                {formatTHB(summary?.today_full_paid ?? 0)}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">ยอดมัดจำพรีฯ</div>
              <div className="tabular-nums mt-0.5 text-base font-bold text-slate-900">
                {formatTHB(summary?.today_deposit_paid ?? 0)}
              </div>
            </div>
          </div>
        </div>

        {/* ขวา: คิวงานที่ต้องจัดการ 4 ช่อง */}
        <div className="flex flex-col justify-between gap-3.5 rounded-md border border-slate-300/80 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              งานที่ต้องจัดการตอนนี้
            </div>
            <span className="text-xs text-slate-400">
              คลิกเพื่อกรองหรือเปิดหน้าจัดการ
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFilter("UNPAID")}
              className={cn(
                "rounded border p-3 text-left transition-colors",
                filter === "UNPAID"
                  ? "border-amber-500 bg-amber-100/70"
                  : "border-amber-300 bg-amber-50/70 hover:bg-amber-100/70"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-900">
                  รอตรวจสลิป
                </span>
                <CreditCard className="h-4 w-4 text-amber-700" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-bold text-amber-950">
                {summary?.unpaid_count ?? 0}{" "}
                <span className="text-xs font-medium">บิล</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFilter("IN_PRODUCTION")}
              className={cn(
                "rounded border p-3 text-left transition-colors",
                filter === "IN_PRODUCTION"
                  ? "border-blue-400 bg-blue-100/70"
                  : "border-blue-200 bg-blue-50/70 hover:bg-blue-100/70"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-900">
                  กำลังผลิต / สกรีน
                </span>
                <FileText className="h-4 w-4 text-blue-700" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-bold text-blue-950">
                {summary?.in_production_items ?? 0}{" "}
                <span className="text-xs font-medium">ชิ้น</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFilter("READY_TO_SHIP")}
              className={cn(
                "rounded border p-3 text-left transition-colors",
                filter === "READY_TO_SHIP"
                  ? "border-emerald-400 bg-emerald-100/70"
                  : "border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-900">
                  พร้อมแพ็กจัดส่ง
                </span>
                <Truck className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-bold text-emerald-950">
                {summary?.ready_to_ship_count ?? 0}{" "}
                <span className="text-xs font-medium">บิล</span>
              </div>
            </button>

            <Link
              href="/products"
              className="rounded border border-red-200 bg-red-50/70 p-3 text-left transition-colors hover:bg-red-100/70"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-red-900">
                  สินค้าใกล้หมด
                </span>
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
              <div className="tabular-nums mt-1 text-xl font-bold text-red-950">
                {summary?.low_stock_count ?? 0}{" "}
                <span className="text-xs font-medium">รายการ</span>
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* แถวล่าง: ตารางออเดอร์ในช่วงวันที่เลือก */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              รายการออเดอร์ ({periodBadgeLabel})
            </h2>
            <Link
              href="/orders"
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              ดูทั้งหมด
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded border border-slate-200 bg-white p-0.5 text-xs">
            {(
              [
                { id: "ALL", label: "ทั้งหมด" },
                { id: "READY", label: "พร้อมส่ง" },
                { id: "PREORDER", label: "พรีออเดอร์" },
                { id: "UNPAID", label: "รอตรวจสลิป" },
                { id: "IN_PRODUCTION", label: "กำลังผลิต" },
                { id: "READY_TO_SHIP", label: "พร้อมส่งของ" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={
                  filter === tab.id
                    ? "rounded bg-brand-600 px-3 py-1 font-semibold text-white"
                    : "rounded px-3 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {ordersQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            <span>กำลังโหลดรายการออเดอร์...</span>
          </div>
        ) : ordersQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <AlertCircle className="h-7 w-7 text-red-500" />
            <p className="text-sm font-semibold text-slate-900">
              ไม่สามารถโหลดข้อมูลออเดอร์ได้
            </p>
            <button
              type="button"
              onClick={() => void ordersQuery.refetch()}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : recentOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <ShoppingBag className="h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              ไม่พบรายการออเดอร์ในช่วง ({periodBadgeLabel})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              ลองเปลี่ยนช่วงวันที่ หรือเริ่มเปิดบิลใหม่เพื่อติดตามยอดขายและคิวงานผลิต
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {!isAllTime && (
                <button
                  type="button"
                  onClick={() => applyPreset("ALL")}
                  className="rounded border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ดูออเดอร์ทั้งหมด
                </button>
              )}
              <PermissionGate permission="order.create">
                <Link
                  href="/orders/new"
                  className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>เปิดบิลใหม่</span>
                </Link>
              </PermissionGate>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-2.5">เลขบิล</th>
                  <th className="px-4 py-2.5">ลูกค้า</th>
                  <th className="px-4 py-2.5">รายการสินค้า</th>
                  <th className="px-4 py-2.5 text-right">ยอดสุทธิ</th>
                  <th className="px-4 py-2.5">สถานะ</th>
                  <th className="px-5 py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-sm text-slate-500"
                    >
                      ไม่พบรายการออเดอร์ที่ตรงกับเงื่อนไข
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const typeBadge = formatOrderType(order.order_type);
                    const paymentBadge = formatPaymentStatus(
                      order.payment_status
                    );
                    const fulfillmentBadge = formatFulfillmentStatus(
                      order.fulfillment_status
                    );
                    const itemSummary = summarizeOrderItems(order);

                    return (
                      <tr
                        key={order.id}
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-5 py-3">
                          <Link
                            href={`/orders/${order.id}`}
                            className="tabular-nums font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                          >
                            {order.order_number}
                          </Link>
                          <div className="mt-0.5">
                            <span
                              className={cn(
                                "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                                typeBadge.badgeClass
                              )}
                            >
                              {typeBadge.label}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {order.customer_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            ช่องทาง {formatSocialChannel(order.social_channel)}
                            {order.social_name ? ` (${order.social_name})` : ""}
                          </div>
                        </td>

                        <td className="max-w-[260px] px-4 py-3 text-sm text-slate-700">
                          <div className="truncate">{itemSummary.label}</div>
                          {itemSummary.mockupCount > 0 && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded border border-brand-600/30 bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                              <ImageIcon className="h-3 w-3" />
                              <span>มีรูป Mockup</span>
                            </span>
                          )}
                        </td>

                        <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900">
                          {formatTHB(order.total_amount)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                                paymentBadge.badgeClass
                              )}
                            >
                              {paymentBadge.label}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                                fulfillmentBadge.badgeClass
                              )}
                            >
                              {fulfillmentBadge.label}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <Link
                            href={`/orders/${order.id}`}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                          >
                            ดูบิล
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
