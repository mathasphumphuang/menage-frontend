"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ExternalLink,
  FolderKanban,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import {
  createCategory,
  deleteCategory,
  listCategories,
} from "@/features/products/api";
import { ApiError } from "@/lib/api-client";
import { formatThaiDate } from "@/lib/format";

// หน้าจัดการหมวดหมู่สินค้า (เพิ่ม ดู และลบหมวดหมู่ พร้อมอัปเดตเมนู Sidebar อัตโนมัติ)
export default function ProductCategoriesPage() {
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const categories = categoriesQuery.data ?? [];

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("กรุณากรอกชื่อหมวดหมู่สินค้า");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await createCategory(trimmed);
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError("มีหมวดหมู่ชื่อนี้อยู่ในร้านแล้ว");
        } else {
          setError(err.message);
        }
      } else {
        setError("เพิ่มหมวดหมู่ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setDeletingId(id);
    try {
      await deleteCategory(id);
      setConfirmDeleteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("ลบหมวดหมู่ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* แถบหัวหน้าจอ */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          จัดการหมวดหมู่สินค้า
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          เพิ่มและลบหมวดหมู่สำหรับจัดกลุ่มสินค้าในร้าน
        </p>
      </div>

      {/* ฟอร์มเพิ่มหมวดหมู่ใหม่ */}
      <PermissionGate permission="product.write">
        <div className="rounded-md border border-slate-300/80 bg-white p-4">
          <form
            onSubmit={handleCreate}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="กรอกชื่อหมวดหมู่ใหม่ เช่น เสื้อยืด, กระเป๋าผ้า, สินค้าพรีออเดอร์"
              maxLength={80}
              className="flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>เพิ่มหมวดหมู่</span>
            </button>
          </form>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </PermissionGate>

      {/* ตารางรายการหมวดหมู่ทั้งหมด */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            หมวดหมู่ทั้งหมด ({categories.length})
          </h2>
          <span className="text-xs text-slate-500">
            การลบหมวดหมู่จะไม่ลบสินค้าที่อยู่ข้างใน
          </span>
        </div>

        {categoriesQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
            <span>กำลังโหลดหมวดหมู่...</span>
          </div>
        ) : categoriesQuery.isError ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-red-600">
            <AlertCircle className="h-4 w-4" />
            <span>โหลดหมวดหมู่ไม่สำเร็จ กรุณาลองใหม่</span>
          </div>
        ) : categories.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <FolderKanban className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2.5 text-sm font-semibold text-slate-700">
              ยังไม่มีหมวดหมู่สินค้า
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              พิมพ์ชื่อหมวดหมู่ด้านบนแล้วกด &ldquo;เพิ่มหมวดหมู่&rdquo; เพื่อเริ่มต้น
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80">
            {categories.map((cat) => {
              const isConfirming = confirmDeleteId === cat.id;
              const isDeleting = deletingId === cat.id;

              return (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {cat.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      สร้างเมื่อ {formatThaiDate(cat.created_at)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/products?category_id=${cat.id}`}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                    >
                      <span>ดูสินค้าในหมวดนี้</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>

                    <PermissionGate permission="product.write">
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDelete(cat.id)}
                            className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            <span>ยืนยันลบ</span>
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          title="ลบหมวดหมู่"
                          aria-label={`ลบหมวดหมู่ ${cat.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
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
    </div>
  );
}
