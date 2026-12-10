"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ClipboardList,
  ExternalLink,
  Loader2,
  Package,
  Play,
  Printer,
  RefreshCw,
  Truck,
  X,
  ZoomIn,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { listProductionSheet, updateOrderStatus } from "@/features/orders/api";
import {
  formatFulfillmentStatus,
  formatOrderType,
  formatPaymentStatus,
  formatSocialChannel,
  type FulfillmentStatus,
  type Order,
} from "@/features/orders/types";
import { formatOrderItemVariantLabel } from "@/features/orders/utils/order-helpers";
import { resolveAssetUrl } from "@/features/products/api";
import { ApiError } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

type ProductionTab = "PRODUCTION" | "READY_TO_SHIP";

export default function ProductionPage() {
  const queryClient = useQueryClient();
  const tenant = useAuthStore((s) => s.tenant);

  const [activeTab, setActiveTab] = useState<ProductionTab>("PRODUCTION");
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    title: string;
  } | null>(null);

  const statuses: FulfillmentStatus[] =
    activeTab === "PRODUCTION"
      ? ["PENDING", "IN_PRODUCTION"]
      : ["READY_TO_SHIP"];

  const sheetQuery = useQuery({
    queryKey: ["orders", "production-sheet", activeTab],
    queryFn: () => listProductionSheet(statuses),
  });

  const orders = sheetQuery.data ?? [];
  const totalPieces = orders.reduce(
    (sum, order) =>
      sum + (order.items ?? []).reduce((s, item) => s + item.quantity, 0),
    0
  );

  // เปลี่ยนสถานะใบงานทันทีจากหน้าใบงานผลิต
  async function handleAdvanceStatus(
    order: Order,
    nextStatus: FulfillmentStatus
  ) {
    setUpdatingOrderId(order.id);
    setActionError(null);
    try {
      await updateOrderStatus(order.id, { fulfillment_status: nextStatus });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("ไม่สามารถอัปเดตสถานะใบงานได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setUpdatingOrderId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* หัวเอกสารเฉพาะตอนสั่งพิมพ์ A4 */}
      <div className="print-only hidden border-b-2 border-slate-900 pb-3">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-950">
              ใบงานผลิตและแพ็กสินค้า — {tenant?.name || "Menage"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              หมวดงาน:{" "}
              {activeTab === "PRODUCTION"
                ? "รอดำเนินการและกำลังผลิต (เรียงตามลำดับมาก่อนทำก่อน)"
                : "พร้อมแพ็กจัดส่ง"}
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>พิมพ์เมื่อ: {formatThaiDateTime(new Date())}</div>
            <div className="tabular-nums font-semibold text-slate-900">
              รวม {orders.length} บิล ({totalPieces} ชิ้น)
            </div>
          </div>
        </div>
      </div>

      {/* แถบหัวหน้าจอปกติ (ซ่อนตอนพิมพ์) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            ใบงานผลิต / แพ็กของ
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            แสดงคิวงานเรียงตามลำดับเปิดบิลพร้อมรูป Mockup และโน้ตสั่งทำสำหรับฝ่ายผลิต
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void queryClient.invalidateQueries({
                queryKey: ["orders", "production-sheet"],
              });
            }}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                sheetQuery.isFetching && "animate-spin"
              )}
            />
            <span>รีเฟรช</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ใบงานผลิต</span>
          </button>
        </div>
      </div>

      {/* แถบสลับหมวดใบงาน + สรุปจำนวนคิว (ซ่อนตอนพิมพ์) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-300/80 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("PRODUCTION")}
            className={cn(
              "rounded border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "PRODUCTION"
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            รอดำเนินการ + กำลังผลิต
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("READY_TO_SHIP")}
            className={cn(
              "rounded border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "READY_TO_SHIP"
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            พร้อมแพ็กจัดส่ง
          </button>
        </div>

        <div className="tabular-nums text-xs font-semibold text-slate-600">
          คิวทั้งหมด {orders.length} บิล · รวม {totalPieces} ชิ้น
        </div>
      </div>

      {/* ข้อความแจ้งเตือนกรณีเปลี่ยนสถานะไม่สำเร็จ */}
      {actionError && (
        <div className="no-print flex items-center justify-between gap-2 rounded border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-1 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* รายการการ์ดใบงานต่อออเดอร์ */}
      {sheetQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-md border border-slate-300/80 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>กำลังโหลดใบงานผลิต...</span>
        </div>
      ) : sheetQuery.isError ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-slate-300/80 bg-white py-16 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              ไม่สามารถโหลดใบงานผลิตได้
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {sheetQuery.error instanceof Error
                ? sheetQuery.error.message
                : "กรุณาลองใหม่อีกครั้ง"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void sheetQuery.refetch()}
            className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-md border border-slate-300/80 bg-white px-6 py-16 text-center">
          <ClipboardList className="h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            {activeTab === "PRODUCTION"
              ? "ไม่มีคิวงานรอดำเนินการหรือกำลังผลิต"
              : "ไม่มีบิลที่รอแพ็กจัดส่งในตอนนี้"}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            เมื่อมีออเดอร์ใหม่เข้ามา รายการพร้อมรูป Mockup จะปรากฏเรียงตามลำดับที่นี่
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order, orderIndex) => {
            const typeBadge = formatOrderType(order.order_type);
            const fulfillmentBadge = formatFulfillmentStatus(
              order.fulfillment_status
            );
            const paymentBadge = formatPaymentStatus(order.payment_status);
            const items = order.items ?? [];
            const isUpdating = updatingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="print-break-avoid overflow-hidden rounded-md border border-slate-300/80 bg-white"
              >
                {/* หัวการ์ดใบงาน */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-bold text-slate-700">
                      คิว #{orderIndex + 1}
                    </span>
                    <Link
                      href={`/orders/${order.id}`}
                      className="tabular-nums text-sm font-bold text-slate-900 hover:text-brand-700 hover:underline"
                    >
                      {order.order_number}
                    </Link>
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 text-[11px] font-semibold",
                        typeBadge.badgeClass
                      )}
                    >
                      {typeBadge.label}
                    </span>
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 text-[11px] font-semibold",
                        fulfillmentBadge.badgeClass
                      )}
                    >
                      {fulfillmentBadge.label}
                    </span>
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 text-[11px] font-semibold",
                        paymentBadge.badgeClass
                      )}
                    >
                      {paymentBadge.label}
                    </span>
                  </div>

                  {/* ปุ่มเปลี่ยนสถานะใบงานทันที (ซ่อนตอนพิมพ์) */}
                  <div className="no-print flex flex-wrap items-center gap-2">
                    <PermissionGate permission="order.update">
                      {order.fulfillment_status === "PENDING" && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            void handleAdvanceStatus(order, "IN_PRODUCTION")
                          }
                          className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          <span>เริ่มผลิต</span>
                        </button>
                      )}

                      {order.fulfillment_status === "IN_PRODUCTION" && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            void handleAdvanceStatus(order, "READY_TO_SHIP")
                          }
                          className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>ผลิตเสร็จ / พร้อมแพ็ก</span>
                        </button>
                      )}

                      {order.fulfillment_status === "READY_TO_SHIP" && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            void handleAdvanceStatus(order, "SHIPPED")
                          }
                          className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Truck className="h-3.5 w-3.5" />
                          )}
                          <span>จัดส่งแล้ว</span>
                        </button>
                      )}
                    </PermissionGate>

                    <Link
                      href={`/orders/${order.id}`}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-700"
                    >
                      <span>ดูบิล</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                {/* ข้อมูลลูกค้าและเวลาสั่ง */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-2.5 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      ลูกค้า:{" "}
                      <strong className="text-slate-900">
                        {order.customer_name}
                      </strong>
                    </span>
                    {order.customer_phone && (
                      <span className="tabular-nums">
                        โทร {order.customer_phone}
                      </span>
                    )}
                    <span>
                      ช่องทาง {formatSocialChannel(order.social_channel)}
                      {order.social_name ? ` (${order.social_name})` : ""}
                    </span>
                  </div>
                  <span>เปิดบิล {formatThaiDateTime(order.created_at)}</span>
                </div>

                {/* รายการสินค้าพร้อมรูป Mockup ขนาดใหญ่ */}
                <div className="divide-y divide-slate-200 px-5">
                  {items.map((item) => {
                    const variantLabel = formatOrderItemVariantLabel(item);
                    const mockupUrl = resolveAssetUrl(item.mockup_image_url);

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-4 py-4 sm:flex-row sm:items-start"
                      >
                        {/* รูป Mockup ขนาดใหญ่เห็นรายละเอียดชัด */}
                        <div className="shrink-0">
                          {mockupUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: mockupUrl,
                                  title: `${order.order_number} · ${item.product_name_snapshot}`,
                                })
                              }
                              className="group relative block h-36 w-36 overflow-hidden rounded border border-slate-300 bg-slate-50"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={mockupUrl}
                                alt={item.product_name_snapshot}
                                className="h-full w-full object-cover"
                              />
                              <span className="no-print absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition-all group-hover:bg-slate-900/40 group-hover:opacity-100">
                                <ZoomIn className="h-5 w-5" />
                              </span>
                            </button>
                          ) : (
                            <div className="flex h-36 w-36 flex-col items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                              <Package className="h-6 w-6" />
                              <span className="mt-1 text-xs">ไม่มีรูป Mockup</span>
                            </div>
                          )}
                        </div>

                        {/* ชื่อสินค้า ตัวเลือก จำนวน และโน้ตสั่งทำ */}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="text-base font-bold text-slate-900">
                                {item.product_name_snapshot}
                              </h3>
                              <p className="mt-0.5 text-sm font-medium text-slate-600">
                                {variantLabel || "แบบมาตรฐาน (สินค้าชิ้นเดียว)"}
                              </p>
                            </div>

                            <div className="tabular-nums rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-right">
                              <div className="text-[11px] font-medium text-slate-500">
                                จำนวนผลิต
                              </div>
                              <div className="text-lg font-bold leading-tight text-slate-950">
                                × {item.quantity} ชิ้น
                              </div>
                            </div>
                          </div>

                          {item.custom_note && item.custom_note.trim() ? (
                            <div className="rounded border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
                              <span className="font-bold">โน้ตสั่งทำ: </span>
                              <span>{item.custom_note}</span>
                            </div>
                          ) : (
                            <div className="text-xs text-slate-400">
                              ไม่มีโน้ตสั่งทำเพิ่มเติม
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* หมายเหตุบิล / ที่อยู่จัดส่ง (กรณีแท็บพร้อมแพ็ก) */}
                {(order.note ||
                  (activeTab === "READY_TO_SHIP" && order.shipping_address)) && (
                  <div className="space-y-1.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-700">
                    {order.note && (
                      <div>
                        <span className="font-semibold text-slate-900">
                          หมายเหตุบิล:{" "}
                        </span>
                        <span>{order.note}</span>
                      </div>
                    )}
                    {activeTab === "READY_TO_SHIP" && order.shipping_address && (
                      <div>
                        <span className="font-semibold text-slate-900">
                          ที่อยู่จัดส่ง:{" "}
                        </span>
                        <span>{order.shipping_address}</span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal ดูรูป Mockup ขนาดใหญ่ */}
      {previewImage && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-md border border-slate-300 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {previewImage.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="ปิดรูปภาพ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-slate-100 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[68vh] w-auto rounded border border-slate-200 object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
