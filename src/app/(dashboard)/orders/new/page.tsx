"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardPaste,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { createOrder } from "@/features/orders/api";
import {
  SOCIAL_CHANNEL_OPTIONS,
  type OrderType,
  type SocialChannel,
} from "@/features/orders/types";
import { parseThaiAddress } from "@/features/orders/utils/order-helpers";
import { listPreorderLots } from "@/features/preorders/api";
import {
  listProducts,
  resolveAssetUrl,
  uploadImage,
} from "@/features/products/api";
import {
  formatVariantAttributes,
  type Product,
  type ProductVariant,
} from "@/features/products/types";
import { ApiError } from "@/lib/api-client";
import { formatThaiDate, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

interface DraftOrderLine {
  localId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  defaultPrice: number;
  unitPrice: number;
  stockQty: number;
  allowPreorder: boolean;
  quantity: number;
  customNote: string;
  mockupImageUrl: string;
  uploadingMockup: boolean;
  uploadError: string | null;
}

// แปลงข้อความตัวเลขในช่องกรอกให้เป็นค่าจำนวน >= 0
function parseNonNegativeNumber(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

function NewOrderPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canEditPrice = hasPermission("order.edit_price");

  // อ่านโหมดบิลจากพารามิเตอร์ URL (?type=PREORDER หรือ ?type=READY)
  const requestedType: OrderType =
    searchParams.get("type")?.toUpperCase() === "PREORDER"
      ? "PREORDER"
      : "READY";

  // ข้อมูลบิลและลูกค้า
  const [orderType, setOrderType] = useState<OrderType>(requestedType);
  const [preorderLotId, setPreorderLotId] = useState("");

  useEffect(() => {
    setOrderType(requestedType);
    if (requestedType === "READY") {
      setPreorderLotId("");
    }
  }, [requestedType]);
  const [rawChatAddress, setRawChatAddress] = useState("");
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [socialChannel, setSocialChannel] = useState<SocialChannel>("LINE");
  const [socialName, setSocialName] = useState("");

  // การค้นหาสินค้าในคลัง
  const [productSearch, setProductSearch] = useState("");
  const [debouncedProductSearch, setDebouncedProductSearch] = useState("");

  // รายการสินค้าในบิล
  const [lines, setLines] = useState<DraftOrderLine[]>([]);

  // สรุปยอดเงินและหมายเหตุ
  const [discountInput, setDiscountInput] = useState("0");
  const [shippingFeeInput, setShippingFeeInput] = useState("0");
  const [depositInput, setDepositInput] = useState("0");
  const [orderNote, setOrderNote] = useState("");

  // สถานะการบันทึกบิล
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isStockConflict, setIsStockConflict] = useState(false);

  // หน่วงเวลาการค้นหาสินค้า 200ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedProductSearch(productSearch.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [productSearch]);

  const productsQuery = useQuery({
    queryKey: ["products", "order-picker", debouncedProductSearch],
    queryFn: () =>
      listProducts({
        search: debouncedProductSearch || undefined,
      }),
  });

  // โหลดรอบพรีออเดอร์ที่ยังเปิดรับ (OPEN) เมื่อเลือกเปิดบิลแบบพรีออเดอร์
  const openLotsQuery = useQuery({
    queryKey: ["preorder-lots", "OPEN"],
    queryFn: () => listPreorderLots("OPEN"),
    enabled: orderType === "PREORDER",
  });

  const products = productsQuery.data ?? [];
  const openLots = openLotsQuery.data ?? [];

  // แตกสินค้า + ตัวเลือกย่อยให้เลือกเพิ่มลงบิลได้ง่ายในคลิกเดียว
  const selectableVariants = useMemo(() => {
    const list: { product: Product; variant: ProductVariant }[] = [];
    for (const product of products) {
      for (const variant of product.variants ?? []) {
        if (variant.is_active) {
          list.push({ product, variant });
        }
      }
    }
    return list;
  }, [products]);

  // คำนวณยอดเงินแบบเรียลไทม์
  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [lines]
  );
  const discountAmount = parseNonNegativeNumber(discountInput);
  const shippingFee = parseNonNegativeNumber(shippingFeeInput);
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);
  const depositAmount =
    orderType === "PREORDER" ? parseNonNegativeNumber(depositInput) : 0;

  // เช็กจำนวนสั่งรวมต่อ variant เทียบกับสต๊อกคงเหลือกรณีเปิดบิลพร้อมส่ง
  const variantQtyTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const line of lines) {
      map[line.variantId] = (map[line.variantId] ?? 0) + line.quantity;
    }
    return map;
  }, [lines]);

  // แกะที่อยู่จากข้อความแชตที่วางลงมา
  function handleParseChatAddress() {
    if (!rawChatAddress.trim()) {
      setParseFeedback("กรุณาวางข้อความที่อยู่ลูกค้าก่อนกดแยกข้อมูล");
      return;
    }
    const parsed = parseThaiAddress(rawChatAddress);
    if (parsed.customer_name) setCustomerName(parsed.customer_name);
    if (parsed.customer_phone) setCustomerPhone(parsed.customer_phone);
    if (parsed.shipping_address) setShippingAddress(parsed.shipping_address);

    const extractedParts: string[] = [];
    if (parsed.customer_name) extractedParts.push("ชื่อลูกค้า");
    if (parsed.customer_phone) extractedParts.push("เบอร์โทร");
    if (parsed.shipping_address) extractedParts.push("ที่อยู่จัดส่ง");

    if (extractedParts.length > 0) {
      setParseFeedback(`แยกข้อมูลเรียบร้อย: ${extractedParts.join(", ")}`);
    } else {
      setParseFeedback("ไม่สามารถแยกข้อมูลอัตโนมัติได้ กรุณาตรวจสอบและกรอกเอง");
    }
  }

  // เพิ่มตัวเลือกสินค้าลงตารางรายการในบิล (เพิ่มเป็นบรรทัดใหม่เพื่อให้ใส่โน้ต/Mockup แยกชิ้นได้)
  function handleAddVariant(product: Product, variant: ProductVariant) {
    setSubmitError(null);
    setIsStockConflict(false);
    const localId = `${variant.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const newLine: DraftOrderLine = {
      localId,
      variantId: variant.id,
      productName: product.name,
      variantLabel: formatVariantAttributes(variant.attributes),
      sku: variant.sku ?? null,
      defaultPrice: variant.price,
      unitPrice: variant.price,
      stockQty: variant.stock_qty,
      allowPreorder: variant.allow_preorder,
      quantity: 1,
      customNote: "",
      mockupImageUrl: "",
      uploadingMockup: false,
      uploadError: null,
    };
    setLines((prev) => [...prev, newLine]);
  }

  function updateLine(localId: string, patch: Partial<DraftOrderLine>) {
    setLines((prev) =>
      prev.map((line) =>
        line.localId === localId ? { ...line, ...patch } : line
      )
    );
  }

  function removeLine(localId: string) {
    setLines((prev) => prev.filter((line) => line.localId !== localId));
  }

  // อัปโหลดรูป Mockup ของสินค้ารายชิ้นผ่าน /uploads
  async function handleMockupFileChange(localId: string, file?: File | null) {
    if (!file) return;
    updateLine(localId, { uploadingMockup: true, uploadError: null });
    try {
      const uploaded = await uploadImage(file);
      updateLine(localId, {
        mockupImageUrl: uploaded.url,
        uploadingMockup: false,
        uploadError: null,
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "อัปโหลดรูป Mockup ไม่สำเร็จ กรุณาลองใหม่";
      updateLine(localId, {
        uploadingMockup: false,
        uploadError: message,
      });
    }
  }

  // ส่งข้อมูลเปิดบิลใหม่ไปยัง Backend
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setIsStockConflict(false);

    if (!customerName.trim()) {
      setSubmitError("กรุณากรอกชื่อลูกค้าก่อนบันทึกเปิดบิล");
      return;
    }
    if (lines.length === 0) {
      setSubmitError("กรุณาเลือกสินค้าอย่างน้อย 1 รายการก่อนเปิดบิล");
      return;
    }
    if (lines.some((line) => line.uploadingMockup)) {
      setSubmitError("กรุณารออัปโหลดรูป Mockup ให้เสร็จก่อนบันทึกบิล");
      return;
    }
    if (lines.some((line) => line.quantity <= 0)) {
      setSubmitError("จำนวนสินค้าแต่ละรายการต้องมากกว่า 0 ชิ้น");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOrder({
        order_type: orderType,
        preorder_lot_id:
          orderType === "PREORDER" && preorderLotId ? preorderLotId : null,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim() || undefined,
        shipping_address: shippingAddress.trim() || undefined,
        social_channel: socialChannel || undefined,
        social_name: socialName.trim() || undefined,
        discount_amount: discountAmount,
        shipping_fee: shippingFee,
        deposit_amount: depositAmount,
        note: orderNote.trim() || undefined,
        items: lines.map((line) => ({
          variant_id: line.variantId,
          quantity: line.quantity,
          // ส่ง unit_price เฉพาะเมื่อมีสิทธิ์แก้ราคา มิฉะนั้นให้ Backend ใช้ราคามาตรฐานจากคลังโดยตรง
          unit_price: canEditPrice ? line.unitPrice : undefined,
          custom_note: line.customNote.trim() || undefined,
          mockup_image_url: line.mockupImageUrl || undefined,
        })),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["preorder-lots"] }),
      ]);

      router.push(`/orders/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setIsStockConflict(true);
        setSubmitError(
          `สต๊อกสินค้าพร้อมส่งไม่เพียงพอสำหรับตัดยอด (${err.message}) กรุณาลดจำนวนสินค้า หรือสลับประเภทบิลเป็น "พรีออเดอร์"`
        );
        // รีเฟรชยอดสต๊อกล่าสุดให้เห็นตัวเลขจริงทันที
        void queryClient.invalidateQueries({ queryKey: ["products"] });
      } else if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError("ไม่สามารถเปิดบิลได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* แถบหัวหน้าจอ */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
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
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            เปิดบิลคำสั่งซื้อใหม่
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            บันทึกข้อมูลลูกค้า เลือกสินค้า แนบรูป Mockup และสรุปยอดบิลในหน้าเดียว
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        {/* คอลัมน์ซ้าย: ประเภทบิล + ข้อมูลลูกค้า + เลือกสินค้าและรายการสั่งทำ */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. เลือกประเภทบิล */}
          <section className="rounded-md border border-slate-300/80 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-900">ประเภทบิล</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              เลือกว่าจะตัดสต๊อกสินค้าพร้อมส่งทันทีหรือเปิดเป็นรายการพรีออเดอร์
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setOrderType("READY");
                  setPreorderLotId("");
                  setIsStockConflict(false);
                }}
                className={cn(
                  "rounded border p-3.5 text-left transition-colors",
                  orderType === "READY"
                    ? "border-brand-600 bg-brand-50 text-slate-900"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">
                    พร้อมส่ง (ตัดสต๊อกทันที)
                  </span>
                  {orderType === "READY" && (
                    <span className="rounded bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      เลือกอยู่
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  ระบบจะหักยอดคงเหลือในคลังทันทีเมื่อกดบันทึกเปิดบิล
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrderType("PREORDER");
                  setIsStockConflict(false);
                  setSubmitError(null);
                }}
                className={cn(
                  "rounded border p-3.5 text-left transition-colors",
                  orderType === "PREORDER"
                    ? "border-brand-600 bg-brand-50 text-slate-900"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">
                    พรีออเดอร์ (ไม่ตัดสต๊อก)
                  </span>
                  {orderType === "PREORDER" && (
                    <span className="rounded bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      เลือกอยู่
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  เปิดบิลสั่งทำหรือรอของเข้าได้แม้สต๊อกเป็น 0 และกำหนดยอดมัดจำได้
                </p>
              </button>
            </div>

            {/* ตัวเลือกรอบพรีออเดอร์ (เฉพาะล็อตที่ OPEN อยู่) */}
            {orderType === "PREORDER" && (
              <div className="mt-3.5 space-y-2 rounded border border-brand-600/30 bg-brand-50/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="preorder-lot-select"
                    className="flex items-center gap-1.5 text-xs font-semibold text-brand-700"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>รอบพรีออเดอร์ (Pre-order Lot)</span>
                  </label>
                  <Link
                    href="/preorders"
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    จัดการรอบพรีออเดอร์
                  </Link>
                </div>

                <select
                  id="preorder-lot-select"
                  value={preorderLotId}
                  onChange={(e) => setPreorderLotId(e.target.value)}
                  disabled={openLotsQuery.isLoading}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none disabled:bg-slate-100"
                >
                  <option value="">
                    {openLotsQuery.isLoading
                      ? "กำลังโหลดรอบพรีออเดอร์ที่เปิดรับ..."
                      : "-- ไม่ผูกกับรอบพรีออเดอร์ --"}
                  </option>
                  {openLots.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.lot_code} — {lot.title}
                      {lot.expected_arrival_date
                        ? ` (คาดเข้า ${formatThaiDate(lot.expected_arrival_date)})`
                        : ""}
                    </option>
                  ))}
                </select>

                {!openLotsQuery.isLoading && openLots.length === 0 && (
                  <p className="text-xs text-slate-600">
                    ยังไม่มีรอบพรีออเดอร์ที่เปิดรับ (OPEN) อยู่ คุณสามารถเปิดบิลโดยไม่ผูกรอบ หรือไป{" "}
                    <Link
                      href="/preorders"
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      สร้างล็อตใหม่
                    </Link>{" "}
                    ก่อนได้
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 2. ข้อมูลลูกค้า + กล่องวางที่อยู่จากแชต */}
          <section className="space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                ข้อมูลลูกค้าและที่อยู่จัดส่ง
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                วางข้อความจากแชตเพื่อแยกชื่อ เบอร์โทร และที่อยู่ให้อัตโนมัติ
              </p>
            </div>

            {/* กล่องวางที่อยู่จากแชต */}
            <div className="rounded border border-slate-200 bg-slate-50/80 p-3.5">
              <label
                htmlFor="raw-chat-address"
                className="block text-xs font-semibold text-slate-700"
              >
                วางที่อยู่จากแชต LINE / Facebook
              </label>
              <textarea
                id="raw-chat-address"
                rows={3}
                value={rawChatAddress}
                onChange={(e) => setRawChatAddress(e.target.value)}
                placeholder={
                  "ตัวอย่าง:\nคุณสมชาย ใจดี\n123/45 หมู่ 2 ต.สุเทพ อ.เมือง จ.เชียงใหม่ 50200\n081-234-5678"
                }
                className="mt-1.5 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleParseChatAddress}
                  className="inline-flex items-center gap-1.5 rounded border border-brand-600 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>แยกข้อมูลอัตโนมัติ</span>
                </button>
                {parseFeedback && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>{parseFeedback}</span>
                  </span>
                )}
              </div>
            </div>

            {/* ฟอร์มข้อมูลลูกค้า */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ชื่อลูกค้า <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="เช่น คุณพิมลพรรณ สุขใส"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  เบอร์โทรศัพท์
                </label>
                <input
                  id="customer-phone"
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className="tabular-nums mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="social-channel"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ช่องทางแชตลูกค้า
                </label>
                <select
                  id="social-channel"
                  value={socialChannel}
                  onChange={(e) =>
                    setSocialChannel(e.target.value as SocialChannel)
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none"
                >
                  {SOCIAL_CHANNEL_OPTIONS.map((ch) => (
                    <option key={ch.value} value={ch.value}>
                      {ch.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="social-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ชื่อบัญชีแชต / ชื่อไลน์ (ถ้ามี)
                </label>
                <input
                  id="social-name"
                  type="text"
                  value={socialName}
                  onChange={(e) => setSocialName(e.target.value)}
                  placeholder="เช่น Pimmy_S"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="shipping-address"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ที่อยู่จัดส่ง
                </label>
                <textarea
                  id="shipping-address"
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="บ้านเลขที่ หมู่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                />
              </div>
            </div>
          </section>

          {/* 3. ค้นหาและเลือกสินค้าจากคลัง */}
          <section className="space-y-3.5 rounded-md border border-slate-300/80 bg-white p-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                เลือกสินค้าและตัวเลือกจากคลัง
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ค้นหาชื่อสินค้าหรือรหัสสินค้าแล้วกดเพิ่มลงรายการในบิล
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="พิมพ์ชื่อสินค้า หรือ รหัสสินค้า เพื่อค้นหา..."
                className="w-full rounded border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
              {productSearch && (
                <button
                  type="button"
                  onClick={() => setProductSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="ล้างคำค้นหาสินค้า"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto rounded border border-slate-200 divide-y divide-slate-200">
              {productsQuery.isLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                  <span>กำลังโหลดรายการสินค้าในคลัง...</span>
                </div>
              ) : selectableVariants.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-slate-500">
                  <Package className="h-6 w-6 text-slate-300" />
                  <p className="mt-2 font-medium text-slate-700">
                    ไม่พบสินค้าที่ตรงกับคำค้นหา
                  </p>
                  <Link
                    href="/products"
                    className="mt-1.5 text-brand-700 hover:underline"
                  >
                    ไปที่หน้าจัดการสินค้าเพื่อเพิ่มสินค้าใหม่
                  </Link>
                </div>
              ) : (
                selectableVariants.map(({ product, variant }) => {
                  const thumb = resolveAssetUrl(
                    variant.image_url || product.base_image_url
                  );
                  const outOfStock = variant.stock_qty <= 0;
                  const disabledInReady = orderType === "READY" && outOfStock;

                  return (
                    <div
                      key={variant.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-4 w-4 text-slate-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {product.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span>
                              {formatVariantAttributes(variant.attributes)}
                            </span>
                            {variant.sku && (
                              <span className="tabular-nums text-slate-400">
                                · รหัส {variant.sku}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="tabular-nums text-sm font-bold text-slate-900">
                            {formatTHB(variant.price)}
                          </div>
                          <div
                            className={cn(
                              "tabular-nums text-[11px] font-medium",
                              outOfStock
                                ? "text-red-600"
                                : variant.stock_qty <= 5
                                  ? "text-amber-700"
                                  : "text-emerald-700"
                            )}
                          >
                            คงเหลือ {variant.stock_qty} ชิ้น
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={disabledInReady}
                          onClick={() => handleAddVariant(product, variant)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                            disabledInReady
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                              : "border-brand-600 bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white"
                          )}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            {disabledInReady ? "สินค้าหมด" : "เพิ่มลงบิล"}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* 4. ตารางรายการในบิล (รองรับรูป Mockup + โน้ตสั่งทำรายชิ้น) */}
          <section className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  รายการสินค้าในบิล ({lines.length})
                </h2>
                <p className="text-xs text-slate-500">
                  ระบุจำนวน แนบรูป Mockup และโน้ตสั่งทำแยกรายชิ้นได้ทันที
                </p>
              </div>
              {!canEditPrice && lines.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500">
                  <Lock className="h-3 w-3" />
                  <span>ล็อกราคาตามคลัง</span>
                </span>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                ยังไม่มีสินค้าในบิล กรุณาเลือกสินค้าจากรายการด้านบน
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {lines.map((line, index) => {
                  const mockupFullUrl = resolveAssetUrl(line.mockupImageUrl);
                  const totalForVariant = variantQtyTotals[line.variantId] ?? 0;
                  const exceedsStock =
                    orderType === "READY" && totalForVariant > line.stockQty;

                  return (
                    <div key={line.localId} className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              #{index + 1}
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {line.productName}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {line.variantLabel}
                            {line.sku ? ` · รหัส ${line.sku}` : ""}
                            <span className="tabular-nums">
                              {" "}
                              · คงเหลือในคลัง {line.stockQty} ชิ้น
                            </span>
                          </div>
                          {exceedsStock && (
                            <p className="mt-1 text-xs font-semibold text-red-600">
                              จำนวนสั่งรวม ({totalForVariant} ชิ้น) เกินสต๊อกพร้อมส่งที่มีอยู่ ({line.stockQty} ชิ้น)
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeLine(line.localId)}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="ลบรายการนี้"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* จำนวน + ราคาต่อชิ้น + ยอดรวมบรรทัด */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            จำนวน (ชิ้น)
                          </label>
                          <div className="mt-1 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(line.localId, {
                                  quantity: Math.max(1, line.quantity - 1),
                                })
                              }
                              className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                              aria-label="ลดจำนวน"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={line.quantity}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                updateLine(line.localId, {
                                  quantity:
                                    Number.isFinite(val) && val > 0 ? val : 1,
                                });
                              }}
                              className="tabular-nums h-8 w-16 rounded border border-slate-300 bg-white px-2 text-center text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(line.localId, {
                                  quantity: line.quantity + 1,
                                })
                              }
                              className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                              aria-label="เพิ่มจำนวน"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            ราคาต่อชิ้น (บาท)
                          </label>
                          <div className="relative mt-1">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              disabled={!canEditPrice}
                              value={line.unitPrice}
                              onChange={(e) =>
                                updateLine(line.localId, {
                                  unitPrice: parseNonNegativeNumber(
                                    e.target.value
                                  ),
                                })
                              }
                              className={cn(
                                "tabular-nums h-8 w-full rounded border px-2.5 text-sm font-semibold focus:outline-none",
                                canEditPrice
                                  ? "border-slate-300 bg-white text-slate-900 focus:border-brand-600"
                                  : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex flex-col justify-end sm:col-span-4 sm:text-right">
                          <span className="text-[11px] text-slate-500">
                            รวมรายการนี้
                          </span>
                          <span className="tabular-nums text-sm font-bold text-slate-900">
                            {formatTHB(line.unitPrice * line.quantity)}
                          </span>
                        </div>
                      </div>

                      {/* โน้ตสั่งทำ + อัปโหลดรูป Mockup แยกรายชิ้น */}
                      <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-12">
                        <div className="sm:col-span-7">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            โน้ตสั่งทำ / รายละเอียดลายสกรีน
                          </label>
                          <input
                            type="text"
                            value={line.customNote}
                            onChange={(e) =>
                              updateLine(line.localId, {
                                customNote: e.target.value,
                              })
                            }
                            placeholder="เช่น สกรีนอกซ้ายชื่อ BEN กว้าง 8 ซม. ฟอนต์ตัวหนา"
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            รูป Mockup งานสั่งทำ
                          </label>
                          <div className="mt-1 flex items-center gap-2.5">
                            {mockupFullUrl ? (
                              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded border border-slate-300 bg-slate-50">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={mockupFullUrl}
                                  alt={`Mockup ${line.productName}`}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                                <ImageIcon className="h-4 w-4" />
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-700">
                                {line.uploadingMockup ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
                                ) : (
                                  <Upload className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {line.uploadingMockup
                                    ? "กำลังอัปโหลด..."
                                    : mockupFullUrl
                                      ? "เปลี่ยนรูป"
                                      : "แนบรูป Mockup"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  disabled={line.uploadingMockup}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    void handleMockupFileChange(
                                      line.localId,
                                      file
                                    );
                                    e.target.value = "";
                                  }}
                                  className="hidden"
                                />
                              </label>

                              {mockupFullUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateLine(line.localId, {
                                      mockupImageUrl: "",
                                      uploadError: null,
                                    })
                                  }
                                  className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                                >
                                  ลบรูป
                                </button>
                              )}
                            </div>
                          </div>
                          {line.uploadError && (
                            <p className="mt-1 text-[11px] text-red-600">
                              {line.uploadError}
                            </p>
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

        {/* คอลัมน์ขวา (Sticky): สรุปยอดเงินและปุ่มบันทึกเปิดบิล */}
        <div className="lg:col-span-4">
          <div className="sticky top-6 space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                สรุปยอดคำสั่งซื้อ
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ตรวจสอบส่วนลด ค่าส่ง และยอดสุทธิก่อนยืนยันเปิดบิล
              </p>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-3 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  ยอดรวมสินค้า (
                  {lines.reduce((sum, l) => sum + l.quantity, 0)} ชิ้น)
                </span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {formatTHB(subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="discount-amount"
                  className="text-slate-600"
                >
                  ส่วนลด (บาท)
                </label>
                <input
                  id="discount-amount"
                  type="number"
                  min={0}
                  step="any"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="tabular-nums w-28 rounded border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <label htmlFor="shipping-fee" className="text-slate-600">
                  ค่าจัดส่ง (บาท)
                </label>
                <input
                  id="shipping-fee"
                  type="number"
                  min={0}
                  step="any"
                  value={shippingFeeInput}
                  onChange={(e) => setShippingFeeInput(e.target.value)}
                  className="tabular-nums w-28 rounded border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-sm font-bold text-slate-900">
                  ยอดสุทธิ
                </span>
                <span className="tabular-nums text-xl font-bold text-brand-700">
                  {formatTHB(totalAmount)}
                </span>
              </div>

              {orderType === "PREORDER" && (
                <div className="space-y-2 rounded border border-brand-600/30 bg-brand-50/60 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="deposit-amount"
                      className="text-xs font-semibold text-brand-700"
                    >
                      ยอดมัดจำพรีออเดอร์ (บาท)
                    </label>
                    <input
                      id="deposit-amount"
                      type="number"
                      min={0}
                      step="any"
                      value={depositInput}
                      onChange={(e) => setDepositInput(e.target.value)}
                      className="tabular-nums w-28 rounded border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>ยอดคงเหลือหลังมัดจำ</span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {formatTHB(Math.max(0, totalAmount - depositAmount))}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* หมายเหตุบิล */}
            <div className="border-t border-slate-200 pt-3">
              <label
                htmlFor="order-note"
                className="block text-xs font-semibold text-slate-700"
              >
                หมายเหตุบิล (ถ้ามี)
              </label>
              <textarea
                id="order-note"
                rows={2}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="เช่น ส่งด่วนก่อนวันศุกร์ หรือ ห่อของขวัญ"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
              />
            </div>

            {/* แสดงข้อผิดพลาด โดยเฉพาะ 409 สต๊อกไม่พอ */}
            {submitError && (
              <div className="space-y-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span className="leading-relaxed">{submitError}</span>
                </div>
                {isStockConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType("PREORDER");
                      setIsStockConflict(false);
                      setSubmitError(null);
                    }}
                    className="w-full rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    สลับเป็นบิลพรีออเดอร์แทน
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || lines.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? "กำลังบันทึกบิล..." : "บันทึกเปิดบิล"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ครอบด้วย Suspense เพื่อรองรับ useSearchParams ใน Next.js App Router
export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
          กำลังโหลดหน้าเปิดบิล...
        </div>
      }
    >
      <NewOrderPageContent />
    </Suspense>
  );
}
