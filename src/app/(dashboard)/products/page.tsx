"use client";

import { Fragment, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import {
  deleteProduct,
  listCategories,
  listProducts,
  resolveAssetUrl,
} from "@/features/products/api";
import { CreateProductModal } from "@/features/products/components/CreateProductModal";
import { EditProductModal } from "@/features/products/components/EditProductModal";
import { StockAdjustModal } from "@/features/products/components/StockAdjustModal";
import {
  formatVariantAttributes,
  type Product,
  type ProductVariant,
} from "@/features/products/types";
import { ApiError } from "@/lib/api-client";
import { formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";

const LOW_STOCK_THRESHOLD = 5;

type StockFilter = "ALL" | "LOW" | "OUT" | "IN_STOCK";

// แสดงช่วงราคาสินค้า เช่น ฿290 หรือ ฿290 - ฿390
function formatPriceRange(minPrice: number, maxPrice: number): string {
  if (minPrice === maxPrice) return formatTHB(minPrice);
  return `${formatTHB(minPrice)} - ${formatTHB(maxPrice)}`;
}

function ProductsPageContent() {
  const searchParams = useSearchParams();
  // ถ้ากดเลือกหมวดหมู่มาจาก Sidebar จะมี category_id ติดมากับ URL
  const urlCategoryId = searchParams.get("category_id") ?? "";
  const isScopedBySidebar = Boolean(urlCategoryId);
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dropdownCategoryId, setDropdownCategoryId] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("ALL");

  // ล้างตัวกรองหมวดหมู่ในหน้านี้เมื่อสลับหมวดจาก Sidebar
  useEffect(() => {
    if (urlCategoryId) {
      setDropdownCategoryId("");
    }
  }, [urlCategoryId]);

  const activeCategoryId = isScopedBySidebar
    ? urlCategoryId
    : dropdownCategoryId;

  // เก็บรายการ id ของสินค้าที่คลี่ดูตัวเลือกย่อย
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // สถานะ Modal ต่างๆ
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<{
    product: Product;
    variant: ProductVariant;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // หน่วงเวลาการค้นหา 250ms เพื่อลดการยิง API ระหว่างพิมพ์
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const productsQuery = useQuery({
    queryKey: [
      "products",
      {
        search: debouncedSearch,
        category_id: activeCategoryId,
        low_stock_only: stockFilter === "LOW",
      },
    ],
    queryFn: () =>
      listProducts({
        search: debouncedSearch || undefined,
        category_id: activeCategoryId || undefined,
        low_stock_only: stockFilter === "LOW" ? true : undefined,
      }),
  });

  const categories = categoriesQuery.data ?? [];
  const rawProducts = productsQuery.data ?? [];

  // กรองสถานะสต๊อกเพิ่มเติมฝั่งหน้าเว็บสำหรับตัวเลือก สินค้าหมด / พร้อมขาย
  const products = rawProducts.filter((p) => {
    const variants = p.variants ?? [];
    if (stockFilter === "OUT") {
      return p.total_stock === 0 || variants.some((v) => v.stock_qty === 0);
    }
    if (stockFilter === "IN_STOCK") {
      return p.total_stock > LOW_STOCK_THRESHOLD;
    }
    return true;
  });

  const activeCategoryName =
    categories.find((c) => c.id === urlCategoryId)?.name ?? "";

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    (!isScopedBySidebar && Boolean(dropdownCategoryId)) ||
    stockFilter !== "ALL";

  // สรุปตัวเลข 4 กล่องด้านบนจากรายการปัจจุบัน
  const totalVariantsCount = products.reduce(
    (sum, p) => sum + (p.variants?.length ?? 0),
    0
  );
  const totalUnitsInStock = products.reduce(
    (sum, p) => sum + (p.total_stock ?? 0),
    0
  );
  const lowStockProductsCount = products.filter((p) => {
    const variants = p.variants ?? [];
    if (variants.length === 0) return p.total_stock <= LOW_STOCK_THRESHOLD;
    return variants.some((v) => v.stock_qty <= LOW_STOCK_THRESHOLD);
  }).length;

  function toggleExpand(productId: string) {
    setExpandedIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  }

  function clearFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setDropdownCategoryId("");
    setStockFilter("ALL");
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteProduct(deleteTarget.id);
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("เก็บสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setDeleting(false);
    }
  }

  // จำนวนคอลัมน์ในตารางหลัก (ซ่อนคอลัมน์หมวดหมู่เมื่อเข้ามาจากหมวดใน Sidebar)
  const showCategoryCol = !isScopedBySidebar;
  const colSpanCount = showCategoryCol ? 4 : 3;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* แถบหัวหน้าจอ + ปุ่มเพิ่มสินค้าใหม่ */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {isScopedBySidebar && activeCategoryName
              ? `สินค้า — ${activeCategoryName}`
              : "สินค้า"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            จัดการรายการสินค้าและยอดคงเหลือในคลัง
          </p>
        </div>

        <PermissionGate permission="product.write">
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-2 rounded bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>เพิ่มสินค้าใหม่</span>
          </button>
        </PermissionGate>
      </div>

      {/* การ์ดสรุป 4 ช่องแบบเรียบง่าย */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md border border-slate-300/80 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">รายการสินค้า</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {products.length}{" "}
            <span className="text-xs font-medium text-slate-500">รายการ</span>
          </div>
        </div>

        <div className="rounded-md border border-slate-300/80 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">แบบ / ตัวเลือก</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {totalVariantsCount}{" "}
            <span className="text-xs font-medium text-slate-500">แบบ</span>
          </div>
        </div>

        <div className="rounded-md border border-slate-300/80 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">สต๊อกคงเหลือรวม</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-emerald-700">
            {totalUnitsInStock}{" "}
            <span className="text-xs font-medium text-slate-500">ชิ้น</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setStockFilter((prev) => (prev === "LOW" ? "ALL" : "LOW"))
          }
          className={cn(
            "rounded-md border px-4 py-3.5 text-left transition-colors",
            stockFilter === "LOW"
              ? "border-amber-500 bg-amber-50"
              : "border-slate-300/80 bg-white hover:border-amber-400"
          )}
        >
          <div className="text-xs font-medium text-amber-800">
            ใกล้หมด (≤ {LOW_STOCK_THRESHOLD} ชิ้น)
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-amber-900">
            {lowStockProductsCount}{" "}
            <span className="text-xs font-medium text-amber-700">รายการ</span>
          </div>
        </button>
      </div>

      {/* แถบค้นหาและตัวกรองแบบเรียบแบน (แสดง Dropdown หมวดหมู่เฉพาะเมื่ออยู่หน้าสินค้าทั้งหมด) */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="ค้นหารหัสสินค้า หรือ ชื่อสินค้า..."
            className="w-full rounded border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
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

        {/* แสดงตัวกรองหมวดหมู่เฉพาะตอนกดมาจาก "สินค้าทั้งหมด" */}
        {!isScopedBySidebar && (
          <select
            value={dropdownCategoryId}
            onChange={(e) => setDropdownCategoryId(e.target.value)}
            aria-label="กรองตามหมวดหมู่"
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none md:w-44"
          >
            <option value="">ทุกหมวดหมู่</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        )}

        {/* ตัวกรองสถานะสต๊อก */}
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as StockFilter)}
          aria-label="กรองตามสถานะสต๊อก"
          className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none md:w-44"
        >
          <option value="ALL">สต๊อกทั้งหมด</option>
          <option value="LOW">ใกล้หมด (≤ {LOW_STOCK_THRESHOLD} ชิ้น)</option>
          <option value="OUT">สินค้าหมด (0 ชิ้น)</option>
          <option value="IN_STOCK">พร้อมขาย (&gt; {LOW_STOCK_THRESHOLD} ชิ้น)</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="shrink-0 rounded px-2.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            ล้างตัวกรอง
          </button>
        )}
      </div>

      {/* แจ้งเตือนกรณีมีข้อผิดพลาดจากการลบ/แก้ไข */}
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

      {/* ตารางรายการสินค้าแบบเรียบกระชับ */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        {productsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            <span>กำลังโหลดรายการสินค้า...</span>
          </div>
        ) : productsQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="text-sm font-semibold text-slate-900">
              ไม่สามารถโหลดรายการสินค้าได้
            </p>
            <button
              type="button"
              onClick={() => void productsQuery.refetch()}
              className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Package className="h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              {hasActiveFilters
                ? "ไม่พบสินค้าที่ตรงกับตัวกรอง"
                : "ยังไม่มีรายการสินค้าในหมวดนี้"}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? "ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองเพื่อดูรายการทั้งหมด"
                : "กดเพิ่มสินค้าใหม่เพื่อเริ่มต้นตั้งค่าราคาและสต๊อก"}
            </p>
            <div className="mt-4">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ล้างตัวกรอง
                </button>
              ) : (
                <PermissionGate permission="product.write">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>เพิ่มสินค้าใหม่</span>
                  </button>
                </PermissionGate>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="border-r border-slate-200 px-4 py-3">ชื่อ</th>
                  {showCategoryCol && (
                    <th className="w-40 border-r border-slate-200 px-4 py-3">
                      หมวดหมู่
                    </th>
                  )}
                  <th className="w-36 border-r border-slate-200 px-4 py-3 text-right">
                    คงเหลือ
                  </th>
                  <th className="w-44 px-4 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {products.map((product) => {
                  const variants = product.variants ?? [];
                  const isExpanded = Boolean(expandedIds[product.id]);
                  const imageUrl = resolveAssetUrl(product.base_image_url);
                  const readyVariantsCount = variants.filter(
                    (v) => v.stock_qty > 0
                  ).length;
                  const isSingleVariant = variants.length === 1;

                  return (
                    <Fragment key={product.id}>
                      <tr className="transition-colors hover:bg-slate-50/70">
                        {/* คอลัมน์ 1: ปุ่มกาง + รูปย่อ + ชื่อสินค้า + ราคา */}
                        <td className="border-r border-slate-200 px-4 py-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleExpand(product.id)}
                              aria-label={
                                isExpanded ? "ซ่อนแบบสินค้า" : "ดูแบบสินค้า"
                              }
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:border-brand-600 hover:text-brand-700"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleExpand(product.id)}
                              className="flex min-w-0 items-center gap-3 text-left"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                                {imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={imageUrl}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Package className="h-4 w-4 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-900 hover:text-brand-700">
                                  {product.name}
                                </div>
                                <div className="tabular-nums mt-0.5 text-xs text-slate-500">
                                  {formatPriceRange(
                                    product.min_price,
                                    product.max_price
                                  )}
                                  {variants.length > 1
                                    ? ` · ${variants.length} แบบ`
                                    : ""}
                                </div>
                              </div>
                            </button>
                          </div>
                        </td>

                        {/* คอลัมน์ 2: หมวดหมู่ (เฉพาะเมื่อเข้ามาจากสินค้าทั้งหมด) */}
                        {showCategoryCol && (
                          <td className="whitespace-nowrap border-r border-slate-200 px-4 py-3 text-sm text-slate-600">
                            {product.category_name || (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        )}

                        {/* คอลัมน์ 3: คงเหลือ */}
                        <td className="tabular-nums whitespace-nowrap border-r border-slate-200 px-4 py-3 text-right">
                          <div
                            className={cn(
                              "font-bold",
                              product.total_stock === 0
                                ? "text-red-600"
                                : product.total_stock <= LOW_STOCK_THRESHOLD
                                  ? "text-amber-700"
                                  : "text-emerald-700"
                            )}
                          >
                            {product.total_stock} ชิ้น
                          </div>
                          <div className="text-[11px] text-slate-500">
                            ({readyVariantsCount}/{variants.length} แบบ)
                          </div>
                        </td>

                        {/* คอลัมน์ 4: จัดการ */}
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isSingleVariant ? (
                              <PermissionGate permission="stock.adjust">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdjustTarget({
                                      product,
                                      variant: variants[0],
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-brand-600/40 bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                  <span>สต๊อก</span>
                                </button>
                              </PermissionGate>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleExpand(product.id)}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {isExpanded ? "ซ่อน" : "ดูแบบ"}
                              </button>
                            )}

                            <PermissionGate permission="product.write">
                              <button
                                type="button"
                                onClick={() => setEditTarget(product)}
                                title="แก้ไขสินค้า"
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-brand-600 hover:text-brand-700"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>แก้ไข</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(product)}
                                title="ลบสินค้า"
                                aria-label={`ลบสินค้า ${product.name}`}
                                className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </PermissionGate>
                          </div>
                        </td>
                      </tr>

                      {/* ตารางตัวเลือกย่อยเมื่อคลิกกางแถว (มีเส้นแนวตั้งทุกคอลัมน์) */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td
                            colSpan={colSpanCount}
                            className="px-4 py-3 sm:pl-12"
                          >
                            {variants.length === 0 ? (
                              <div className="py-2 text-center text-xs text-slate-500">
                                ไม่พบตัวเลือกย่อยของสินค้านี้
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                                <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                                      <th className="border-r border-slate-200 px-3.5 py-2">
                                        รหัสสินค้า
                                      </th>
                                      <th className="border-r border-slate-200 px-3.5 py-2">
                                        ตัวเลือก / แบบ
                                      </th>
                                      <th className="border-r border-slate-200 px-3 py-2 text-right">
                                        ราคาขาย
                                      </th>
                                      <th className="border-r border-slate-200 px-3 py-2 text-right">
                                        ต้นทุน
                                      </th>
                                      <th className="border-r border-slate-200 px-3 py-2 text-right">
                                        คงเหลือ
                                      </th>
                                      <th className="px-3.5 py-2 text-right">
                                        จัดการสต๊อก
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200/80">
                                    {variants.map((variant) => {
                                      const isOut = variant.stock_qty === 0;
                                      const isLow =
                                        variant.stock_qty > 0 &&
                                        variant.stock_qty <=
                                          LOW_STOCK_THRESHOLD;

                                      return (
                                        <tr
                                          key={variant.id}
                                          className="hover:bg-slate-50/60"
                                        >
                                          <td className="tabular-nums whitespace-nowrap border-r border-slate-200 px-3.5 py-2.5 font-medium text-slate-600">
                                            {variant.sku || "-"}
                                          </td>
                                          <td className="border-r border-slate-200 px-3.5 py-2.5 font-medium text-slate-800">
                                            {formatVariantAttributes(
                                              variant.attributes
                                            )}
                                            {variant.allow_preorder && (
                                              <span className="ml-2 rounded border border-brand-600/30 bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                                                พรีฯ ได้
                                              </span>
                                            )}
                                          </td>
                                          <td className="tabular-nums whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-slate-900">
                                            {formatTHB(variant.price)}
                                          </td>
                                          <td className="tabular-nums whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-right text-slate-500">
                                            {formatTHB(variant.cost)}
                                          </td>
                                          <td className="tabular-nums whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-right">
                                            <span
                                              className={cn(
                                                "font-bold",
                                                isOut
                                                  ? "text-red-600"
                                                  : isLow
                                                    ? "text-amber-700"
                                                    : "text-emerald-700"
                                              )}
                                            >
                                              {variant.stock_qty} ชิ้น
                                            </span>
                                          </td>
                                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                                            <PermissionGate
                                              permission="stock.adjust"
                                              fallback={
                                                <span className="text-slate-300">
                                                  -
                                                </span>
                                              }
                                            >
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAdjustTarget({
                                                    product,
                                                    variant,
                                                  })
                                                }
                                                className="inline-flex items-center gap-1 rounded border border-brand-600/40 bg-brand-50 px-2 py-1 font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white"
                                              >
                                                <SlidersHorizontal className="h-3 w-3" />
                                                <span>ปรับสต๊อก</span>
                                              </button>
                                            </PermissionGate>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* หน้าต่างเพิ่มสินค้าใหม่แบบ Wide Modal */}
      <CreateProductModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />

      {/* หน้าต่างแก้ไขสินค้าและตัวเลือกแบบ Wide Modal */}
      <EditProductModal
        open={Boolean(editTarget)}
        product={editTarget}
        onClose={() => setEditTarget(null)}
      />

      {/* หน้าต่างปรับสต๊อกรายตัวเลือก */}
      <StockAdjustModal
        open={Boolean(adjustTarget)}
        product={adjustTarget?.product ?? null}
        variant={adjustTarget?.variant ?? null}
        onClose={() => setAdjustTarget(null)}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ["products"] });
        }}
      />

      {/* หน้าต่างยืนยันการลบ/เก็บสินค้า */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-md border border-slate-300 bg-white p-5 shadow-xl">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                ยืนยันเก็บรายการสินค้านี้?
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">
                สินค้า{" "}
                <span className="font-semibold text-slate-800">
                  {deleteTarget.name}
                </span>{" "}
                จะถูกซ่อนออกจากหน้ารายการสินค้าและไม่สามารถเลือกเปิดบิลใหม่ได้
                (ประวัติออเดอร์เดิมยังคงอยู่ครบ)
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{deleting ? "กำลังดำเนินการ..." : "ยืนยันเก็บสินค้า"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>กำลังโหลดรายการสินค้า...</span>
        </div>
      }
    >
      <ProductsPageContent />
    </Suspense>
  );
}
