"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Save, X } from "lucide-react";
import type { Role, User } from "@/features/auth/types";
import { updateTeamUser } from "@/features/settings/api";
import { ApiError } from "@/lib/api-client";
import { formatRoleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";

interface EditTeamUserModalProps {
  open: boolean;
  user: User | null;
  roles: Role[];
  onClose: () => void;
  onSuccess: () => void;
}

// หน้าต่างจัดการบัญชีพนักงาน: แก้ชื่อ เปลี่ยนตำแหน่ง ปิด/เปิดบัญชี และรีเซ็ตรหัสผ่าน
export function EditTeamUserModal({
  open,
  user,
  roles,
  onClose,
  onSuccess,
}: EditTeamUserModalProps) {
  const currentUser = useAuthStore((s) => s.user);
  const currentTenant = useAuthStore((s) => s.tenant);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [fullName, setFullName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setFullName(user.full_name ?? "");
    setRoleId(user.role_id ?? roles[0]?.id ?? "");
    setIsActive(Boolean(user.is_active));
    setNewPassword("");
    setShowPassword(false);
    setError(null);
  }, [open, user, roles]);

  if (!open || !user) return null;

  const isSelf = currentUser?.id === user.id;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError("กรุณากรอกชื่อ-นามสกุลอย่างน้อย 2 ตัวอักษร");
      return;
    }

    const trimmedPassword = newPassword.trim();
    if (trimmedPassword.length > 0 && trimmedPassword.length < 8) {
      setError("รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร (หรือเว้นว่างหากไม่เปลี่ยน)");
      return;
    }

    setLoading(true);
    try {
      const updated = await updateTeamUser(user.id, {
        full_name: trimmedName,
        role_id: roleId || undefined,
        is_active: isSelf ? true : isActive,
        new_password: trimmedPassword || undefined,
      });

      // ถ้าแก้ไขชื่อบัญชีตัวเอง ให้ซิงก์ชื่อใหม่บน Sidebar ทันที
      if (isSelf && currentUser && currentTenant) {
        updateProfile(
          {
            ...currentUser,
            full_name: updated.full_name,
            role_id: updated.role_id,
            role_name: updated.role_name ?? currentUser.role_name,
          },
          currentTenant
        );
      }

      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 402) {
          setError(
            "โควต้าพนักงานที่ใช้งานอยู่เต็มแล้ว ไม่สามารถเปิดใช้งานบัญชีนี้ได้ กรุณาปิดบัญชีอื่นก่อนหรืออัปเกรดแพ็กเกจ"
          );
        } else {
          setError(err.message);
        }
      } else {
        setError("บันทึกการแก้ไขพนักงานไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-md border border-slate-300 bg-white p-5 shadow-xl">
        {/* หัว Modal (สไตล์ทางการไม่มีกล่องไอคอนประดับ) */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              จัดการบัญชีพนักงาน
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              แก้ไขชื่อ เปลี่ยนตำแหน่ง ปิดหรือเปิดบัญชี และตั้งรหัสผ่านใหม่
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* อีเมล (อ่านอย่างเดียว) */}
          <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-500">อีเมลเข้าสู่ระบบ: </span>
            <span className="font-semibold text-slate-800">{user.email}</span>
            {isSelf && (
              <span className="ml-2 rounded border border-brand-600/30 bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                บัญชีของคุณ
              </span>
            )}
          </div>

          {/* ชื่อ-นามสกุล */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-user-name"
              className="block text-xs font-semibold text-slate-700"
            >
              ชื่อ-นามสกุล <span className="text-red-600">*</span>
            </label>
            <input
              id="edit-user-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
          </div>

          {/* ตำแหน่งงาน */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-user-role"
              className="block text-xs font-semibold text-slate-700"
            >
              ตำแหน่งงานและสิทธิ์
            </label>
            <select
              id="edit-user-role"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatRoleLabel(r.name)}
                </option>
              ))}
            </select>
          </div>

          {/* สถานะบัญชี (ปิดแล้วคืนโควต้า) */}
          <div className="space-y-2 rounded border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                สถานะการใช้งานบัญชี
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isSelf}
                  onClick={() => setIsActive(true)}
                  className={cn(
                    "rounded border px-2.5 py-1 text-xs font-semibold transition-colors",
                    isActive
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50",
                    isSelf && "cursor-not-allowed opacity-70"
                  )}
                >
                  เปิดใช้งาน
                </button>
                <button
                  type="button"
                  disabled={isSelf}
                  onClick={() => setIsActive(false)}
                  className={cn(
                    "rounded border px-2.5 py-1 text-xs font-semibold transition-colors",
                    !isActive
                      ? "border-red-600 bg-red-600 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50",
                    isSelf && "cursor-not-allowed opacity-50"
                  )}
                >
                  ปิดใช้งาน
                </button>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              {isSelf
                ? "ไม่สามารถปิดใช้งานบัญชีที่กำลังเข้าสู่ระบบอยู่ได้"
                : "หากปิดใช้งานบัญชี พนักงานคนนี้จะเข้าสู่ระบบไม่ได้และระบบจะคืนโควต้าพนักงานให้ร้านทันที"}
            </p>
          </div>

          {/* รีเซ็ตรหัสผ่านใหม่ (ไม่บังคับ) */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-user-password"
              className="block text-xs font-semibold text-slate-700"
            >
              รีเซ็ตรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)
            </label>
            <div className="relative">
              <input
                id="edit-user-password"
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="อย่างน้อย 8 ตัวอักษร (ไม่กรอก = ใช้รหัสผ่านเดิม)"
                className="w-full rounded border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* ปุ่มยกเลิก / บันทึก */}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{loading ? "กำลังบันทึก..." : "บันทึกการเปลี่ยนแปลง"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
