"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { ShopSettingsTabs } from "@/features/settings/components/ShopSettingsTabs";
import {
  formatSlipProviderLabel,
  getSlipSettings,
  updateSlipSettings,
  type SlipProvider,
} from "@/features/settings/slip-api";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

interface ProviderOption {
  value: SlipProvider;
  label: string;
  description: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    value: null,
    label: "ปิดใช้งาน",
    description:
      "ปิดการตรวจสลิปอัตโนมัติ ใช้การบันทึกยอดโอนและตรวจสอบด้วยพนักงานเท่านั้น",
  },
  {
    value: "slipok",
    label: "SlipOK",
    description:
      "เชื่อมต่อผ่าน SlipOK API Key ประจำร้านค้าเพื่อเช็กยอดโอนและเลขอ้างอิงอัตโนมัติ",
  },
  {
    value: "easyslip",
    label: "EasySlip",
    description:
      "เชื่อมต่อผ่าน EasySlip Bearer Token ประจำร้านค้าสำหรับตรวจสลิปโอนเงินและกันสลิปซ้ำ",
  },
];

export default function SlipSettingsPage() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManage = hasPermission("team.manage");

  const [selectedProvider, setSelectedProvider] = useState<SlipProvider>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["settings", "slip"],
    queryFn: getSlipSettings,
  });

  const settings = settingsQuery.data;

  // ซิงก์ค่าผู้ให้บริการจากฐานข้อมูลเมื่อโหลดเสร็จ
  useEffect(() => {
    if (!settings) return;
    setSelectedProvider(settings.slip_provider);
  }, [settings]);

  const isSameProviderWithKey =
    Boolean(selectedProvider) &&
    settings?.slip_provider === selectedProvider &&
    Boolean(settings?.has_api_key);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;

    setSaveMessage(null);
    setSaveError(null);

    const trimmedKey = apiKeyInput.trim();
    if (selectedProvider !== null && !trimmedKey && !isSameProviderWithKey) {
      setSaveError(
        `กรุณากรอก API Key ของ ${formatSlipProviderLabel(selectedProvider)} ก่อนบันทึก`
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await updateSlipSettings({
        slip_provider: selectedProvider,
        slip_api_key:
          selectedProvider === null ? undefined : trimmedKey || undefined,
      });

      await queryClient.invalidateQueries({ queryKey: ["settings", "slip"] });
      setApiKeyInput("");
      setShowKey(false);
      setSaveMessage(
        updated.slip_provider
          ? `บันทึกการเชื่อมต่อ ${formatSlipProviderLabel(updated.slip_provider)} เรียบร้อยแล้ว`
          : "ปิดใช้งานการตรวจสลิปอัตโนมัติและล้างคีย์เดิมเรียบร้อยแล้ว"
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setSaveError(err.message);
      } else {
        setSaveError("ไม่สามารถบันทึกการตั้งค่าตรวจสลิปได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* หัวหน้าจอ */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          ตั้งค่าตรวจสลิปอัตโนมัติ (BYOK)
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          เชื่อมต่อ API Key จาก SlipOK หรือ EasySlip ประจำร้านค้าเพื่อเช็กยอดโอนและกันสลิปซ้ำอัตโนมัติ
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

      {settingsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-md border border-slate-300/80 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>กำลังโหลดการตั้งค่าตรวจสลิป...</span>
        </div>
      ) : settingsQuery.isError ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-slate-300/80 bg-white py-14 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              ไม่สามารถโหลดการตั้งค่าตรวจสลิปได้
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {settingsQuery.error instanceof Error
                ? settingsQuery.error.message
                : "กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void settingsQuery.refetch()}
            className="rounded border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : (
        <>
          {/* การ์ดสรุปสถานะการเชื่อมต่อปัจจุบัน */}
          <section className="rounded-md border border-slate-300/80 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  สถานะการเชื่อมต่อปัจจุบัน
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  คีย์ของร้านค้าถูกเข้ารหัสแบบ AES-256-GCM บนเซิร์ฟเวอร์และไม่ส่งค่าจริงกลับมายังเบราว์เซอร์
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold",
                  settings?.has_api_key && settings?.slip_provider
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-300 bg-slate-100 text-slate-700"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {settings?.has_api_key && settings?.slip_provider
                    ? "ตั้งค่าคีย์แล้ว พร้อมตรวจสลิปอัตโนมัติ"
                    : "ยังไม่ได้เปิดใช้งานตรวจสลิปอัตโนมัติ"}
                </span>
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
              <div className="rounded border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <dt className="text-xs text-slate-500">ผู้ให้บริการที่ใช้งานอยู่</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {formatSlipProviderLabel(settings?.slip_provider)}
                </dd>
              </div>

              <div className="rounded border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <dt className="text-xs text-slate-500">API Key ที่บันทึกไว้</dt>
                <dd className="tabular-nums mt-0.5 font-mono text-sm font-semibold text-slate-900">
                  {settings?.has_api_key
                    ? settings.masked_key || "••••••••"
                    : "ยังไม่ได้บันทึกคีย์"}
                </dd>
              </div>
            </dl>
          </section>

          {/* ฟอร์มเลือกผู้ให้บริการและบันทึก API Key */}
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-md border border-slate-300/80 bg-white p-5"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                เลือกผู้ให้บริการตรวจสลิปและกรอก API Key
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                เลือกผู้ให้บริการที่ร้านค้าสมัครใช้งานไว้ แล้ววาง API Key เพื่อเริ่มใช้งานในหน้ารายละเอียดบิล
              </p>
            </div>

            {/* ตัวเลือกผู้ให้บริการ 3 แบบ */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {PROVIDER_OPTIONS.map((option) => {
                const active = selectedProvider === option.value;
                return (
                  <button
                    key={option.value ?? "disabled"}
                    type="button"
                    disabled={!canManage}
                    onClick={() => {
                      setSelectedProvider(option.value);
                      setSaveError(null);
                      setSaveMessage(null);
                    }}
                    className={cn(
                      "rounded border p-3.5 text-left transition-colors",
                      active
                        ? "border-brand-600 bg-brand-50 text-slate-900"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                      !canManage && "cursor-not-allowed opacity-75"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{option.label}</span>
                      {active && (
                        <span className="rounded bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          เลือกอยู่
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* ช่องกรอก API Key ใหม่เมื่อเลือก SlipOK หรือ EasySlip */}
            {selectedProvider !== null ? (
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <label
                  htmlFor="slip-api-key"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                  <span>
                    API Key ใหม่สำหรับ {formatSlipProviderLabel(selectedProvider)}
                    {!isSameProviderWithKey && (
                      <span className="ml-1 text-red-600">*</span>
                    )}
                  </span>
                </label>

                <div className="relative">
                  <input
                    id="slip-api-key"
                    type={showKey ? "text" : "password"}
                    disabled={!canManage}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder={
                      isSameProviderWithKey
                        ? "เว้นว่างไว้หากต้องการใช้คีย์เดิม หรือวางคีย์ใหม่เพื่อแทนที่"
                        : `วาง API Key ของ ${formatSlipProviderLabel(selectedProvider)} ที่นี่`
                    }
                    className="w-full rounded border border-slate-300 bg-white py-2 pl-3 pr-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => setShowKey((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                    aria-label={showKey ? "ซ่อน API Key" : "แสดง API Key"}
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {isSameProviderWithKey && (
                  <p className="text-xs text-slate-500">
                    ปัจจุบันมีคีย์ที่ตั้งค่าไว้แล้ว (
                    <span className="font-mono font-semibold text-slate-700">
                      {settings?.masked_key}
                    </span>
                    ) หากต้องการเปลี่ยนคีย์ใหม่ให้กรอกทับและกดบันทึก
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                เมื่อบันทึกเป็น &quot;ปิดใช้งาน&quot; ระบบจะล้าง API Key ที่เก็บไว้เดิม และปิดปุ่มตรวจสลิปอัตโนมัติในหน้ารายละเอียดบิล (ยังสามารถบันทึกยอดโอนแบบตรวจสอบเองได้ตามปกติ)
              </div>
            )}

            {/* ปุ่มบันทึกผ่าน PermissionGate team.manage */}
            <div className="border-t border-slate-200 pt-4">
              <PermissionGate
                permission="team.manage"
                fallback={
                  <div className="rounded border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    คุณมีสิทธิ์ดูสถานะการเชื่อมต่อเท่านั้น การแก้ไขหรือบันทึก API Key ต้องใช้สิทธิ์จัดการทีมและร้านค้า (team.manage)
                  </div>
                }
              >
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {saving ? "กำลังบันทึกการตั้งค่า..." : "บันทึกการตั้งค่าตรวจสลิป"}
                    </span>
                  </button>
                </div>
              </PermissionGate>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
