"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ImagePlus,
  Loader2,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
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
import { useAuthStore } from "@/stores/use-auth-store";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export default function NewProductPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");

  // สถานะอัปโหลดรูปหลักสินค้า
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // ข้อมูลตัวเลือกและตารางแบบสินค้าจาก VariantMatrixBuilder
  const [matrixData, setMatrixData] = useState<VariantMatrixData>({
    hasVariants: true,
    optionTypes: [],
    variants: [],
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const categories = categoriesQuery.data ?? [];
  const previewImageUrl = resolveAssetUrl(baseImageUrl);

  // ถ้าบัญชีนี้ไม่มีสิทธิ์เพิ่มสินค้า แสดงข้อความแจ้งอย่างสุภาพ
  if (!hasPermission("product.write")) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-md bg-amber-50 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            บัญชีนี้ไม่มีสิทธิ์เพิ่มหรือแก้ไขสินค้า
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            กรุณาติดต่อเจ้าของร้านหรือแอดมินเพื่อขอสิทธิ์การจัดการสินค้า
          </p>
          <Link
            href="/products"
            className="mt-5 inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>กลับไปหน้าสินค้าและสต๊อก</span>
          </Link>
        </div>
      </div>
    );
  }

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
      router.push("/products");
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
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      {/* แถบหัวหน้าจอ + ปุ่มย้อนกลับ */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>กลับไปหน้าสินค้าและสต๊อก</span>
          </Link>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            เพิ่มสินค้าใหม่
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            กรอกข้อมูลสินค้า อัปโหลดรูป และกำหนดแบบสินค้า/ราคา/สต๊อกได้ในหน้าเดียว
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* การ์ดที่ 1: ข้อมูลทั่วไปและรูปสินค้าหลัก */}
        <section className="rounded-md border border-slate-200 bg-white p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">
              ข้อมูลพื้นฐานและรูปสินค้า
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              รูปหลักจะแสดงในหน้ารายการสินค้าและตอนเลือกสินค้าเปิดบิล
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* คอลัมน์ซ้าย: อัปโหลดรูปหลักพร้อมพรีวิวทันที */}
            <div className="space-y-2 lg:col-span-4">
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
                <div className="group relative aspect-square w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImageUrl}
                    alt="พรีวิวรูปสินค้า"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-900/65 p-2.5 backdrop-blur-[2px]">
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>เปลี่ยนรูป</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => setBaseImageUrl(null)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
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
                  className="flex aspect-square w-full flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition-colors hover:border-brand-600 hover:bg-sidebar-main/40 disabled:cursor-wait"
                >
                  {uploadingImage ? (
                    <>
                      <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                      <span className="mt-3 text-sm font-semibold text-slate-700">
                        กำลังอัปโหลดรูปภาพ...
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="flex h-12 w-12 items-center justify-center rounded-md bg-sidebar-main text-brand-700">
                        <ImagePlus className="h-6 w-6" />
                      </span>
                      <span className="mt-3 text-sm font-semibold text-slate-800">
                        คลิกเพื่ออัปโหลดรูปสินค้า
                      </span>
                      <span className="mt-1 text-xs text-slate-400">
                        รองรับ JPG, PNG, WEBP ขนาดไม่เกิน 5 MB
                      </span>
                    </>
                  )}
                </button>
              )}

              {uploadError && (
                <div className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* คอลัมน์ขวา: ชื่อสินค้า หมวดหมู่ และรายละเอียด */}
            <div className="space-y-4 lg:col-span-8">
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
                  className="w-full rounded border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  หมวดหมู่สินค้า
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none"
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
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="ระบุรายละเอียดเนื้อผ้า ขนาด รอบพรีออเดอร์ หรือหมายเหตุสำหรับแอดมินตอบแชต..."
                  className="w-full resize-y rounded border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/15"
                />
              </div>
            </div>
          </div>
        </section>

        {/* การ์ดที่ 2: แบบสินค้า ตัวเลือก ราคา และสต๊อกตั้งต้น */}
        <section className="rounded-md border border-slate-200 bg-white p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">
              แบบสินค้า / ตัวเลือก และสต๊อกตั้งต้น
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              เลือกระหว่างสินค้าชิ้นเดียว หรือสินค้าหลายสี/ไซส์ พร้อมตั้งราคาทุกแบบได้พร้อมกัน
            </p>
          </div>

          <VariantMatrixBuilder onChange={setMatrixData} />
        </section>

        {/* กล่องแจ้งเตือนข้อผิดพลาดก่อนบันทึก */}
        {submitError && (
          <div className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-medium text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* แถบปุ่มบันทึกด้านล่าง */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-6 py-4">
          <div className="text-xs text-slate-500">
            พร้อมบันทึกทั้งหมด{" "}
            <span className="tabular-nums font-bold text-slate-900">
              {matrixData.variants.length}
            </span>{" "}
            แบบสินค้า
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/products"
              className="rounded border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              ยกเลิก
            </Link>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2 rounded bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{submitting ? "กำลังบันทึกสินค้า..." : "บันทึกสินค้าใหม่"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
