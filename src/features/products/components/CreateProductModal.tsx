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
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createProduct,
  listCategories,
  resolveAssetUrl,
  uploadImage,
} from "@/features/products/api";
import {
  VariantMatrixBuilder,
  type VariantMatrixData,
} from "@/features/products/components/VariantMatrixBuilder";
import { ApiError } from "@/lib/api-client";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // จำกัดขนาดรูปไม่เกิน 5MB
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

interface CreateProductModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

// หน้าต่างเพิ่มสินค้าแบบ Wide Modal (ล็อกหัว-ท้าย และไม่ปิดอัตโนมัติเวลาเผลอคลิกพื้นหลังดำ)
export function CreateProductModal({
  open,
  onClose,
  onSuccess,
}: CreateProductModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formKey, setFormKey] = useState(0);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [matrixData, setMatrixData] = useState<VariantMatrixData>({
    hasVariants: true,
    optionTypes: [],
    variants: [],
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // รีเซ็ตฟอร์มใหม่ทุกครั้งที่เปิด Modal ขึ้นมา
  useEffect(() => {
    if (open) {
      setFormKey((k) => k + 1);
      setName("");
      setCategoryId("");
      setDescription("");
      setBaseImageUrl(null);
      setUploadError(null);
      setSubmitError(null);
    }
  }, [open]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
    enabled: open,
  });

  if (!open) return null;

  const categories = categoriesQuery.data ?? [];
  const previewImageUrl = resolveAssetUrl(baseImageUrl);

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError("กรุณากรอกชื่อสินค้า");
      return;
    }

    if (matrixData.variants.length === 0) {
      setSubmitError(
        "กรุณาเพิ่มตัวเลือกอย่างน้อย 1 แบบ (พิมพ์ค่าแล้วกด Enter) หรือสลับเป็นโหมดสินค้าชิ้นเดียว"
      );
      return;
    }

    const hasInvalidPrice = matrixData.variants.some(
      (v) => !Number.isFinite(v.price) || v.price < 0
    );
    if (hasInvalidPrice) {
      setSubmitError("กรุณาระบุราคาขายให้ถูกต้อง (ต้องไม่ติดลบ)");
      return;
    }

    setSubmitting(true);
    try {
      await createProduct({
        name: trimmedName,
        category_id: categoryId || null,
        description: description.trim() || undefined,
        base_image_url: baseImageUrl || undefined,
        option_types: matrixData.optionTypes,
        variants: matrixData.variants,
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
        setSubmitError("บันทึกสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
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
          {/* หัว Modal (ล็อกอยู่ด้านบนตลอดเวลา — สไตล์ทางการไม่มีกล่องไอคอนประดับ) */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                เพิ่มสินค้าใหม่
              </h2>
              <p className="text-xs text-slate-500">
                บันทึกสินค้าและสต๊อกตั้งต้นเข้าคลัง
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

          {/* พื้นที่กรอกข้อมูลตรงกลาง (เลื่อนขึ้นลงได้อิสระ) */}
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
                        alt="พรีวิวรูปสินค้า"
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
                    <label className="block text-xs font-semibold text-slate-700">
                      ชื่อสินค้า <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="เช่น เสื้อยืด Oversize ผ้าคอตตอน 100%"
                      className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      หมวดหมู่สินค้า
                    </label>
                    <select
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
                    <label className="block text-xs font-semibold text-slate-700">
                      รายละเอียดสินค้า (ไม่บังคับ)
                    </label>
                    <textarea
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

            {/* ส่วนที่ 2: แบบสินค้า / ตัวเลือกไซส์×สี และสต๊อกตั้งต้น */}
            <section className="rounded-md border border-slate-300/80 bg-white p-4">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900">
                  แบบสินค้าและสต๊อกตั้งต้น
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  กำหนดตัวเลือก ราคา และจำนวนคงเหลือ
                </p>
              </div>

              <VariantMatrixBuilder key={formKey} onChange={setMatrixData} />
            </section>

            {submitError && (
              <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {/* ท้าย Modal (ล็อกอยู่ด้านล่างตลอดเวลา กดบันทึกได้ทันทีไม่ต้องเลื่อนสุด) */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5">
            <div className="text-xs text-slate-500">
              พร้อมบันทึกทั้งหมด{" "}
              <span className="tabular-nums font-bold text-slate-900">
                {matrixData.variants.length}
              </span>{" "}
              แบบสินค้า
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
                  {submitting ? "กำลังบันทึกสินค้า..." : "บันทึกสินค้าใหม่"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
  );
}
