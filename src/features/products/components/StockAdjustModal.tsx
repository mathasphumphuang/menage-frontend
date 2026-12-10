"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  History,
  Loader2,
  X,
} from "lucide-react";
import {
  adjustVariantStock,
  listStockMovements,
} from "@/features/products/api";
import {
  formatStockReasonLabel,
  formatVariantAttributes,
  type AdjustStockReason,
  type Product,
  type ProductVariant,
} from "@/features/products/types";
import { ApiError } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface StockAdjustModalProps {
  open: boolean;
  product: Product | null;
  variant: ProductVariant | null;
  onClose: () => void;
  onSuccess: () => void;
}

type AdjustMode = "IN" | "OUT";

const QUICK_QTY_STEPS = [1, 5, 10, 20, 50];

// หน้าต่างปรับยอดสต๊อกรายตัวเลือก พร้อมคำนวณคงเหลือเรียลไทม์และประวัติเข้า-ออกล่าสุด
export function StockAdjustModal({
  open,
  product,
  variant,
  onClose,
  onSuccess,
}: StockAdjustModalProps) {
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<AdjustMode>("IN");
  const [qtyInput, setQtyInput] = useState("1");
  const [reason, setReason] = useState<AdjustStockReason>("RESTOCK");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // รีเซ็ตฟอร์มทุกครั้งที่เปิด Modal สำหรับตัวเลือกใหม่
  useEffect(() => {
    if (open && variant) {
      setMode("IN");
      setQtyInput("1");
      setReason("RESTOCK");
      setNote("");
      setError(null);
    }
  }, [open, variant]);

  const movementsQuery = useQuery({
    queryKey: ["stock-movements", variant?.id],
    queryFn: () =>
      listStockMovements({
        variant_id: variant?.id,
        limit: 10,
      }),
    enabled: open && Boolean(variant?.id),
  });

  if (!open || !product || !variant) return null;

  const parsedQty = Math.floor(Number(qtyInput));
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const delta = mode === "IN" ? validQty : -validQty;
  const currentStock = variant.stock_qty;
  const nextStock = currentStock + delta;
  const wouldBeNegative = mode === "OUT" && nextStock < 0;

  function handleModeChange(nextMode: AdjustMode) {
    setMode(nextMode);
    setReason(nextMode === "IN" ? "RESTOCK" : "ADJUSTMENT");
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!variant) return;
    setError(null);

    if (validQty <= 0) {
      setError("กรุณากรอกจำนวนที่มากกว่า 0 ชิ้น");
      return;
    }

    if (wouldBeNegative) {
      setError(
        `สต๊อกคงเหลือมี ${currentStock} ชิ้น ไม่สามารถตัดออก ${validQty} ชิ้นได้ (ยอดห้ามติดลบ)`
      );
      return;
    }

    setSubmitting(true);
    try {
      await adjustVariantStock(variant.id, {
        change_qty: delta,
        reason,
        note: note.trim() || undefined,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({
          queryKey: ["stock-movements", variant.id],
        }),
      ]);
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError(
            "สต๊อกคงเหลือจริงในระบบไม่พอสำหรับการตัดออก (อาจมีการตัดสต๊อกไปก่อนหน้านี้) กรุณารีเฟรชยอดล่าสุด"
          );
          void queryClient.invalidateQueries({ queryKey: ["products"] });
        } else {
          setError(err.message);
        }
      } else {
        setError("ปรับสต๊อกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const movements = movementsQuery.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-md border border-slate-300 bg-white shadow-xl">
        {/* หัว Modal แสดงชื่อสินค้าและแบบตัวเลือก */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-900">
              ปรับยอดสต๊อก · {product.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded border border-sidebar-border bg-sidebar-main px-2 py-0.5 font-semibold text-brand-700">
                {formatVariantAttributes(variant.attributes)}
              </span>
              {variant.sku && (
                <span className="tabular-nums rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  รหัสสินค้า: {variant.sku}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* เนื้อหาหลักเลื่อนขึ้นลงได้ */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <form id="stock-adjust-form" onSubmit={handleSubmit} className="space-y-4">
            {/* สลับโหมดชัดเจน: รับของเข้าคลัง (+) vs ตัดสต๊อกออก (-) */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleModeChange("IN")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded border px-4 py-2.5 text-sm font-bold transition-colors",
                  mode === "IN"
                    ? "border-brand-600 bg-brand-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                <ArrowDownToLine className="h-4 w-4" />
                <span>รับของเข้าคลัง (+)</span>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange("OUT")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded border px-4 py-2.5 text-sm font-bold transition-colors",
                  mode === "OUT"
                    ? "border-red-600 bg-red-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                <ArrowUpFromLine className="h-4 w-4" />
                <span>ตัดสต๊อกออก (-)</span>
              </button>
            </div>

            {/* การ์ดแสดงตัวเลข คงเหลือปัจจุบัน -> คงเหลือใหม่ แบบเรียลไทม์ */}
            <div
              className={cn(
                "flex items-center justify-between rounded border px-4 py-3.5",
                wouldBeNegative
                  ? "border-red-300 bg-red-50"
                  : mode === "IN"
                    ? "border-sidebar-border bg-sidebar-main/60"
                    : "border-amber-200 bg-amber-50/70"
              )}
            >
              <div>
                <div className="text-xs font-medium text-slate-500">
                  คงเหลือปัจจุบัน
                </div>
                <div className="tabular-nums mt-0.5 text-2xl font-bold text-slate-900">
                  {currentStock}{" "}
                  <span className="text-xs font-medium text-slate-500">ชิ้น</span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "tabular-nums rounded border px-2 py-0.5 text-xs font-bold",
                    mode === "IN"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  )}
                >
                  {mode === "IN" ? `+${validQty}` : `-${validQty}`}
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </div>

              <div className="text-right">
                <div className="text-xs font-medium text-slate-500">
                  คงเหลือใหม่
                </div>
                <div
                  className={cn(
                    "tabular-nums mt-0.5 text-2xl font-bold",
                    wouldBeNegative
                      ? "text-red-600"
                      : mode === "IN"
                        ? "text-brand-700"
                        : "text-amber-800"
                  )}
                >
                  {nextStock}{" "}
                  <span className="text-xs font-medium text-slate-500">ชิ้น</span>
                </div>
              </div>
            </div>

            {/* แจ้งเตือนทันทีถ้าตัดเกินสต๊อกหรือมี Error จาก API */}
            {(wouldBeNegative || error) && (
              <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {error ||
                    `ไม่สามารถตัดสต๊อกเกินคงเหลือได้ (มีอยู่ในคลัง ${currentStock} ชิ้น)`}
                </span>
              </div>
            )}

            {/* จำนวนชิ้น + ปุ่มลัดเพิ่มทีละจำนวน */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  จำนวนที่{mode === "IN" ? "รับเข้า" : "ตัดออก"} (ชิ้น)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={qtyInput}
                  onChange={(e) => {
                    setQtyInput(e.target.value);
                    if (error) setError(null);
                  }}
                  className="tabular-nums w-full rounded border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {QUICK_QTY_STEPS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => {
                        setQtyInput(String(step));
                        if (error) setError(null);
                      }}
                      className="tabular-nums rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                    >
                      {step} ชิ้น
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  เหตุผลการปรับสต๊อก
                </label>
                <select
                  value={reason}
                  onChange={(e) =>
                    setReason(e.target.value as AdjustStockReason)
                  }
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none"
                >
                  {mode === "IN" ? (
                    <>
                      <option value="RESTOCK">รับสินค้าเข้าคลัง (ล็อตใหม่)</option>
                      <option value="ADJUSTMENT">
                        ปรับยอดสต๊อก (นับสต๊อกเกิน)
                      </option>
                    </>
                  ) : (
                    <option value="ADJUSTMENT">
                      ปรับยอดสต๊อก (ชำรุด / สูญหาย / นับจริง)
                    </option>
                  )}
                </select>
              </div>
            </div>

            {/* หมายเหตุเพิ่มเติม */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                หมายเหตุ (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  mode === "IN"
                    ? "เช่น รับของล็อตใหม่จากโรงงาน รอบวันที่ 10"
                    : "เช่น เสื้อมีตำหนิ 1 ตัว แยกเก็บออก"
                }
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>
          </form>

          {/* ประวัติเข้า-ออกคลังล่าสุดของตัวเลือกนี้ */}
          <div className="border-t border-slate-200 pt-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-700">
              <History className="h-4 w-4 text-brand-600" />
              <span>ประวัติเข้า-ออกคลังล่าสุดของตัวเลือกนี้</span>
            </div>

            {movementsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>กำลังโหลดประวัติสต๊อก...</span>
              </div>
            ) : movementsQuery.isError ? (
              <div className="rounded border border-slate-200 bg-slate-50 py-5 text-center text-xs text-slate-500">
                ไม่สามารถโหลดประวัติสต๊อกได้ในขณะนี้
              </div>
            ) : movements.length === 0 ? (
              <div className="rounded border border-dashed border-slate-300 bg-slate-50 py-6 text-center text-xs text-slate-400">
                ยังไม่มีประวัติการปรับสต๊อกสำหรับตัวเลือกนี้
              </div>
            ) : (
              <ul className="divide-y divide-slate-200/70 rounded border border-slate-200 bg-slate-50/40">
                {movements.map((m) => {
                  const isPositive = m.change_qty > 0;
                  return (
                    <li
                      key={m.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800">
                            {formatStockReasonLabel(m.reason)}
                          </span>
                          {m.actor_name && (
                            <span className="text-slate-400">
                              · โดย {m.actor_name}
                            </span>
                          )}
                        </div>
                        {m.note && (
                          <p className="mt-0.5 text-slate-600">{m.note}</p>
                        )}
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {formatThaiDateTime(m.created_at)}
                        </div>
                      </div>

                      <span
                        className={cn(
                          "tabular-nums shrink-0 rounded border px-2 py-0.5 font-bold",
                          isPositive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-red-200 bg-red-50 text-red-700"
                        )}
                      >
                        {isPositive ? `+${m.change_qty}` : m.change_qty} ชิ้น
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* ปุ่มยืนยันด้านล่าง */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            form="stock-adjust-form"
            disabled={submitting || validQty <= 0 || wouldBeNegative}
            className={cn(
              "inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              mode === "IN"
                ? "bg-brand-600 hover:bg-brand-700"
                : "bg-red-600 hover:bg-red-700"
            )}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitting
                ? "กำลังบันทึก..."
                : mode === "IN"
                  ? "ยืนยันรับของเข้าคลัง"
                  : "ยืนยันตัดสต๊อกออก"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
