"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { MenageLogo } from "@/components/ui/MenageLogo";
import { login } from "@/features/auth/api";
import { ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/use-auth-store";

export function LoginForm() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await login({ email: email.trim(), password });
      setSession(res.access_token, res.user, res.tenant);
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 401
            ? "อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง"
            : err.message
        );
      } else {
        setError("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      {/* โลโก้และชื่อระบบ */}
      <div className="space-y-2 text-center">
        <div className="mx-auto flex justify-center">
          <MenageLogo variant="solid" className="h-11 w-11" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          เข้าสู่ระบบ Menage
        </h1>
        <p className="text-sm text-slate-500">
          ระบบจัดการร้านค้าและออเดอร์
        </p>
      </div>

      {/* ฟอร์มเข้าสู่ระบบ */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-md border border-slate-300/80 bg-white p-6 shadow-xs"
      >
        {error && (
          <div className="flex items-start gap-2.5 rounded border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700"
          >
            อีเมล
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@yourshop.com"
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700"
          >
            รหัสผ่าน
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านของคุณ"
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogIn className="h-4 w-4" />
          )}
          <span>{loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}</span>
        </button>
      </form>

      <p className="text-center text-sm text-slate-500">
        ยังไม่มีบัญชีร้านค้า?{" "}
        <Link
          href="/register"
          className="font-semibold text-brand-600 hover:underline"
        >
          เปิดร้านใหม่ฟรี 14 วัน
        </Link>
      </p>
    </div>
  );
}
