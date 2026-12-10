"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  Check,
  CreditCard,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { ShopSettingsTabs } from "@/features/settings/components/ShopSettingsTabs";
import {
  getShopSettings,
  THAI_BANK_PRESETS,
  updateShopSettings,
} from "@/features/settings/shop-api";
import { ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/use-auth-store";

export default function ShopSettingsPage() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const updateTenant = useAuthStore((s) => s.updateTenant);
  const canManage = hasPermission("team.manage");

  const [shopName, setShopName] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [promptpayId, setPromptpayId] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const shopQuery = useQuery({
    queryKey: ["settings", "shop"],
    queryFn: getShopSettings,
  });

  const shop = shopQuery.data;

  // ซิงก์ค่าข้อมูลร้านจาก API เข้าฟอร์มเมื่อโหลดเสร็จ
  useEffect(() => {
    if (!shop) return;
    setShopName(shop.name ?? "");
    setShopPhone(shop.shop_phone ?? "");
    setShopAddress(shop.shop_address ?? "");
    setBankName(shop.bank_name ?? "");
    setBankAccountName(shop.bank_account_name ?? "");
    setBankAccountNumber(shop.bank_account_number ?? "");
    setPromptpayId(shop.promptpay_id ?? "");
  }, [shop]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;

    setSaveMessage(null);
    setSaveError(null);

    const trimmedName = shopName.trim();
    if (!trimmedName) {
      setSaveError("กรุณากรอกชื่อร้านค้า");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateShopSettings({
        name: trimmedName,
        shop_phone: shopPhone.trim(),
        shop_address: shopAddress.trim(),
        bank_name: bankName.trim(),
        bank_account_name: bankAccountName.trim(),
        bank_account_number: bankAccountNumber.trim(),
        promptpay_id: promptpayId.trim(),
      });

      updateTenant(updated);
      await queryClient.invalidateQueries({ queryKey: ["settings", "shop"] });
      setSaveMessage(
        "บันทึกข้อมูลร้านค้าและบัญชีรับโอนเรียบร้อยแล้ว ระบบจะแนบในสรุปยอดและใบปะหน้าให้อัตโนมัติ"
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setSaveError(err.message);
      } else {
        setSaveError("ไม่สามารถบันทึกข้อมูลร้านค้าได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSaving(false);
    }
  }

  const hasPaymentPreview = Boolean(
    bankName.trim() ||
      bankAccountName.trim() ||
      bankAccountNumber.trim() ||
      promptpayId.trim()
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* หัวหน้าจอ */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          ตั้งค่าร้านค้าและบัญชีรับโอน
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          กำหนดข้อมูลผู้ส่งบนใบปะหน้าพัสดุและเลขบัญชีรับโอนที่จะแนบท้ายข้อความสรุปยอดให้ลูกค้าอัตโนมัติ
        </p>
      </div>

      {/* แถบสลับหน้าย่อยตั้งค่าร้านค้า */}
      <ShopSettingsTabs />

      {/* แจ้งเตือนผลการบันทึก / ข้อผิดพลาด */}
      {saveMessage && (
        <div className="flex items-center justify-between gap-3 rounded border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveMessage(null)}
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {saveError && (
        <div className="flex items-center justify-between gap-3 rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="rounded p-1 text-red-700 hover:bg-red-100"
            aria-label="ปิดข้อความผิดพลาด"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {shopQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-md border border-slate-300/80 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>กำลังโหลดข้อมูลร้านค้า...</span>
        </div>
      ) : shopQuery.isError ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-slate-300/80 bg-white py-14 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              ไม่สามารถโหลดข้อมูลร้านค้าได้
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {shopQuery.error instanceof Error
                ? shopQuery.error.message
                : "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void shopQuery.refetch()}
            className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* ส่วนที่ 1: ข้อมูลผู้ส่ง / ข้อมูลร้านค้า */}
          <section className="space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Building2 className="h-4 w-4 text-brand-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  ข้อมูลร้านค้าและผู้ส่งพัสดุ
                </h2>
                <p className="text-xs text-slate-500">
                  แสดงในส่วนหัวใบปะหน้าพัสดุและหัวข้อความสรุปยอดสั่งซื้อ
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="shop-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ชื่อร้านค้า <span className="text-red-600">*</span>
                </label>
                <input
                  id="shop-name"
                  type="text"
                  required
                  disabled={!canManage}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="เช่น ร้านเสื้อสกรีนคุณพลอย"
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="shop-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  เบอร์โทรศัพท์ร้านค้า
                </label>
                <input
                  id="shop-phone"
                  type="text"
                  disabled={!canManage}
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="shop-address"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ที่อยู่ร้านค้า (สำหรับพิมพ์ช่องผู้ส่งบนใบปะหน้าพัสดุ)
                </label>
                <textarea
                  id="shop-address"
                  rows={3}
                  disabled={!canManage}
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  placeholder="เช่น 123/45 ถนนลาดพร้าว แขวงจอมพล เขตจตุจักร กรุงเทพฯ 10900"
                  className="w-full resize-y rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>
            </div>
          </section>

          {/* ส่วนที่ 2: ข้อมูลบัญชีรับโอน & พร้อมเพย์ */}
          <section className="space-y-4 rounded-md border border-slate-300/80 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <CreditCard className="h-4 w-4 text-brand-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  บัญชีธนาคารและพร้อมเพย์รับโอนเงิน
                </h2>
                <p className="text-xs text-slate-500">
                  เมื่อกดคัดลอกสรุปยอดส่งลูกค้า ระบบจะแนบรายละเอียดการโอนเงินเหล่านี้ให้อัตโนมัติ
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="bank-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ธนาคาร
                </label>
                <input
                  id="bank-name"
                  type="text"
                  list="thai-bank-presets"
                  disabled={!canManage}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="เลือกหรือพิมพ์ชื่อธนาคาร เช่น ธนาคารกสิกรไทย"
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
                <datalist id="thai-bank-presets">
                  {THAI_BANK_PRESETS.map((bank) => (
                    <option key={bank} value={bank} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bank-account-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  ชื่อบัญชีรับโอน
                </label>
                <input
                  id="bank-account-name"
                  type="text"
                  disabled={!canManage}
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="เช่น บจก. เมเนจ ช็อป หรือ น.ส. พลอยไพลิน ใจดี"
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bank-account-number"
                  className="block text-xs font-semibold text-slate-700"
                >
                  เลขที่บัญชีธนาคาร
                </label>
                <input
                  id="bank-account-number"
                  type="text"
                  disabled={!canManage}
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="เช่น 123-4-56789-0"
                  className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="promptpay-id"
                  className="block text-xs font-semibold text-slate-700"
                >
                  หมายเลขพร้อมเพย์ (เบอร์โทร / เลขผู้เสียภาษี)
                </label>
                <input
                  id="promptpay-id"
                  type="text"
                  disabled={!canManage}
                  value={promptpayId}
                  onChange={(e) => setPromptpayId(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className="tabular-nums w-full rounded border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </div>
            </div>

            {/* ตัวอย่างข้อความท้ายสรุปบิล */}
            <div className="rounded border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-semibold text-slate-700">
                ตัวอย่างข้อความบัญชีรับโอนที่จะแนบท้ายสรุปยอดส่งลูกค้า
              </div>
              {hasPaymentPreview ? (
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                  {[
                    "ช่องทางการชำระเงิน:",
                    bankName.trim() ? `ธนาคาร: ${bankName.trim()}` : null,
                    bankAccountName.trim()
                      ? `ชื่อบัญชี: ${bankAccountName.trim()}`
                      : null,
                    bankAccountNumber.trim()
                      ? `เลขบัญชี: ${bankAccountNumber.trim()}`
                      : null,
                    promptpayId.trim()
                      ? `พร้อมเพย์: ${promptpayId.trim()}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                </pre>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  ยังไม่ได้กรอกข้อมูลบัญชีรับโอน (สามารถกรอกธนาคาร เลขบัญชี หรือพร้อมเพย์อย่างใดอย่างหนึ่งได้)
                </p>
              )}
            </div>
          </section>

          {/* ปุ่มบันทึกผ่าน PermissionGate team.manage */}
          <div className="rounded-md border border-slate-300/80 bg-white px-5 py-4">
            <PermissionGate
              permission="team.manage"
              fallback={
                <div className="rounded border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                  คุณมีสิทธิ์ดูข้อมูลร้านค้าเท่านั้น การแก้ไขข้อมูลร้านและบัญชีรับโอนต้องใช้สิทธิ์จัดการทีมและร้านค้า (team.manage)
                </div>
              }
            >
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>
                    {saving ? "กำลังบันทึกข้อมูล..." : "บันทึกข้อมูลร้านค้า"}
                  </span>
                </button>
              </div>
            </PermissionGate>
          </div>
        </form>
      )}
    </div>
  );
}
