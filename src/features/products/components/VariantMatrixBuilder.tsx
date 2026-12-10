"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Layers,
  Package,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type {
  OptionTypeInput,
  ProductVariantInput,
} from "@/features/products/types";
import { cn } from "@/lib/utils";

export interface VariantMatrixData {
  hasVariants: boolean;
  optionTypes: OptionTypeInput[];
  variants: ProductVariantInput[];
}

interface VariantMatrixBuilderProps {
  onChange: (data: VariantMatrixData) => void;
}

interface OptionGroupState {
  id: string;
  name: string;
  values: string[];
  draft: string;
}

interface VariantRowState {
  key: string;
  attributes: Record<string, string>;
  sku: string;
  price: string;
  cost: string;
  stockQty: string;
  allowPreorder: boolean;
}

// สร้าง key คงที่จาก attributes เพื่อเก็บค่าเดิมที่พิมพ์ไว้ไม่ให้หายเวลาเพิ่ม/ลบชิป
function buildAttributeKey(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("||");
}

// คำนวณ Cartesian Product จากหัวข้อตัวเลือกทั้งหมด เช่น 2 สี × 3 ไซส์ = 6 แบบ
function generateCombinations(
  groups: OptionTypeInput[]
): Record<string, string>[] {
  if (groups.length === 0) return [];

  let result: Record<string, string>[] = [{}];
  for (const group of groups) {
    const next: Record<string, string>[] = [];
    for (const acc of result) {
      for (const val of group.values) {
        next.push({ ...acc, [group.name]: val });
      }
    }
    result = next;
  }
  return result;
}

function createGroupId(): string {
  return `opt_${Math.random().toString(36).slice(2, 9)}`;
}

// แปลงข้อความตัวเลขเป็น number แบบปลอดภัย (ไม่ให้เป็น NaN หรือติดลบ)
function parseNonNegativeNumber(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function parseNonNegativeInt(raw: string): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

// ตัวช่วยสร้างแบบสินค้า/ตัวเลือก (Dynamic Variant Matrix) พร้อมแถบตั้งค่าพร้อมกันทุกแถว
export function VariantMatrixBuilder({ onChange }: VariantMatrixBuilderProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // โหมดสินค้า: false = สินค้าชิ้นเดียวไม่มีตัวเลือก, true = มีหลายสี/ไซส์/แบบ
  const [hasVariants, setHasVariants] = useState(true);

  // ข้อมูลสำหรับสินค้าชิ้นเดียว (Default Variant)
  const [singleRow, setSingleRow] = useState<VariantRowState>({
    key: "default",
    attributes: {},
    sku: "",
    price: "",
    cost: "",
    stockQty: "0",
    allowPreorder: false,
  });

  // หัวข้อตัวเลือกเริ่มต้น 1 ช่องว่าง (ห้ามลบช่องแรก)
  const [optionGroups, setOptionGroups] = useState<OptionGroupState[]>([
    { id: "opt_default", name: "", values: [], draft: "" },
  ]);

  // แถวตารางตัวเลือกย่อยที่เกิดจาก Cartesian Product
  const [matrixRows, setMatrixRows] = useState<VariantRowState[]>([]);

  // คัดเฉพาะหัวข้อที่กรอกชื่อและมีตัวเลือกอย่างน้อย 1 ค่า
  const activeOptionTypes: OptionTypeInput[] = optionGroups
    .map((g) => ({
      name: g.name.trim(),
      values: g.values.filter((v) => v.trim() !== ""),
    }))
    .filter((g) => g.name !== "" && g.values.length > 0);

  // ซิงก์ตารางตัวเลือกย่อยอัตโนมัติเมื่อหัวข้อหรือชิปเปลี่ยน (รักษาค่าที่พิมพ์แล้วไว้ทุกแถวเดิม)
  const activeSignature = JSON.stringify(activeOptionTypes);

  useEffect(() => {
    if (!hasVariants) return;
    const parsedTypes: OptionTypeInput[] = JSON.parse(activeSignature);
    const combos = generateCombinations(parsedTypes);

    setMatrixRows((prev) => {
      const prevMap = new Map(prev.map((row) => [row.key, row]));
      return combos.map((attrs) => {
        const key = buildAttributeKey(attrs);
        const existing = prevMap.get(key);
        if (existing) {
          return { ...existing, attributes: attrs };
        }
        return {
          key,
          attributes: attrs,
          sku: "",
          price: "",
          cost: "",
          stockQty: "0",
          allowPreorder: false,
        };
      });
    });
  }, [hasVariants, activeSignature]);

  // ส่งข้อมูลล่าสุดกลับไปที่หน้าฟอร์มหลักทุกครั้งที่มีการแก้ไข
  useEffect(() => {
    if (!hasVariants) {
      const payloadVariant: ProductVariantInput = {
        sku: singleRow.sku.trim() || undefined,
        price: parseNonNegativeNumber(singleRow.price),
        cost: parseNonNegativeNumber(singleRow.cost),
        stock_qty: parseNonNegativeInt(singleRow.stockQty),
        allow_preorder: singleRow.allowPreorder,
        attributes: {},
      };
      onChangeRef.current({
        hasVariants: false,
        optionTypes: [],
        variants: [payloadVariant],
      });
      return;
    }

    const parsedTypes: OptionTypeInput[] = JSON.parse(activeSignature);
    const payloadVariants: ProductVariantInput[] = matrixRows.map((row) => ({
      sku: row.sku.trim() || undefined,
      price: parseNonNegativeNumber(row.price),
      cost: parseNonNegativeNumber(row.cost),
      stock_qty: parseNonNegativeInt(row.stockQty),
      allow_preorder: row.allowPreorder,
      attributes: row.attributes,
    }));

    onChangeRef.current({
      hasVariants: true,
      optionTypes: parsedTypes,
      variants: payloadVariants,
    });
  }, [hasVariants, singleRow, matrixRows, activeSignature]);

  function handleAddGroup(presetName = "") {
    setOptionGroups((prev) => [
      ...prev,
      { id: createGroupId(), name: presetName, values: [], draft: "" },
    ]);
  }

  function handleRemoveGroup(groupId: string) {
    // ห้ามลบหัวข้อเริ่มต้นตัวแรก (index 0)
    setOptionGroups((prev) =>
      prev.filter((g, idx) => idx === 0 || g.id !== groupId)
    );
  }

  function handleGroupNameChange(groupId: string, nextName: string) {
    setOptionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, name: nextName } : g))
    );
  }

  function handleGroupDraftChange(groupId: string, draft: string) {
    setOptionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, draft } : g))
    );
  }

  // เพิ่มชิปค่าตัวเลือก (รองรับพิมพ์หลายคำคั่นด้วยเครื่องหมายจุลภาค เช่น "M, L, XL")
  function commitDraftChips(groupId: string) {
    setOptionGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const pieces = g.draft
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (pieces.length === 0) return { ...g, draft: "" };

        const existingLower = new Set(g.values.map((v) => v.toLowerCase()));
        const nextValues = [...g.values];
        for (const piece of pieces) {
          if (!existingLower.has(piece.toLowerCase())) {
            existingLower.add(piece.toLowerCase());
            nextValues.push(piece);
          }
        }
        return { ...g, values: nextValues, draft: "" };
      })
    );
  }

  function handleChipKeyDown(
    groupId: string,
    e: KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitDraftChips(groupId);
      return;
    }

    // กด Backspace ตอนช่องพิมพ์ว่างเพื่อลบชิปล่าสุดได้สะดวก
    if (e.key === "Backspace") {
      const target = optionGroups.find((g) => g.id === groupId);
      if (target && target.draft === "" && target.values.length > 0) {
        setOptionGroups((prev) =>
          prev.map((g) =>
            g.id === groupId ? { ...g, values: g.values.slice(0, -1) } : g
          )
        );
      }
    }
  }

  function handleRemoveChip(groupId: string, valueToRemove: string) {
    setOptionGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, values: g.values.filter((v) => v !== valueToRemove) }
          : g
      )
    );
  }

  function handleUpdateMatrixRow(
    key: string,
    patch: Partial<Omit<VariantRowState, "key" | "attributes">>
  ) {
    setMatrixRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  const totalMatrixStock = matrixRows.reduce(
    (sum, r) => sum + parseNonNegativeInt(r.stockQty),
    0
  );

  return (
    <div className="space-y-5">
      {/* สลับโหมดสินค้าชิ้นเดียว vs สินค้ามีหลายตัวเลือกในคลิกเดียว */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setHasVariants(false)}
          className={cn(
            "flex items-start gap-3 rounded border p-3.5 text-left transition-colors",
            !hasVariants
              ? "border-brand-600 bg-sidebar-main/70"
              : "border-slate-300 bg-white hover:bg-slate-50"
          )}
        >
          <Package
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              !hasVariants ? "text-brand-700" : "text-slate-400"
            )}
          />
          <div>
            <div className="text-sm font-bold text-slate-900">
              สินค้าชิ้นเดียว
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              ราคาเดียว ไม่มีตัวเลือก
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setHasVariants(true)}
          className={cn(
            "flex items-start gap-3 rounded border p-3.5 text-left transition-colors",
            hasVariants
              ? "border-brand-600 bg-sidebar-main/70"
              : "border-slate-300 bg-white hover:bg-slate-50"
          )}
        >
          <Layers
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              hasVariants ? "text-brand-700" : "text-slate-400"
            )}
          />
          <div>
            <div className="text-sm font-bold text-slate-900">
              สินค้ามีหลายตัวเลือก
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              แยกตามตัวเลือกที่กำหนดเอง
            </p>
          </div>
        </button>
      </div>

      {/* โหมดที่ 1: สินค้าชิ้นเดียว (Default Variant) */}
      {!hasVariants ? (
        <div className="rounded border border-slate-200 bg-slate-50 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                รหัสสินค้า (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={singleRow.sku}
                onChange={(e) =>
                  setSingleRow((prev) => ({ ...prev, sku: e.target.value }))
                }
                placeholder="เช่น BAG-001"
                className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                ราคาขาย (บาท) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={singleRow.price}
                onChange={(e) =>
                  setSingleRow((prev) => ({ ...prev, price: e.target.value }))
                }
                placeholder="0"
                className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                ต้นทุนต่อชิ้น (บาท)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={singleRow.cost}
                onChange={(e) =>
                  setSingleRow((prev) => ({ ...prev, cost: e.target.value }))
                }
                placeholder="0"
                className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                สต๊อกตั้งต้น (ชิ้น)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={singleRow.stockQty}
                onChange={(e) =>
                  setSingleRow((prev) => ({
                    ...prev,
                    stockQty: e.target.value,
                  }))
                }
                placeholder="0"
                className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>
          </div>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 select-none">
            <input
              type="checkbox"
              checked={singleRow.allowPreorder}
              onChange={(e) =>
                setSingleRow((prev) => ({
                  ...prev,
                  allowPreorder: e.target.checked,
                }))
              }
              className="h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600"
            />
            <span className="text-sm font-medium text-slate-700">
              เปิดรับพรีออเดอร์ได้ (อนุญาตให้เปิดบิลแม้สต๊อกพร้อมส่งหมด)
            </span>
          </label>
        </div>
      ) : (
        /* โหมดที่ 2: สินค้ามีหลายแบบ / ตัวเลือก (Dynamic Matrix) */
        <div className="space-y-5">
          {/* ขั้นที่ 1: กำหนดหัวข้อตัวเลือกและค่าแบบชิป Tag */}
          <div className="space-y-3 rounded border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  1. หัวข้อตัวเลือกสินค้า
                </h3>
                <p className="text-xs text-slate-500">
                  พิมพ์ค่าแล้วกด Enter เพื่อเพิ่มตัวเลือก
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleAddGroup("")}
                className="inline-flex items-center gap-1 rounded border border-brand-600/40 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>เพิ่มหัวข้อ</span>
              </button>
            </div>

            {optionGroups.length === 0 ? (
              <div className="rounded border border-dashed border-slate-300 bg-white py-6 text-center text-sm text-slate-500">
                กดปุ่มด้านบนเพื่อเพิ่มหัวข้อตัวเลือก เช่น สี หรือ ไซส์
              </div>
            ) : (
              <div className="space-y-3">
                {optionGroups.map((group, idx) => (
                  <div
                    key={group.id}
                    className="rounded border border-slate-200 bg-white p-3.5"
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-start">
                      {/* ชื่อหัวข้อตัวเลือก */}
                      <div className="md:col-span-3">
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          หัวข้อที่ {idx + 1}
                        </label>
                        <input
                          type="text"
                          value={group.name}
                          onChange={(e) =>
                            handleGroupNameChange(group.id, e.target.value)
                          }
                          placeholder="ชื่อหัวข้อตัวเลือก"
                          className="w-full rounded border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
                        />
                      </div>

                      {/* ชิปค่าตัวเลือก */}
                      <div className="md:col-span-8">
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          ตัวเลือกย่อย ({group.values.length} ค่า)
                        </label>
                        <div className="flex min-h-[38px] flex-wrap items-center gap-1.5 rounded border border-slate-300 bg-white px-2 py-1 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600/20">
                          {group.values.map((val) => (
                            <span
                              key={val}
                              className="inline-flex items-center gap-1 rounded border border-sidebar-border bg-sidebar-main px-2 py-0.5 text-xs font-semibold text-brand-700"
                            >
                              <span>{val}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveChip(group.id, val)}
                                className="rounded p-0.5 text-brand-700/70 hover:bg-sidebar-active hover:text-brand-700"
                                aria-label={`ลบตัวเลือก ${val}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}

                          <input
                            type="text"
                            value={group.draft}
                            onChange={(e) =>
                              handleGroupDraftChange(group.id, e.target.value)
                            }
                            onKeyDown={(e) => handleChipKeyDown(group.id, e)}
                            placeholder="พิมพ์ตัวเลือกแล้วกด Enter"
                            className="min-w-[140px] flex-1 border-0 bg-transparent px-1 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                          />

                          {group.draft.trim() && (
                            <button
                              type="button"
                              onClick={() => commitDraftChips(group.id)}
                              className="rounded bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                            >
                              เพิ่ม
                            </button>
                          )}
                        </div>
                      </div>

                      {/* ปุ่มลบหัวข้อ (ซ่อนในหัวข้อเริ่มต้นอันแรก ห้ามลบ) */}
                      <div className="flex justify-end md:col-span-1 md:pt-6">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(group.id)}
                            title="ลบหัวข้อนี้"
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ขั้นที่ 2: ตารางตัวเลือกย่อย (Variant Matrix Table) */}
          <div className="overflow-hidden rounded border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-sm font-bold text-slate-900">
                2. รายละเอียดแต่ละแบบ ({matrixRows.length} แบบ)
              </div>
              {matrixRows.length > 0 && (
                <div className="tabular-nums text-xs font-semibold text-slate-600">
                  สต๊อกตั้งต้นรวม{" "}
                  <span className="text-brand-700">{totalMatrixStock}</span> ชิ้น
                </div>
              )}
            </div>

            {matrixRows.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Layers className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  ยังไม่มีรายการแบบสินค้า
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  กรอกชื่อหัวข้อและเพิ่มตัวเลือกด้านบนเพื่อสร้างตาราง
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3">แบบสินค้า / ตัวเลือก</th>
                      <th className="w-40 px-3 py-3">รหัสสินค้า</th>
                      <th className="w-32 px-3 py-3">
                        ราคาขาย (฿) <span className="text-red-500">*</span>
                      </th>
                      <th className="w-32 px-3 py-3">ต้นทุน (฿)</th>
                      <th className="w-28 px-3 py-3">สต๊อก (ชิ้น)</th>
                      <th className="w-32 px-4 py-3 text-center">
                        เปิดพรีออเดอร์
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {matrixRows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/60">
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(row.attributes).map(([k, v]) => (
                              <span
                                key={k}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-800"
                              >
                                <span className="text-slate-500">{k}:</span>
                                <span className="font-semibold">{v}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.sku}
                            onChange={(e) =>
                              handleUpdateMatrixRow(row.key, {
                                sku: e.target.value,
                              })
                            }
                            placeholder="เว้นว่างได้"
                            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            value={row.price}
                            onChange={(e) =>
                              handleUpdateMatrixRow(row.key, {
                                price: e.target.value,
                              })
                            }
                            placeholder="0"
                            className="tabular-nums w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.cost}
                            onChange={(e) =>
                              handleUpdateMatrixRow(row.key, {
                                cost: e.target.value,
                              })
                            }
                            placeholder="0"
                            className="tabular-nums w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.stockQty}
                            onChange={(e) =>
                              handleUpdateMatrixRow(row.key, {
                                stockQty: e.target.value,
                              })
                            }
                            placeholder="0"
                            className="tabular-nums w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 select-none">
                            <input
                              type="checkbox"
                              checked={row.allowPreorder}
                              onChange={(e) =>
                                handleUpdateMatrixRow(row.key, {
                                  allowPreorder: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600"
                            />
                            <span className="text-xs text-slate-600">
                              {row.allowPreorder ? "เปิด" : "ปิด"}
                            </span>
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
