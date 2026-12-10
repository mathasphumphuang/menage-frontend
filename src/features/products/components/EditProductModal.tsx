"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  listCategories,
  resolveAssetUrl,
  updateProduct,
  uploadImage,
} from "@/features/products/api";
import {
  formatVariantAttributes,
  type Product,
  type UpdateProductVariantInput,
} from "@/features/products/types";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

interface ExistingVariantDraft {
  id: string;
  attributes: Record<string, string>;
  sku: string;
  price: string;
  cost: string;
  stock_qty: number;
  allow_preorder: boolean;
  is_active: boolean;
  image_url?: string | null;
}

interface NewVariantDraft {
  tempId: string;
  label: string;
  sku: string;
  price: string;
  cost: string;
  stock_qty: string;
  allow_preorder: boolean;
}

interface EditProductModalProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  onSuccess?: () => void;
}

// แปลงข้อความตัวเลือกใหม่ เช่น "สี: แดง / ไซส์: L" หรือ "สีแดง ไซส์ L" เป็น attributes
function parseNewVariantAttributes(
  rawLabel: string,
  primaryKey: string
): Record<string, string> {
  const trimmed = rawLabel.trim();
  if (!trimmed) return {};

  const parts = trimmed
    .split(/[/,|]/)
    .map((p) => p.trim())
    .filter(Boolean);

  const parsed: Record<string, string> = {};
  let hasExplicitPair = false;

  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx > 0) {
      const k = part.slice(0, colonIdx).trim();
      const v = part.slice(colonIdx + 1).trim();
      if (k && v) {
        parsed[k] = v;
        hasExplicitPair = true;
      }
    }
  }

  if (hasExplicitPair) return parsed;
  return { [primaryKey]: trimmed };
}

// หน้าต่างแก้ไขสินค้าและตัวเลือกแบบ Wide Modal (ไม่ปิดเมื่อคลิกพื้นหลังดำ)
export function EditProductModal({
  open,
  product,
  onClose,
  onSuccess,
}: EditProductModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [existingVariants, setExistingVariants] = useState<
    ExistingVariantDraft[]
  >([]);
  const [newVariants, setNewVariants] = useState<NewVariantDraft[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // เติมข้อมูลเดิมทุกครั้งที่เปิด Modal แก้ไขสินค้าชิ้นใหม่
  useEffect(() => {
    if (!open || !product) return;
    setName(product.name ?? "");
    setCategoryId(product.category_id ?? "");
    setDescription(product.description ?? "");
    setBaseImageUrl(product.base_image_url ?? null);
    setUploadError(null);
    setSubmitError(null);
    setNewVariants([]);

    setExistingVariants(
      (product.variants ?? []).map((v) => ({
        id: v.id,
        attributes: v.attributes ?? {},
        sku: v.sku ?? "",
        price: String(v.price ?? 0),
        cost: String(v.cost ?? 0),
        stock_qty: v.stock_qty ?? 0,
        allow_preorder: Boolean(v.allow_preorder),
        is_active: v.is_active !== false,
        image_url: v.image_url ?? null,
      }))
    );
  }, [open, product]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
    enabled: open,
  });

  if (!open || !product) return null;

  const categories = categoriesQuery.data ?? [];
  const previewImageUrl = resolveAssetUrl(baseImageUrl);

  // หาชื่อคีย์คุณสมบัติหลักจากตัวเลือกเดิม (เช่น "สี" หรือ "ไซส์") เพื่อใช้เป็นค่าเริ่มต้นเมื่อเพิ่มตัวเลือกใหม่
  const detectedAttrKey =
    existingVariants
      .flatMap((v) => Object.keys(v.attributes ?? {}))
      .find((k) => k.trim().length > 0) || "ตัวเลือก";

  const totalVariantsCount = existingVariants.length + newVariants.length;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUploadError("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setUploadError("ขนาดรูปภาพต้องไม่เกิน 5 MB กรุณาย่อรูปก่อนอัปโหลด");
      e.target.value = "";
      return;
    }

    setUploadingImage(true);
    try {
      const uploaded = await uploadImage(file);
      setBaseImageUrl(uploaded.url);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 402) {
          setUploadError(
            "พื้นที่เก็บรูปภาพของร้านเต็มตามโควต้าแพ็กเกจแล้ว กรุณาอัปเกรดแพ็กเกจ"
          );
        } else {
          setUploadError(err.message);
        }
      } else {
        setUploadError("อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  function updateExistingVariant(
    id: string,
    patch: Partial<ExistingVariantDraft>
  ) {
    setExistingVariants((prev) =>
      prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
  }

  function handleAddNewVariant() {
    const firstVariant = existingVariants[0];
    const defaultPrice = firstVariant ? firstVariant.price : "0";
    const defaultCost = firstVariant ? firstVariant.cost : "0";
    setNewVariants((prev) => [
      ...prev,
      {
        tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: "",
        sku: "",
        price: defaultPrice,
        cost: defaultCost,
        stock_qty: "0",
        allow_preorder: false,
      },
    ]);
  }

  function updateNewVariant(tempId: string, patch: Partial<NewVariantDraft>) {
    setNewVariants((prev) =>
      prev.map((v) => (v.tempId === tempId ? { ...v, ...patch } : v))
    );
  }

  function removeNewVariant(tempId: string) {
    setNewVariants((prev) => prev.filter((v) => v.tempId !== tempId));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!product) return;

    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError("กรุณากรอกชื่อสินค้า");
      return;
    }

    if (totalVariantsCount === 0) {
      setSubmitError("สินค้าต้องมีตัวเลือกอย่างน้อย 1 แบบ");
      return;
    }

    // ตรวจสอบความถูกต้องของตัวเลือกเดิม
    const payloadVariants: UpdateProductVariantInput[] = [];
    for (const v of existingVariants) {
      const parsedPrice = Number(v.price);
      const parsedCost = Number(v.cost || "0");
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        setSubmitError("กรุณาระบุราคาขายของตัวเลือกเดิมให้ถูกต้อง (ต้องไม่ติดลบ)");
        return;
      }
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        setSubmitError("กรุณาระบุราคาต้นทุนของตัวเลือกเดิมให้ถูกต้อง (ต้องไม่ติดลบ)");
        return;
      }

      payloadVariants.push({
        id: v.id,
        sku: v.sku.trim() || undefined,
        price: parsedPrice,
        cost: parsedCost,
        allow_preorder: v.allow_preorder,
        is_active: v.is_active,
        image_url: v.image_url || undefined,
        attributes: v.attributes,
      });
    }

    // ตรวจสอบความถูกต้องของตัวเลือกที่เพิ่มใหม่
    for (const nv of newVariants) {
      if (!nv.label.trim()) {
        setSubmitError("กรุณากรอกชื่อแบบ / ตัวเลือกใหม่ให้ครบทุกแถว หรือลบแถวที่ไม่ใช้");
        return;
      }
      const parsedPrice = Number(nv.price);
      const parsedCost = Number(nv.cost || "0");
      const parsedStock = Math.floor(Number(nv.stock_qty || "0"));
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        setSubmitError("กรุณาระบุราคาขายของตัวเลือกใหม่ให้ถูกต้อง (ต้องไม่ติดลบ)");
        return;
      }
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        setSubmitError("กรุณาระบุต้นทุนของตัวเลือกใหม่ให้ถูกต้อง (ต้องไม่ติดลบ)");
        return;
      }
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        setSubmitError("สต๊อกตั้งต้นของตัวเลือกใหม่ต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป");
        return;
      }

      payloadVariants.push({
        sku: nv.sku.trim() || undefined,
        price: parsedPrice,
        cost: parsedCost,
        stock_qty: parsedStock,
        allow_preorder: nv.allow_preorder,
        is_active: true,
        attributes: parseNewVariantAttributes(nv.label, detectedAttrKey),
      });
    }

    setSubmitting(true);
    try {
      await updateProduct(product.id, {
        name: trimmedName,
        category_id: categoryId || null,
        description: description.trim(),
        base_image_url: baseImageUrl,
        variants: payloadVariants,
      });

      await queryClient.invalidateQueries({ queryKey: ["products"] });
      onSuccess?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setSubmitError(
            "พบรหัสสินค้าซ้ำกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบช่องรหัสสินค้าอีกครั้ง"
          );
        } else {
          setSubmitError(err.message);
        }
      } else {
        setSubmitError("บันทึกการแก้ไขสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-[1px] sm:p-5">
        <form
          onSubmit={handleSubmit}
          className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-md border border-slate-300 bg-white shadow-xl"
        >
          {/* หัว Modal (ล็อกด้านบน ไม่มีกล่องไอคอนประดับ) */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                แก้ไขข้อมูลสินค้าและตัวเลือก
              </h2>
              <p className="text-xs text-slate-500">
                อัปเดตรายละเอียด ราคาขาย ต้นทุน สถานะเปิดขาย หรือเพิ่มตัวเลือกใหม่ได้ทันที
              </p>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* พื้นที่กรอกข้อมูลตรงกลาง */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-5">
            {/* ส่วนที่ 1: รูปหลักและข้อมูลพื้นฐาน */}
            <section className="rounded-md border border-slate-300/80 bg-white p-4">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                {/* อัปโหลดรูปหลัก */}
                <div className="space-y-2 md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700">
                    รูปภาพหลักสินค้า
                  </label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {previewImageUrl ? (
                    <div className="relative aspect-square w-full overflow-hidden rounded border border-slate-300 bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewImageUrl}
                        alt={name || "รูปสินค้า"}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-900/70 p-2">
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-white"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>เปลี่ยนรูป</span>
                        </button>
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => setBaseImageUrl(null)}
                          className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>ลบรูป</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex aspect-square w-full flex-col items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 p-4 text-center transition-colors hover:border-brand-600 hover:bg-sidebar-main/40 disabled:cursor-wait"
                    >
                      {uploadingImage ? (
                        <>
                          <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
                          <span className="mt-2 text-xs font-semibold text-slate-700">
                            กำลังอัปโหลดรูป...
                          </span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="h-7 w-7 text-slate-400" />
                          <span className="mt-2 text-xs font-semibold text-slate-800">
                            คลิกอัปโหลดรูปสินค้า
                          </span>
                          <span className="mt-1 text-[11px] text-slate-400">
                            JPG, PNG, WEBP ไม่เกิน 5 MB
                          </span>
                        </>
                      )}
                    </button>
                  )}

                  {uploadError && (
                    <div className="flex items-start gap-1.5 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{uploadError}</span>
                    </div>
                  )}
                </div>

                {/* ชื่อสินค้า หมวดหมู่ รายละเอียด */}
                <div className="space-y-3.5 md:col-span-8">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-product-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      ชื่อสินค้า <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="edit-product-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="เช่น เสื้อยืด Oversize ผ้าคอตตอน 100%"
                      className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-product-category"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      หมวดหมู่สินค้า
                    </label>
                    <select
                      id="edit-product-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none"
                    >
                      <option value="">ไม่ระบุหมวดหมู่</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-product-desc"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      รายละเอียดสินค้า (ไม่บังคับ)
                    </label>
                    <textarea
                      id="edit-product-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="ระบุเนื้อผ้า ขนาด หรือหมายเหตุสำหรับแอดมินตอบแชต..."
                      className="w-full resize-y rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* ส่วนที่ 2: ตารางแก้ไขตัวเลือกเดิม */}
            <section className="space-y-3 rounded-md border border-slate-300/80 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    แบบสินค้า / ตัวเลือกที่มีอยู่ ({existingVariants.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    แก้ไขรหัสสินค้า ราคาขาย ต้นทุน การรับพรีออเดอร์ หรือเปิด/ปิดการขายรายตัวเลือก (ยอดสต๊อกเดิมปรับได้ที่ปุ่มปรับสต๊อก)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddNewVariant}
                  className="inline-flex items-center gap-1.5 rounded border border-brand-600 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เพิ่มตัวเลือกใหม่</span>
                </button>
              </div>

              {existingVariants.length > 0 && (
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                        <th className="px-3 py-2.5">แบบ / ตัวเลือก</th>
                        <th className="w-32 px-2.5 py-2.5">รหัสสินค้า</th>
                        <th className="w-28 px-2.5 py-2.5 text-right">
                          ราคาขาย (฿)
                        </th>
                        <th className="w-28 px-2.5 py-2.5 text-right">
                          ต้นทุน (฿)
                        </th>
                        <th className="w-20 px-2.5 py-2.5 text-right">
                          คงเหลือ
                        </th>
                        <th className="w-24 px-2.5 py-2.5 text-center">
                          พรีออเดอร์
                        </th>
                        <th className="w-28 px-3 py-2.5 text-center">
                          สถานะขาย
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {existingVariants.map((variant) => (
                        <tr
                          key={variant.id}
                          className={cn(
                            "transition-colors",
                            !variant.is_active && "bg-slate-50/80 opacity-75"
                          )}
                        >
                          <td className="px-3 py-2.5 font-medium text-slate-800">
                            {formatVariantAttributes(variant.attributes)}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={variant.sku}
                              onChange={(e) =>
                                updateExistingVariant(variant.id, {
                                  sku: e.target.value,
                                })
                              }
                              placeholder="SKU"
                              className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-brand-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              required
                              value={variant.price}
                              onChange={(e) =>
                                updateExistingVariant(variant.id, {
                                  price: e.target.value,
                                })
                              }
                              className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={variant.cost}
                              onChange={(e) =>
                                updateExistingVariant(variant.id, {
                                  cost: e.target.value,
                                })
                              }
                              className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs text-slate-700 focus:border-brand-600 focus:outline-none"
                            />
                          </td>
                          <td className="tabular-nums px-2.5 py-2.5 text-right font-semibold text-slate-600">
                            {variant.stock_qty}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={variant.allow_preorder}
                              onChange={(e) =>
                                updateExistingVariant(variant.id, {
                                  allow_preorder: e.target.checked,
                                })
                              }
                              aria-label="เปิดรับพรีออเดอร์"
                              className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateExistingVariant(variant.id, {
                                  is_active: !variant.is_active,
                                })
                              }
                              className={cn(
                                "rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                                variant.is_active
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  : "border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200"
                              )}
                            >
                              {variant.is_active ? "เปิดขาย" : "ปิดขาย"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ส่วนเพิ่มตัวเลือกใหม่ */}
              {newVariants.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-brand-700">
                      ตัวเลือกใหม่ที่จะเพิ่ม ({newVariants.length})
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      พิมพ์ชื่อตัวเลือก เช่น &quot;สีแดง&quot; หรือระบุหลายค่า เช่น &quot;สี: แดง / ไซส์: XL&quot;
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded border border-brand-600/30 bg-brand-50/20">
                    <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-brand-600/20 bg-brand-50/60 font-semibold text-slate-700">
                          <th className="px-3 py-2">
                            ชื่อแบบ / ตัวเลือกใหม่{" "}
                            <span className="text-red-500">*</span>
                          </th>
                          <th className="w-32 px-2 py-2">รหัสสินค้า</th>
                          <th className="w-24 px-2 py-2 text-right">
                            ราคาขาย (฿)
                          </th>
                          <th className="w-24 px-2 py-2 text-right">
                            ต้นทุน (฿)
                          </th>
                          <th className="w-24 px-2 py-2 text-right">
                            สต๊อกตั้งต้น
                          </th>
                          <th className="w-20 px-2 py-2 text-center">
                            พรีออเดอร์
                          </th>
                          <th className="w-12 px-2 py-2 text-center">ลบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 bg-white">
                        {newVariants.map((nv) => (
                          <tr key={nv.tempId}>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                required
                                value={nv.label}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    label: e.target.value,
                                  })
                                }
                                placeholder={`เช่น สีกรมท่า หรือ ${detectedAttrKey}: XXL`}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={nv.sku}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    sku: e.target.value,
                                  })
                                }
                                placeholder="SKU (ถ้ามี)"
                                className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-brand-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                required
                                value={nv.price}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    price: e.target.value,
                                  })
                                }
                                className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={nv.cost}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    cost: e.target.value,
                                  })
                                }
                                className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs text-slate-700 focus:border-brand-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={nv.stock_qty}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    stock_qty: e.target.value,
                                  })
                                }
                                className="tabular-nums w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-xs font-semibold text-slate-900 focus:border-brand-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={nv.allow_preorder}
                                onChange={(e) =>
                                  updateNewVariant(nv.tempId, {
                                    allow_preorder: e.target.checked,
                                  })
                                }
                                aria-label="เปิดรับพรีออเดอร์"
                                className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                              />
                            </td>
                            <td className="px-2 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeNewVariant(nv.tempId)}
                                title="ลบตัวเลือกใหม่แถวนี้"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {submitError && (
              <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {/* ท้าย Modal */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5">
            <div className="text-xs text-slate-500">
              รวมทั้งหมด{" "}
              <span className="tabular-nums font-bold text-slate-900">
                {totalVariantsCount}
              </span>{" "}
              ตัวเลือก
              {newVariants.length > 0 && (
                <span className="ml-1 font-semibold text-brand-700">
                  (เพิ่มใหม่ {newVariants.length} แบบ)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingImage}
                className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>
                  {submitting ? "กำลังบันทึกการแก้ไข..." : "บันทึกการแก้ไข"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
  );
}
