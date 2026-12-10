"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2, UserPlus, X } from "lucide-react";
import type { Role } from "@/features/auth/types";
import { createTeamUser } from "@/features/settings/api";
import { ApiError } from "@/lib/api-client";
import { formatRoleLabel } from "@/lib/format";

interface InviteUserModalProps {
  open: boolean;
  roles: Role[];
  onClose: () => void;
  onSuccess: () => void;
}

// หน้าต่าง Modal สำหรับเจ้าของร้าน/แอดมินเพิ่มพนักงานเข้าทีม
export function InviteUserModal({
  open,
  roles,
  onClose,
  onSuccess,
}: InviteUserModalProps) {
  const defaultRoleId =
    roles.find((r) => r.name === "Sales")?.id || roles[0]?.id || "";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(defaultRoleId);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const selectedRoleId = roleId || defaultRoleId;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("รหัสผ่านเริ่มต้นต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }

    setLoading(true);
    try {
      await createTeamUser({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role_id: selectedRoleId,
      });
      setFullName("");
      setEmail("");
      setPassword("");
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 402) {
          setError(
            "จำนวนพนักงานครบตามโควต้าแพ็กเกจแล้ว กรุณาอัปเกรดแพ็กเกจเพื่อเพิ่มผู้ใช้งาน"
          );
        } else if (err.status === 409) {
          setError("อีเมลนี้ถูกใช้งานในระบบแล้ว");
        } else {
          setError(err.message);
        }
      } else {
        setError("เพิ่มพนักงานไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-md border border-slate-300 bg-white p-5 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand-600" />
            <h3 className="text-base font-bold text-slate-900">
              เพิ่มพนักงานใหม่
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              ชื่อ-นามสกุล
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="เช่น สมชาย ฝ่ายแพ็ก"
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              อีเมลสำหรับเข้าสู่ระบบ
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@yourshop.com"
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                รหัสผ่านเริ่มต้น
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="อย่างน้อย 8 ตัวอักษร"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                ตำแหน่งงาน
              </label>
              <select
                value={selectedRoleId}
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
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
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
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? "กำลังบันทึก..." : "บันทึกพนักงาน"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
