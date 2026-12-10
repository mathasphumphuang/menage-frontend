"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  Check,
  ExternalLink,
  Layers,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import {
  createPreorderLot,
  listPreorderLots,
  updatePreorderLotStatus,
} from "@/features/preorders/api";
import {
  formatPreorderLotStatus,
  PREORDER_LOT_STATUS_OPTIONS,
  type PreorderLot,
  type PreorderLotStatus,
} from "@/features/preorders/types";
import { ApiError } from "@/lib/api-client";
import { formatThaiDate, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";

type StatusFilter = "" | PreorderLotStatus;

const FILTER_TABS: { id: StatusFilter; label: string }[] = [
  { id: "", label: "ทั้งหมด" },
  { id: "OPEN", label: "เปิดรับออเดอร์" },
  { id: "CLOSED", label: "ปิดรับรอบแล้ว" },
  { id: "ORDERED_FROM_SUPPLIER", label: "สั่งผลิต / นำเข้าแล้ว" },
  { id: "ARRIVED", label: "ของเข้าคลังแล้ว" },
];

export default function PreordersPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [updatingLotId, setUpdatingLotId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal สร้างล็อตใหม่
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [lotCodeInput, setLotCodeInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [arrivalDateInput, setArrivalDateInput] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal ยืนยัน "ของเข้าคลังแล้ว (อัปเดตทั้งล็อต)"
  const [confirmArrivedLot, setConfirmArrivedLot] =
    useState<PreorderLot | null>(null);

  const lotsQuery = useQuery({
    queryKey: ["preorder-lots", statusFilter || "ALL"],
    queryFn: () => listPreorderLots(statusFilter),
  });

  const lots = lotsQuery.data ?? [];

  function resetCreateForm() {
    setLotCodeInput("");
    setTitleInput("");
    setArrivalDateInput("");
    setCreateError(null);
  }

  // สร้างรอบพรีออเดอร์ใหม่
  async function handleCreateLot(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const code = lotCodeInput.trim();
    const title = titleInput.trim();
    if (!code) {
      setCreateError("กรุณาระบุรหัสล็อต เช่น LOT-2026-01");
      return;
    }
    if (!title) {
      setCreateError("กรุณาระบุชื่อรอบพรีออเดอร์");
      return;
    }

    setCreating(true);
    try {
      const created = await createPreorderLot({
        lot_code: code,
        title,
        expected_arrival_date: arrivalDateInput.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["preorder-lots"] });
      setCreateModalOpen(false);
      resetCreateForm();
      setActionError(null);
      setFeedbackMessage(
        `สร้างรอบพรีออเดอร์ ${created.lot_code} (${created.title}) เรียบร้อยแล้ว`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setCreateError(err.message);
      } else {
        setCreateError("ไม่สามารถสร้างรอบพรีออเดอร์ได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setCreating(false);
    }
  }

  // เปลี่ยนสถานะรอบพรีออเดอร์
  async function handleChangeStatus(
    lot: PreorderLot,
    nextStatus: PreorderLotStatus
  ) {
    if (lot.status === nextStatus) return;

    // หากเปลี่ยนเป็น ARRIVED ให้ยืนยันก่อนเพื่อป้องกันการอัปเดตบิลทั้งล็อตโดยไม่ตั้งใจ
    if (nextStatus === "ARRIVED" && confirmArrivedLot?.id !== lot.id) {
      setConfirmArrivedLot(lot);
      return;
    }

    setUpdatingLotId(lot.id);
    setActionError(null);
    setFeedbackMessage(null);
    try {
      const result = await updatePreorderLotStatus(lot.id, {
        status: nextStatus,
      });
      setConfirmArrivedLot(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["preorder-lots"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
      ]);

      if (nextStatus === "ARRIVED") {
        setFeedbackMessage(
          result.updated_orders_count > 0
            ? `อัปเดตล็อต ${result.lot.lot_code} เป็น "ของเข้าคลังแล้ว" สำเร็จ — เปลี่ยนสถานะบิลที่ชำระครบแล้วเป็น "พร้อมจัดส่ง" จำนวน ${result.updated_orders_count} บิล`
            : `อัปเดตล็อต ${result.lot.lot_code} เป็น "ของเข้าคลังแล้ว" สำเร็จ (ไม่มีบิลรอจัดส่งที่ต้องเปลี่ยนสถานะเพิ่มเติม)`
        );
      } else {
        const badge = formatPreorderLotStatus(result.lot.status);
        setFeedbackMessage(
          `เปลี่ยนสถานะล็อต ${result.lot.lot_code} เป็น "${badge.label}" เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("ไม่สามารถอัปเดตสถานะล็อตได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setUpdatingLotId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* หัวหน้าจอ + ปุ่มสร้างล็อตใหม่ */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            รอบพรีออเดอร์ (Pre-order Lots)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            จัดกลุ่มบิลพรีออเดอร์ตามรอบนำเข้าและอัปเดตสถานะของเข้าคลังพร้อมกันทั้งล็อต
          </p>
        </div>

        <PermissionGate permission="preorder.manage">
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>สร้างล็อตใหม่</span>
          </button>
        </PermissionGate>
      </div>

      {/* แจ้งเตือนผลการอัปเดต / ข้อผิดพลาด */}
      {feedbackMessage && (
        <div className="flex items-center justify-between gap-3 rounded border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-1 text-red-700 hover:bg-red-100"
            aria-label="ปิดข้อความผิดพลาด"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* แถบกรองสถานะ */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-300/80 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id || "ALL"}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "rounded border px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["preorder-lots"] });
          }}
          className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", lotsQuery.isFetching && "animate-spin")}
          />
          <span>รีเฟรช</span>
        </button>
      </div>

      {/* รายการรอบพรีออเดอร์ */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            รายการรอบพรีออเดอร์ ({lots.length})
          </h2>
          <span className="text-xs text-slate-500">
            บิลที่ชำระครบแล้วในล็อตจะปรับเป็น &quot;พร้อมจัดส่ง&quot; ทันทีเมื่อกดของเข้าคลัง
          </span>
        </div>

        {lotsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            <span>กำลังโหลดรายการรอบพรีออเดอร์...</span>
          </div>
        ) : lotsQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                ไม่สามารถโหลดรายการรอบพรีออเดอร์ได้
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {lotsQuery.error instanceof Error
                  ? lotsQuery.error.message
                  : "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void lotsQuery.refetch()}
              className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : lots.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Layers className="h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              {statusFilter
                ? "ไม่พบรอบพรีออเดอร์ในสถานะที่เลือก"
                : "ยังไม่มีรอบพรีออเดอร์ในระบบ"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {statusFilter
                ? "ลองเลือกตัวกรองสถานะอื่น หรือสร้างรอบพรีออเดอร์ใหม่"
                : "สร้างรอบพรีออเดอร์แรกเพื่อผูกบิลสั่งจองและติดตามกำหนดของเข้าคลัง"}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {statusFilter && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("")}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ดูทั้งหมด
                </button>
              )}
              <PermissionGate permission="preorder.manage">
                <button
                  type="button"
                  onClick={() => {
                    resetCreateForm();
                    setCreateModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>สร้างล็อตใหม่</span>
                </button>
              </PermissionGate>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {lots.map((lot) => {
              const badge = formatPreorderLotStatus(lot.status);
              const isBusy = updatingLotId === lot.id;

              return (
                <div
                  key={lot.id}
                  className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50/60 lg:flex-row lg:items-center lg:justify-between"
                >
                  {/* ข้อมูลหลักของล็อต */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-base font-bold text-slate-900">
                        {lot.lot_code}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                          badge.badgeClass
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-800">
                      {lot.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          คาดของเข้า:{" "}
                          <strong className="font-semibold text-slate-700">
                            {lot.expected_arrival_date
                              ? formatThaiDate(lot.expected_arrival_date)
                              : "ยังไม่ระบุ"}
                          </strong>
                        </span>
                      </span>
                      <span>สร้างเมื่อ {formatThaiDate(lot.created_at)}</span>
                    </div>
                  </div>

                  {/* ตัวเลขสรุปบิลและยอดรวมในล็อต */}
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-80 lg:shrink-0">
                    <div className="rounded border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[11px] text-slate-500">จำนวนบิล</div>
                      <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-900">
                        {lot.orders_count} บิล
                      </div>
                    </div>

                    <div className="rounded border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[11px] text-slate-500">ค้างชำระ</div>
                      <div
                        className={cn(
                          "tabular-nums mt-0.5 text-sm font-bold",
                          lot.unpaid_orders_count > 0
                            ? "text-amber-700"
                            : "text-emerald-700"
                        )}
                      >
                        {lot.unpaid_orders_count} บิล
                      </div>
                    </div>

                    <div className="rounded border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[11px] text-slate-500">ยอดรวมล็อต</div>
                      <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-900">
                        {formatTHB(lot.total_amount)}
                      </div>
                    </div>
                  </div>

                  {/* ปุ่มจัดการล็อต + ลิงก์ดูบิล */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                    <Link
                      href={`/orders?preorder_lot_id=${lot.id}`}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                    >
                      <span>ดูบิลในล็อต</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>

                    <PermissionGate permission="preorder.manage">
                      <select
                        value={lot.status}
                        disabled={isBusy}
                        aria-label={`เปลี่ยนสถานะล็อต ${lot.lot_code}`}
                        onChange={(e) =>
                          void handleChangeStatus(
                            lot,
                            e.target.value as PreorderLotStatus
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-brand-600 focus:outline-none disabled:opacity-60"
                      >
                        {PREORDER_LOT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {lot.status !== "ARRIVED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmArrivedLot(lot)}
                          className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <PackageCheck className="h-3.5 w-3.5" />
                          )}
                          <span>ของเข้าคลังแล้ว (อัปเดตทั้งล็อต)</span>
                        </button>
                      )}
                    </PermissionGate>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal สร้างรอบพรีออเดอร์ใหม่ */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!creating) setCreateModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-md border border-slate-300/80 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  สร้างรอบพรีออเดอร์ใหม่
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  กำหนดรหัสล็อต ชื่อรอบ และวันที่คาดว่าสินค้าจะเข้าคลัง
                </p>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={() => setCreateModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLot} className="space-y-4 p-5">
              <div>
                <label
                  htmlFor="lot-code"
                  className="block text-xs font-semibold text-slate-700"
                >
                  รหัสล็อต <span className="text-red-600">*</span>
                </label>
                <input
                  id="lot-code"
                  type="text"
                  required
                  value={lotCodeInput}
                  onChange={(e) => setLotCodeInput(e.target.value)}
                  placeholder="เช่น LOT-2026-12A"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="lot-title"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ชื่อรอบพรีออเดอร์ <span className="text-red-600">*</span>
                </label>
                <input
                  id="lot-title"
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="เช่น รอบนำเข้าเสื้อสกรีนรุ่นพิเศษ ธันวาคม"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="lot-arrival-date"
                  className="block text-xs font-semibold text-slate-700"
                >
                  วันที่คาดว่าของเข้าคลัง (ไม่บังคับ)
                </label>
                <input
                  id="lot-arrival-date"
                  type="date"
                  value={arrivalDateInput}
                  onChange={(e) => setArrivalDateInput(e.target.value)}
                  className="tabular-nums mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              {createError && (
                <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{creating ? "กำลังสร้าง..." : "บันทึกรอบพรีออเดอร์"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal ยืนยันการเปลี่ยนสถานะเป็น "ของเข้าคลังแล้ว (อัปเดตทั้งล็อต)" */}
      {confirmArrivedLot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!updatingLotId) setConfirmArrivedLot(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-md border border-slate-300/80 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">
              ยืนยันของเข้าคลังทั้งล็อต {confirmArrivedLot.lot_code}?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              ระบบจะเปลี่ยนสถานะรอบพรีออเดอร์{" "}
              <span className="font-semibold text-slate-900">
                {confirmArrivedLot.title}
              </span>{" "}
              เป็น &quot;ของเข้าคลังแล้ว&quot; และอัปเดตบิลทุกใบในล็อตที่ชำระเงินครบแล้วให้เป็นสถานะ{" "}
              <span className="font-semibold text-emerald-700">พร้อมจัดส่ง</span>{" "}
              โดยอัตโนมัติ
            </p>

            <div className="mt-3 rounded border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>จำนวนบิลทั้งหมดในล็อต</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {confirmArrivedLot.orders_count} บิล
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>บิลที่ยังค้างชำระ (จะยังไม่ถูกเปลี่ยนเป็นพร้อมส่ง)</span>
                <span className="tabular-nums font-semibold text-amber-700">
                  {confirmArrivedLot.unpaid_orders_count} บิล
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={updatingLotId === confirmArrivedLot.id}
                onClick={() => setConfirmArrivedLot(null)}
                className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={updatingLotId === confirmArrivedLot.id}
                onClick={() =>
                  void handleChangeStatus(confirmArrivedLot, "ARRIVED")
                }
                className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {updatingLotId === confirmArrivedLot.id && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>ยืนยันของเข้าคลังแล้ว</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
