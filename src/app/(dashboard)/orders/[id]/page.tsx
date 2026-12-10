"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  Package,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import {
  getOrder,
  recordOrderPayment,
  updateOrderStatus,
} from "@/features/orders/api";
import {
  COURIER_PRESETS,
  formatFulfillmentStatus,
  formatOrderType,
  formatPaymentStatus,
  formatSocialChannel,
  type FulfillmentStatus,
  type PaymentStatus,
  type PaymentVerifyMode,
} from "@/features/orders/types";
import {
  buildOrderSummaryText,
  formatOrderItemVariantLabel,
} from "@/features/orders/utils/order-helpers";
import { resolveAssetUrl, uploadImage } from "@/features/products/api";
import { getShopSettings } from "@/features/settings/shop-api";
import {
  formatSlipProviderLabel,
  getSlipSettings,
} from "@/features/settings/slip-api";
import { ApiError } from "@/lib/api-client";
import { formatThaiDateTime, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

const WORKFLOW_STEPS: { status: FulfillmentStatus; label: string }[] = [
  { status: "PENDING", label: "รอดำเนินการ" },
  { status: "IN_PRODUCTION", label: "กำลังผลิต / สกรีน" },
  { status: "READY_TO_SHIP", label: "พร้อมจัดส่ง" },
  { status: "SHIPPED", label: "จัดส่งแล้ว" },
];

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";
  const queryClient = useQueryClient();
  const tenant = useAuthStore((s) => s.tenant);

  // ฟอร์มอัปเดตสถานะ ขนส่ง และยอดรับชำระ
  const [fulfillmentStatus, setFulfillmentStatus] =
    useState<FulfillmentStatus>("PENDING");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [paidAmountInput, setPaidAmountInput] = useState("0");
  const [noteInput, setNoteInput] = useState("");

  // สถานะการบันทึก / แจ้งเตือน / ป๊อปอัป
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // ฟอร์มบันทึกการชำระเงินและตรวจสลิป (Phase 4)
  const [paymentAmountInput, setPaymentAmountInput] = useState("");
  const [slipImageUrl, setSlipImageUrl] = useState("");
  const [uploadingSlip, setUploadingSlip] = useState(false);
  const [slipUploadError, setSlipUploadError] = useState<string | null>(null);
  const [verifyMode, setVerifyMode] = useState<PaymentVerifyMode>("MANUAL");
  const [verifiedRefInput, setVerifiedRefInput] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [isDuplicateSlipError, setIsDuplicateSlipError] = useState(false);

  const orderQuery = useQuery({
    queryKey: ["orders", "detail", orderId],
    queryFn: () => getOrder(orderId),
    enabled: Boolean(orderId),
  });

  // โหลดสถานะ BYOK ของร้านเพื่อดูว่าเปิดใช้ปุ่มตรวจสลิปอัตโนมัติได้หรือไม่
  const slipSettingsQuery = useQuery({
    queryKey: ["settings", "slip"],
    queryFn: getSlipSettings,
  });

  // โหลดข้อมูลร้านค้าและบัญชีรับโอนล่าสุดสำหรับแนบท้ายสรุปยอดและใบปะหน้าพัสดุ
  const shopSettingsQuery = useQuery({
    queryKey: ["settings", "shop"],
    queryFn: getShopSettings,
  });

  const order = orderQuery.data;
  const shopInfo = shopSettingsQuery.data ?? tenant;
  const slipSettings = slipSettingsQuery.data;
  const canAutoVerify = Boolean(
    slipSettings?.slip_provider && slipSettings?.has_api_key
  );

  // เติมค่าฟอร์มจากข้อมูลบิลล่าสุดเมื่อโหลดสำเร็จ
  useEffect(() => {
    if (!order) return;
    setFulfillmentStatus(order.fulfillment_status);
    setCourierName(order.courier_name ?? "");
    setTrackingNumber(order.tracking_number ?? "");
    setPaidAmountInput(String(order.paid_amount ?? 0));
    setNoteInput(order.note ?? "");
    const remain = Math.max(0, order.total_amount - order.paid_amount);
    setPaymentAmountInput(remain > 0 ? String(remain) : "");
  }, [order]);

  // หากยังไม่ได้ตั้งค่า BYOK ให้สลับกลับเป็นโหมดตรวจสอบเองอัตโนมัติ
  useEffect(() => {
    if (!canAutoVerify && verifyMode === "AUTO_VERIFY") {
      setVerifyMode("MANUAL");
    }
  }, [canAutoVerify, verifyMode]);

  // คัดลอกสรุปยอดบิลส่งให้ลูกค้าทางแชต (แนบข้อมูลบัญชีธนาคาร/พร้อมเพย์อัตโนมัติ)
  async function handleCopySummary() {
    if (!order) return;
    const summaryText = buildOrderSummaryText(order, shopInfo);
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback กรณีเบราว์เซอร์จำกัด Clipboard API
      const textarea = document.createElement("textarea");
      textarea.value = summaryText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  // พิมพ์ใบปะหน้าพัสดุ
  function handlePrintShippingLabel() {
    window.print();
  }

  // บันทึกการอัปเดตสถานะงาน / เลขพัสดุ / ยอดรับชำระ
  async function handleUpdateOrder(overridePayload?: {
    fulfillment_status?: FulfillmentStatus;
    payment_status?: PaymentStatus;
    paid_amount?: number;
  }) {
    if (!order) return;
    setSaving(true);
    setSaveMessage(null);
    setActionError(null);

    const parsedPaid = Number(paidAmountInput);
    const safePaid =
      Number.isFinite(parsedPaid) && parsedPaid >= 0 ? parsedPaid : 0;

    try {
      await updateOrderStatus(order.id, {
        fulfillment_status:
          overridePayload?.fulfillment_status ?? fulfillmentStatus,
        payment_status: overridePayload?.payment_status,
        paid_amount: overridePayload?.paid_amount ?? safePaid,
        courier_name: courierName.trim(),
        tracking_number: trackingNumber.trim(),
        note: noteInput.trim(),
      });

      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      setSaveMessage("บันทึกข้อมูลบิลเรียบร้อยแล้ว");
      window.setTimeout(() => setSaveMessage(null), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("ไม่สามารถอัปเดตสถานะบิลได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSaving(false);
    }
  }

  // อัปโหลดรูปสลิปโอนเงินผ่าน /uploads
  async function handleSlipFileChange(file?: File | null) {
    if (!file) return;
    setUploadingSlip(true);
    setSlipUploadError(null);
    setPaymentError(null);
    setIsDuplicateSlipError(false);
    try {
      const uploaded = await uploadImage(file);
      setSlipImageUrl(uploaded.url);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "อัปโหลดรูปสลิปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
      setSlipUploadError(msg);
    } finally {
      setUploadingSlip(false);
    }
  }

  // บันทึกการชำระเงินหรือส่งตรวจสลิปอัตโนมัติ (BYOK)
  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;

    setPaymentError(null);
    setIsDuplicateSlipError(false);
    setSaveMessage(null);

    const amount = Number(paymentAmountInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("กรุณากรอกยอดโอนที่มากกว่า 0 บาท");
      return;
    }
    if (uploadingSlip) {
      setPaymentError("กรุณารออัปโหลดรูปสลิปให้เสร็จก่อนบันทึก");
      return;
    }
    if (verifyMode === "AUTO_VERIFY" && !slipImageUrl) {
      setPaymentError("กรุณาอัปโหลดรูปสลิปก่อนกดตรวจสลิปอัตโนมัติ");
      return;
    }

    setSubmittingPayment(true);
    try {
      const res = await recordOrderPayment(order.id, {
        amount,
        slip_image_url: slipImageUrl || undefined,
        mode: verifyMode,
        verified_ref:
          verifyMode === "MANUAL" && verifiedRefInput.trim()
            ? verifiedRefInput.trim()
            : undefined,
      });

      setSlipImageUrl("");
      setVerifiedRefInput("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["preorder-lots"] }),
      ]);

      setSaveMessage(
        verifyMode === "AUTO_VERIFY"
          ? `ตรวจสลิปอัตโนมัติและบันทึกยอดโอน ${formatTHB(res.payment.amount)} เรียบร้อยแล้ว`
          : `บันทึกการโอนเงิน ${formatTHB(res.payment.amount)} เรียบร้อยแล้ว`
      );
      window.setTimeout(() => setSaveMessage(null), 4000);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setIsDuplicateSlipError(true);
        setPaymentError(
          err.message || "สลิปนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้"
        );
      } else if (err instanceof ApiError) {
        setPaymentError(err.message);
      } else {
        setPaymentError("ไม่สามารถบันทึกการชำระเงินได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmittingPayment(false);
    }
  }

  // ยืนยันยกเลิกบิล (พร้อมคืนสต๊อกอัตโนมัติกรณีบิลพร้อมส่ง)
  async function handleConfirmCancel() {
    if (!order) return;
    setCancelling(true);
    setActionError(null);
    try {
      await updateOrderStatus(order.id, {
        fulfillment_status: "CANCELLED",
      });
      setCancelModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
      setSaveMessage(
        order.order_type === "READY"
          ? "ยกเลิกบิลและคืนสต๊อกสินค้ากลับเข้าคลังเรียบร้อยแล้ว"
          : "ยกเลิกบิลเรียบร้อยแล้ว"
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("ยกเลิกบิลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setCancelling(false);
    }
  }

  if (orderQuery.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
        <span>กำลังโหลดรายละเอียดบิล...</span>
      </div>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="mx-auto max-w-2xl rounded-md border border-slate-300/80 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
        <h2 className="mt-3 text-base font-bold text-slate-900">
          ไม่พบข้อมูลบิลคำสั่งซื้อ
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {orderQuery.error instanceof Error
            ? orderQuery.error.message
            : "บิลนี้อาจถูกลบหรือไม่มีอยู่ในร้านของคุณ"}
        </p>
        <Link
          href="/orders"
          className="mt-4 inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับไปหน้ารายการออเดอร์</span>
        </Link>
      </div>
    );
  }

  const typeBadge = formatOrderType(order.order_type);
  const paymentBadge = formatPaymentStatus(order.payment_status);
  const fulfillmentBadge = formatFulfillmentStatus(order.fulfillment_status);
  const isCancelled = order.fulfillment_status === "CANCELLED";
  const remainingAmount = Math.max(0, order.total_amount - order.paid_amount);
  const items = order.items ?? [];
  const payments = order.payments ?? [];

  return (
    <>
      {/* เนื้อหาหน้าจอปกติ (ซ่อนตอนสั่งพิมพ์ใบปะหน้าพัสดุ) */}
      <div className="no-print mx-auto max-w-6xl space-y-5">
        {/* แถบหัวหน้าจอ + ปุ่มคัดลอกสรุปยอดและพิมพ์ใบปะหน้า */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="mb-1">
              <Link
                href="/orders"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>กลับไปหน้ารายการออเดอร์</span>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="tabular-nums text-xl font-bold tracking-tight text-slate-900">
                {order.order_number}
              </h1>
              <span
                className={cn(
                  "inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold",
                  typeBadge.badgeClass
                )}
              >
                {typeBadge.label}
              </span>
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
            <p className="mt-1 text-sm text-slate-500">
              เปิดบิลเมื่อ {formatThaiDateTime(order.created_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className={cn(
                "inline-flex items-center gap-1.5 rounded border px-3.5 py-2 text-sm font-semibold transition-colors",
                copied
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-brand-600 bg-brand-600 text-white hover:bg-brand-700"
              )}
            >
              {copied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copied ? "คัดลอกแล้ว" : "คัดลอกสรุปยอดส่งลูกค้า"}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintShippingLabel}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
            >
              <Printer className="h-4 w-4" />
              <span>พิมพ์ใบปะหน้าพัสดุ</span>
            </button>
          </div>
        </div>

        {/* แจ้งเตือนผลการบันทึก / ข้อผิดพลาด */}
        {saveMessage && (
          <div className="flex items-center gap-2 rounded border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            <Check className="h-4 w-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {actionError && (
          <div className="flex items-center justify-between gap-2 rounded border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700">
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* คอลัมน์ซ้าย: รายการสินค้า + Mockup + ข้อมูลลูกค้า + ประวัติรับชำระ */}
          <div className="space-y-5 lg:col-span-8">
            {/* รายการสินค้าในบิล */}
            <section className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                <h2 className="text-sm font-bold text-slate-900">
                  รายการสินค้าและแบบงานสั่งทำ ({items.length} รายการ)
                </h2>
                <p className="text-xs text-slate-500">
                  คลิกที่รูป Mockup เพื่อขยายดูรายละเอียดลายสกรีน
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                {items.map((item) => {
                  const variantLabel = formatOrderItemVariantLabel(item);
                  const mockupUrl = resolveAssetUrl(item.mockup_image_url);

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start"
                    >
                      {/* รูป Mockup */}
                      <div className="shrink-0">
                        {mockupUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: mockupUrl,
                                title: `รูป Mockup: ${item.product_name_snapshot}${
                                  variantLabel ? ` (${variantLabel})` : ""
                                }`,
                              })
                            }
                            className="group relative block h-24 w-24 overflow-hidden rounded border border-slate-300 bg-slate-50"
                            title="คลิกเพื่อดูรูปขนาดใหญ่"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={mockupUrl}
                              alt={item.product_name_snapshot}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition-all group-hover:bg-slate-900/40 group-hover:opacity-100">
                              <ZoomIn className="h-5 w-5" />
                            </span>
                          </button>
                        ) : (
                          <div className="flex h-24 w-24 flex-col items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-400">
                            <Package className="h-5 w-5" />
                            <span className="mt-1 text-[10px]">ไม่มี Mockup</span>
                          </div>
                        )}
                      </div>

                      {/* รายละเอียดสินค้าและโน้ตสั่งทำ */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              {item.product_name_snapshot}
                            </h3>
                            {variantLabel && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {variantLabel}
                              </p>
                            )}
                          </div>

                          <div className="tabular-nums text-right">
                            <div className="text-sm font-bold text-slate-900">
                              {formatTHB(item.unit_price * item.quantity)}
                            </div>
                            <div className="text-xs text-slate-500">
                              {formatTHB(item.unit_price)} × {item.quantity} ชิ้น
                            </div>
                          </div>
                        </div>

                        {item.custom_note && item.custom_note.trim() && (
                          <div className="rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                            <span className="font-semibold">โน้ตสั่งทำ: </span>
                            <span>{item.custom_note}</span>
                          </div>
                        )}

                        {mockupUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: mockupUrl,
                                title: `รูป Mockup: ${item.product_name_snapshot}`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>ดูรูป Mockup ขนาดใหญ่</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* สรุปยอดเงินท้ายตาราง */}
              <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-4">
                <div className="ml-auto max-w-xs space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>ยอดรวมสินค้า</span>
                    <span className="tabular-nums font-medium text-slate-900">
                      {formatTHB(order.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ส่วนลด</span>
                    <span className="tabular-nums font-medium text-slate-900">
                      -{formatTHB(order.discount_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ค่าจัดส่ง</span>
                    <span className="tabular-nums font-medium text-slate-900">
                      {formatTHB(order.shipping_fee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                    <span>ยอดสุทธิ</span>
                    <span className="tabular-nums text-brand-700">
                      {formatTHB(order.total_amount)}
                    </span>
                  </div>
                  {order.deposit_amount > 0 && (
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>ยอดมัดจำที่กำหนด</span>
                      <span className="tabular-nums font-semibold">
                        {formatTHB(order.deposit_amount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>ชำระแล้ว</span>
                    <span className="tabular-nums font-semibold">
                      {formatTHB(order.paid_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>คงเหลือต้องชำระ</span>
                    <span className="tabular-nums">
                      {formatTHB(remainingAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* ข้อมูลลูกค้าและที่อยู่จัดส่ง */}
            <section className="rounded-md border border-slate-300/80 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">
                ข้อมูลลูกค้าและที่อยู่จัดส่ง
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                รายละเอียดผู้รับและช่องทางติดต่อสำหรับจัดส่งพัสดุ
              </p>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">ชื่อลูกค้า</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {order.customer_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">เบอร์โทรศัพท์</dt>
                  <dd className="tabular-nums mt-0.5 font-medium text-slate-900">
                    {order.customer_phone || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">ช่องทางแชต</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {formatSocialChannel(order.social_channel)}
                    {order.social_name ? ` (${order.social_name})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">ขนส่ง / เลขพัสดุ</dt>
                  <dd className="tabular-nums mt-0.5 font-medium text-slate-900">
                    {order.tracking_number
                      ? `${order.courier_name ? `${order.courier_name} · ` : ""}${order.tracking_number}`
                      : "ยังไม่ระบุเลขพัสดุ"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">ที่อยู่จัดส่ง</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-slate-800">
                    {order.shipping_address || "-"}
                  </dd>
                </div>
                {order.note && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">หมายเหตุบิล</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-slate-800">
                      {order.note}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* ประวัติการโอนเงินและสลิป */}
            <section className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                <h2 className="text-sm font-bold text-slate-900">
                  ประวัติการโอนเงินและสลิป ({payments.length})
                </h2>
                <p className="text-xs text-slate-500">
                  แสดงหลักฐานการโอน รูปสลิป และเลขอ้างอิงทั้งหมดที่บันทึกไว้ในบิลนี้
                </p>
              </div>

              {payments.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500">
                  ยังไม่มีประวัติการบันทึกยอดโอนหรือสลิปสำหรับบิลนี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {payments.map((pay) => {
                    const paySlipUrl = resolveAssetUrl(pay.slip_image_url);
                    return (
                      <div
                        key={pay.id}
                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          {paySlipUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: paySlipUrl,
                                  title: `สลิปโอนเงิน (${formatTHB(pay.amount)})`,
                                })
                              }
                              className="group relative h-14 w-14 shrink-0 overflow-hidden rounded border border-slate-300 bg-slate-50"
                              title="คลิกเพื่อดูรูปสลิปขนาดใหญ่"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={paySlipUrl}
                                alt={`สลิปโอนเงิน ${formatTHB(pay.amount)}`}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition-all group-hover:bg-slate-900/40 group-hover:opacity-100">
                                <ZoomIn className="h-4 w-4" />
                              </span>
                            </button>
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-400">
                              <CreditCard className="h-4 w-4" />
                              <span className="mt-0.5 text-[10px]">
                                ไม่มีรูป
                              </span>
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tabular-nums font-bold text-slate-900">
                                {formatTHB(pay.amount)}
                              </span>
                              <span
                                className={cn(
                                  "rounded border px-2 py-0.5 text-[11px] font-semibold",
                                  pay.is_verified
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "border-slate-200 bg-slate-100 text-slate-700"
                                )}
                              >
                                {pay.is_verified
                                  ? "ตรวจสลิปแล้ว"
                                  : "บันทึกการโอน (ตรวจสอบเอง)"}
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                              <span>{formatThaiDateTime(pay.paid_at)}</span>
                              {pay.verified_ref && (
                                <span className="tabular-nums rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                                  Ref: {pay.verified_ref}
                                </span>
                              )}
                            </div>

                            {paySlipUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewImage({
                                    url: paySlipUrl,
                                    title: `สลิปโอนเงิน (${formatTHB(pay.amount)})`,
                                  })
                                }
                                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                <span>ดูรูปสลิปขนาดใหญ่</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* คอลัมน์ขวา: การชำระเงินและตรวจสลิป + อัปเดตสถานะงาน + ยกเลิกบิล */}
          <div className="space-y-5 lg:col-span-4">
            {/* การ์ดการชำระเงินและตรวจสลิป (Phase 4) */}
            <PermissionGate permission="slip.verify">
              <section className="space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    การชำระเงินและตรวจสลิป
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    อัปโหลดสลิปเพื่อบันทึกการโอนหรือตรวจยอดอัตโนมัติผ่านผู้ให้บริการของร้าน
                  </p>
                </div>

                {isCancelled ? (
                  <div className="rounded border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                    บิลนี้ถูกยกเลิกแล้ว ไม่สามารถบันทึกรับชำระเพิ่มเติมได้
                  </div>
                ) : (
                  <form onSubmit={handleRecordPayment} className="space-y-3.5">
                    {/* อัปโหลดรูปสลิป */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        รูปสลิปโอนเงิน
                        {verifyMode === "AUTO_VERIFY" && (
                          <span className="ml-1 text-red-600">*</span>
                        )}
                      </label>

                      <div className="flex items-center gap-3">
                        {slipImageUrl ? (
                          <button
                            type="button"
                            onClick={() => {
                              const resolved = resolveAssetUrl(slipImageUrl);
                              if (resolved) {
                                setPreviewImage({
                                  url: resolved,
                                  title: "ตัวอย่างสลิปที่อัปโหลด",
                                });
                              }
                            }}
                            className="group relative h-16 w-16 shrink-0 overflow-hidden rounded border border-slate-300 bg-slate-50"
                            title="คลิกเพื่อดูรูปสลิปขนาดใหญ่"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveAssetUrl(slipImageUrl) ?? ""}
                              alt="รูปสลิปโอนเงิน"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white opacity-0 transition-all group-hover:bg-slate-900/40 group-hover:opacity-100">
                              <ZoomIn className="h-4 w-4" />
                            </span>
                          </button>
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                            <ImageIcon className="h-5 w-5" />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700">
                            {uploadingSlip ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {uploadingSlip
                                ? "กำลังอัปโหลด..."
                                : slipImageUrl
                                  ? "เปลี่ยนรูปสลิป"
                                  : "อัปโหลดรูปสลิป"}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={uploadingSlip || submittingPayment}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                void handleSlipFileChange(file);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>

                          {slipImageUrl && (
                            <button
                              type="button"
                              disabled={submittingPayment}
                              onClick={() => {
                                setSlipImageUrl("");
                                setSlipUploadError(null);
                              }}
                              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              ลบรูป
                            </button>
                          )}
                        </div>
                      </div>

                      {slipUploadError && (
                        <p className="text-xs text-red-600">{slipUploadError}</p>
                      )}
                    </div>

                    {/* กรอกยอดโอน + ปุ่มลัด ยอดคงเหลือ / ยอดมัดจำ */}
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <label
                        htmlFor="payment-slip-amount"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        ยอดโอน (บาท) <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="payment-slip-amount"
                        type="number"
                        min={0.01}
                        step="any"
                        required
                        value={paymentAmountInput}
                        onChange={(e) => setPaymentAmountInput(e.target.value)}
                        placeholder="0.00"
                        className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                      />

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={remainingAmount <= 0}
                          onClick={() =>
                            setPaymentAmountInput(String(remainingAmount))
                          }
                          className="flex-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          ยอดคงเหลือ ({formatTHB(remainingAmount)})
                        </button>

                        {order.deposit_amount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentAmountInput(
                                String(order.deposit_amount)
                              )
                            }
                            className="flex-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
                          >
                            ยอดมัดจำ ({formatTHB(order.deposit_amount)})
                          </button>
                        )}
                      </div>
                    </div>

                    {/* โหมดการตรวจสอบสลิป */}
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <span className="block text-xs font-semibold text-slate-700">
                        รูปแบบการบันทึกและตรวจสอบ
                      </span>

                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyMode("MANUAL");
                            setPaymentError(null);
                            setIsDuplicateSlipError(false);
                          }}
                          className={cn(
                            "rounded border px-3 py-2 text-left text-xs font-semibold transition-colors",
                            verifyMode === "MANUAL"
                              ? "border-brand-600 bg-brand-50 text-brand-800"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          บันทึกการโอน (ตรวจสอบเอง)
                        </button>

                        <button
                          type="button"
                          disabled={!canAutoVerify}
                          onClick={() => {
                            if (!canAutoVerify) return;
                            setVerifyMode("AUTO_VERIFY");
                            setPaymentError(null);
                            setIsDuplicateSlipError(false);
                          }}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded border px-3 py-2 text-left text-xs font-semibold transition-colors",
                            !canAutoVerify
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                              : verifyMode === "AUTO_VERIFY"
                                ? "border-brand-600 bg-brand-50 text-brand-800"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>ตรวจสลิปอัตโนมัติ (BYOK)</span>
                          </span>
                          {canAutoVerify && slipSettings?.slip_provider && (
                            <span className="rounded border border-brand-600/30 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                              {formatSlipProviderLabel(
                                slipSettings.slip_provider
                              )}
                            </span>
                          )}
                        </button>
                      </div>

                      {!canAutoVerify && !slipSettingsQuery.isLoading && (
                        <div className="rounded border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                          ยังไม่ได้ตั้งค่าคีย์ตรวจสลิปอัตโนมัติของร้าน{" "}
                          <Link
                            href="/settings/slip"
                            className="font-semibold text-brand-700 underline hover:text-brand-800"
                          >
                            ไปตั้งค่าที่หน้าตรวจสลิป (BYOK)
                          </Link>
                        </div>
                      )}

                      {verifyMode === "MANUAL" && (
                        <div className="pt-1">
                          <label
                            htmlFor="manual-verified-ref"
                            className="block text-[11px] font-semibold text-slate-600"
                          >
                            เลขอ้างอิงสลิป (ไม่บังคับ — ใช้ช่วยกันสลิปซ้ำ)
                          </label>
                          <input
                            id="manual-verified-ref"
                            type="text"
                            value={verifiedRefInput}
                            onChange={(e) =>
                              setVerifiedRefInput(e.target.value)
                            }
                            placeholder="เช่น 20261210XXXX1234"
                            className="tabular-nums mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {/* แจ้งเตือนข้อผิดพลาด โดยเฉพาะ 409 สลิปซ้ำ */}
                    {paymentError && (
                      <div
                        className={cn(
                          "rounded border p-3 text-xs",
                          isDuplicateSlipError
                            ? "border-red-400 bg-red-50 text-red-900"
                            : "border-red-300 bg-red-50 text-red-700"
                        )}
                      >
                        <div className="flex items-start gap-2">
                          {isDuplicateSlipError ? (
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          ) : (
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          )}
                          <div className="space-y-0.5">
                            {isDuplicateSlipError && (
                              <div className="font-bold text-red-800">
                                ตรวจพบสลิปซ้ำในระบบ (409)
                              </div>
                            )}
                            <p className="leading-relaxed">{paymentError}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingPayment || uploadingSlip}
                      className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submittingPayment && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      <span>
                        {submittingPayment
                          ? verifyMode === "AUTO_VERIFY"
                            ? "กำลังตรวจสลิปอัตโนมัติ..."
                            : "กำลังบันทึกการโอน..."
                          : verifyMode === "AUTO_VERIFY"
                            ? "ตรวจสลิปอัตโนมัติและบันทึกยอด"
                            : "บันทึกการโอนเงิน"}
                      </span>
                    </button>
                  </form>
                )}
              </section>
            </PermissionGate>
            <PermissionGate
              permission="order.update"
              fallback={
                <div className="rounded-md border border-slate-300/80 bg-white p-5 text-sm text-slate-500">
                  คุณมีสิทธิ์ดูข้อมูลบิลเท่านั้น ไม่สามารถแก้ไขสถานะออเดอร์ได้
                </div>
              }
            >
              {/* กล่องอัปเดตสถานะงานผลิตและจัดส่ง */}
              <section className="space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    อัปเดตสถานะงานและจัดส่ง
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    เปลี่ยนขั้นตอนงานผลิต กรอกเลขพัสดุ และบันทึกยอดรับชำระ
                  </p>
                </div>

                {isCancelled ? (
                  <div className="rounded border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                    บิลนี้ถูกยกเลิกแล้ว ไม่สามารถเปลี่ยนขั้นตอนการจัดส่งได้
                  </div>
                ) : (
                  <>
                    {/* ปุ่มเลือกขั้นตอนงาน */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        สถานะงานปัจจุบัน
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {WORKFLOW_STEPS.map((step) => {
                          const active = fulfillmentStatus === step.status;
                          return (
                            <button
                              key={step.status}
                              type="button"
                              onClick={() => setFulfillmentStatus(step.status)}
                              className={cn(
                                "rounded border px-2.5 py-2 text-xs font-semibold transition-colors",
                                active
                                  ? "border-brand-600 bg-brand-600 text-white"
                                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                              )}
                            >
                              {step.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* ขนส่งและเลขพัสดุ */}
                    <div className="space-y-3 border-t border-slate-200 pt-3">
                      <div>
                        <label
                          htmlFor="courier-name"
                          className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                        >
                          <Truck className="h-3.5 w-3.5 text-slate-500" />
                          <span>บริษัทขนส่ง</span>
                        </label>
                        <input
                          id="courier-name"
                          type="text"
                          list="courier-presets"
                          value={courierName}
                          onChange={(e) => setCourierName(e.target.value)}
                          placeholder="เช่น Flash Express, J&T Express"
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                        />
                        <datalist id="courier-presets">
                          {COURIER_PRESETS.map((courier) => (
                            <option key={courier} value={courier} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label
                          htmlFor="tracking-number"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          เลขพัสดุ (Tracking Number)
                        </label>
                        <input
                          id="tracking-number"
                          type="text"
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          placeholder="กรอกเลขพัสดุเมื่อส่งของแล้ว"
                          className="tabular-nums mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* บันทึกยอดรับชำระ */}
                    <div className="space-y-2.5 border-t border-slate-200 pt-3">
                      <label
                        htmlFor="paid-amount"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-slate-500" />
                        <span>ยอดเงินที่รับชำระแล้ว (บาท)</span>
                      </label>
                      <input
                        id="paid-amount"
                        type="number"
                        min={0}
                        step="any"
                        value={paidAmountInput}
                        onChange={(e) => setPaidAmountInput(e.target.value)}
                        className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                      />

                      {/* ปุ่มลัดรับยอดเต็ม / รับมัดจำ */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setPaidAmountInput(String(order.total_amount));
                            void handleUpdateOrder({
                              paid_amount: order.total_amount,
                              payment_status: "PAID",
                            });
                          }}
                          className="flex-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                        >
                          รับโอนครบเต็มจำนวน
                        </button>

                        {order.deposit_amount > 0 && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setPaidAmountInput(String(order.deposit_amount));
                              void handleUpdateOrder({
                                paid_amount: order.deposit_amount,
                                payment_status: "DEPOSIT_PAID",
                              });
                            }}
                            className="flex-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60"
                          >
                            รับยอดมัดจำ ({formatTHB(order.deposit_amount)})
                          </button>
                        )}
                      </div>
                    </div>

                    {/* หมายเหตุบิล */}
                    <div className="border-t border-slate-200 pt-3">
                      <label
                        htmlFor="detail-order-note"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        หมายเหตุบิล
                      </label>
                      <textarea
                        id="detail-order-note"
                        rows={2}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="บันทึกเพิ่มเติมสำหรับทีมงาน..."
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleUpdateOrder()}
                      className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                    >
                      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>
                        {saving ? "กำลังบันทึก..." : "บันทึกการอัปเดตบิล"}
                      </span>
                    </button>
                  </>
                )}
              </section>
            </PermissionGate>

            {/* กล่องยกเลิกบิล (เฉพาะผู้ที่มีสิทธิ์ order.cancel) */}
            {!isCancelled && (
              <PermissionGate permission="order.cancel">
                <section className="rounded-md border border-red-200 bg-white p-5">
                  <h2 className="text-sm font-bold text-red-700">
                    ยกเลิกบิลคำสั่งซื้อ
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {order.order_type === "READY"
                      ? "หากยกเลิกบิลพร้อมส่ง ระบบจะคืนสต๊อกสินค้ากลับเข้าคลังให้อัตโนมัติ"
                      : "ยกเลิกบิลพรีออเดอร์นี้และหยุดดำเนินการผลิตต่อ"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-600 hover:text-white"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>ยกเลิกบิลนี้</span>
                  </button>
                </section>
              </PermissionGate>
            )}
          </div>
        </div>
      </div>

      {/* มุมมองใบปะหน้าพัสดุสำหรับสั่งพิมพ์ (@media print) */}
      <div className="print-only hidden bg-white text-slate-950">
        <div className="mx-auto max-w-[148mm] border-2 border-slate-900 p-6">
          {/* หัวใบปะหน้า: ผู้ส่ง + เลขบิล */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                ผู้ส่ง (FROM)
              </div>
              <div className="mt-0.5 text-base font-bold text-slate-950">
                {shopInfo?.name || "ร้านค้า Menage"}
              </div>
              {shopInfo?.shop_phone && (
                <div className="tabular-nums mt-0.5 text-xs font-semibold text-slate-800">
                  โทร. {shopInfo.shop_phone}
                </div>
              )}
              {shopInfo?.shop_address && (
                <div className="mt-0.5 whitespace-pre-wrap text-xs leading-snug text-slate-800">
                  {shopInfo.shop_address}
                </div>
              )}
            </div>
            <div className="shrink-0 text-right">
              <div className="text-xs font-semibold text-slate-600">เลขบิล</div>
              <div className="tabular-nums text-base font-bold text-slate-950">
                {order.order_number}
              </div>
              <div className="text-xs text-slate-600">{typeBadge.label}</div>
            </div>
          </div>

          {/* ข้อมูลผู้รับขนาดใหญ่อ่านชัด */}
          <div className="border-b-2 border-slate-900 py-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              ผู้รับ (TO)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-950">
              {order.customer_name}
            </div>
            {order.customer_phone && (
              <div className="tabular-nums mt-1 text-base font-bold text-slate-900">
                โทร. {order.customer_phone}
              </div>
            )}
            <div className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-slate-900">
              {order.shipping_address || "ไม่ได้ระบุที่อยู่จัดส่ง"}
            </div>
          </div>

          {/* ข้อมูลขนส่ง / เลขพัสดุ (ถ้ามี) */}
          {(order.courier_name || order.tracking_number) && (
            <div className="flex items-center justify-between border-b border-slate-400 py-2.5 text-sm">
              <span className="font-semibold">
                ขนส่ง: {order.courier_name || "-"}
              </span>
              <span className="tabular-nums font-bold">
                เลขพัสดุ: {order.tracking_number || "-"}
              </span>
            </div>
          )}

          {/* รายการสรุปสำหรับคนแพ็กเช็กของก่อนปิดกล่อง */}
          <div className="pt-3">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
              รายการสินค้าในกล่อง ({items.reduce((s, i) => s + i.quantity, 0)} ชิ้น)
            </div>
            <ul className="mt-2 space-y-1.5 text-xs">
              {items.map((item, idx) => {
                const variantLabel = formatOrderItemVariantLabel(item);
                return (
                  <li
                    key={item.id}
                    className="border-b border-dashed border-slate-300 pb-1.5 last:border-none"
                  >
                    <div className="flex justify-between gap-2 font-semibold">
                      <span>
                        {idx + 1}. {item.product_name_snapshot}
                        {variantLabel ? ` (${variantLabel})` : ""}
                      </span>
                      <span className="tabular-nums shrink-0">
                        x {item.quantity}
                      </span>
                    </div>
                    {item.custom_note && (
                      <div className="mt-0.5 text-[11px] text-slate-700">
                        โน้ต: {item.custom_note}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {order.note && (
              <div className="mt-2 border-t border-slate-300 pt-2 text-xs">
                <span className="font-semibold">หมายเหตุบิล: </span>
                <span>{order.note}</span>
              </div>
            )}
          </div>
        </div>
      </div>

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

      {/* Modal ยืนยันการยกเลิกบิล */}
      {cancelModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-md border border-slate-300 bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              ยืนยันการยกเลิกบิล {order.order_number}?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              {order.order_type === "READY"
                ? "บิลนี้เป็นประเภทพร้อมส่ง เมื่อยืนยันยกเลิก ระบบจะคืนจำนวนสต๊อกสินค้าทุกรายการในบิลกลับเข้าคลังให้อัตโนมัติ"
                : "บิลพรีออเดอร์นี้จะถูกเปลี่ยนสถานะเป็นยกเลิกและไม่แสดงในใบงานผลิตอีก"}
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelModalOpen(false)}
                className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                ปิดหน้าต่าง
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancel}
                className="inline-flex items-center gap-2 rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {cancelling ? "กำลังยกเลิกบิล..." : "ยืนยันยกเลิกบิล"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
