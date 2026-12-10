"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { listOrders } from "@/features/orders/api";
import {
  formatFulfillmentStatus,
  formatOrderType,
  formatPaymentStatus,
  formatSocialChannel,
  type FulfillmentStatus,
  type Order,
  type OrderType,
  type PaymentStatus,
} from "@/features/orders/types";
import { listPreorderLots } from "@/features/preorders/api";
import { formatThaiDateTime, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";

type StatusTabId =
  | "ALL"
  | "UNPAID"
  | "IN_PRODUCTION"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "CANCELLED";

const STATUS_TABS: {
  id: StatusTabId;
  label: string;
  queryFilter?: string;
}[] = [
  { id: "ALL", label: "ทั้งหมด" },
  { id: "UNPAID", label: "รอชำระ", queryFilter: "slip" },
  { id: "IN_PRODUCTION", label: "กำลังผลิต", queryFilter: "production" },
  { id: "READY_TO_SHIP", label: "พร้อมจัดส่ง", queryFilter: "ready" },
  { id: "SHIPPED", label: "จัดส่งแล้ว" },
  { id: "CANCELLED", label: "ยกเลิก" },
];

// แปลงค่า query ?filter= จาก Sidebar sub-menu เป็นแท็บสถานะที่ตรงกัน
function resolveTabFromQuery(filterParam: string | null): StatusTabId {
  switch (filterParam) {
    case "slip":
      return "UNPAID";
    case "production":
      return "IN_PRODUCTION";
    case "ready":
      return "READY_TO_SHIP";
    default:
      return "ALL";
  }
}

// สรุปจำนวนชิ้นและชื่อสินค้าหลักในบิลเพื่อแสดงในตาราง
function summarizeOrderItems(order: Order) {
  const items = order.items ?? [];
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const mockupCount = items.filter((item) => Boolean(item.mockup_image_url)).length;
  const firstItem = items[0];
  const primaryText = firstItem
    ? `${firstItem.product_name_snapshot}${
        items.length > 1 ? ` และอีก ${items.length - 1} รายการ` : ""
      }`
    : "-";
  return {
    lineCount: items.length,
    totalQty,
    mockupCount,
    primaryText,
  };
}

function OrdersListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const urlFilter = searchParams.get("filter");
  const preorderLotIdParam = searchParams.get("preorder_lot_id") ?? "";
  const [activeTab, setActiveTab] = useState<StatusTabId>(() =>
    resolveTabFromQuery(urlFilter)
  );
  const [orderTypeFilter, setOrderTypeFilter] = useState<OrderType | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // ซิงก์แท็บเมื่อผู้ใช้คลิกเมนูย่อยจาก Sidebar (?filter=slip|production|ready)
  useEffect(() => {
    setActiveTab(resolveTabFromQuery(urlFilter));
  }, [urlFilter]);

  // หน่วงเวลาการพิมพ์ค้นหาเพื่อลดการยิง API ซ้ำระหว่างพิมพ์ภาษาไทย
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // แปลงแท็บที่เลือกเป็นพารามิเตอร์ query ส่งให้ Backend
  const paymentStatusParam: PaymentStatus | "" =
    activeTab === "UNPAID" ? "UNPAID" : "";
  const fulfillmentStatusParam: FulfillmentStatus | "" =
    activeTab === "IN_PRODUCTION" ||
    activeTab === "READY_TO_SHIP" ||
    activeTab === "SHIPPED" ||
    activeTab === "CANCELLED"
      ? activeTab
      : "";

  // ดึงข้อมูลรอบพรีออเดอร์เพื่อแสดงรหัส/ชื่อล็อตเมื่อกรองด้วย ?preorder_lot_id=
  const lotsQuery = useQuery({
    queryKey: ["preorder-lots", "ALL"],
    queryFn: () => listPreorderLots(),
    enabled: Boolean(preorderLotIdParam),
  });
  const activeLot = (lotsQuery.data ?? []).find(
    (lot) => lot.id === preorderLotIdParam
  );

  const ordersQuery = useQuery({
    queryKey: [
      "orders",
      "list",
      {
        search: debouncedSearch,
        order_type: orderTypeFilter,
        payment_status: paymentStatusParam,
        fulfillment_status: fulfillmentStatusParam,
        preorder_lot_id: preorderLotIdParam,
      },
    ],
    queryFn: () =>
      listOrders({
        search: debouncedSearch || undefined,
        order_type: orderTypeFilter || undefined,
        payment_status: paymentStatusParam || undefined,
        fulfillment_status: fulfillmentStatusParam || undefined,
        preorder_lot_id: preorderLotIdParam || undefined,
        limit: 50,
      }),
  });

  // กรณีเลือกแท็บ "รอชำระ" ซ่อนบิลที่ยกเลิกแล้วออกเพื่อให้เห็นเฉพาะบิลที่ต้องติดตามจริง
  const rawOrders = ordersQuery.data ?? [];
  const orders =
    activeTab === "UNPAID"
      ? rawOrders.filter((o) => o.fulfillment_status !== "CANCELLED")
      : rawOrders;

  const hasFilters =
    Boolean(debouncedSearch) ||
    Boolean(orderTypeFilter) ||
    Boolean(preorderLotIdParam) ||
    activeTab !== "ALL";

  function handleSelectTab(tab: StatusTabId) {
    setActiveTab(tab);
    const matched = STATUS_TABS.find((t) => t.id === tab);
    const nextParams = new URLSearchParams();
    if (matched?.queryFilter) {
      nextParams.set("filter", matched.queryFilter);
    }
    if (preorderLotIdParam) {
      nextParams.set("preorder_lot_id", preorderLotIdParam);
    }
    const qs = nextParams.toString();
    router.replace(`/orders${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function clearPreorderLotFilter() {
    const nextParams = new URLSearchParams();
    const matched = STATUS_TABS.find((t) => t.id === activeTab);
    if (matched?.queryFilter) {
      nextParams.set("filter", matched.queryFilter);
    }
    const qs = nextParams.toString();
    router.replace(`/orders${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function clearFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setOrderTypeFilter("");
    setActiveTab("ALL");
    router.replace("/orders", { scroll: false });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* หัวหน้าจอ + ปุ่มเปิดบิลใหม่ */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            รายการออเดอร์ทั้งหมด
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            ค้นหา ตรวจสอบสถานะการโอนเงิน และติดตามการจัดส่งทุกบิลของร้าน
          </p>
        </div>

        <PermissionGate permission="order.create">
          <Link
            href="/orders/new"
            className="inline-flex items-center gap-2 rounded bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>เปิดบิลใหม่</span>
          </Link>
        </PermissionGate>
      </div>

      {/* แถบแจ้งเตือนตัวกรองรอบพรีออเดอร์เมื่อเปิดจาก ?preorder_lot_id= */}
      {preorderLotIdParam && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-600/30 bg-brand-50 px-4 py-3 text-sm text-brand-900">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-brand-700" />
            <span>
              กำลังแสดงบิลในรอบพรีออเดอร์:{" "}
              <strong className="font-bold">
                {activeLot
                  ? `${activeLot.lot_code} — ${activeLot.title}`
                  : preorderLotIdParam}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/preorders"
              className="rounded border border-brand-600/30 bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100/50"
            >
              กลับหน้าล็อตพรีออเดอร์
            </Link>
            <button
              type="button"
              onClick={clearPreorderLotFilter}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>ล้างตัวกรองล็อต</span>
            </button>
          </div>
        </div>
      )}

      {/* แถบค้นหา + ตัวกรองประเภทบิล + แท็บสถานะ */}
      <div className="space-y-3 rounded-md border border-slate-300/80 bg-white p-3.5">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="ค้นหาเลขบิล ชื่อลูกค้า เบอร์โทร หรือชื่อแชต..."
              className="w-full rounded border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="ล้างคำค้นหา"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={orderTypeFilter}
            onChange={(e) =>
              setOrderTypeFilter(e.target.value as OrderType | "")
            }
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none md:w-48"
          >
            <option value="">ทุกประเภทออเดอร์</option>
            <option value="READY">พร้อมส่ง (ตัดสต๊อก)</option>
            <option value="PREORDER">พรีออเดอร์</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="shrink-0 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>

        {/* แท็บกรองตามสถานะ */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3">
          {STATUS_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={cn(
                  "rounded border px-3 py-1.5 text-xs font-semibold transition-colors",
                  isSelected
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ตารางรายการออเดอร์ */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            รายการคำสั่งซื้อ ({orders.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: ["orders"] });
            }}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                ordersQuery.isFetching && "animate-spin"
              )}
            />
            <span>รีเฟรช</span>
          </button>
        </div>

        {ordersQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            <span>กำลังโหลดรายการออเดอร์...</span>
          </div>
        ) : ordersQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                ไม่สามารถโหลดรายการออเดอร์ได้
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {ordersQuery.error instanceof Error
                  ? ordersQuery.error.message
                  : "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void ordersQuery.refetch()}
              className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <ShoppingBag className="h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              {hasFilters
                ? "ไม่พบออเดอร์ที่ตรงกับเงื่อนไข"
                : "ยังไม่มีคำสั่งซื้อในระบบ"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hasFilters
                ? "ลองเปลี่ยนคำค้นหาหรือเลือกแท็บสถานะอื่นเพื่อดูรายการบิล"
                : "เริ่มเปิดบิลแรกเพื่อบันทึกคำสั่งซื้อและตัดสต๊อกอัตโนมัติ"}
            </p>
            <div className="mt-4">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              ) : (
                <PermissionGate permission="order.create">
                  <Link
                    href="/orders/new"
                    className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>เปิดบิลใหม่</span>
                  </Link>
                </PermissionGate>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-2.5">เลขบิล / วันที่</th>
                  <th className="px-4 py-2.5">ลูกค้า / ช่องทาง</th>
                  <th className="px-3 py-2.5">ประเภท</th>
                  <th className="px-4 py-2.5">รายการสินค้า</th>
                  <th className="px-4 py-2.5 text-right">ยอดสุทธิ</th>
                  <th className="px-3 py-2.5">การชำระเงิน</th>
                  <th className="px-3 py-2.5">สถานะงาน</th>
                  <th className="px-5 py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {orders.map((order) => {
                  const typeBadge = formatOrderType(order.order_type);
                  const paymentBadge = formatPaymentStatus(order.payment_status);
                  const fulfillmentBadge = formatFulfillmentStatus(
                    order.fulfillment_status
                  );
                  const summary = summarizeOrderItems(order);

                  return (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-5 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          className="tabular-nums font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                        >
                          {order.order_number}
                        </Link>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {formatThaiDateTime(order.created_at)}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {order.customer_name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span>{formatSocialChannel(order.social_channel)}</span>
                          {order.social_name && (
                            <span>({order.social_name})</span>
                          )}
                          {order.customer_phone && (
                            <span className="tabular-nums">
                              · {order.customer_phone}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                            typeBadge.badgeClass
                          )}
                        >
                          {typeBadge.label}
                        </span>
                      </td>

                      <td className="max-w-[260px] px-4 py-3">
                        <div className="truncate text-sm text-slate-800">
                          {summary.primaryText}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="tabular-nums">
                            {summary.lineCount} รายการ ({summary.totalQty} ชิ้น)
                          </span>
                          {summary.mockupCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded border border-brand-600/30 bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">
                              <ImageIcon className="h-3 w-3" />
                              <span>มีรูป Mockup ({summary.mockupCount})</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right">
                        <div className="font-bold text-slate-900">
                          {formatTHB(order.total_amount)}
                        </div>
                        {order.paid_amount > 0 &&
                          order.paid_amount < order.total_amount && (
                            <div className="mt-0.5 text-[11px] text-sky-700">
                              ชำระแล้ว {formatTHB(order.paid_amount)}
                            </div>
                          )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                            paymentBadge.badgeClass
                          )}
                        >
                          {paymentBadge.label}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                            fulfillmentBadge.badgeClass
                          )}
                        >
                          {fulfillmentBadge.label}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <Link
                          href={`/orders/${order.id}`}
                          className="inline-flex items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                        >
                          ดูบิล
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>กำลังโหลดหน้ารายการออเดอร์...</span>
        </div>
      }
    >
      <OrdersListContent />
    </Suspense>
  );
}
